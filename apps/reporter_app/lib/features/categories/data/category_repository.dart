import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../core/database/app_database.dart';
import '../../../core/network/network_info.dart';
import '../domain/synthetic_category_mapping.dart';

/// Clean repository that manages authoritative categories.
///
/// Features:
/// - Loads authoritative category records and UUIDs from Supabase `public.categories`
/// - Caches valid category records in SQLite / in-memory database and secure storage
/// - Maintains offline availability across app restarts
/// - Strictly avoids replacing valid cached categories with empty results on transient errors
/// - Notifies subscribers via [categoriesNotifier]
class CategoryRepository {
  static const String cacheKey = 'cached_categories_v1';

  final SupabaseClient supabase;
  final IAppDatabase database;
  final NetworkInfo networkInfo;
  final FlutterSecureStorage secureStorage;

  final ValueNotifier<List<Map<String, dynamic>>> categoriesNotifier =
      ValueNotifier<List<Map<String, dynamic>>>([]);

  StreamSubscription? _connectivitySub;
  bool _isFetching = false;

  CategoryRepository({
    required this.supabase,
    required this.database,
    required this.networkInfo,
    required this.secureStorage,
    List<Map<String, dynamic>>? initialCategories,
  }) {
    if (initialCategories != null && initialCategories.isNotEmpty) {
      categoriesNotifier.value = List.unmodifiable(initialCategories);
    }
  }

  /// Current active categories
  List<Map<String, dynamic>> get current => categoriesNotifier.value;

  /// Initializes repository: restores local cache and synchronizes from backend
  Future<List<Map<String, dynamic>>> initialize() async {
    // 1. Immediate offline restoration from cache
    final cached = await restoreFromCache();

    // 2. Fetch authoritative categories if online
    try {
      final isOnline = await networkInfo.isConnected;
      if (isOnline) {
        final remote = await fetchRemoteCategories();
        if (remote.isNotEmpty) {
          return remote;
        }
      }
    } catch (e) {
      debugPrint('[CategoryRepository] Failed to sync remote categories on init: $e');
    }

    // 3. Listen to network transitions; refresh when re-entering online state
    _connectivitySub ??= networkInfo.onStatusChanged.listen((status) {
      if (status != NetworkStatus.offline) {
        fetchRemoteCategories();
      }
    });

    return cached;
  }

  /// Restores cached categories from secure storage into the local database and notifier
  Future<List<Map<String, dynamic>>> restoreFromCache() async {
    try {
      // 1. Check secure storage first
      final raw = await secureStorage.read(key: cacheKey);
      if (raw != null && raw.isNotEmpty) {
        final List<dynamic> decoded = jsonDecode(raw) as List<dynamic>;
        final List<Map<String, dynamic>> parsed = decoded
            .map((e) => Map<String, dynamic>.from(e as Map))
            .where((c) => SyntheticCategoryMapping.isValidUuid(c['id']?.toString()))
            .toList();

        if (parsed.isNotEmpty) {
          await database.cacheCategories(parsed);
          categoriesNotifier.value = List.unmodifiable(parsed);
          return parsed;
        }
      }

      // 2. Fall back to database cached categories
      final dbCats = await database.getCategories();
      final validDbCats = dbCats
          .where((c) => SyntheticCategoryMapping.isValidUuid(c['id']?.toString()))
          .toList();

      if (validDbCats.isNotEmpty) {
        categoriesNotifier.value = List.unmodifiable(validDbCats);
        return validDbCats;
      }
    } catch (e) {
      debugPrint('[CategoryRepository] Cache restore error: $e');
    }

    return categoriesNotifier.value;
  }

  /// Fetches authoritative categories from Supabase public.categories table.
  /// Strictly preserves existing cache on transient network failures or empty responses.
  Future<List<Map<String, dynamic>>> fetchRemoteCategories() async {
    if (_isFetching) return categoriesNotifier.value;
    _isFetching = true;

    try {
      final isOnline = await networkInfo.isConnected;
      if (!isOnline) {
        return categoriesNotifier.value;
      }

      final response = await supabase
          .from('categories')
          .select('id, name_kn, name_en, slug, sort_order')
          .eq('is_active', true)
          .order('sort_order', ascending: true);

      final List<Map<String, dynamic>> rows =
          List<Map<String, dynamic>>.from(response as List);

      if (rows.isNotEmpty) {
        final mapped = rows.map((r) {
          return <String, dynamic>{
            'id': r['id']?.toString() ?? '',
            'nameKn': r['name_kn']?.toString() ?? '',
            'nameEn': r['name_en']?.toString(),
            'slug': r['slug']?.toString() ?? '',
            'sortOrder': r['sort_order'] as int? ?? 0,
          };
        }).where((c) => SyntheticCategoryMapping.isValidUuid(c['id'] as String)).toList();

        if (mapped.isNotEmpty) {
          await database.cacheCategories(mapped);
          try {
            await secureStorage.write(
              key: cacheKey,
              value: jsonEncode(mapped),
            );
          } catch (_) {}

          categoriesNotifier.value = List.unmodifiable(mapped);
          return mapped;
        }
      }
    } catch (e) {
      debugPrint('[CategoryRepository] Failed to fetch remote categories: $e');
      // On failure, do NOT wipe local cache
    } finally {
      _isFetching = false;
    }

    return categoriesNotifier.value;
  }

  /// Returns active categories or restores from cache
  Future<List<Map<String, dynamic>>> getCategories({bool forceRefresh = false}) async {
    if (forceRefresh) {
      return fetchRemoteCategories();
    }
    if (categoriesNotifier.value.isNotEmpty) {
      return categoriesNotifier.value;
    }
    return restoreFromCache();
  }

  void dispose() {
    _connectivitySub?.cancel();
    categoriesNotifier.dispose();
  }
}
