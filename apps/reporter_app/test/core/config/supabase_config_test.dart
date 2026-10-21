import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vartha_reporter_app/core/config/configuration_error_app.dart';
import 'package:vartha_reporter_app/core/config/supabase_config.dart';
import 'package:vartha_reporter_app/core/constants/app_constants.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  // Helper to generate a dummy mock JWT with specific payload
  String createTestJwt(Map<String, dynamic> payload) {
    final header = base64Url.encode(utf8.encode(jsonEncode({'alg': 'HS256', 'typ': 'JWT'}))).replaceAll('=', '');
    final body = base64Url.encode(utf8.encode(jsonEncode(payload))).replaceAll('=', '');
    const sig = 'mock_signature_hash_value_1234567890';
    return '$header.$body.$sig';
  }

  final validProdKey = createTestJwt({
    'iss': 'supabase',
    'ref': 'vartha-production',
    'role': 'anon',
    'exp': 2082758400,
  });

  final demoKeyWithPayload = createTestJwt({
    'iss': 'supabase-demo',
    'role': 'anon',
    'exp': 1983812996,
  });

  final serviceRoleKey = createTestJwt({
    'iss': 'supabase',
    'ref': 'vartha-production',
    'role': 'service_role',
    'exp': 2082758400,
  });

  group('SupabaseConfig Validation Logic', () {
    test('valid production configuration passes in both release and debug modes', () {
      final config = SupabaseConfig(
        url: 'https://xyzprod.supabase.co',
        anonKey: validProdKey,
      );

      final releaseResult = config.validate(isReleaseMode: true);
      expect(releaseResult.isValid, isTrue);
      expect(releaseResult.errorMessage, isNull);
      expect(releaseResult.config, equals(config));

      final debugResult = config.validate(isReleaseMode: false);
      expect(debugResult.isValid, isTrue);
      expect(debugResult.errorMessage, isNull);
    });

    test('rejects empty or whitespace URL in release mode', () {
      final emptyUrlConfig = SupabaseConfig(url: '', anonKey: validProdKey);
      final res1 = emptyUrlConfig.validate(isReleaseMode: true);
      expect(res1.isValid, isFalse);
      expect(res1.errorMessage, contains('SUPABASE_URL and SUPABASE_ANON_KEY must be provided'));

      final wsUrlConfig = SupabaseConfig(url: '   ', anonKey: validProdKey);
      final res2 = wsUrlConfig.validate(isReleaseMode: true);
      expect(res2.isValid, isFalse);
      expect(res2.errorMessage, contains('SUPABASE_URL and SUPABASE_ANON_KEY must be provided'));
    });

    test('rejects empty or whitespace anonKey in release mode', () {
      const emptyKeyConfig = SupabaseConfig(url: 'https://xyzprod.supabase.co', anonKey: '');
      final res1 = emptyKeyConfig.validate(isReleaseMode: true);
      expect(res1.isValid, isFalse);
      expect(res1.errorMessage, contains('SUPABASE_URL and SUPABASE_ANON_KEY must be provided'));

      const wsKeyConfig = SupabaseConfig(url: 'https://xyzprod.supabase.co', anonKey: '   ');
      final res2 = wsKeyConfig.validate(isReleaseMode: true);
      expect(res2.isValid, isFalse);
      expect(res2.errorMessage, contains('SUPABASE_URL and SUPABASE_ANON_KEY must be provided'));
    });

    test('rejects non-HTTPS (HTTP) URLs in release mode but permits in debug mode', () {
      final httpConfig = SupabaseConfig(
        url: 'http://xyzprod.supabase.co',
        anonKey: validProdKey,
      );

      final releaseRes = httpConfig.validate(isReleaseMode: true);
      expect(releaseRes.isValid, isFalse);
      expect(releaseRes.errorMessage, contains('secure HTTPS Supabase URL'));

      final debugRes = httpConfig.validate(isReleaseMode: false);
      expect(debugRes.isValid, isTrue);
    });

    test('rejects local emulator and loopback addresses in release mode', () {
      final devEndpoints = [
        'https://10.0.2.2:64321',
        'https://10.0.3.2:64321',
        'https://localhost:64321',
        'https://127.0.0.1:64321',
        'https://0.0.0.0:64321',
        'https://newsroom.vartha.local',
        'https://api.vartha.localhost',
        'https://192.168.1.10:64321',
        'https://172.20.0.1:64321',
        'https://10.1.2.3:64321',
      ];

      for (final endpoint in devEndpoints) {
        final config = SupabaseConfig(
          url: endpoint,
          anonKey: validProdKey,
        );
        final res = config.validate(isReleaseMode: true);
        expect(
          res.isValid,
          isFalse,
          reason: 'Expected $endpoint to be rejected in release mode',
        );
        expect(res.errorMessage, contains('Development and local emulator endpoints are not permitted'));
      }
    });

    test('rejects default local demo URL and demo anonKey in release mode', () {
      final demoUrlConfig = SupabaseConfig(
        url: AppConstants.defaultSupabaseUrl,
        anonKey: validProdKey,
      );
      final res1 = demoUrlConfig.validate(isReleaseMode: true);
      expect(res1.isValid, isFalse);
      expect(res1.errorMessage, contains('Default demo configuration is not permitted'));

      const demoKeyConfig = SupabaseConfig(
        url: 'https://xyzprod.supabase.co',
        anonKey: AppConstants.defaultSupabaseAnonKey,
      );
      final res2 = demoKeyConfig.validate(isReleaseMode: true);
      expect(res2.isValid, isFalse);
      expect(res2.errorMessage, contains('Default demo configuration is not permitted'));

      final demoIssuerConfig = SupabaseConfig(
        url: 'https://xyzprod.supabase.co',
        anonKey: demoKeyWithPayload,
      );
      final res3 = demoIssuerConfig.validate(isReleaseMode: true);
      expect(res3.isValid, isFalse);
      expect(res3.errorMessage, contains('Default demo configuration is not permitted'));
    });

    test('permits default local demo configuration in debug mode for local development', () {
      const localDevConfig = SupabaseConfig(
        url: AppConstants.defaultSupabaseUrl,
        anonKey: AppConstants.defaultSupabaseAnonKey,
      );
      final res = localDevConfig.validate(isReleaseMode: false);
      expect(res.isValid, isTrue);
      expect(res.errorMessage, isNull);
    });

    test('strictly rejects service role keys in both release and debug modes', () {
      // In release mode
      final releaseConfig = SupabaseConfig(
        url: 'https://xyzprod.supabase.co',
        anonKey: serviceRoleKey,
      );
      final releaseRes = releaseConfig.validate(isReleaseMode: true);
      expect(releaseRes.isValid, isFalse);
      expect(releaseRes.errorMessage, contains('Service role keys cannot be used'));

      // In debug mode
      final debugConfig = SupabaseConfig(
        url: AppConstants.defaultSupabaseUrl,
        anonKey: serviceRoleKey,
      );
      final debugRes = debugConfig.validate(isReleaseMode: false);
      expect(debugRes.isValid, isFalse);
      expect(debugRes.errorMessage, contains('Service role keys cannot be used'));

      // String containing 'service_role'
      const rawServiceKeyConfig = SupabaseConfig(
        url: 'https://xyzprod.supabase.co',
        anonKey: 'eyJhbGciOi...service_role...key',
      );
      final rawRes = rawServiceKeyConfig.validate(isReleaseMode: false);
      expect(rawRes.isValid, isFalse);
      expect(rawRes.errorMessage, contains('Service role keys cannot be used'));
    });

    test('validateOrThrow throws SupabaseConfigException on invalid config and passes on valid', () {
      final invalidConfig = SupabaseConfig(
        url: 'http://insecure.supabase.co',
        anonKey: validProdKey,
      );
      expect(
        () => invalidConfig.validateOrThrow(isReleaseMode: true),
        throwsA(isA<SupabaseConfigException>()),
      );

      final validConfig = SupabaseConfig(
        url: 'https://xyzprod.supabase.co',
        anonKey: validProdKey,
      );
      expect(
        () => validConfig.validateOrThrow(isReleaseMode: true),
        returnsNormally,
      );
    });

    test('fromEnvironment handles release vs debug defaults properly', () {
      final debugConfig = SupabaseConfig.fromEnvironment(isReleaseMode: false);
      expect(debugConfig.url, equals(AppConstants.defaultSupabaseUrl));
      expect(debugConfig.anonKey, equals(AppConstants.defaultSupabaseAnonKey));

      final releaseConfig = SupabaseConfig.fromEnvironment(isReleaseMode: true);
      // In release mode without explicit env vars, must not fall back to local demo
      expect(releaseConfig.url, isEmpty);
      expect(releaseConfig.anonKey, isEmpty);
      final validation = releaseConfig.validate(isReleaseMode: true);
      expect(validation.isValid, isFalse);
      expect(validation.errorMessage, contains('SUPABASE_URL and SUPABASE_ANON_KEY must be provided'));
    });
  });

  group('ConfigurationErrorApp Widget Tests', () {
    testWidgets('renders non-sensitive configuration error screen with Kannada and English titles', (tester) async {
      const testError = 'Release builds require a secure HTTPS Supabase URL.';

      await tester.pumpWidget(
        const ConfigurationErrorApp(errorMessage: testError),
      );

      // Verify Kannada & English headings
      expect(find.text('ಕಾನ್ಫಿಗರೇಶನ್ ದೋಷ'), findsOneWidget);
      expect(find.text('Configuration Error'), findsOneWidget);

      // Verify non-sensitive error message is rendered
      expect(find.text(testError), findsOneWidget);

      // Verify guidance message
      expect(
        find.textContaining('Release builds require an authoritative HTTPS endpoint'),
        findsOneWidget,
      );

      // Verify error icon is present
      expect(find.byIcon(Icons.error_outline_rounded), findsOneWidget);
    });
  });
}
