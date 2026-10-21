import 'dart:convert';
import 'package:drift/drift.dart';
import '../../features/categories/domain/synthetic_category_mapping.dart';

// Tables definition for Drift (SQLite)
class LocalArticles extends Table {
  TextColumn get id => text()(); // UUID matching remote Supabase articles.id
  TextColumn get title => text()();
  TextColumn get slug => text()();
  TextColumn get contentPlain => text().withDefault(const Constant(''))();
  TextColumn get contentJson => text().withDefault(const Constant('{}'))();
  TextColumn get excerpt => text().nullable()();
  TextColumn get categoryId => text().nullable()();
  TextColumn get status => text().withDefault(const Constant('draft'))();
  TextColumn get priority => text().withDefault(const Constant('normal'))();
  TextColumn get locationName => text().nullable()();
  RealColumn get locationLat => real().nullable()();
  RealColumn get locationLng => real().nullable()();
  TextColumn get editorialNotes => text().nullable()();
  TextColumn get localCoverImagePath => text().nullable()();
  BoolColumn get isLocallyModified => boolean().withDefault(const Constant(true))();
  DateTimeColumn get syncedAt => dateTime().nullable()();
  DateTimeColumn get updatedAt => dateTime().withDefault(currentDateAndTime)();
  DateTimeColumn get createdAt => dateTime().withDefault(currentDateAndTime)();

  @override
  Set<Column> get primaryKey => {id};
}

class LocalMedia extends Table {
  TextColumn get id => text()(); // UUID
  TextColumn get articleId => text().nullable()();
  TextColumn get localFilePath => text()();
  TextColumn get remoteStoragePath => text().nullable()();
  TextColumn get mediaType => text()(); // image, video, audio
  Int64Column get fileSize => int64()();
  IntColumn get durationSeconds => integer().nullable()();
  TextColumn get captionKn => text().nullable()();
  TextColumn get credit => text().nullable()();
  BoolColumn get hasLocation => boolean().withDefault(const Constant(false))();
  // Status: pending, uploading, confirmed, failed
  // Local file is NEVER deleted until uploadStatus == confirmed
  TextColumn get uploadStatus => text().withDefault(const Constant('pending'))();
  Int64Column get bytesUploaded => int64().withDefault(Constant(BigInt.zero))();
  Int64Column get totalBytes => int64()();
  DateTimeColumn get createdAt => dateTime().withDefault(currentDateAndTime)();

  @override
  Set<Column> get primaryKey => {id};
}

class PendingSync extends Table {
  TextColumn get localOpId => text()(); // UUID PK
  TextColumn get entityId => text()(); // UUID of article/media/assignment
  TextColumn get operationType => text()(); // CREATE_ARTICLE, UPDATE_ARTICLE, SUBMIT_ARTICLE, UPLOAD_MEDIA, UPDATE_ASSIGNMENT_STATUS
  TextColumn get payloadJson => text()();
  TextColumn get idempotencyKey => text()();
  IntColumn get retryCount => integer().withDefault(const Constant(0))();
  TextColumn get status => text().withDefault(const Constant('pending'))(); // pending, in_progress, failed, completed
  TextColumn get lastError => text().nullable()();
  DateTimeColumn get nextRetryTime => dateTime().nullable()();
  DateTimeColumn get createdAt => dateTime().withDefault(currentDateAndTime)();

  @override
  Set<Column> get primaryKey => {localOpId};
}

class LocalAssignments extends Table {
  TextColumn get id => text()(); // UUID
  TextColumn get title => text()();
  TextColumn get description => text().nullable()();
  TextColumn get priority => text().withDefault(const Constant('normal'))();
  TextColumn get status => text().withDefault(const Constant('assigned'))();
  DateTimeColumn get deadline => dateTime().nullable()();
  TextColumn get instructions => text().nullable()();
  TextColumn get linkedArticleId => text().nullable()();
  DateTimeColumn get updatedAt => dateTime().withDefault(currentDateAndTime)();

  @override
  Set<Column> get primaryKey => {id};
}

class LocalCategories extends Table {
  TextColumn get id => text()();
  TextColumn get nameKn => text()();
  TextColumn get nameEn => text().nullable()();
  TextColumn get slug => text()();
  IntColumn get sortOrder => integer().withDefault(const Constant(0))();

  @override
  Set<Column> get primaryKey => {id};
}

/// Abstract Database interface allowing SQLite in production and in-memory mock in testing
abstract class IAppDatabase {
  Future<void> upsertArticle(Map<String, dynamic> articleData);
  Future<Map<String, dynamic>?> getArticle(String id);
  Future<List<Map<String, dynamic>>> getAllArticles({String? statusFilter});
  Future<void> deleteArticle(String id);

  // Draft tombstone methods for offline suppression & remote consistency
  Future<void> markDraftDeleted(String id);
  Future<bool> isDraftDeleted(String id);
  Future<Set<String>> getDeletedDraftTombstones();
  Future<void> unmarkDraftDeleted(String id);

  Future<void> insertMedia(Map<String, dynamic> mediaData);
  Future<List<Map<String, dynamic>>> getMediaForArticle(String articleId);
  Future<void> updateMediaStatus(String id, String status, {String? remotePath});
  Future<List<Map<String, dynamic>>> deleteMediaForArticle(String articleId);

  Future<void> queueMutation(Map<String, dynamic> mutationData);
  Future<List<Map<String, dynamic>>> getPendingMutations();
  Future<void> updateMutationStatus(String localOpId, String status, {String? error, DateTime? nextRetry});
  Future<void> removeMutation(String localOpId);
  Future<void> removeMutationsForEntity(String entityId);

  Future<void> upsertAssignments(List<Map<String, dynamic>> assignments);
  Future<List<Map<String, dynamic>>> getAssignments();
  Future<void> updateAssignmentStatus(String id, String status);

  Future<void> cacheCategories(List<Map<String, dynamic>> categories);
  Future<List<Map<String, dynamic>>> getCategories();

  Future<void> clearAll();
}

/// In-Memory implementation of IAppDatabase for testing, offline mock, and decoupled environments
class InMemoryAppDatabase implements IAppDatabase {
  final Map<String, Map<String, dynamic>> _articles = {};
  final Map<String, Map<String, dynamic>> _media = {};
  final Map<String, Map<String, dynamic>> _pendingSync = {};
  final Map<String, Map<String, dynamic>> _assignments = {};
  final Map<String, Map<String, dynamic>> _categories = {};
  final Set<String> _deletedDraftTombstones = {};

  @override
  Future<void> markDraftDeleted(String id) async {
    _deletedDraftTombstones.add(id);
    _articles.remove(id);
  }

  @override
  Future<bool> isDraftDeleted(String id) async {
    return _deletedDraftTombstones.contains(id);
  }

  @override
  Future<Set<String>> getDeletedDraftTombstones() async {
    return Set<String>.from(_deletedDraftTombstones);
  }

  @override
  Future<void> unmarkDraftDeleted(String id) async {
    _deletedDraftTombstones.remove(id);
  }

  @override
  Future<void> upsertArticle(Map<String, dynamic> articleData) async {
    final id = articleData['id'] as String;
    final isDraft = (articleData['status'] as String? ?? '').toLowerCase() == 'draft';
    final isLocallyModified = articleData['isLocallyModified'] == true || articleData['isLocallyModified'] == 1;

    if (isLocallyModified) {
      _deletedDraftTombstones.remove(id);
    } else if (isDraft && _deletedDraftTombstones.contains(id)) {
      // Suppress resurrecting remote or unmodified tombstoned draft
      return;
    }
    _articles[id] = Map<String, dynamic>.from(articleData);
  }

  @override
  Future<Map<String, dynamic>?> getArticle(String id) async {
    if (_deletedDraftTombstones.contains(id)) {
      return null;
    }
    return _articles[id] != null ? Map<String, dynamic>.from(_articles[id]!) : null;
  }

  @override
  Future<List<Map<String, dynamic>>> getAllArticles({String? statusFilter}) async {
    var list = _articles.values.where((a) => !_deletedDraftTombstones.contains(a['id'])).toList();
    if (statusFilter != null) {
      list = list.where((a) => a['status'] == statusFilter).toList();
    }
    list.sort((a, b) => (b['updatedAt'] ?? '').toString().compareTo((a['updatedAt'] ?? '').toString()));
    return list.map((a) => Map<String, dynamic>.from(a)).toList();
  }

  @override
  Future<void> deleteArticle(String id) async {
    _articles.remove(id);
  }

  @override
  Future<void> insertMedia(Map<String, dynamic> mediaData) async {
    final id = mediaData['id'] as String;
    _media[id] = Map<String, dynamic>.from(mediaData);
  }

  @override
  Future<List<Map<String, dynamic>>> getMediaForArticle(String articleId) async {
    return _media.values
        .where((m) => m['articleId'] == articleId)
        .map((m) => Map<String, dynamic>.from(m))
        .toList();
  }

  @override
  Future<void> updateMediaStatus(String id, String status, {String? remotePath}) async {
    if (_media.containsKey(id)) {
      _media[id]!['uploadStatus'] = status;
      if (remotePath != null) {
        _media[id]!['remoteStoragePath'] = remotePath;
      }
    }
  }

  @override
  Future<List<Map<String, dynamic>>> deleteMediaForArticle(String articleId) async {
    final toDelete = _media.values
        .where((m) => m['articleId'] == articleId)
        .map((m) => Map<String, dynamic>.from(m))
        .toList();
    _media.removeWhere((key, val) => val['articleId'] == articleId);
    return toDelete;
  }

  @override
  Future<void> queueMutation(Map<String, dynamic> mutationData) async {
    final opId = mutationData['localOpId'] as String;
    _pendingSync[opId] = Map<String, dynamic>.from(mutationData);
  }

  @override
  Future<List<Map<String, dynamic>>> getPendingMutations() async {
    final list = _pendingSync.values
        .where((m) => m['status'] == 'pending' || m['status'] == 'failed')
        .toList();
    list.sort((a, b) => (a['createdAt'] ?? '').toString().compareTo((b['createdAt'] ?? '').toString()));
    return list.map((m) => Map<String, dynamic>.from(m)).toList();
  }

  @override
  Future<void> updateMutationStatus(String localOpId, String status, {String? error, DateTime? nextRetry}) async {
    if (_pendingSync.containsKey(localOpId)) {
      _pendingSync[localOpId]!['status'] = status;
      if (error != null) _pendingSync[localOpId]!['lastError'] = error;
      if (nextRetry != null) _pendingSync[localOpId]!['nextRetryTime'] = nextRetry.toIso8601String();
      if (status == 'failed') {
        final currentRetries = (_pendingSync[localOpId]!['retryCount'] as int? ?? 0) + 1;
        _pendingSync[localOpId]!['retryCount'] = currentRetries;
      }
    }
  }

  @override
  Future<void> removeMutation(String localOpId) async {
    _pendingSync.remove(localOpId);
  }

  @override
  Future<void> removeMutationsForEntity(String entityId) async {
    _pendingSync.removeWhere((key, val) {
      if (val['entityId'] == entityId) return true;
      try {
        final payload = jsonDecode(val['payloadJson'] as String? ?? '{}') as Map<String, dynamic>;
        if (payload['articleId'] == entityId || payload['id'] == entityId) {
          return true;
        }
      } catch (_) {}
      return false;
    });
  }

  @override
  Future<void> upsertAssignments(List<Map<String, dynamic>> assignments) async {
    for (final a in assignments) {
      _assignments[a['id'] as String] = Map<String, dynamic>.from(a);
    }
  }

  @override
  Future<List<Map<String, dynamic>>> getAssignments() async {
    return _assignments.values.map((a) => Map<String, dynamic>.from(a)).toList();
  }

  @override
  Future<void> updateAssignmentStatus(String id, String status) async {
    if (_assignments.containsKey(id)) {
      _assignments[id]!['status'] = status;
    }
  }

  @override
  Future<void> cacheCategories(List<Map<String, dynamic>> categories) async {
    final hasUuids = categories.any((c) => SyntheticCategoryMapping.isValidUuid(c['id'] as String?));
    if (hasUuids) {
      _categories.removeWhere((key, _) => !SyntheticCategoryMapping.isValidUuid(key));
    }
    for (final c in categories) {
      _categories[c['id'] as String] = Map<String, dynamic>.from(c);
    }
  }

  @override
  Future<List<Map<String, dynamic>>> getCategories() async {
    final list = _categories.values.toList();
    list.sort((a, b) => (a['sortOrder'] as int? ?? 0).compareTo(b['sortOrder'] as int? ?? 0));
    return list.map((c) => Map<String, dynamic>.from(c)).toList();
  }

  @override
  Future<void> clearAll() async {
    _articles.clear();
    _media.clear();
    _pendingSync.clear();
    _assignments.clear();
    _categories.clear();
    _deletedDraftTombstones.clear();
  }
}
