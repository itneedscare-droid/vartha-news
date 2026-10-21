import 'dart:async';
import 'dart:convert';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:vartha_reporter_app/core/database/app_database.dart';
import 'package:vartha_reporter_app/core/network/network_info.dart';
import 'package:vartha_reporter_app/features/categories/data/category_repository.dart';
import 'package:vartha_reporter_app/features/categories/domain/synthetic_category_mapping.dart';

class MockSupabaseClient extends Mock implements SupabaseClient {}
class MockNetworkInfo extends Mock implements NetworkInfo {}
class MockFlutterSecureStorage extends Mock implements FlutterSecureStorage {}

class FakePostgrestBuilder extends Fake implements PostgrestTransformBuilder<List<Map<String, dynamic>>> {
  final List<Map<String, dynamic>> _data;
  FakePostgrestBuilder(this._data);

  @override
  Future<R> then<R>(FutureOr<R> Function(List<Map<String, dynamic>> value) onValue, {Function? onError}) {
    return Future.value(_data).then(onValue, onError: onError);
  }
}

class FakePostgrestFilterBuilder extends Fake implements PostgrestFilterBuilder<List<Map<String, dynamic>>> {
  final List<Map<String, dynamic>> _data;
  FakePostgrestFilterBuilder(this._data);

  @override
  PostgrestFilterBuilder<List<Map<String, dynamic>>> eq(String column, Object value) => this;

  @override
  PostgrestTransformBuilder<List<Map<String, dynamic>>> order(String column, {bool ascending = true, bool nullsFirst = false, String? referencedTable}) {
    return FakePostgrestBuilder(_data);
  }

  @override
  Future<R> then<R>(FutureOr<R> Function(List<Map<String, dynamic>> value) onValue, {Function? onError}) {
    return Future.value(_data).then(onValue, onError: onError);
  }
}

// ignore: must_be_immutable
class FakeSupabaseQueryBuilder extends Fake implements SupabaseQueryBuilder {
  final List<Map<String, dynamic>> _data;
  FakeSupabaseQueryBuilder(this._data);

  @override
  PostgrestFilterBuilder<List<Map<String, dynamic>>> select([String columns = '*']) {
    return FakePostgrestFilterBuilder(_data);
  }
}

void main() {
  const catUuidMadikeri = 'c06ea39a-45ca-456d-945d-4e2d4a06f54f';
  const catUuidKodagu = '129d911e-a7d4-4543-a9c2-b7b5874af369';
  const catUuidVirajpet = '2f191792-7d56-4a8b-8e98-c1736de4a5b1';
  const catUuidPolitics = 'fc76343e-f080-42e3-acdf-54dbfb8bdcbf';

  final sampleBackendCategories = [
    {
      'id': catUuidKodagu,
      'name_kn': 'ಕೊಡಗು',
      'name_en': 'Kodagu',
      'slug': 'kodagu',
      'sort_order': 1,
    },
    {
      'id': catUuidMadikeri,
      'name_kn': 'ಮಡಿಕೇರಿ',
      'name_en': 'Madikeri',
      'slug': 'madikeri',
      'sort_order': 2,
    },
    {
      'id': catUuidVirajpet,
      'name_kn': 'ವಿರಾಜಪೇಟೆ',
      'name_en': 'Virajpet',
      'slug': 'virajpet',
      'sort_order': 3,
    },
    {
      'id': catUuidPolitics,
      'name_kn': 'ರಾಜಕೀಯ',
      'name_en': 'Politics',
      'slug': 'politics',
      'sort_order': 10,
    },
  ];

  group('SyntheticCategoryMapping Tests', () {
    test('isValidUuid accepts standard v4 UUIDs and rejects synthetic IDs', () {
      expect(SyntheticCategoryMapping.isValidUuid(catUuidKodagu), isTrue);
      expect(SyntheticCategoryMapping.isValidUuid(catUuidMadikeri), isTrue);
      expect(SyntheticCategoryMapping.isValidUuid('00000000-0000-0000-0000-000000000000'), isTrue);

      expect(SyntheticCategoryMapping.isValidUuid('cat-1'), isFalse);
      expect(SyntheticCategoryMapping.isValidUuid('cat-2'), isFalse);
      expect(SyntheticCategoryMapping.isValidUuid(''), isFalse);
      expect(SyntheticCategoryMapping.isValidUuid(null), isFalse);
      expect(SyntheticCategoryMapping.isValidUuid('district-news'), isFalse);
    });

    test('resolveToUuid returns existing UUID directly without modification', () {
      final resolved = SyntheticCategoryMapping.resolveToUuid(
        catUuidKodagu,
        sampleBackendCategories.map((c) => {
          'id': c['id'],
          'nameKn': c['name_kn'],
          'slug': c['slug'],
        }).toList(),
      );
      expect(resolved, equals(catUuidKodagu));
    });

    test('resolveToUuid maps known synthetic IDs unambiguously by slug or name', () {
      final backendList = sampleBackendCategories.map((c) => {
        'id': c['id'],
        'nameKn': c['name_kn'],
        'slug': c['slug'],
      }).toList();

      // cat-2 has slug 'madikeri' -> matches catUuidMadikeri
      final resolvedMadikeri = SyntheticCategoryMapping.resolveToUuid('cat-2', backendList);
      expect(resolvedMadikeri, equals(catUuidMadikeri));

      // cat-3 has slug 'virajpet' -> matches catUuidVirajpet
      final resolvedVirajpet = SyntheticCategoryMapping.resolveToUuid('cat-3', backendList);
      expect(resolvedVirajpet, equals(catUuidVirajpet));

      // cat-8 has slug 'politics' -> matches catUuidPolitics
      final resolvedPolitics = SyntheticCategoryMapping.resolveToUuid('cat-8', backendList);
      expect(resolvedPolitics, equals(catUuidPolitics));
    });

    test('resolveToUuid returns null for ambiguous or unmapped synthetic IDs without guessing', () {
      final backendList = sampleBackendCategories.map((c) => {
        'id': c['id'],
        'nameKn': c['name_kn'],
        'slug': c['slug'],
      }).toList();

      // cat-1 (district-news) is not in sampleBackendCategories
      final resolvedCat1 = SyntheticCategoryMapping.resolveToUuid('cat-1', backendList);
      expect(resolvedCat1, isNull);

      // cat-5 (coffee-agriculture) is not in sampleBackendCategories
      final resolvedCat5 = SyntheticCategoryMapping.resolveToUuid('cat-5', backendList);
      expect(resolvedCat5, isNull);

      // cat-99 is unknown
      final resolvedUnknown = SyntheticCategoryMapping.resolveToUuid('cat-99', backendList);
      expect(resolvedUnknown, isNull);
    });
  });

  group('CategoryRepository Tests', () {
    late MockSupabaseClient mockSupabase;
    late MockNetworkInfo mockNetworkInfo;
    late MockFlutterSecureStorage mockSecureStorage;
    late InMemoryAppDatabase database;
    late Map<String, String> secureStorageMap;
    late StreamController<NetworkStatus> networkStatusController;

    setUp(() {
      mockSupabase = MockSupabaseClient();
      mockNetworkInfo = MockNetworkInfo();
      mockSecureStorage = MockFlutterSecureStorage();
      database = InMemoryAppDatabase();
      secureStorageMap = {};
      networkStatusController = StreamController<NetworkStatus>.broadcast();

      when(() => mockNetworkInfo.isConnected).thenAnswer((_) async => true);
      when(() => mockNetworkInfo.onStatusChanged).thenAnswer((_) => networkStatusController.stream);

      when(() => mockSecureStorage.read(key: any(named: 'key'))).thenAnswer((inv) async {
        final key = inv.namedArguments[#key] as String;
        return secureStorageMap[key];
      });

      when(() => mockSecureStorage.write(key: any(named: 'key'), value: any(named: 'value')))
          .thenAnswer((inv) async {
        final key = inv.namedArguments[#key] as String;
        final value = inv.namedArguments[#value] as String;
        secureStorageMap[key] = value;
      });

      when(() => mockSupabase.from('categories'))
          .thenAnswer((_) => FakeSupabaseQueryBuilder(sampleBackendCategories));
    });

    tearDown(() {
      networkStatusController.close();
    });

    test('loads categories from backend and retains actual UUIDs', () async {
      final repo = CategoryRepository(
        supabase: mockSupabase,
        database: database,
        networkInfo: mockNetworkInfo,
        secureStorage: mockSecureStorage,
      );

      final categories = await repo.fetchRemoteCategories();

      expect(categories.length, equals(4));
      expect(categories.first['id'], equals(catUuidKodagu));
      expect(categories.first['nameKn'], equals('ಕೊಡಗು'));
      expect(categories[1]['id'], equals(catUuidMadikeri));

      // Verify cached in database with UUIDs
      final dbCats = await database.getCategories();
      expect(dbCats.length, equals(4));
      expect(dbCats.every((c) => SyntheticCategoryMapping.isValidUuid(c['id'] as String?)), isTrue);

      // Verify cached in secure storage
      expect(secureStorageMap[CategoryRepository.cacheKey], isNotNull);
      final decodedStorage = jsonDecode(secureStorageMap[CategoryRepository.cacheKey]!) as List;
      expect(decodedStorage.length, equals(4));
    });

    test('cached categories with actual UUIDs remain available offline', () async {
      // Pre-populate secure storage
      final preCached = [
        {
          'id': catUuidMadikeri,
          'nameKn': 'ಮಡಿಕೇರಿ',
          'nameEn': 'Madikeri',
          'slug': 'madikeri',
          'sortOrder': 2,
        }
      ];
      secureStorageMap[CategoryRepository.cacheKey] = jsonEncode(preCached);

      // Offline mode
      when(() => mockNetworkInfo.isConnected).thenAnswer((_) async => false);

      final repo = CategoryRepository(
        supabase: mockSupabase,
        database: database,
        networkInfo: mockNetworkInfo,
        secureStorage: mockSecureStorage,
      );

      final initialized = await repo.initialize();

      expect(initialized.length, equals(1));
      expect(initialized.first['id'], equals(catUuidMadikeri));
      expect(initialized.first['nameKn'], equals('ಮಡಿಕೇರಿ'));

      // Available via getCategories() while offline
      final offlineCats = await repo.getCategories();
      expect(offlineCats.length, equals(1));
      expect(offlineCats.first['id'], equals(catUuidMadikeri));
    });

    test('temporary category-fetch failure does not erase valid cached categories', () async {
      // First, fetch successfully and populate cache
      final repo = CategoryRepository(
        supabase: mockSupabase,
        database: database,
        networkInfo: mockNetworkInfo,
        secureStorage: mockSecureStorage,
      );
      await repo.fetchRemoteCategories();
      expect(repo.current.length, equals(4));

      // Now simulate backend throwing a network / 500 error
      when(() => mockSupabase.from('categories')).thenThrow(Exception('500 Internal Server Error'));

      final resultAfterError = await repo.fetchRemoteCategories();

      // Must strictly preserve existing 4 categories
      expect(resultAfterError.length, equals(4));
      expect(repo.current.length, equals(4));
      expect(repo.current.first['id'], equals(catUuidKodagu));
    });

    test('empty backend response does not overwrite valid cached categories', () async {
      final repo = CategoryRepository(
        supabase: mockSupabase,
        database: database,
        networkInfo: mockNetworkInfo,
        secureStorage: mockSecureStorage,
      );
      await repo.fetchRemoteCategories();
      expect(repo.current.length, equals(4));

      // Backend returns empty list
      when(() => mockSupabase.from('categories'))
          .thenAnswer((_) => FakeSupabaseQueryBuilder([]));

      final resultAfterEmpty = await repo.fetchRemoteCategories();

      // Must strictly preserve existing 4 categories
      expect(resultAfterEmpty.length, equals(4));
      expect(repo.current.length, equals(4));
    });
  });
}
