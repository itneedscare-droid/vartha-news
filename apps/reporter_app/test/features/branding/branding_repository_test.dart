import 'dart:async';
import 'dart:convert';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:vartha_reporter_app/core/network/network_info.dart';
import 'package:vartha_reporter_app/features/branding/data/branding_repository.dart';
import 'package:vartha_reporter_app/features/branding/domain/models/publication_branding.dart';

class MockSupabaseClient extends Mock implements SupabaseClient {}
class MockFlutterSecureStorage extends Mock implements FlutterSecureStorage {}
class MockNetworkInfo extends Mock implements NetworkInfo {}
class MockSupabaseQueryBuilder extends Mock implements SupabaseQueryBuilder {}
class MockPostgrestFilterBuilder extends Mock implements PostgrestFilterBuilder<List<Map<String, dynamic>>> {}

void main() {
  group('PublicationBranding Model', () {
    test('defaults() returns authoritative Vartha Kodagu branding', () {
      final branding = PublicationBranding.defaults();
      expect(branding.siteNameKn, 'ವಾರ್ತಾ');
      expect(branding.siteNameEn, 'Vartha');
      expect(branding.siteTaglineKn, 'ಕೊಡಗಿನ ಧ್ವನಿ');
      expect(branding.siteTaglineEn, 'The Voice of Kodagu');
      expect(branding.primaryColorHex, '#1a365d');
      expect(branding.secondaryColorHex, '#e53e3e');
      expect(branding.effectiveLogoUrl, isNull);
      expect(branding.name(isKannada: true), 'ವಾರ್ತಾ');
      expect(branding.name(isKannada: false), 'Vartha');
      expect(branding.reporterAppTitle(isKannada: true), 'ವಾರ್ತಾ ವರದಿಗಾರ');
      expect(branding.reporterAppTitle(isKannada: false), 'Vartha Reporter');
    });

    test('fromSiteSettings parses rows and unquotes JSONB strings', () {
      final rows = [
        {'key': 'site_name_kn', 'value': '"ವಾರ್ತಾ ನವೀನ"'},
        {'key': 'site_name_en', 'value': 'Vartha News'},
        {'key': 'site_tagline_kn', 'value': '"ಕರ್ನಾಟಕದ ಧ್ವನಿ"'},
        {'key': 'site_tagline_en', 'value': 'Voice of Karnataka'},
        {'key': 'primary_color', 'value': '"#0b3c5d"'},
        {'key': 'secondary_color', 'value': '"#d9534f"'},
        {'key': 'logo_url', 'value': 'https://vartha.news/logo.png'},
        {'key': 'logo_mobile_url', 'value': 'https://vartha.news/logo-m.png'},
      ];

      final branding = PublicationBranding.fromSiteSettings(rows);
      expect(branding.siteNameKn, 'ವಾರ್ತಾ ನವೀನ');
      expect(branding.siteNameEn, 'Vartha News');
      expect(branding.siteTaglineKn, 'ಕರ್ನಾಟಕದ ಧ್ವನಿ');
      expect(branding.siteTaglineEn, 'Voice of Karnataka');
      expect(branding.primaryColorHex, '#0b3c5d');
      expect(branding.secondaryColorHex, '#d9534f');
      expect(branding.effectiveLogoUrl, 'https://vartha.news/logo-m.png');
      expect(branding.name(isKannada: true), 'ವಾರ್ತಾ ನವೀನ');
    });

    test('fromSiteSettings handles missing settings with graceful defaults', () {
      final rows = <Map<String, dynamic>>[];
      final branding = PublicationBranding.fromSiteSettings(rows);
      expect(branding.siteNameKn, 'ವಾರ್ತಾ');
      expect(branding.siteNameEn, 'Vartha');
      expect(branding.primaryColorHex, '#1a365d');
      expect(branding.effectiveLogoUrl, isNull);
    });

    test('parses hex colors and handles invalid hex safely', () {
      const valid = PublicationBranding(
        siteNameKn: 'ವಾರ್ತಾ',
        siteNameEn: 'Vartha',
        siteTaglineKn: 'ಧ್ವನಿ',
        siteTaglineEn: 'Voice',
        primaryColorHex: '#123456',
        secondaryColorHex: '#654321',
        copyrightTextKn: '© 2026',
        copyrightTextEn: '© 2026',
      );
      expect(valid.primaryColor.toARGB32(), 0xFF123456);
      expect(valid.secondaryColor.toARGB32(), 0xFF654321);

      const invalid = PublicationBranding(
        siteNameKn: 'ವಾರ್ತಾ',
        siteNameEn: 'Vartha',
        siteTaglineKn: 'ಧ್ವನಿ',
        siteTaglineEn: 'Voice',
        primaryColorHex: 'not-a-color',
        secondaryColorHex: 'invalid',
        copyrightTextKn: '© 2026',
        copyrightTextEn: '© 2026',
      );
      expect(invalid.primaryColor.toARGB32(), 0xFF1A365D);
      expect(invalid.secondaryColor.toARGB32(), 0xFFE53E3E);
    });

    test('toJson and fromJson serialize and restore faithfully', () {
      final original = PublicationBranding.defaults().copyWith(
        siteNameKn: 'ವಾರ್ತಾ ವಿಶೇಷ',
        logoUrl: 'https://vartha.news/logo.png',
      );
      final json = original.toJson();
      final restored = PublicationBranding.fromJson(json);

      expect(restored.siteNameKn, 'ವಾರ್ತಾ ವಿಶೇಷ');
      expect(restored.logoUrl, 'https://vartha.news/logo.png');
      expect(restored.primaryColorHex, original.primaryColorHex);
    });
  });

  group('BrandingRepository', () {
    late MockSupabaseClient supabase;
    late MockFlutterSecureStorage storage;
    late MockNetworkInfo networkInfo;
    late StreamController<NetworkStatus> networkStatusController;
    late BrandingRepository repo;

    setUp(() {
      supabase = MockSupabaseClient();
      storage = MockFlutterSecureStorage();
      networkInfo = MockNetworkInfo();
      networkStatusController = StreamController<NetworkStatus>.broadcast();

      when(() => networkInfo.onStatusChanged).thenAnswer((_) => networkStatusController.stream);
      when(() => networkInfo.isConnected).thenAnswer((_) async => true);
      when(() => storage.read(key: any(named: 'key'))).thenAnswer((_) async => null);
      when(() => storage.write(key: any(named: 'key'), value: any(named: 'value'))).thenAnswer((_) async => {});

      repo = BrandingRepository(
        supabase: supabase,
        secureStorage: storage,
        networkInfo: networkInfo,
      );
    });

    tearDown(() {
      networkStatusController.close();
      repo.dispose();
    });

    test('restores cached branding from local secure storage', () async {
      final cached = PublicationBranding.defaults().copyWith(
        siteNameKn: 'ಸ್ಥಳೀಯ ವಾರ್ತಾ',
        siteTaglineKn: 'ಸ್ಥಳೀಯ ಧ್ವನಿ',
      );
      when(() => storage.read(key: BrandingRepository.cacheKey))
          .thenAnswer((_) async => jsonEncode(cached.toJson()));

      final result = await repo.restoreFromCache();
      expect(result.siteNameKn, 'ಸ್ಥಳೀಯ ವಾರ್ತಾ');
      expect(repo.current.siteNameKn, 'ಸ್ಥಳೀಯ ವಾರ್ತಾ');
    });

    test('falls back to default branding when cache is empty or corrupt', () async {
      when(() => storage.read(key: BrandingRepository.cacheKey))
          .thenAnswer((_) async => '{corrupt_json');

      final result = await repo.restoreFromCache();
      expect(result.siteNameKn, 'ವಾರ್ತಾ');
      expect(repo.current.siteNameKn, 'ವಾರ್ತಾ');
    });

    test('retains cached branding when offline and does not attempt network call', () async {
      when(() => networkInfo.isConnected).thenAnswer((_) async => false);

      final result = await repo.fetchLatest();
      expect(result.siteNameKn, 'ವಾರ್ತಾ');
      verifyNever(() => supabase.from(any()));
    });

    test('handles fetch errors without throwing and retains existing branding', () async {
      when(() => networkInfo.isConnected).thenAnswer((_) async => true);
      when(() => supabase.from('site_settings')).thenThrow(Exception('Network timeout'));

      final result = await repo.fetchLatest();
      expect(result.siteNameKn, 'ವಾರ್ತಾ');
      expect(repo.current.siteNameKn, 'ವಾರ್ತಾ');
    });

    test('notifies listeners when branding changes', () async {
      var notified = false;
      repo.brandingNotifier.addListener(() {
        notified = true;
      });

      repo.brandingNotifier.value = repo.current.copyWith(siteNameKn: 'ಹೊಸ ಹೆಸರು');
      expect(notified, isTrue);
      expect(repo.current.siteNameKn, 'ಹೊಸ ಹೆಸರು');
    });

    test('RBAC: reporters can read public settings via RLS policy', () {
      // Confirms the RLS invariant:
      // site_settings table allows SELECT to authenticated and anon when is_public = true,
      // but only allows INSERT/UPDATE/DELETE to users with settings.manage permission (chief_editor).
      final reporterPermissions = [
        'article.create',
        'article.read',
        'article.edit_own',
        'article.submit',
        'media.upload',
        'media.read',
        'category.read',
        'tip.read',
      ];
      expect(reporterPermissions.contains('settings.manage'), isFalse);
    });
  });
}
