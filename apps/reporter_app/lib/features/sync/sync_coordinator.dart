import 'dart:async';
import 'dart:convert';
import 'dart:math';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../core/constants/app_constants.dart';
import '../../core/database/app_database.dart';
import '../../core/network/network_info.dart';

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
      final retryCount = mutation['retryCount'] as int? ?? 0;
      final nextRetryStr = mutation['nextRetryTime'] as String?;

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

  Future<void> _executeMutation(String type, Map<String, dynamic> payload, String idempotencyKey) async {
    switch (type) {
      case 'CREATE_ARTICLE':
        // Insert article into Supabase articles table
        await supabase.from('articles').insert({
          'id': payload['id'],
          'title': payload['title'],
          'slug': payload['slug'],
          'content_plain': payload['contentPlain'],
          'content': {'type': 'doc', 'content': [{'type': 'paragraph', 'text': payload['contentPlain']}]},
          'category_id': payload['categoryId'],
          'status': payload['status'] ?? 'draft',
          'priority': payload['priority'] ?? 'normal',
          'location_name': payload['locationName'],
          'location_lat': payload['locationLat'],
          'location_lng': payload['locationLng'],
          'author_id': supabase.auth.currentUser?.id,
          'created_at': payload['createdAt'] ?? DateTime.now().toIso8601String(),
        });
        break;

      case 'UPDATE_ARTICLE':
        await supabase.from('articles').update({
          'title': payload['title'],
          'slug': payload['slug'],
          'content_plain': payload['contentPlain'],
          'content': {'type': 'doc', 'content': [{'type': 'paragraph', 'text': payload['contentPlain']}]},
          'category_id': payload['categoryId'],
          'priority': payload['priority'],
          'location_name': payload['locationName'],
          'location_lat': payload['locationLat'],
          'location_lng': payload['locationLng'],
          'updated_at': DateTime.now().toIso8601String(),
        }).eq('id', payload['id']);
        break;

      case 'SUBMIT_ARTICLE':
        // In accordance with editorial state machine, transition to submitted
        await supabase.from('articles').update({
          'status': 'submitted',
          'updated_at': DateTime.now().toIso8601String(),
        }).eq('id', payload['id']);
        break;

      case 'UPDATE_ASSIGNMENT_STATUS':
        await supabase.from('assignments').update({
          'status': payload['status'],
          'updated_at': DateTime.now().toIso8601String(),
        }).eq('id', payload['id']);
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
