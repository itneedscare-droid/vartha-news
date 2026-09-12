import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:vartha_reporter_app/core/database/app_database.dart';
import 'package:vartha_reporter_app/core/network/network_info.dart';
import 'package:vartha_reporter_app/features/ai/services/ai_newsroom_service.dart';

class MockNetworkInfo extends Mock implements NetworkInfo {}
class MockSupabaseClient extends Mock implements SupabaseClient {}

void main() {
  late MockNetworkInfo mockNetworkInfo;
  late MockSupabaseClient mockSupabase;
  late IAppDatabase mockDatabase;
  late AINewsroomService aiService;

  setUp(() {
    mockNetworkInfo = MockNetworkInfo();
    mockSupabase = MockSupabaseClient();
    mockDatabase = InMemoryAppDatabase();

    aiService = AINewsroomService(
      supabase: mockSupabase,
      networkInfo: mockNetworkInfo,
      database: mockDatabase,
    );
  });

  group('AI Creative Studio - Mobile Reporter App Tests', () {
    test('generateThumbnailCreative returns generated creative bundle when online', () async {
      when(() => mockNetworkInfo.isConnected).thenAnswer((_) async => true);

      final res = await aiService.generateThumbnailCreative(
        prompt: 'ಮಡಿಕೇರಿ ರಾಜಾಸೀಟ್ ಸೂರ್ಯಾಸ್ತ',
        aspectRatio: '16:9',
      );

      expect(res.isSuccess, isTrue);
      expect(res.isOffline, isFalse);
      expect(res.data, isNotNull);
      expect(res.data!['status'], equals('generated'));
      expect(res.data!['is_ai_generated'], isTrue);
      expect(res.data!['aspect_ratio'], equals('16:9'));
      expect(res.data!['preview_url'], isNotEmpty);
    });

    test('generateThumbnailCreative safely handles offline state without losing local draft', () async {
      when(() => mockNetworkInfo.isConnected).thenAnswer((_) async => false);

      final res = await aiService.generateThumbnailCreative(
        prompt: 'ಕೊಡಗು ಬೆಟ್ಟದ ದೃಶ್ಯ',
        aspectRatio: '16:9',
      );

      expect(res.isSuccess, isFalse);
      expect(res.isOffline, isTrue);
      expect(res.errorMessage, contains('ಆಫ್‌ಲೈನ್'));
    });

    test('generateThumbnailCreative provides fallback prompt when empty prompt supplied', () async {
      when(() => mockNetworkInfo.isConnected).thenAnswer((_) async => true);

      final res = await aiService.generateThumbnailCreative(
        prompt: '',
        aspectRatio: '1:1',
      );

      expect(res.isSuccess, isTrue);
      expect(res.data!['prompt'], equals('ಕರ್ನಾಟಕ ಸುದ್ದಿ ಚಿತ್ರಣ'));
      expect(res.data!['aspect_ratio'], equals('1:1'));
    });
  });
}
