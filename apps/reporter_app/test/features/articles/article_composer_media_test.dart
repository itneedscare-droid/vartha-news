import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_it/get_it.dart';
import 'package:mocktail/mocktail.dart';
import 'package:vartha_reporter_app/core/database/app_database.dart';
import 'package:vartha_reporter_app/features/ai/services/ai_newsroom_service.dart';
import 'package:vartha_reporter_app/features/articles/presentation/article_composer_screen.dart';
import 'package:vartha_reporter_app/features/media/services/audio_recorder_service.dart';
import 'package:vartha_reporter_app/features/media/services/camera_service.dart';
import 'package:vartha_reporter_app/features/media/services/document_service.dart';
import 'package:vartha_reporter_app/features/media/services/media_pipeline_service.dart';

class MockCameraService extends Mock implements CameraService {}
class MockAudioRecorderService extends Mock implements AudioRecorderService {}
class MockMediaPipelineService extends Mock implements MediaPipelineService {}
class MockDocumentService extends Mock implements DocumentService {}
class MockAINewsroomService extends Mock implements AINewsroomService {}

void main() {
  final sl = GetIt.instance;
  late InMemoryAppDatabase database;
  late MockCameraService cameraService;
  late MockAudioRecorderService audioService;
  late MockMediaPipelineService mediaPipeline;
  late MockDocumentService documentService;
  late MockAINewsroomService aiNewsroomService;

  setUp(() async {
    database = InMemoryAppDatabase();
    cameraService = MockCameraService();
    audioService = MockAudioRecorderService();
    mediaPipeline = MockMediaPipelineService();
    documentService = MockDocumentService();
    aiNewsroomService = MockAINewsroomService();

    // Cache dummy categories with valid UUID
    await database.cacheCategories([
      {'id': 'c06ea39a-45ca-456d-945d-4e2d4a06f54f', 'nameKn': 'ರಾಜ್ಯ ಸುದ್ದಿ', 'slug': 'state', 'sortOrder': 1},
    ]);

    if (sl.isRegistered<AINewsroomService>()) {
      sl.unregister<AINewsroomService>();
    }
    sl.registerSingleton<AINewsroomService>(aiNewsroomService);
  });

  tearDown(() {
    if (sl.isRegistered<AINewsroomService>()) {
      sl.unregister<AINewsroomService>();
    }
  });

  Widget buildTestWidget({
    Map<String, dynamic>? initialArticle,
    VoidCallback? onSubmitted,
  }) {
    return MaterialApp(
      home: ArticleComposerScreen(
        database: database,
        cameraService: cameraService,
        audioService: audioService,
        mediaPipeline: mediaPipeline,
        documentService: documentService,
        currentReporterId: 'reporter-media-test-uuid',
        initialArticle: initialArticle,
        onSubmitted: onSubmitted ?? () {},
        getMediaDirectory: () async => Directory.systemTemp,
      ),
    );
  }

  void configureMobileViewport(WidgetTester tester) {
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 2.625;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
  }

  group('Article Composer Media Attachments & Gallery Import Tests (Batch 6)', () {
    testWidgets('renders all 6 Kannada-first media action buttons', (tester) async {
      configureMobileViewport(tester);

      await tester.pumpWidget(buildTestWidget());
      await tester.pumpAndSettle();

      // Verify the 6 media action buttons exist
      expect(find.text('ಫೋಟೋ ತೆಗೆಯಿರಿ'), findsOneWidget);
      expect(find.text('ಫೋಟೋಗಳನ್ನು ಆರಿಸಿ'), findsOneWidget);
      expect(find.text('ವೀಡಿಯೋ ರೆಕಾರ್ಡ್'), findsOneWidget);
      expect(find.text('ವೀಡಿಯೋ ಆರಿಸಿ'), findsOneWidget);
      expect(find.text('ಧ್ವನಿ ರೆಕಾರ್ಡ್'), findsOneWidget);
      expect(find.text('ಧ್ವನಿ/ದಾಖಲೆ ಆರಿಸಿ'), findsOneWidget);
    });

    testWidgets('picks multiple photos from gallery and displays them in tray with status badge', (tester) async {
      configureMobileViewport(tester);

      final dummyPhoto1 = File('${Directory.systemTemp.path}/test_photo1.jpg');
      final dummyPhoto2 = File('${Directory.systemTemp.path}/test_photo2.jpg');
      dummyPhoto1.writeAsStringSync('dummy photo data 1');
      dummyPhoto2.writeAsStringSync('dummy photo data 2');

      when(() => cameraService.pickMultipleImages())
          .thenAnswer((_) async => [dummyPhoto1, dummyPhoto2]);

      await tester.pumpWidget(buildTestWidget());
      await tester.pumpAndSettle();

      // Tap 'ಫೋಟೋಗಳನ್ನು ಆರಿಸಿ'
      final choosePhotosBtn = find.text('ಫೋಟೋಗಳನ್ನು ಆರಿಸಿ');
      await tester.ensureVisible(choosePhotosBtn);
      await tester.tap(choosePhotosBtn);
      await tester.pumpAndSettle();

      // Verify header count updated
      expect(find.textContaining('ಫೋಟೋಗಳು (2)'), findsOneWidget);
      expect(find.text('ಸ್ಥಳೀಯ'), findsNWidgets(2));

      // Clean up files
      if (dummyPhoto1.existsSync()) dummyPhoto1.deleteSync();
      if (dummyPhoto2.existsSync()) dummyPhoto2.deleteSync();
    });

    testWidgets('picks video from gallery and displays in video tray with size badge', (tester) async {
      configureMobileViewport(tester);

      final dummyVid = File('${Directory.systemTemp.path}/test_video.mp4');
      dummyVid.writeAsStringSync('dummy video data of reasonable size');

      when(() => cameraService.pickVideoFromGallery())
          .thenAnswer((_) async => dummyVid);

      await tester.pumpWidget(buildTestWidget());
      await tester.pumpAndSettle();

      final chooseVideoBtn = find.text('ವೀಡಿಯೋ ಆರಿಸಿ');
      await tester.ensureVisible(chooseVideoBtn);
      await tester.tap(chooseVideoBtn);
      await tester.pumpAndSettle();

      // Verify video card displayed
      expect(find.textContaining('ವೀಡಿಯೋಗಳು (1)'), findsOneWidget);
      expect(find.textContaining('test_video.mp4'), findsOneWidget);
      expect(find.text('ಸ್ಥಳೀಯ'), findsOneWidget);

      if (dummyVid.existsSync()) dummyVid.deleteSync();
    });

    testWidgets('opens audio/file bottom sheet and picks audio recording', (tester) async {
      configureMobileViewport(tester);

      final dummyAudio = File('${Directory.systemTemp.path}/test_voice.m4a');
      dummyAudio.writeAsStringSync('dummy voice recording');

      when(() => audioService.pickAudioFile())
          .thenAnswer((_) async => dummyAudio);

      await tester.pumpWidget(buildTestWidget());
      await tester.pumpAndSettle();

      final chooseAudioBtn = find.text('ಧ್ವನಿ/ದಾಖಲೆ ಆರಿಸಿ');
      await tester.ensureVisible(chooseAudioBtn);
      await tester.tap(chooseAudioBtn);
      await tester.pumpAndSettle();

      // Bottom sheet appears
      expect(find.text('ಧ್ವನಿ ಕಡತ ಆರಿಸಿ (Choose Audio Recording)'), findsOneWidget);
      expect(find.text('ದಾಖಲೆ / ಕಡತ ಆರಿಸಿ (Choose Document)'), findsOneWidget);

      // Select Audio
      await tester.tap(find.text('ಧ್ವನಿ ಕಡತ ಆರಿಸಿ (Choose Audio Recording)'));
      await tester.pumpAndSettle();

      // Audio preview container is displayed
      expect(find.textContaining('test_voice.m4a'), findsOneWidget);
      expect(find.byIcon(Icons.audiotrack), findsOneWidget);
      expect(find.text('ಸ್ಥಳೀಯ'), findsOneWidget);

      if (dummyAudio.existsSync()) dummyAudio.deleteSync();
    });

    testWidgets('opens audio/file bottom sheet and picks document file', (tester) async {
      configureMobileViewport(tester);

      final dummyDoc = File('${Directory.systemTemp.path}/press_statement.pdf');
      dummyDoc.writeAsStringSync('press statement pdf text');

      when(() => documentService.pickDocument())
          .thenAnswer((_) async => dummyDoc);

      await tester.pumpWidget(buildTestWidget());
      await tester.pumpAndSettle();

      final chooseAudioBtn = find.text('ಧ್ವನಿ/ದಾಖಲೆ ಆರಿಸಿ');
      await tester.ensureVisible(chooseAudioBtn);
      await tester.tap(chooseAudioBtn);
      await tester.pumpAndSettle();

      // Select Document
      await tester.tap(find.text('ದಾಖಲೆ / ಕಡತ ಆರಿಸಿ (Choose Document)'));
      await tester.pumpAndSettle();

      // Document preview is displayed
      expect(find.textContaining('ದಾಖಲೆಗಳು (1)'), findsOneWidget);
      expect(find.textContaining('press_statement.pdf'), findsOneWidget);
      expect(find.text('ಸ್ಥಳೀಯ'), findsOneWidget);

      if (dummyDoc.existsSync()) dummyDoc.deleteSync();
    });

    testWidgets('persists attachments into local database on save draft and restores on reload', (tester) async {
      configureMobileViewport(tester);

      const articleId = 'media-draft-art-1';
      final dummyPhoto = File('${Directory.systemTemp.path}/draft_img.jpg');
      dummyPhoto.writeAsStringSync('draft img content');

      when(() => cameraService.pickMultipleImages())
          .thenAnswer((_) async => [dummyPhoto]);

      await tester.pumpWidget(buildTestWidget(
        initialArticle: {
          'id': articleId,
          'title': 'ಕರಡು ಫೋಟೋ ಪರೀಕ್ಷೆ',
          'contentPlain': 'ವಿವರಗಳು',
          'status': 'draft',
        },
      ));
      await tester.pumpAndSettle();

      // Add photo
      final choosePhotosBtn = find.text('ಫೋಟೋಗಳನ್ನು ಆರಿಸಿ');
      await tester.ensureVisible(choosePhotosBtn);
      await tester.tap(choosePhotosBtn);
      await tester.pumpAndSettle();

      // Save Draft
      final saveDraftBtn = find.text('ಕರಡು ಉಳಿಸಿ');
      await tester.ensureVisible(saveDraftBtn);
      await tester.tap(saveDraftBtn);
      await tester.pumpAndSettle();

      // Verify media record in database
      final savedMedia = await database.getMediaForArticle(articleId);
      expect(savedMedia.isNotEmpty, isTrue);
      expect(savedMedia.first['mediaType'], equals('image'));
      expect(savedMedia.first['articleId'], equals(articleId));

      // Reload composer with same article
      await tester.pumpWidget(buildTestWidget(
        initialArticle: {
          'id': articleId,
          'title': 'ಕರಡು ಫೋಟೋ ಪರೀಕ್ಷೆ',
          'contentPlain': 'ವಿವರಗಳು',
          'status': 'draft',
        },
      ));
      await tester.pumpAndSettle();

      // Verify photo attachment restored
      expect(find.textContaining('ಫೋಟೋಗಳು (1)'), findsOneWidget);

      if (dummyPhoto.existsSync()) dummyPhoto.deleteSync();
    });

    testWidgets('allows removing attachment before submission via close icon', (tester) async {
      configureMobileViewport(tester);

      final dummyPhoto = File('${Directory.systemTemp.path}/removable.jpg');
      dummyPhoto.writeAsStringSync('removable image');

      when(() => cameraService.pickMultipleImages())
          .thenAnswer((_) async => [dummyPhoto]);

      await tester.pumpWidget(buildTestWidget());
      await tester.pumpAndSettle();

      // Add photo
      final choosePhotosBtn = find.text('ಫೋಟೋಗಳನ್ನು ಆರಿಸಿ');
      await tester.ensureVisible(choosePhotosBtn);
      await tester.tap(choosePhotosBtn);
      await tester.pumpAndSettle();

      expect(find.textContaining('ಫೋಟೋಗಳು (1)'), findsOneWidget);

      // Tap close button on the photo
      final closeBtn = find.byIcon(Icons.close);
      await tester.tap(closeBtn);
      await tester.pumpAndSettle();

      // Photo tray should disappear
      expect(find.textContaining('ಫೋಟೋಗಳು (1)'), findsNothing);

      if (dummyPhoto.existsSync()) dummyPhoto.deleteSync();
    });

    testWidgets('queues media upload mutations and transitions status on submit', (tester) async {
      configureMobileViewport(tester);

      const articleId = 'submit-art-media-1';
      final dummyVid = File('${Directory.systemTemp.path}/submit_vid.mp4');
      dummyVid.writeAsStringSync('video to submit');

      when(() => cameraService.pickVideoFromGallery())
          .thenAnswer((_) async => dummyVid);

      bool submittedCalled = false;
      await tester.pumpWidget(buildTestWidget(
        initialArticle: {
          'id': articleId,
          'title': 'ವೀಡಿಯೋ ಲಗತ್ತಿಸಲಾದ ಸುದ್ದಿ',
          'contentPlain': 'ವಿಡಿಯೋ ಸುದ್ದಿ ವಿವರಣೆ',
          'status': 'draft',
        },
        onSubmitted: () => submittedCalled = true,
      ));
      await tester.pumpAndSettle();

      // Pick video
      final chooseVideoBtn = find.text('ವೀಡಿಯೋ ಆರಿಸಿ');
      await tester.ensureVisible(chooseVideoBtn);
      await tester.tap(chooseVideoBtn);
      await tester.pumpAndSettle();

      // Submit
      final submitBtn = find.text('ಸುದ್ದಿಮನೆಗೆ ಸಲ್ಲಿಸಿ');
      await tester.ensureVisible(submitBtn);
      await tester.tap(submitBtn);
      await tester.pumpAndSettle();

      expect(submittedCalled, isTrue);

      // Verify UPLOAD_VIDEO mutation was queued
      final mutations = await database.getPendingMutations();
      final videoMutation = mutations.firstWhere((m) => m['operationType'] == 'UPLOAD_VIDEO');
      expect(videoMutation, isNotNull);
      expect(videoMutation['status'], equals('pending'));

      if (dummyVid.existsSync()) dummyVid.deleteSync();
    });
  });
}
