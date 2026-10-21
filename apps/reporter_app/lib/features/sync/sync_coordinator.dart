import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../core/constants/app_constants.dart';
import '../../core/database/app_database.dart';
import '../../core/network/network_info.dart';
import '../categories/domain/synthetic_category_mapping.dart';

enum SyncStatus {
  synced,
  syncing,
  offline,
  error,
}

class SyncProgress {
  final SyncStatus status;
  final int pendingCount;
  final int completedCount;
  final String? currentAction;
  final String? errorMessage;

  const SyncProgress({
    required this.status,
    this.pendingCount = 0,
    this.completedCount = 0,
    this.currentAction,
    this.errorMessage,
  });
}

/// Sync Coordinator managing the offline-first mutation queue
class SyncCoordinator {
  final IAppDatabase database;
  final NetworkInfo networkInfo;
  final SupabaseClient supabase;

  final StreamController<SyncProgress> _progressController =
      StreamController<SyncProgress>.broadcast();
  Stream<SyncProgress> get progressStream => _progressController.stream;

  bool _isSyncing = false;
  Timer? _retryTimer;

  SyncCoordinator({
    required this.database,
    required this.networkInfo,
    required this.supabase,
  }) {
    _init();
  }

  void _init() {
    // React to network connectivity changes
    networkInfo.onStatusChanged.listen((status) {
      if (status != NetworkStatus.offline) {
        drainQueue();
      } else {
        _emitProgress(SyncStatus.offline);
      }
    });
  }

  void _emitProgress(SyncStatus status, {int pending = 0, int completed = 0, String? action, String? error}) {
    _progressController.add(SyncProgress(
      status: status,
      pendingCount: pending,
      completedCount: completed,
      currentAction: action,
      errorMessage: error,
    ));
  }

  /// Calculates exponential backoff delay based on retry count
  Duration calculateBackoff(int retryCount) {
    if (retryCount <= 0) return Duration.zero;
    final exponent = min(retryCount, 8);
    final seconds = min(AppConstants.initialBackoffSeconds * pow(2, exponent).toInt(), AppConstants.maxBackoffSeconds);
    return Duration(seconds: seconds);
  }

  /// Drains the pending_sync queue in strict FIFO order
  Future<void> drainQueue() async {
    if (_isSyncing) return;

    final isOnline = await networkInfo.isConnected;
    if (!isOnline) {
      _emitProgress(SyncStatus.offline);
      return;
    }

    _isSyncing = true;
    final mutations = await database.getPendingMutations();

    if (mutations.isEmpty) {
      _isSyncing = false;
      _emitProgress(SyncStatus.synced);
      return;
    }

    int completed = 0;
    final total = mutations.length;
    _emitProgress(SyncStatus.syncing, pending: total, completed: 0, action: 'ಸಿಂಕ್ ಆರಂಭಿಸಲಾಗುತ್ತಿದೆ...');

    final now = DateTime.now();

    for (final mutation in mutations) {
      final opId = mutation['localOpId'] as String;
      final opType = mutation['operationType'] as String;
      final entityId = mutation['entityId'] as String? ?? '';
      final retryCount = mutation['retryCount'] as int? ?? 0;
      final nextRetryStr = mutation['nextRetryTime'] as String?;

      // Safeguard: Check if entity is a deleted draft tombstone, drop mutation immediately
      if (entityId.isNotEmpty && await database.isDraftDeleted(entityId)) {
        await database.removeMutation(opId);
        continue;
      }

      // Check if mutation is in backoff cooling period
      if (nextRetryStr != null) {
        final nextRetry = DateTime.tryParse(nextRetryStr);
        if (nextRetry != null && now.isBefore(nextRetry)) {
          continue; // Wait for backoff window
        }
      }

      if (retryCount >= AppConstants.maxSyncRetries) {
        // Exceeded max retries, mark failed and continue
        await database.updateMutationStatus(
          opId,
          'failed',
          error: 'ಗರಿಷ್ಠ ಮರುಪ್ರಯತ್ನಗಳ ಮಿತಿ ಮೀರಿದೆ (Max retries exceeded)',
        );
        continue;
      }

      try {
        await database.updateMutationStatus(opId, 'in_progress');
        final payload = jsonDecode(mutation['payloadJson'] as String) as Map<String, dynamic>;

        // Execute mutation based on type
        await _executeMutation(opType, payload, mutation['idempotencyKey'] as String);

        // Confirmation rule: ONLY mark completed upon successful server response
        await database.updateMutationStatus(opId, 'completed');
        await database.removeMutation(opId);

        completed++;
        _emitProgress(
          SyncStatus.syncing,
          pending: total - completed,
          completed: completed,
          action: 'ವರದಿ ಸಿಂಕ್ ಯಶಸ್ವಿಯಾಗಿದೆ ($completed/$total)',
        );
      } catch (e) {
        final backoff = calculateBackoff(retryCount + 1);
        final nextAttempt = DateTime.now().add(backoff);

        await database.updateMutationStatus(
          opId,
          'failed',
          error: e.toString(),
          nextRetry: nextAttempt,
        );

        _emitProgress(
          SyncStatus.error,
          pending: total - completed,
          completed: completed,
          error: 'ಸಿಂಕ್ ದೋಷ: $e',
        );
      }
    }

    _isSyncing = false;
    final remaining = await database.getPendingMutations();
    if (remaining.isEmpty) {
      _emitProgress(SyncStatus.synced);
    } else {
      _scheduleRetry();
    }
  }

  void _scheduleRetry() {
    _retryTimer?.cancel();
    _retryTimer = Timer(const Duration(seconds: 10), () {
      drainQueue();
    });
  }

  Future<String?> _resolveCategoryId(dynamic rawCatId) async {
    if (rawCatId == null) return null;
    final catStr = rawCatId.toString().trim();
    if (catStr.isEmpty) return null;

    if (SyntheticCategoryMapping.isValidUuid(catStr)) {
      return catStr;
    }

    try {
      final cachedCats = await database.getCategories();
      final resolved = SyntheticCategoryMapping.resolveToUuid(catStr, cachedCats);
      if (resolved != null) {
        return resolved;
      }
    } catch (_) {}

    return null;
  }

  Future<void> _executeMutation(String type, Map<String, dynamic> payload, String idempotencyKey) async {
    final targetId = (payload['id'] ?? payload['articleId'] ?? '') as String;
    if (targetId.isNotEmpty && await database.isDraftDeleted(targetId)) {
      debugPrint('[SyncCoordinator] Dropping mutation $type for tombstoned draft $targetId');
      return;
    }

    switch (type) {
      case 'CREATE_ARTICLE':
      case 'UPDATE_ARTICLE':
        // Check if article already exists remotely
        final existing = await supabase.from('articles').select('id').eq('id', payload['id']).maybeSingle();
        final categoryId = await _resolveCategoryId(payload['categoryId']);
        if (payload['categoryId'] != null && payload['categoryId'].toString().trim().isNotEmpty && categoryId == null) {
          throw Exception('Invalid category ID: "${payload['categoryId']}". Category must be a valid UUID.');
        }

        if (existing == null) {
          late final String priority;
          late final bool isBreaking;
          if (payload.containsKey('priority') && payload['priority'] != null) {
            priority = payload['priority'] as String;
            isBreaking = priority == 'breaking';
          } else if (payload.containsKey('is_breaking') && payload['is_breaking'] != null) {
            isBreaking = payload['is_breaking'] == true;
            priority = isBreaking ? 'breaking' : 'normal';
          } else {
            priority = 'normal';
            isBreaking = false;
          }

          await supabase.from('articles').insert({
            'id': payload['id'],
            'title': payload['title'],
            'slug': payload['slug'],
            'content_plain': payload['contentPlain'],
            'content': {'type': 'doc', 'content': [{'type': 'paragraph', 'text': payload['contentPlain']}]},
            'category_id': categoryId,
            'status': payload['status'] ?? 'draft',
            'priority': priority,
            'is_breaking': isBreaking,
            'location_name': payload['locationName'],
            'location_lat': payload['locationLat'],
            'location_lng': payload['locationLng'],
            'author_id': supabase.auth.currentUser?.id,
            'created_at': payload['createdAt'] ?? DateTime.now().toIso8601String(),
          });
        } else {
          final updateData = <String, dynamic>{
            'title': payload['title'],
            'slug': payload['slug'],
            'content_plain': payload['contentPlain'],
            'content': {'type': 'doc', 'content': [{'type': 'paragraph', 'text': payload['contentPlain']}]},
            'location_name': payload['locationName'],
            'location_lat': payload['locationLat'],
            'location_lng': payload['locationLng'],
            'updated_at': DateTime.now().toIso8601String(),
          };
          if (payload.containsKey('categoryId')) {
            updateData['category_id'] = categoryId;
          }
          if (payload.containsKey('priority') && payload['priority'] != null) {
            final priority = payload['priority'] as String;
            updateData['priority'] = priority;
            updateData['is_breaking'] = priority == 'breaking';
          }
          await supabase.from('articles').update(updateData).eq('id', payload['id']);
        }
        break;

      case 'SUBMIT_ARTICLE':
        // Ensure article exists before submitting
        final existingArt = await supabase.from('articles').select('id').eq('id', payload['id']).maybeSingle();
        final submitCatId = await _resolveCategoryId(payload['categoryId']);
        if (payload['categoryId'] != null && payload['categoryId'].toString().trim().isNotEmpty && submitCatId == null) {
          throw Exception('Invalid category ID: "${payload['categoryId']}". Category must be a valid UUID.');
        }

        if (existingArt == null && payload.containsKey('title')) {
          late final String priority;
          late final bool isBreaking;
          if (payload.containsKey('priority') && payload['priority'] != null) {
            priority = payload['priority'] as String;
            isBreaking = priority == 'breaking';
          } else if (payload.containsKey('is_breaking') && payload['is_breaking'] != null) {
            isBreaking = payload['is_breaking'] == true;
            priority = isBreaking ? 'breaking' : 'normal';
          } else {
            priority = 'normal';
            isBreaking = false;
          }

          await supabase.from('articles').insert({
            'id': payload['id'],
            'title': payload['title'],
            'slug': payload['slug'],
            'content_plain': payload['contentPlain'],
            'content': {'type': 'doc', 'content': [{'type': 'paragraph', 'text': payload['contentPlain']}]},
            'category_id': submitCatId,
            'status': 'submitted',
            'priority': priority,
            'is_breaking': isBreaking,
            'location_name': payload['locationName'],
            'location_lat': payload['locationLat'],
            'location_lng': payload['locationLng'],
            'author_id': supabase.auth.currentUser?.id,
            'created_at': DateTime.now().toIso8601String(),
          });
        } else {
          final submitUpdate = <String, dynamic>{
            'status': 'submitted',
            'updated_at': DateTime.now().toIso8601String(),
          };
          if (payload.containsKey('categoryId') && submitCatId != null) {
            submitUpdate['category_id'] = submitCatId;
          }
          if (payload.containsKey('priority') && payload['priority'] != null) {
            final priority = payload['priority'] as String;
            submitUpdate['priority'] = priority;
            submitUpdate['is_breaking'] = priority == 'breaking';
          }
          await supabase.from('articles').update(submitUpdate).eq('id', payload['id']);
        }
        break;

      case 'UPDATE_ASSIGNMENT_STATUS':
        final updateMap = <String, dynamic>{
          'status': payload['status'],
          'updated_at': DateTime.now().toIso8601String(),
        };
        if (payload['articleId'] != null) {
          updateMap['article_id'] = payload['articleId'];
        }
        await supabase.from('assignments').update(updateMap).eq('id', payload['id']);
        break;

      case 'UPLOAD_MEDIA':
      case 'UPLOAD_VIDEO':
      case 'UPLOAD_DOCUMENT':
      case 'UPLOAD_AUDIO':
        final mediaId = payload['mediaId'] as String?;
        if (mediaId == null) break;
        final articleId = payload['articleId'] as String?;
        final filePath = payload['filePath'] as String?;
        final mediaType = payload['mediaType'] as String? ?? 'image';

        if (filePath != null && File(filePath).existsSync()) {
          final file = File(filePath);
          final fileName = file.uri.pathSegments.isNotEmpty ? file.uri.pathSegments.last : 'attachment';
          final remoteStoragePath = 'articles/$articleId/$mediaId-$fileName';

          try {
            await supabase.storage.from('media-originals').upload(
              remoteStoragePath,
              file,
              fileOptions: const FileOptions(upsert: true),
            );
          } catch (e) {
            debugPrint('[SyncCoordinator] Storage upload notice: $e');
          }

          final existingMedia = await supabase.from('media').select('id').eq('id', mediaId).maybeSingle();
          if (existingMedia == null) {
            await supabase.from('media').insert({
              'id': mediaId,
              'file_name': fileName,
              'file_type': mediaType,
              'file_size': await file.length(),
              'media_type': (mediaType == 'document') ? 'document' : (mediaType == 'audio' ? 'audio' : (mediaType == 'video' ? 'video' : 'image')),
              'storage_path_original': remoteStoragePath,
              'uploaded_by': supabase.auth.currentUser?.id,
              'created_at': DateTime.now().toIso8601String(),
            });
          }

          if (articleId != null) {
            await supabase.from('article_media').upsert({
              'article_id': articleId,
              'media_id': mediaId,
              'role': 'inline',
            });
          }

          await database.updateMediaStatus(mediaId, 'confirmed', remotePath: remoteStoragePath);
        }
        break;

      default:
        throw UnsupportedError('Unknown mutation operation type: $type');
    }
  }

  void dispose() {
    _retryTimer?.cancel();
    _progressController.close();
  }
}
