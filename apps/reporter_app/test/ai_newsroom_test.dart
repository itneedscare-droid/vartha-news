import 'dart:io';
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

  group('AINewsroomService Tests', () {
    test('generateHeadlineSuggestions returns multiple Kannada options when online', () async {
      when(() => mockNetworkInfo.isConnected).thenAnswer((_) async => true);

      final res = await aiService.generateHeadlineSuggestions(
        title: 'ಮಡಿಕೇರಿಯಲ್ಲಿ ಕಾಫಿ ಬೆಳೆಗಾರರ ಸಮಾವೇಶ',
        content: 'ಕೊಡಗು ಜಿಲ್ಲೆಯ ಮಡಿಕೇರಿಯಲ್ಲಿ ಕಾಫಿ ಬೆಳೆಗಾರರ ಮಹತ್ವದ ಸಭೆ ನಡೆಯಿತು.',
      );

      expect(res.isSuccess, isTrue);
      expect(res.isOffline, isFalse);
      expect(res.data, isNotNull);
      expect(res.data!.length, greaterThanOrEqualTo(3));
      expect(res.data![0], contains('ಮಡಿಕೇರಿಯಲ್ಲಿ ಕಾಫಿ ಬೆಳೆಗಾರರ ಸಮಾವೇಶ'));
    });

    test('generateHeadlineSuggestions returns offline status when disconnected', () async {
      when(() => mockNetworkInfo.isConnected).thenAnswer((_) async => false);

      final res = await aiService.generateHeadlineSuggestions(
        title: 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್',
        content: 'ವಿವರಗಳು ಲಭ್ಯವಿಲ್ಲ',
      );

      expect(res.isSuccess, isFalse);
      expect(res.isOffline, isTrue);
      expect(res.errorMessage, contains('ಆಫ್‌ಲೈನ್'));
    });

    test('generateSummary generates Kannada dek when online', () async {
      when(() => mockNetworkInfo.isConnected).thenAnswer((_) async => true);

      final res = await aiService.generateSummary(
        title: 'ಕೊಡಗಿನಲ್ಲಿ ರಸ್ತೆ ದುರಸ್ತಿ ಕಾಮಗಾರಿ',
        content: 'ಮಳೆಗಾಲದ ನಂತರ ರಸ್ತೆ ಅಭಿವೃದ್ಧಿ ಕಾಮಗಾರಿಗಳು ವೇಗ ಪಡೆದುಕೊಂಡಿವೆ.',
      );

      expect(res.isSuccess, isTrue);
      expect(res.data, contains('ಮುಖ್ಯಾಂಶ:'));
    });

    test('generateSummary respects offline state without throwing', () async {
      when(() => mockNetworkInfo.isConnected).thenAnswer((_) async => false);

      final res = await aiService.generateSummary(
        title: 'ಟೆಸ್ಟ್ ಸುದ್ದಿ',
        content: 'ಟೆಸ್ಟ್ ವಿವರ',
      );

      expect(res.isSuccess, isFalse);
      expect(res.isOffline, isTrue);
    });

    test('transcribeAudio returns offline result and protects user audio file', () async {
      when(() => mockNetworkInfo.isConnected).thenAnswer((_) async => false);
      final tempFile = File('${Directory.systemTemp.path}/test_voice.m4a');
      await tempFile.writeAsString('mock audio content');

      final res = await aiService.transcribeAudio(audioFile: tempFile);

      expect(res.isSuccess, isFalse);
      expect(res.isOffline, isTrue);
      expect(tempFile.existsSync(), isTrue); // Never deletes original audio

      if (tempFile.existsSync()) {
        await tempFile.delete();
      }
    });

    test('extractDocumentDraft extracts title and content when online', () async {
      when(() => mockNetworkInfo.isConnected).thenAnswer((_) async => true);
      final tempDoc = File('${Directory.systemTemp.path}/official_press_release.pdf');
      await tempDoc.writeAsString('Official Government Notification');

      final res = await aiService.extractDocumentDraft(documentFile: tempDoc);

      expect(res.isSuccess, isTrue);
      expect(res.data!['title'], contains('official_press_release.pdf'));
      expect(res.data!['content'], contains('ಕೊಡಗು ಜಿಲ್ಲೆ'));

      if (tempDoc.existsSync()) {
        await tempDoc.delete();
      }
    });
  });
}
