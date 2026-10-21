import 'dart:async';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:vartha_reporter_app/core/database/app_database.dart';
import 'package:vartha_reporter_app/core/network/network_info.dart';
import 'package:vartha_reporter_app/features/articles/data/article_repository.dart';
import 'package:vartha_reporter_app/features/articles/domain/models/article.dart';
import 'package:vartha_reporter_app/features/sync/sync_coordinator.dart';

class MockSupabaseClient extends Mock implements SupabaseClient {}
class MockNetworkInfo extends Mock implements NetworkInfo {}
class MockSyncCoordinator extends Mock implements SyncCoordinator {}

class FakeSecureStorage extends Fake implements FlutterSecureStorage {
  final Map<String, String> _map = {};

  @override
  Future<String?> read({
    required String key,
    IOSOptions? iOptions,
    AndroidOptions? aOptions,
    LinuxOptions? lOptions,
    WebOptions? webOptions,
    MacOsOptions? mOptions,
    WindowsOptions? wOptions,
  }) async => _map[key];

  @override
  Future<void> write({
    required String key,
    required String? value,
    IOSOptions? iOptions,
    AndroidOptions? aOptions,
    LinuxOptions? lOptions,
    WebOptions? webOptions,
    MacOsOptions? mOptions,
    WindowsOptions? wOptions,
  }) async {
    if (value != null) {
      _map[key] = value;
    } else {
      _map.remove(key);
    }
  }
}

class FakePostgrestBuilder extends Fake implements PostgrestTransformBuilder<List<Map<String, dynamic>>> {
  final List<Map<String, dynamic>> _data;
  FakePostgrestBuilder(this._data);

  @override
  Future<R> then<R>(FutureOr<R> Function(List<Map<String, dynamic>> value) onValue, {Function? onError}) {
    return Future.value(_data).then(onValue, onError: onError);
  }
}

class FakePostgrestSingleBuilder extends Fake implements PostgrestTransformBuilder<Map<String, dynamic>?> {
  final Map<String, dynamic>? _item;
  FakePostgrestSingleBuilder(this._item);

  @override
  Future<R> then<R>(FutureOr<R> Function(Map<String, dynamic>? value) onValue, {Function? onError}) {
    return Future.value(_item).then(onValue, onError: onError);
  }
}

class FakePostgrestFilterBuilder extends Fake implements PostgrestFilterBuilder<List<Map<String, dynamic>>> {
  final List<Map<String, dynamic>> _data;
  FakePostgrestFilterBuilder(this._data);

  @override
  PostgrestFilterBuilder<List<Map<String, dynamic>>> eq(String column, Object value) => this;

  @override
  PostgrestTransformBuilder<List<Map<String, dynamic>>> order(String column, {bool ascending = false, bool nullsFirst = false, String? referencedTable}) {
    return FakePostgrestBuilder(_data);
  }

  @override
  PostgrestTransformBuilder<Map<String, dynamic>?> maybeSingle() {
    return FakePostgrestSingleBuilder(_data.isNotEmpty ? _data.first : null);
  }
}

class FakeSupabaseQueryBuilder extends Fake implements SupabaseQueryBuilder {
  final PostgrestFilterBuilder<List<Map<String, dynamic>>> _filter;
  FakeSupabaseQueryBuilder(this._filter);

  @override
  PostgrestFilterBuilder<List<Map<String, dynamic>>> select([String columns = '*']) => _filter;

  @override
  PostgrestFilterBuilder<List<Map<String, dynamic>>> update(Map values, {String? defaultToNull}) => _filter;

  @override
  Future<R> then<R>(FutureOr<R> Function(dynamic value) onValue, {Function? onError}) {
    return Future<dynamic>.value(null).then(onValue, onError: onError);
  }
}

void main() {
  group('Article Domain Model', () {
    test('toJson and fromDb serialize and restore faithfully', () {
      final now = DateTime.now();
      final article = Article(
        id: 'art-123',
        title: 'ಮಡಿಕೇರಿ ದಸರಾ ವಿಶೇಷ ಆಚರಣೆ',
        slug: 'madikeri-dasara-special',
        contentPlain: 'ಮಡಿಕೇರಿಯಲ್ಲಿ ದಸರಾ ವೈಭವ ಆರಂಭವಾಗಿದೆ.',
        excerpt: 'ದಸರಾ ವೈಭವ ಆರಂಭ',
        categoryId: 'cat-1',
        authorId: 'reporter-uuid-1',
        editorId: 'editor-uuid-1',
        status: 'changes_requested',
        priority: 'breaking',
        editorialNotes: 'ದಯವಿಟ್ಟು ಅಧಿಕೃತ ಆಯುಕ್ತರ ಹೇಳಿಕೆ ಸೇರಿಸಿ.',
        locationName: 'ಮಡಿಕೇರಿ',
        createdAt: now,
        updatedAt: now,
      );

      final json = article.toJson();
      expect(json['id'], 'art-123');
      expect(json['title'], 'ಮಡಿಕೇರಿ ದಸರಾ ವಿಶೇಷ ಆಚರಣೆ');
      expect(json['status'], 'changes_requested');
      expect(json['priority'], 'breaking');
      expect(json['author_id'], 'reporter-uuid-1');
      expect(json['editorialNotes'], 'ದಯವಿಟ್ಟು ಅಧಿಕೃತ ಆಯುಕ್ತರ ಹೇಳಿಕೆ ಸೇರಿಸಿ.');

      final restored = Article.fromDb(json);
      expect(restored.id, article.id);
      expect(restored.title, article.title);
      expect(restored.slug, article.slug);
      expect(restored.status, 'changes_requested');
      expect(restored.isBreaking, isTrue);
      expect(restored.canEdit, isTrue);
      expect(restored.hasRevisionFeedback, isTrue);
      expect(restored.editorialNotes, 'ದಯವಿಟ್ಟು ಅಧಿಕೃತ ಆಯುಕ್ತರ ಹೇಳಿಕೆ ಸೇರಿಸಿ.');
    });

    test('Kannada status labels and badge colors are accurate', () {
      const draft = Article(id: '1', slug: 's1', title: 'A', status: 'draft');
      const submitted = Article(id: '2', slug: 's2', title: 'B', status: 'submitted');
      const inReview = Article(id: '3', slug: 's3', title: 'C', status: 'in_review');
      const changesRequested = Article(id: '4', slug: 's4', title: 'D', status: 'changes_requested');
      const published = Article(id: '5', slug: 's5', title: 'E', status: 'published');

      expect(draft.statusKannada, contains('ಕರಡು'));
      expect(draft.canEdit, isTrue);

      expect(submitted.statusKannada, contains('ಸಲ್ಲಿಕೆಯಾಗಿದೆ'));
      expect(submitted.canEdit, isFalse);

      expect(inReview.statusKannada, contains('ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ'));
      expect(inReview.canEdit, isFalse);

      expect(changesRequested.statusKannada, contains('ಬದಲಾವಣೆ ಅಗತ್ಯ'));
      expect(changesRequested.canEdit, isTrue);

      expect(published.statusKannada, contains('ಪ್ರಕಟವಾಗಿದೆ'));
      expect(published.canEdit, isFalse);
    });

    test('editorial feedback extracts correctly from Supabase ai_generated_fields', () {
      final supaMap = {
        'id': 'art-999',
        'title': 'ಕಾಫಿ ಬೆಲೆ ಏರಿಕೆ',
        'slug': 'coffee-price-hike',
        'content_plain': 'ಕೊಡಗಿನಲ್ಲಿ ಕಾಫಿ ಬೆಲೆ ತೀವ್ರ ಏರಿಕೆಯಾಗಿದೆ.',
        'status': 'changes_requested',
        'author_id': 'rep-1',
        'ai_generated_fields': {
          'review_note': 'ಮಾರುಕಟ್ಟೆ ದರಗಳ ಕೋಷ್ಟಕವನ್ನು ಸೇರಿಸಿ ಪರಿಷ್ಕರಿಸಿ.'
        },
        'created_at': DateTime.now().toIso8601String(),
        'updated_at': DateTime.now().toIso8601String(),
      };

      final article = Article.fromSupabase(supaMap);
      expect(article.id, 'art-999');
      expect(article.editorialNotes, 'ಮಾರುಕಟ್ಟೆ ದರಗಳ ಕೋಷ್ಟಕವನ್ನು ಸೇರಿಸಿ ಪರಿಷ್ಕರಿಸಿ.');
      expect(article.hasRevisionFeedback, isTrue);
    });

    test('toDb and fromDb preserve local changes and editorial notes', () {
      const article = Article(
        id: 'db-art-1',
        slug: 'local-news-1',
        title: 'ಸ್ಥಳೀಯ ಸುದ್ದಿ',
        contentPlain: 'ಸ್ಥಳೀಯ ವಿವರಗಳು...',
        status: 'draft',
        authorId: 'rep-1',
        editorialNotes: 'ಹಳೆಯ ಟಿಪ್ಪಣಿ',
        isLocallyModified: true,
      );

      final dbMap = article.toDb();
      expect(dbMap['id'], 'db-art-1');
      expect(dbMap['title'], 'ಸ್ಥಳೀಯ ಸುದ್ದಿ');
      expect(dbMap['contentPlain'], 'ಸ್ಥಳೀಯ ವಿವರಗಳು...');
      expect(dbMap['editorialNotes'], 'ಹಳೆಯ ಟಿಪ್ಪಣಿ');
      expect(dbMap['isLocallyModified'], isTrue);

      final restored = Article.fromDb(dbMap);
      expect(restored.id, 'db-art-1');
      expect(restored.title, 'ಸ್ಥಳೀಯ ಸುದ್ದಿ');
      expect(restored.editorialNotes, 'ಹಳೆಯ ಟಿಪ್ಪಣಿ');
      expect(restored.isLocallyModified, isTrue);
    });
  });

  group('ArticleRepository', () {
    late MockSupabaseClient supabase;
    late IAppDatabase database;
    late MockNetworkInfo networkInfo;
    late MockSyncCoordinator syncCoordinator;
    late ArticleRepository repo;

    setUp(() {
      supabase = MockSupabaseClient();
      database = InMemoryAppDatabase();
      networkInfo = MockNetworkInfo();
      syncCoordinator = MockSyncCoordinator();

      when(() => networkInfo.isConnected).thenAnswer((_) async => true);
      when(() => syncCoordinator.drainQueue()).thenAnswer((_) async => {});

      repo = ArticleRepository(
        supabase: supabase,
        database: database,
        networkInfo: networkInfo,
        syncCoordinator: syncCoordinator,
      );
    });

    tearDown(() {
      repo.dispose();
    });

    test('loadCachedArticles populates articlesNotifier from local database', () async {
      await database.upsertArticle({
        'id': 'local-art-1',
        'slug': 'local-art-1',
        'title': 'ಸ್ಥಳೀಯ ಲೇಖನ 1',
        'contentPlain': 'ವಿವರಗಳು',
        'status': 'draft',
        'author_id': 'rep-123',
        'updatedAt': DateTime.now().toIso8601String(),
      });

      await database.upsertArticle({
        'id': 'local-art-2',
        'slug': 'local-art-2',
        'title': 'ಸ್ಥಳೀಯ ಲೇಖನ 2',
        'contentPlain': 'ವಿವರಗಳು 2',
        'status': 'published',
        'author_id': 'rep-123',
        'updatedAt': DateTime.now().toIso8601String(),
      });

      final cached = await repo.loadCachedArticles();
      expect(cached.length, 2);
      expect(repo.articlesNotifier.value.length, 2);
      expect(repo.articlesNotifier.value.any((a) => a.id == 'local-art-1'), isTrue);
    });

    test('filterArticles correctly filters by status and search query', () {
      final articles = [
        const Article(
          id: '1',
          slug: 'slug-1',
          title: 'ಮಡಿಕೇರಿ ದಸರಾ ಮಹೋತ್ಸವ',
          status: 'draft',
          locationName: 'ಮಡಿಕೇರಿ',
        ),
        const Article(
          id: '2',
          slug: 'slug-2',
          title: 'ವಿರಾಜಪೇಟೆ ರಸ್ತೆ ಕಾಮಗಾರಿ',
          status: 'changes_requested',
          editorialNotes: 'ಅಧಿಕಾರಿಗಳ ಹೇಳಿಕೆ ಅಗತ್ಯ',
          locationName: 'ವಿರಾಜಪೇಟೆ',
        ),
        const Article(
          id: '3',
          slug: 'slug-3',
          title: 'ಕೊಡಗು ಕಾಫಿ ಬೆಳೆ ಪರಿಶೀಲನೆ',
          status: 'published',
          locationName: 'ಸೋಮವಾರಪೇಟೆ',
        ),
      ];

      // Status filtering
      final drafts = repo.filterArticles(source: articles, query: '', statusFilter: 'draft');
      expect(drafts.length, 1);
      expect(drafts.first.id, '1');

      final changes = repo.filterArticles(source: articles, query: '', statusFilter: 'changes_requested');
      expect(changes.length, 1);
      expect(changes.first.id, '2');

      final all = repo.filterArticles(source: articles, query: '', statusFilter: 'all');
      expect(all.length, 3);

      // Search query filtering
      final searchDasara = repo.filterArticles(source: articles, query: 'ದಸರಾ');
      expect(searchDasara.length, 1);
      expect(searchDasara.first.id, '1');

      final searchFeedback = repo.filterArticles(source: articles, query: 'ಅಧಿಕಾರಿಗಳ');
      expect(searchFeedback.length, 1);
      expect(searchFeedback.first.id, '2');

      final searchLocation = repo.filterArticles(source: articles, query: 'ಸೋಮವಾರಪೇಟೆ');
      expect(searchLocation.length, 1);
      expect(searchLocation.first.id, '3');
    });

    test('retains cached articles when offline and does not call remote Supabase', () async {
      when(() => networkInfo.isConnected).thenAnswer((_) async => false);

      await database.upsertArticle({
        'id': 'offline-art-1',
        'slug': 'offline-story',
        'title': 'ಆಫ್‌ಲೈನ್ ಲೇಖನ',
        'status': 'draft',
        'author_id': 'rep-offline-1',
        'updatedAt': DateTime.now().toIso8601String(),
      });

      final result = await repo.fetchRemoteArticles(reporterId: 'rep-offline-1');
      expect(result.length, 1);
      expect(result.first.title, 'ಆಫ್‌ಲೈನ್ ಲೇಖನ');
      verifyNever(() => supabase.from(any()));
    });

    test('falls back gracefully to cache when remote fetch throws network error', () async {
      when(() => networkInfo.isConnected).thenAnswer((_) async => true);
      when(() => supabase.from('articles')).thenThrow(Exception('Socket closed'));

      await database.upsertArticle({
        'id': 'fallback-art-1',
        'slug': 'fallback-story',
        'title': 'ಹಿಂದಿನ ಲೇಖನ',
        'status': 'published',
        'author_id': 'rep-fallback-1',
        'updatedAt': DateTime.now().toIso8601String(),
      });

      final result = await repo.fetchRemoteArticles(reporterId: 'rep-fallback-1');
      expect(result.length, 1);
      expect(result.first.title, 'ಹಿಂದಿನ ಲೇಖನ');
    });

    test('deleteDraft successfully deletes local-only draft and purges pending mutations and media', () async {
      when(() => networkInfo.isConnected).thenAnswer((_) async => false);

      await database.upsertArticle({
        'id': 'draft-del-1',
        'slug': 'draft-del-1',
        'title': 'ಕರಡು ಅಳಿಸುವ ಪರೀಕ್ಷೆ',
        'status': 'draft',
        'author_id': 'rep-1',
        'updatedAt': DateTime.now().toIso8601String(),
      });

      // Add pending mutation
      await database.queueMutation({
        'localOpId': 'mut-1',
        'entityType': 'article',
        'entityId': 'draft-del-1',
        'operationType': 'UPDATE_ARTICLE',
        'payload': '{"id": "draft-del-1"}',
        'createdAt': DateTime.now().toIso8601String(),
      });

      // Add media record
      await database.insertMedia({
        'id': 'med-1',
        'articleId': 'draft-del-1',
        'localPath': '/tmp/test.jpg',
        'mediaType': 'image',
        'uploadStatus': 'local_only',
        'createdAt': DateTime.now().toIso8601String(),
      });

      await repo.loadCachedArticles();
      expect(repo.articlesNotifier.value.any((a) => a.id == 'draft-del-1'), isTrue);

      final res = await repo.deleteDraft('draft-del-1');
      expect(res.success, isTrue);

      // Verify article deleted from local database
      final localArt = await database.getArticle('draft-del-1');
      expect(localArt, isNull);

      // Verify pending mutations purged (cannot recreate deleted draft)
      final mutations = await database.getPendingMutations();
      expect(mutations.any((m) => m['entityId'] == 'draft-del-1'), isFalse);

      // Verify local media removed
      final media = await database.getMediaForArticle('draft-del-1');
      expect(media.isEmpty, isTrue);

      // Verify articlesNotifier updated
      expect(repo.articlesNotifier.value.any((a) => a.id == 'draft-del-1'), isFalse);
    });

    test('deleteDraft strict safeguard refuses to delete non-draft articles', () async {
      await database.upsertArticle({
        'id': 'published-art-1',
        'slug': 'published-art-1',
        'title': 'ಪ್ರಕಟಿತ ಸುದ್ದಿ',
        'status': 'published',
        'author_id': 'rep-1',
        'updatedAt': DateTime.now().toIso8601String(),
      });

      final res = await repo.deleteDraft('published-art-1');
      expect(res.success, isFalse);
      expect(res.message, contains('ಮಾತ್ರ ಅಳಿಸಬಹುದು'));

      // Article remains untouched in db
      final localArt = await database.getArticle('published-art-1');
      expect(localArt, isNotNull);
    });

    test('bulkDeleteDrafts deletes multiple eligible drafts and skips non-drafts', () async {
      when(() => networkInfo.isConnected).thenAnswer((_) async => false);

      await database.upsertArticle({
        'id': 'bulk-d1',
        'slug': 'bulk-d1',
        'title': 'ಕರಡು 1',
        'status': 'draft',
        'author_id': 'rep-1',
        'updatedAt': DateTime.now().toIso8601String(),
      });
      await database.upsertArticle({
        'id': 'bulk-d2',
        'slug': 'bulk-d2',
        'title': 'ಕರಡು 2',
        'status': 'draft',
        'author_id': 'rep-1',
        'updatedAt': DateTime.now().toIso8601String(),
      });
      await database.upsertArticle({
        'id': 'bulk-sub1',
        'slug': 'bulk-sub1',
        'title': 'ಸಲ್ಲಿಕೆಯಾದ ಲೇಖನ',
        'status': 'submitted',
        'author_id': 'rep-1',
        'updatedAt': DateTime.now().toIso8601String(),
      });

      await repo.loadCachedArticles();
      expect(repo.articlesNotifier.value.length, 3);

      final bulkResult = await repo.bulkDeleteDrafts(['bulk-d1', 'bulk-d2', 'bulk-sub1']);
      expect(bulkResult.deletedCount, 2);
      expect(bulkResult.failedCount, 1);
      expect(bulkResult.results.firstWhere((r) => r.articleId == 'bulk-d1').success, isTrue);
      expect(bulkResult.results.firstWhere((r) => r.articleId == 'bulk-d2').success, isTrue);
      expect(bulkResult.results.firstWhere((r) => r.articleId == 'bulk-sub1').success, isFalse);

      expect(await database.getArticle('bulk-d1'), isNull);
      expect(await database.getArticle('bulk-d2'), isNull);
      expect(await database.getArticle('bulk-sub1'), isNotNull);
      expect(repo.articlesNotifier.value.length, 1);
    });

    test('remotely existing draft deleted locally is tombstoned and suppressed from future remote fetches', () async {
      when(() => networkInfo.isConnected).thenAnswer((_) async => true);

      final filterBuilder = FakePostgrestFilterBuilder([
        {
          'id': 'remote-draft-1',
          'title': 'ಸರ್ವರ್‌ನಲ್ಲಿರುವ ಕರಡು',
          'slug': 'remote-draft-1',
          'content_plain': 'ವಿಷಯ',
          'status': 'draft',
          'priority': 'normal',
          'author_id': 'rep-1',
          'created_at': DateTime.now().toIso8601String(),
          'updated_at': DateTime.now().toIso8601String(),
        },
        {
          'id': 'remote-submitted-2',
          'title': 'ಸಲ್ಲಿಕೆಯಾದ ಬೇರೆ ಲೇಖನ',
          'slug': 'remote-submitted-2',
          'content_plain': 'ವಿಷಯ 2',
          'status': 'submitted',
          'priority': 'normal',
          'author_id': 'rep-1',
          'created_at': DateTime.now().toIso8601String(),
          'updated_at': DateTime.now().toIso8601String(),
        },
      ]);
      final queryBuilder = FakeSupabaseQueryBuilder(filterBuilder);
      when(() => supabase.from('articles')).thenAnswer((_) => queryBuilder);

      // Local draft that is marked synced
      await database.upsertArticle({
        'id': 'remote-draft-1',
        'slug': 'remote-draft-1',
        'title': 'ಸರ್ವರ್‌ನಲ್ಲಿರುವ ಕರಡು',
        'status': 'draft',
        'author_id': 'rep-1',
        'syncedAt': DateTime.now().toIso8601String(),
        'updatedAt': DateTime.now().toIso8601String(),
      });

      // Delete locally
      final deleteRes = await repo.deleteDraft('remote-draft-1');
      expect(deleteRes.success, isTrue);
      expect(await repo.isDraftDeleted('remote-draft-1'), isTrue);

      // Verify it is removed from local db
      expect(await database.getArticle('remote-draft-1'), isNull);

      // Execute remote fetch
      final remoteArticles = await repo.fetchRemoteArticles(reporterId: 'rep-1');

      // The tombstoned draft MUST NOT be resurrected!
      expect(remoteArticles.any((a) => a.id == 'remote-draft-1'), isFalse);
      expect(await database.getArticle('remote-draft-1'), isNull);

      // The submitted article MUST be present and unaffected
      expect(remoteArticles.any((a) => a.id == 'remote-submitted-2'), isTrue);
    });

    test('tombstones persist in FlutterSecureStorage and survive app restart', () async {
      final secureStorage = FakeSecureStorage();

      final repoWithStorage = ArticleRepository(
        supabase: supabase,
        database: database,
        networkInfo: networkInfo,
        secureStorage: secureStorage,
      );

      // Record a tombstone
      await repoWithStorage.recordDraftTombstone('draft-persist-1');
      final raw = await secureStorage.read(key: 'deleted_draft_tombstones');
      expect(raw, contains('draft-persist-1'));

      // Simulate app restart: brand new database & repo instance with the same secure storage
      final newDatabase = InMemoryAppDatabase();
      final freshRepo = ArticleRepository(
        supabase: supabase,
        database: newDatabase,
        networkInfo: networkInfo,
        secureStorage: secureStorage,
      );

      // Fresh repo must restore the tombstone from secure storage
      final tombstones = await freshRepo.getDeletedDraftTombstones();
      expect(tombstones.contains('draft-persist-1'), isTrue);
      expect(await freshRepo.isDraftDeleted('draft-persist-1'), isTrue);
      expect(await newDatabase.isDraftDeleted('draft-persist-1'), isTrue);
    });

    test('repeated deleteDraft calls are idempotent and return safe success', () async {
      await database.upsertArticle({
        'id': 'repeat-del-1',
        'slug': 'repeat-del-1',
        'title': 'ಪುನರಾವರ್ತಿತ ಅಳಿಸುವಿಕೆ',
        'status': 'draft',
        'author_id': 'rep-1',
        'updatedAt': DateTime.now().toIso8601String(),
      });

      // First delete
      final firstRes = await repo.deleteDraft('repeat-del-1');
      expect(firstRes.success, isTrue);

      // Second delete (idempotent call)
      final secondRes = await repo.deleteDraft('repeat-del-1');
      expect(secondRes.success, isTrue);
      expect(secondRes.message, contains('ಈಗಾಗಲೇ ಅಳಿಸಲಾಗಿದೆ'));
    });
  });
}
