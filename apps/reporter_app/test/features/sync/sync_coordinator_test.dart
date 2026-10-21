import 'dart:async';
import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:vartha_reporter_app/core/database/app_database.dart';
import 'package:vartha_reporter_app/core/network/network_info.dart';
import 'package:vartha_reporter_app/features/sync/sync_coordinator.dart';

class MockNetworkInfo extends Mock implements NetworkInfo {}
class MockSupabaseClient extends Mock implements SupabaseClient {}
class MockGoTrueClient extends Mock implements GoTrueClient {}
class MockUser extends Mock implements User {}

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

  @override
  Future<R> then<R>(FutureOr<R> Function(List<Map<String, dynamic>> value) onValue, {Function? onError}) {
    return Future.value(_data).then(onValue, onError: onError);
  }
}

// ignore: must_be_immutable
class FakeSupabaseQueryBuilder extends Fake implements SupabaseQueryBuilder {
  final PostgrestFilterBuilder<List<Map<String, dynamic>>> _filter;
  Map<String, dynamic>? lastInserted;
  Map<String, dynamic>? lastUpdated;

  FakeSupabaseQueryBuilder(this._filter);

  @override
  PostgrestFilterBuilder<List<Map<String, dynamic>>> select([String columns = '*']) => _filter;

  @override
  PostgrestFilterBuilder<List<Map<String, dynamic>>> insert(Object values, {bool defaultToNull = true}) {
    lastInserted = Map<String, dynamic>.from(values as Map);
    return _filter;
  }

  @override
  PostgrestFilterBuilder<List<Map<String, dynamic>>> update(Map values, {bool defaultToNull = true}) {
    lastUpdated = Map<String, dynamic>.from(values);
    return _filter;
  }

  @override
  Future<R> then<R>(FutureOr<R> Function(dynamic value) onValue, {Function? onError}) {
    return Future<dynamic>.value(null).then(onValue, onError: onError);
  }
}

void main() {
  group('SyncCoordinator (Offline-First Sync Engine)', () {
    late InMemoryAppDatabase db;
    late MockNetworkInfo networkInfo;
    late MockSupabaseClient supabase;
    late MockGoTrueClient auth;
    late MockUser user;
    late SyncCoordinator coordinator;

    setUp(() {
      db = InMemoryAppDatabase();
      networkInfo = MockNetworkInfo();
      supabase = MockSupabaseClient();
      auth = MockGoTrueClient();
      user = MockUser();

      when(() => user.id).thenReturn('test-user-uuid');
      when(() => auth.currentUser).thenReturn(user);
      when(() => supabase.auth).thenReturn(auth);
      when(() => networkInfo.onStatusChanged).thenAnswer((_) => const Stream.empty());
      when(() => networkInfo.isConnected).thenAnswer((_) async => true);

      coordinator = SyncCoordinator(
        database: db,
        networkInfo: networkInfo,
        supabase: supabase,
      );
    });

    test('calculates exponential backoff delay correctly', () {
      expect(coordinator.calculateBackoff(0), equals(Duration.zero));
      expect(coordinator.calculateBackoff(1), equals(const Duration(seconds: 4)));
      expect(coordinator.calculateBackoff(2), equals(const Duration(seconds: 8)));
      expect(coordinator.calculateBackoff(3), equals(const Duration(seconds: 16)));
      expect(coordinator.calculateBackoff(4), equals(const Duration(seconds: 32)));
      // Capped at 300 seconds
      expect(coordinator.calculateBackoff(10).inSeconds, lessThanOrEqualTo(300));
    });

    test('retains failed mutations in queue with error and retry time', () async {
      await db.queueMutation({
        'localOpId': 'op-fail-1',
        'entityId': 'art-fail-1',
        'operationType': 'CREATE_ARTICLE',
        'payloadJson': '{"id": "art-fail-1", "title": "Test"}',
        'idempotencyKey': 'idem-fail-1',
        'retryCount': 0,
        'status': 'pending',
        'createdAt': DateTime.now().toIso8601String(),
      });

      // Simulate execution failure
      final backoff = coordinator.calculateBackoff(1);
      final nextAttempt = DateTime.now().add(backoff);
      await db.updateMutationStatus('op-fail-1', 'failed', error: 'Network timeout', nextRetry: nextAttempt);

      final mutations = await db.getPendingMutations();
      expect(mutations.length, equals(1));
      expect(mutations.first['status'], equals('failed'));
      expect(mutations.first['retryCount'], equals(1));
      expect(mutations.first['lastError'], equals('Network timeout'));
    });

    test('drops pending mutation if target draft was deleted/tombstoned', () async {
      await db.markDraftDeleted('deleted-art-1');
      await db.queueMutation({
        'localOpId': 'op-deleted-1',
        'entityId': 'deleted-art-1',
        'operationType': 'CREATE_ARTICLE',
        'payloadJson': '{"id": "deleted-art-1", "title": "Test Deleted"}',
        'idempotencyKey': 'idem-del-1',
        'retryCount': 0,
        'status': 'pending',
        'createdAt': DateTime.now().toIso8601String(),
      });

      await coordinator.drainQueue();

      final pending = await db.getPendingMutations();
      expect(pending.isEmpty, isTrue);
    });

    group('Breaking News Synchronization', () {
      test('1. Creating a breaking story sets priority=breaking and is_breaking=true', () async {
        final queryBuilder = FakeSupabaseQueryBuilder(FakePostgrestFilterBuilder([]));
        when(() => supabase.from('articles')).thenAnswer((_) => queryBuilder);

        await db.queueMutation({
          'localOpId': 'op-create-breaking',
          'entityId': 'art-breaking-1',
          'operationType': 'CREATE_ARTICLE',
          'payloadJson': jsonEncode({
            'id': 'art-breaking-1',
            'title': 'ತುರ್ತು ಸುದ್ದಿ: ಮಳೆ ಹಾನಿ',
            'slug': 'rain-damage',
            'contentPlain': 'ವಿವರಗಳು',
            'priority': 'breaking',
          }),
          'idempotencyKey': 'idem-create-1',
          'retryCount': 0,
          'status': 'pending',
          'createdAt': DateTime.now().toIso8601String(),
        });

        await coordinator.drainQueue();

        expect(queryBuilder.lastInserted, isNotNull);
        expect(queryBuilder.lastInserted!['priority'], equals('breaking'));
        expect(queryBuilder.lastInserted!['is_breaking'], isTrue);
      });

      test('2. Creating a normal story sets priority=normal and is_breaking=false', () async {
        final queryBuilder = FakeSupabaseQueryBuilder(FakePostgrestFilterBuilder([]));
        when(() => supabase.from('articles')).thenAnswer((_) => queryBuilder);

        await db.queueMutation({
          'localOpId': 'op-create-normal',
          'entityId': 'art-normal-1',
          'operationType': 'CREATE_ARTICLE',
          'payloadJson': jsonEncode({
            'id': 'art-normal-1',
            'title': 'ಸಾಮಾನ್ಯ ಸುದ್ದಿ',
            'slug': 'normal-news',
            'contentPlain': 'ವಿವರಗಳು',
            'priority': 'normal',
          }),
          'idempotencyKey': 'idem-create-2',
          'retryCount': 0,
          'status': 'pending',
          'createdAt': DateTime.now().toIso8601String(),
        });

        await coordinator.drainQueue();

        expect(queryBuilder.lastInserted, isNotNull);
        expect(queryBuilder.lastInserted!['priority'], equals('normal'));
        expect(queryBuilder.lastInserted!['is_breaking'], isFalse);
      });

      test('3. Updating priority from normal to breaking sets the flag to true', () async {
        final existingRecord = {'id': 'art-update-1', 'title': 'Existing Draft'};
        final queryBuilder = FakeSupabaseQueryBuilder(FakePostgrestFilterBuilder([existingRecord]));
        when(() => supabase.from('articles')).thenAnswer((_) => queryBuilder);

        await db.queueMutation({
          'localOpId': 'op-update-to-breaking',
          'entityId': 'art-update-1',
          'operationType': 'UPDATE_ARTICLE',
          'payloadJson': jsonEncode({
            'id': 'art-update-1',
            'title': 'Existing Draft Updated',
            'priority': 'breaking',
          }),
          'idempotencyKey': 'idem-update-1',
          'retryCount': 0,
          'status': 'pending',
          'createdAt': DateTime.now().toIso8601String(),
        });

        await coordinator.drainQueue();

        expect(queryBuilder.lastUpdated, isNotNull);
        expect(queryBuilder.lastUpdated!['priority'], equals('breaking'));
        expect(queryBuilder.lastUpdated!['is_breaking'], isTrue);
      });

      test('4. Updating priority from breaking to normal clears the flag', () async {
        final existingRecord = {'id': 'art-update-2', 'title': 'Existing Breaking Article'};
        final queryBuilder = FakeSupabaseQueryBuilder(FakePostgrestFilterBuilder([existingRecord]));
        when(() => supabase.from('articles')).thenAnswer((_) => queryBuilder);

        await db.queueMutation({
          'localOpId': 'op-update-to-normal',
          'entityId': 'art-update-2',
          'operationType': 'UPDATE_ARTICLE',
          'payloadJson': jsonEncode({
            'id': 'art-update-2',
            'title': 'Demoted Article',
            'priority': 'normal',
          }),
          'idempotencyKey': 'idem-update-2',
          'retryCount': 0,
          'status': 'pending',
          'createdAt': DateTime.now().toIso8601String(),
        });

        await coordinator.drainQueue();

        expect(queryBuilder.lastUpdated, isNotNull);
        expect(queryBuilder.lastUpdated!['priority'], equals('normal'));
        expect(queryBuilder.lastUpdated!['is_breaking'], isFalse);
      });

      test('5. Updating an article without changing priority does not accidentally clear existing Breaking News state', () async {
        final existingRecord = {'id': 'art-update-3', 'title': 'Existing Article'};
        final queryBuilder = FakeSupabaseQueryBuilder(FakePostgrestFilterBuilder([existingRecord]));
        when(() => supabase.from('articles')).thenAnswer((_) => queryBuilder);

        await db.queueMutation({
          'localOpId': 'op-update-content-only',
          'entityId': 'art-update-3',
          'operationType': 'UPDATE_ARTICLE',
          'payloadJson': jsonEncode({
            'id': 'art-update-3',
            'title': 'Title Changed Only',
            'contentPlain': 'New body',
            // priority and is_breaking omitted intentionally
          }),
          'idempotencyKey': 'idem-update-3',
          'retryCount': 0,
          'status': 'pending',
          'createdAt': DateTime.now().toIso8601String(),
        });

        await coordinator.drainQueue();

        expect(queryBuilder.lastUpdated, isNotNull);
        expect(queryBuilder.lastUpdated!.containsKey('priority'), isFalse);
        expect(queryBuilder.lastUpdated!.containsKey('is_breaking'), isFalse);
      });

      test('6. Submitting and retrying a queued breaking story preserves its flag', () async {
        final existingRecord = {'id': 'art-submit-1', 'title': 'Draft to Submit'};
        final queryBuilder = FakeSupabaseQueryBuilder(FakePostgrestFilterBuilder([existingRecord]));
        when(() => supabase.from('articles')).thenAnswer((_) => queryBuilder);

        await db.queueMutation({
          'localOpId': 'op-submit-breaking',
          'entityId': 'art-submit-1',
          'operationType': 'SUBMIT_ARTICLE',
          'payloadJson': jsonEncode({
            'id': 'art-submit-1',
            'title': 'Breaking Article Submitted',
            'priority': 'breaking',
          }),
          'idempotencyKey': 'idem-submit-1',
          'retryCount': 0,
          'status': 'pending',
          'createdAt': DateTime.now().toIso8601String(),
        });

        await coordinator.drainQueue();

        expect(queryBuilder.lastUpdated, isNotNull);
        expect(queryBuilder.lastUpdated!['status'], equals('submitted'));
        expect(queryBuilder.lastUpdated!['priority'], equals('breaking'));
        expect(queryBuilder.lastUpdated!['is_breaking'], isTrue);

        // Verify retry behavior: re-queue mutation with retryCount: 1
        queryBuilder.lastUpdated = null;
        await db.queueMutation({
          'localOpId': 'op-submit-breaking-retry',
          'entityId': 'art-submit-1',
          'operationType': 'SUBMIT_ARTICLE',
          'payloadJson': jsonEncode({
            'id': 'art-submit-1',
            'title': 'Breaking Article Submitted',
            'priority': 'breaking',
          }),
          'idempotencyKey': 'idem-submit-retry',
          'retryCount': 1,
          'status': 'pending',
          'createdAt': DateTime.now().toIso8601String(),
        });

        await coordinator.drainQueue();

        expect(queryBuilder.lastUpdated, isNotNull);
        expect(queryBuilder.lastUpdated!['status'], equals('submitted'));
        expect(queryBuilder.lastUpdated!['priority'], equals('breaking'));
        expect(queryBuilder.lastUpdated!['is_breaking'], isTrue);
      });

      test('7. Contradictory create payload (priority=normal, is_breaking=true) resolves with priority as truth', () async {
        final queryBuilder = FakeSupabaseQueryBuilder(FakePostgrestFilterBuilder([]));
        when(() => supabase.from('articles')).thenAnswer((_) => queryBuilder);

        await db.queueMutation({
          'localOpId': 'op-create-contradictory-1',
          'entityId': 'art-contra-1',
          'operationType': 'CREATE_ARTICLE',
          'payloadJson': jsonEncode({
            'id': 'art-contra-1',
            'title': 'Contradictory Article',
            'priority': 'normal',
            'is_breaking': true, // Contradictory!
          }),
          'idempotencyKey': 'idem-contra-1',
          'retryCount': 0,
          'status': 'pending',
          'createdAt': DateTime.now().toIso8601String(),
        });

        await coordinator.drainQueue();

        expect(queryBuilder.lastInserted, isNotNull);
        expect(queryBuilder.lastInserted!['priority'], equals('normal'));
        expect(queryBuilder.lastInserted!['is_breaking'], isFalse);
      });

      test('8. Contradictory create payload (priority=breaking, is_breaking=false) resolves with priority as truth', () async {
        final queryBuilder = FakeSupabaseQueryBuilder(FakePostgrestFilterBuilder([]));
        when(() => supabase.from('articles')).thenAnswer((_) => queryBuilder);

        await db.queueMutation({
          'localOpId': 'op-create-contradictory-2',
          'entityId': 'art-contra-2',
          'operationType': 'CREATE_ARTICLE',
          'payloadJson': jsonEncode({
            'id': 'art-contra-2',
            'title': 'Contradictory Article 2',
            'priority': 'breaking',
            'is_breaking': false, // Contradictory!
          }),
          'idempotencyKey': 'idem-contra-2',
          'retryCount': 0,
          'status': 'pending',
          'createdAt': DateTime.now().toIso8601String(),
        });

        await coordinator.drainQueue();

        expect(queryBuilder.lastInserted, isNotNull);
        expect(queryBuilder.lastInserted!['priority'], equals('breaking'));
        expect(queryBuilder.lastInserted!['is_breaking'], isTrue);
      });

      test('9. Contradictory update payload (priority=normal, is_breaking=true) resolves with priority as truth', () async {
        final existingRecord = {'id': 'art-contra-3', 'title': 'Existing'};
        final queryBuilder = FakeSupabaseQueryBuilder(FakePostgrestFilterBuilder([existingRecord]));
        when(() => supabase.from('articles')).thenAnswer((_) => queryBuilder);

        await db.queueMutation({
          'localOpId': 'op-update-contradictory',
          'entityId': 'art-contra-3',
          'operationType': 'UPDATE_ARTICLE',
          'payloadJson': jsonEncode({
            'id': 'art-contra-3',
            'title': 'Updated Title',
            'priority': 'normal',
            'is_breaking': true, // Contradictory!
          }),
          'idempotencyKey': 'idem-contra-3',
          'retryCount': 0,
          'status': 'pending',
          'createdAt': DateTime.now().toIso8601String(),
        });

        await coordinator.drainQueue();

        expect(queryBuilder.lastUpdated, isNotNull);
        expect(queryBuilder.lastUpdated!['priority'], equals('normal'));
        expect(queryBuilder.lastUpdated!['is_breaking'], isFalse);
      });

      test('10. Update on existing article with absent priority preserves remote state even if is_breaking present', () async {
        final existingRecord = {'id': 'art-flag-only', 'title': 'Existing Article'};
        final queryBuilder = FakeSupabaseQueryBuilder(FakePostgrestFilterBuilder([existingRecord]));
        when(() => supabase.from('articles')).thenAnswer((_) => queryBuilder);

        await db.queueMutation({
          'localOpId': 'op-update-flag-only',
          'entityId': 'art-flag-only',
          'operationType': 'UPDATE_ARTICLE',
          'payloadJson': jsonEncode({
            'id': 'art-flag-only',
            'title': 'Flag Only Update',
            'is_breaking': true,
            // priority omitted
          }),
          'idempotencyKey': 'idem-flag-only',
          'retryCount': 0,
          'status': 'pending',
          'createdAt': DateTime.now().toIso8601String(),
        });

        await coordinator.drainQueue();

        expect(queryBuilder.lastUpdated, isNotNull);
        expect(queryBuilder.lastUpdated!.containsKey('priority'), isFalse);
        expect(queryBuilder.lastUpdated!.containsKey('is_breaking'), isFalse);
      });

      test('11. Contradictory submit payload (priority=normal, is_breaking=true) resolves with priority as truth', () async {
        final existingRecord = {'id': 'art-submit-contra', 'title': 'Existing Draft'};
        final queryBuilder = FakeSupabaseQueryBuilder(FakePostgrestFilterBuilder([existingRecord]));
        when(() => supabase.from('articles')).thenAnswer((_) => queryBuilder);

        await db.queueMutation({
          'localOpId': 'op-submit-contra',
          'entityId': 'art-submit-contra',
          'operationType': 'SUBMIT_ARTICLE',
          'payloadJson': jsonEncode({
            'id': 'art-submit-contra',
            'title': 'Submitting Normal Priority',
            'priority': 'normal',
            'is_breaking': true, // Contradictory!
          }),
          'idempotencyKey': 'idem-submit-contra',
          'retryCount': 0,
          'status': 'pending',
          'createdAt': DateTime.now().toIso8601String(),
        });

        await coordinator.drainQueue();

        expect(queryBuilder.lastUpdated, isNotNull);
        expect(queryBuilder.lastUpdated!['status'], equals('submitted'));
        expect(queryBuilder.lastUpdated!['priority'], equals('normal'));
        expect(queryBuilder.lastUpdated!['is_breaking'], isFalse);
      });

      test('12. Flag-only update on existing article cannot create contradictory stored values on server', () async {
        final existingRecord = {'id': 'art-flag-only-2', 'title': 'Existing Article', 'priority': 'normal', 'is_breaking': false};
        final queryBuilder = FakeSupabaseQueryBuilder(FakePostgrestFilterBuilder([existingRecord]));
        when(() => supabase.from('articles')).thenAnswer((_) => queryBuilder);

        await db.queueMutation({
          'localOpId': 'op-update-flag-only-2',
          'entityId': 'art-flag-only-2',
          'operationType': 'UPDATE_ARTICLE',
          'payloadJson': jsonEncode({
            'id': 'art-flag-only-2',
            'title': 'Body Update',
            'contentPlain': 'New body text',
            'is_breaking': true, // Stray flag without priority
          }),
          'idempotencyKey': 'idem-flag-only-2',
          'retryCount': 0,
          'status': 'pending',
          'createdAt': DateTime.now().toIso8601String(),
        });

        await coordinator.drainQueue();

        expect(queryBuilder.lastUpdated, isNotNull);
        // Neither priority nor is_breaking should be touched
        expect(queryBuilder.lastUpdated!.containsKey('priority'), isFalse);
        expect(queryBuilder.lastUpdated!.containsKey('is_breaking'), isFalse);
      });
    });

    group('Category UUID Synchronization & Validation', () {
      const validCategoryUuid = 'c06ea39a-45ca-456d-945d-4e2d4a06f54f';
      const validCategoryUuid2 = '129d911e-a7d4-4543-a9c2-b7b5874af369';

      setUp(() async {
        // Cache authoritative categories in local database
        await db.cacheCategories([
          {
            'id': validCategoryUuid,
            'nameKn': 'ಮಡಿಕೇರಿ',
            'nameEn': 'Madikeri',
            'slug': 'madikeri',
            'sortOrder': 2,
          },
          {
            'id': validCategoryUuid2,
            'nameKn': 'ಕೊಡಗು',
            'nameEn': 'Kodagu',
            'slug': 'kodagu',
            'sortOrder': 1,
          },
        ]);
      });

      test('1. Article creation with valid category UUID sends correct category_id to Supabase', () async {
        final queryBuilder = FakeSupabaseQueryBuilder(FakePostgrestFilterBuilder([]));
        when(() => supabase.from('articles')).thenAnswer((_) => queryBuilder);

        await db.queueMutation({
          'localOpId': 'op-cat-valid',
          'entityId': 'art-cat-1',
          'operationType': 'CREATE_ARTICLE',
          'payloadJson': jsonEncode({
            'id': 'art-cat-1',
            'title': 'Madikeri News',
            'slug': 'madikeri-news',
            'contentPlain': 'Content text',
            'categoryId': validCategoryUuid,
            'priority': 'normal',
          }),
          'idempotencyKey': 'idem-cat-valid',
          'retryCount': 0,
          'status': 'pending',
          'createdAt': DateTime.now().toIso8601String(),
        });

        await coordinator.drainQueue();

        expect(queryBuilder.lastInserted, isNotNull);
        expect(queryBuilder.lastInserted!['category_id'], equals(validCategoryUuid));
      });

      test('2. Queued mutation with unambiguous synthetic ID (cat-2) maps to backend UUID before insert', () async {
        final queryBuilder = FakeSupabaseQueryBuilder(FakePostgrestFilterBuilder([]));
        when(() => supabase.from('articles')).thenAnswer((_) => queryBuilder);

        // cat-2 maps to 'madikeri' slug which matches validCategoryUuid
        await db.queueMutation({
          'localOpId': 'op-cat-synth-mapped',
          'entityId': 'art-cat-mapped',
          'operationType': 'CREATE_ARTICLE',
          'payloadJson': jsonEncode({
            'id': 'art-cat-mapped',
            'title': 'Mapped Story',
            'slug': 'mapped-story',
            'contentPlain': 'Content text',
            'categoryId': 'cat-2',
            'priority': 'normal',
          }),
          'idempotencyKey': 'idem-cat-synth-mapped',
          'retryCount': 0,
          'status': 'pending',
          'createdAt': DateTime.now().toIso8601String(),
        });

        await coordinator.drainQueue();

        expect(queryBuilder.lastInserted, isNotNull);
        expect(queryBuilder.lastInserted!['category_id'], equals(validCategoryUuid));
      });

      test('3. Queued mutation with ambiguous synthetic ID (cat-1) fails safely and never sends cat-1 to Supabase', () async {
        final queryBuilder = FakeSupabaseQueryBuilder(FakePostgrestFilterBuilder([]));
        when(() => supabase.from('articles')).thenAnswer((_) => queryBuilder);

        // cat-1 has no unambiguous match in cached categories
        await db.queueMutation({
          'localOpId': 'op-cat-synth-unmapped',
          'entityId': 'art-cat-unmapped',
          'operationType': 'CREATE_ARTICLE',
          'payloadJson': jsonEncode({
            'id': 'art-cat-unmapped',
            'title': 'Unmapped Story',
            'slug': 'unmapped-story',
            'contentPlain': 'Content text',
            'categoryId': 'cat-1',
            'priority': 'normal',
          }),
          'idempotencyKey': 'idem-cat-synth-unmapped',
          'retryCount': 0,
          'status': 'pending',
          'createdAt': DateTime.now().toIso8601String(),
        });

        await coordinator.drainQueue();

        // Supabase insert was NEVER executed
        expect(queryBuilder.lastInserted, isNull);

        // Mutation was marked as failed with a clear error
        final pending = await db.getPendingMutations();
        expect(pending.length, equals(1));
        expect(pending.first['status'], equals('failed'));
        expect(pending.first['lastError'], contains('Invalid category ID: "cat-1"'));
      });

      test('4. Submitting an article sends correct category UUID to Supabase', () async {
        final queryBuilder = FakeSupabaseQueryBuilder(FakePostgrestFilterBuilder([]));
        when(() => supabase.from('articles')).thenAnswer((_) => queryBuilder);

        await db.queueMutation({
          'localOpId': 'op-cat-submit',
          'entityId': 'art-cat-submit',
          'operationType': 'SUBMIT_ARTICLE',
          'payloadJson': jsonEncode({
            'id': 'art-cat-submit',
            'title': 'Submitting Kodagu Story',
            'slug': 'submitting-kodagu-story',
            'contentPlain': 'Story details',
            'categoryId': validCategoryUuid2,
            'priority': 'normal',
          }),
          'idempotencyKey': 'idem-cat-submit',
          'retryCount': 0,
          'status': 'pending',
          'createdAt': DateTime.now().toIso8601String(),
        });

        await coordinator.drainQueue();

        expect(queryBuilder.lastInserted, isNotNull);
        expect(queryBuilder.lastInserted!['category_id'], equals(validCategoryUuid2));
        expect(queryBuilder.lastInserted!['status'], equals('submitted'));
      });
    });
  });
}
