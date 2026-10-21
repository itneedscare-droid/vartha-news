import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../core/network/network_info.dart';
import '../domain/models/publication_branding.dart';

/// Clean repository that manages authoritative publication branding settings.
///
/// Handles:
/// - Immediate offline restoration from local secure storage cache
/// - Background synchronization against Supabase `site_settings`
/// - Reactive notification via [brandingNotifier] so UI updates dynamically
/// - Connectivity-driven refresh when returning online
class BrandingRepository {
  static const String cacheKey = 'cached_publication_branding';

  final SupabaseClient supabase;
  final FlutterSecureStorage secureStorage;
  final NetworkInfo networkInfo;

  late final ValueNotifier<PublicationBranding> brandingNotifier;
  StreamSubscription? _connectivitySub;
  bool _isFetching = false;

  BrandingRepository({
    required this.supabase,
    required this.secureStorage,
    required this.networkInfo,
    PublicationBranding? initialBranding,
  }) {
    brandingNotifier = ValueNotifier<PublicationBranding>(
      initialBranding ?? PublicationBranding.defaults(),
    );
  }

  /// Current active branding configuration
  PublicationBranding get current => brandingNotifier.value;

  /// Initializes local cache restoration and network event listener
  Future<void> initialize() async {
    await restoreFromCache();

    // Listen to network transitions; refresh when re-entering online state
    _connectivitySub = networkInfo.onStatusChanged.listen((status) {
      if (status != NetworkStatus.offline) {
        fetchLatest();
      }
    });
  }

  /// Restores cached branding from local secure storage
  Future<PublicationBranding> restoreFromCache() async {
    try {
      final cachedStr = await secureStorage.read(key: cacheKey);
      if (cachedStr != null && cachedStr.isNotEmpty) {
        final Map<String, dynamic> json = jsonDecode(cachedStr);
        final cached = PublicationBranding.fromJson(json);
        brandingNotifier.value = cached;
        return cached;
      }
    } catch (_) {
      // Graceful fallback to default/current branding on cache read or parse error
    }
    return brandingNotifier.value;
  }

  /// Fetches latest public site_settings from Supabase and updates cache
  Future<PublicationBranding> fetchLatest() async {
    if (_isFetching) return brandingNotifier.value;
    _isFetching = true;

    try {
      final isOnline = await networkInfo.isConnected;
      if (!isOnline) {
        return brandingNotifier.value;
      }

      final response = await supabase
          .from('site_settings')
          .select('key, value')
          .eq('is_public', true);

      final rows = List<Map<String, dynamic>>.from(response);
      if (rows.isNotEmpty) {
        final updated = PublicationBranding.fromSiteSettings(rows);
        brandingNotifier.value = updated;

        // Persist to offline cache
        try {
          await secureStorage.write(
            key: cacheKey,
            value: jsonEncode(updated.toJson()),
          );
        } catch (_) {}

        return updated;
      }
    } catch (_) {
      // Offline fallback: retain whatever is currently in memory/cache
    } finally {
      _isFetching = false;
    }

    return brandingNotifier.value;
  }

  void dispose() {
    _connectivitySub?.cancel();
    brandingNotifier.dispose();
  }
}
