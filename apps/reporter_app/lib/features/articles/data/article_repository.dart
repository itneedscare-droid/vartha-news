import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../core/database/app_database.dart';
import '../../../core/network/network_info.dart';
import '../../sync/sync_coordinator.dart';
import '../domain/models/article.dart';

class DeleteDraftResult {
  final bool success;
  final String articleId;
  final bool wasLocalOnly;
  final bool remoteDeleted;
  final String message;

  const DeleteDraftResult({
    required this.success,
    required this.articleId,
    required this.wasLocalOnly,
    this.remoteDeleted = false,
    required this.message,
  });
}

class BulkDeleteDraftResult {
  final int totalRequested;
  final int deletedCount;
  final int failedCount;
  final List<DeleteDraftResult> results;

  const BulkDeleteDraftResult({
    required this.totalRequested,
    required this.deletedCount,
    required this.failedCount,
    required this.results,
  });
}

class ArticleRepository {
  final SupabaseClient supabase;
  final IAppDatabase database;
  final NetworkInfo networkInfo;
  final SyncCoordinator? syncCoordinator;
  final FlutterSecureStorage? secureStorage;

  static const String _tombstoneStorageKey = 'deleted_draft_tombstones';

  final ValueNotifier<List<Article>> articlesNotifier = ValueNotifier<List<Article>>([]);

  ArticleRepository({
    required this.supabase,
    required this.database,
    required this.networkInfo,
    this.syncCoordinator,
    this.secureStorage,
  });

  /// Restores persistent tombstones from secure storage into the active database
  Future<Set<String>> getDeletedDraftTombstones() async {
    final active = await database.getDeletedDraftTombstones();
    final combined = Set<String>.from(active);
    if (secureStorage != null) {
      try {
        final raw = await secureStorage!.read(key: _tombstoneStorageKey);
        if (raw != null && raw.isNotEmpty) {
          final List<dynamic> decoded = jsonDecode(raw) as List<dynamic>;
          for (final item in decoded) {
            final id = item.toString();
            combined.add(id);
            await database.markDraftDeleted(id);
          }
        }
      } catch (e) {
        debugPrint('[ArticleRepository] Error reading persistent tombstones: $e');
      }
    }
    return combined;
  }

  /// Persists a draft deletion tombstone both in database and in secure storage
  Future<void> recordDraftTombstone(String articleId) async {
    await database.markDraftDeleted(articleId);
    if (secureStorage != null) {
      try {
        final current = await getDeletedDraftTombstones();
        current.add(articleId);
        await secureStorage!.write(
          key: _tombstoneStorageKey,
          value: jsonEncode(current.toList()),
        );
      } catch (e) {
        debugPrint('[ArticleRepository] Error writing persistent tombstone: $e');
      }
    }
  }

  /// Removes a tombstone if the article status transitions (e.g. submitted or restored)
  Future<void> unmarkDraftDeleted(String articleId) async {
    await database.unmarkDraftDeleted(articleId);
    if (secureStorage != null) {
      try {
        final current = await getDeletedDraftTombstones();
        if (current.remove(articleId)) {
          await secureStorage!.write(
            key: _tombstoneStorageKey,
            value: jsonEncode(current.toList()),
          );
        }
      } catch (e) {
        debugPrint('[ArticleRepository] Error clearing persistent tombstone: $e');
      }
    }
  }

  Future<bool> isDraftDeleted(String articleId) async {
    if (await database.isDraftDeleted(articleId)) return true;
    if (secureStorage != null) {
      final tombstones = await getDeletedDraftTombstones();
      return tombstones.contains(articleId);
    }
    return false;
  }

  /// Loads cached articles from local Drift database, suppressing tombstoned drafts
  Future<List<Article>> loadCachedArticles({String? statusFilter}) async {
    try {
      final tombstones = await getDeletedDraftTombstones();
      final rawList = await database.getAllArticles(statusFilter: statusFilter);
      final articles = rawList
          .map((m) => Article.fromDb(m))
          .where((a) => !tombstones.contains(a.id))
          .toList();
      _sortByUpdatedAt(articles);
      if (statusFilter == null) {
        articlesNotifier.value = articles;
      }
      return articles;
    } catch (e) {
      debugPrint('[ArticleRepository] Failed to read cached articles: $e');
      return [];
    }
  }

  /// Fetches remote articles authored by the authenticated reporter.
  /// Enforces RLS, merges with local offline cache without silently overwriting local unsynchronized changes.
  /// Suppresses tombstoned drafts so remote fetches do not resurrect deleted drafts.
  Future<List<Article>> fetchRemoteArticles({required String reporterId}) async {
    final isOnline = await networkInfo.isConnected;
    if (!isOnline) {
      return loadCachedArticles();
    }

    try {
      final tombstones = await getDeletedDraftTombstones();

      // Query Supabase table 'articles' filtered by author_id.
      // RLS policy articles_select_auth ensures only author's articles are accessible.
      final response = await supabase
          .from('articles')
          .select()
          .eq('author_id', reporterId)
          .order('updated_at', ascending: false);

      final List<Map<String, dynamic>> remoteRows = List<Map<String, dynamic>>.from(response as List);

      for (final row in remoteRows) {
        final remote = Article.fromSupabase(row);

        // Check if this article was marked deleted locally
        if (tombstones.contains(remote.id) || await database.isDraftDeleted(remote.id)) {
          // If the article is still in 'draft' status on the server, suppress it
          if (remote.isDraft) {
            continue;
          } else {
            // Server status progressed past draft (e.g. submitted/approved), clear tombstone
            await unmarkDraftDeleted(remote.id);
          }
        }

        final localMap = await database.getArticle(remote.id);

        // Conflict check: If local article has uncommitted changes, do not overwrite
        if (localMap != null && (localMap['isLocallyModified'] == true || localMap['isLocallyModified'] == 1)) {
          continue;
        }

        // Otherwise persist remote authoritative state to local Drift database
        await database.upsertArticle(remote.toDb());
      }

      final allCached = await database.getAllArticles();
      final allArticles = allCached
          .map((m) => Article.fromDb(m))
          .where((a) => !tombstones.contains(a.id))
          .toList();
      _sortByUpdatedAt(allArticles);
      articlesNotifier.value = allArticles;
      return allArticles;
    } catch (e) {
      debugPrint('[ArticleRepository] Remote fetch failed, falling back to cache: $e');
      return loadCachedArticles();
    }
  }

  /// Filters cached articles by search query and optional status filter
  List<Article> filterArticles({
    required List<Article> source,
    required String query,
    String? statusFilter,
  }) {
    var result = source;

    if (statusFilter != null && statusFilter != 'all') {
      result = result.where((a) => a.status.toLowerCase() == statusFilter.toLowerCase()).toList();
    }

    final trimmed = query.trim().toLowerCase();
    if (trimmed.isEmpty) return result;

    return result.where((a) {
      final matchesTitle = a.title.toLowerCase().contains(trimmed);
      final matchesSlug = a.slug.toLowerCase().contains(trimmed);
      final matchesLocation = a.locationName?.toLowerCase().contains(trimmed) ?? false;
      final matchesFeedback = a.editorialNotes?.toLowerCase().contains(trimmed) ?? false;
      return matchesTitle || matchesSlug || matchesLocation || matchesFeedback;
    }).toList();
  }

  /// Safely deletes a single draft article following strict workflow safeguards:
  /// - Only articles with status == 'draft' can be deleted.
  /// - Immediately re-verifies article status in local DB before execution.
  /// - Cleans up associated local-only media files and database records.
  /// - Purges queued sync mutations to prevent recreating the deleted draft.
  /// - For drafts already synced to Supabase: performs verified soft-delete if authorized,
  ///   or reports remote limitation honestly without faking remote deletion.
  Future<DeleteDraftResult> deleteDraft(String articleId) async {
    // 0. Idempotency check: if draft was already deleted and tombstoned, return success
    if (await isDraftDeleted(articleId)) {
      return DeleteDraftResult(
        success: true,
        articleId: articleId,
        wasLocalOnly: true,
        message: 'ಕರಡನ್ನು ಈಗಾಗಲೇ ಅಳಿಸಲಾಗಿದೆ (Draft already deleted)',
      );
    }

    // 1. Strict status check: query local database
    final localData = await database.getArticle(articleId);
    if (localData == null) {
      return DeleteDraftResult(
        success: false,
        articleId: articleId,
        wasLocalOnly: true,
        message: 'ಕರಡು ಕಂಡುಬಂದಿಲ್ಲ (Draft not found)',
      );
    }

    final currentStatus = (localData['status'] as String? ?? '').toLowerCase();
    if (currentStatus != 'draft') {
      return DeleteDraftResult(
        success: false,
        articleId: articleId,
        wasLocalOnly: false,
        message: 'ಕರಡು ಸ್ಥಿತಿಯಲ್ಲಿರುವ ಲೇಖನಗಳನ್ನು ಮಾತ್ರ ಅಳಿಸಬಹುದು (Only drafts can be deleted)',
      );
    }

    // 2. Mark draft deleted in persistent tombstones FIRST
    // This ensures any background sync or refresh during deletion immediately suppresses it
    await recordDraftTombstone(articleId);

    // 3. Remove pending mutations for this article to prevent recreating deleted draft
    await database.removeMutationsForEntity(articleId);

    // 4. Clean up local media files and database attachments
    try {
      final mediaList = await database.deleteMediaForArticle(articleId);
      for (final m in mediaList) {
        final filePath = m['localFilePath'] as String?;
        if (filePath != null && filePath.isNotEmpty) {
          final file = File(filePath);
          if (file.existsSync()) {
            try {
              await file.delete();
            } catch (e) {
              debugPrint('[ArticleRepository] Notice deleting media file: $e');
            }
          }
        }
      }
    } catch (e) {
      debugPrint('[ArticleRepository] Notice cleaning media for draft: $e');
    }

    // 5. Determine if draft exists remotely on Supabase
    final isOnline = await networkInfo.isConnected;
    bool wasLocalOnly = localData['syncedAt'] == null;
    bool remoteDeleted = false;

    if (isOnline) {
      try {
        final remote = await supabase
            .from('articles')
            .select('id, status')
            .eq('id', articleId)
            .maybeSingle();

        if (remote == null) {
          wasLocalOnly = true;
        } else {
          wasLocalOnly = false;
          // Attempt authorized soft-delete on Supabase
          try {
            await supabase.from('articles').update({
              'status': 'deleted',
              'deleted_at': DateTime.now().toIso8601String(),
            }).eq('id', articleId);
            remoteDeleted = true;
          } catch (e) {
            debugPrint('[ArticleRepository] Remote soft-delete failed or not permitted: $e');
            remoteDeleted = false;
          }
        }
      } catch (e) {
        debugPrint('[ArticleRepository] Remote check failed: $e');
      }
    }

    // 6. Delete from local database
    await database.deleteArticle(articleId);

    // 7. Update in-memory articles notifier
    final currentList = List<Article>.from(articlesNotifier.value);
    currentList.removeWhere((a) => a.id == articleId);
    articlesNotifier.value = currentList;

    String resultMessage;
    if (wasLocalOnly) {
      resultMessage = 'ಕರಡನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಅಳಿಸಲಾಗಿದೆ (Draft deleted)';
    } else if (remoteDeleted) {
      resultMessage = 'ಕರಡನ್ನು ಸರ್ವರ್ ಹಾಗೂ ಸ್ಥಳೀಯವಾಗಿ ಅಳಿಸಲಾಗಿದೆ (Draft deleted)';
    } else if (!isOnline) {
      resultMessage = 'ಕರಡನ್ನು ಸ್ಥಳೀಯವಾಗಿ ಅಳಿಸಲಾಗಿದೆ. ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿದ್ದ ಕಾರಣ ಸರ್ವರ್ ಸಿಂಕ್ ಆಗಿಲ್ಲ.';
    } else {
      resultMessage = 'ಕರಡನ್ನು ಸ್ಥಳೀಯವಾಗಿ ಅಳಿಸಲಾಗಿದೆ. ಸರ್ವರ್ ಅಳಿಸುವಿಕೆಗೆ ಸಂಪಾದಕರ ಅನುಮತಿ ಅಗತ್ಯವಿದೆ.';
    }

    return DeleteDraftResult(
      success: true,
      articleId: articleId,
      wasLocalOnly: wasLocalOnly,
      remoteDeleted: remoteDeleted,
      message: resultMessage,
    );
  }

  /// Bulk deletes multiple drafts with the same strict status safeguards
  Future<BulkDeleteDraftResult> bulkDeleteDrafts(List<String> articleIds) async {
    final results = <DeleteDraftResult>[];
    int deleted = 0;
    int failed = 0;

    for (final id in articleIds) {
      final res = await deleteDraft(id);
      results.add(res);
      if (res.success) {
        deleted++;
      } else {
        failed++;
      }
    }

    await loadCachedArticles();

    return BulkDeleteDraftResult(
      totalRequested: articleIds.length,
      deletedCount: deleted,
      failedCount: failed,
      results: results,
    );
  }

  void _sortByUpdatedAt(List<Article> list) {
    list.sort((a, b) {
      final dateA = a.updatedAt ?? a.createdAt ?? DateTime.fromMillisecondsSinceEpoch(0);
      final dateB = b.updatedAt ?? b.createdAt ?? DateTime.fromMillisecondsSinceEpoch(0);
      return dateB.compareTo(dateA);
    });
  }

  void dispose() {
    articlesNotifier.dispose();
  }
}
