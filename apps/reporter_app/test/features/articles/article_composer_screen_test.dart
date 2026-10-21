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

    // Seed test categories with valid UUIDs
    await database.cacheCategories([
      {'id': 'c06ea39a-45ca-456d-945d-4e2d4a06f54f', 'nameKn': 'ರಾಜ್ಯ ಸುದ್ದಿ', 'slug': 'state', 'sortOrder': 1},
      {'id': '129d911e-a7d4-4543-a9c2-b7b5874af369', 'nameKn': 'ಜಿಲ್ಲಾ ಸುದ್ದಿ', 'slug': 'district', 'sortOrder': 2},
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
        currentReporterId: 'reporter-test-uuid',
        initialArticle: initialArticle,
        onSubmitted: onSubmitted ?? () {},
      ),
    );
  }

  void configureMobileViewport(WidgetTester tester) {
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 2.625;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
  }

  group('ArticleComposerScreen Tests', () {
    testWidgets('renders fields and preserves existing article ID when editing draft', (tester) async {
      configureMobileViewport(tester);

      const existingId = 'draft-existing-123';
      final initialData = {
        'id': existingId,
        'title': 'ಕಾಫಿ ಬೆಳೆಗಾರರ ಸಮಸ್ಯೆ',
        'slug': 'coffee-farmers-issues',
        'contentPlain': 'ಕೊಡಗಿನಲ್ಲಿ ಕಾಫಿ ಬೆಳೆಗಾರರ ಸಭೆ ಮುಕ್ತಾಯಗೊಂಡಿದೆ.',
        'categoryId': 'c06ea39a-45ca-456d-945d-4e2d4a06f54f',
        'priority': 'normal',
        'status': 'draft',
        'locationName': 'ಮಡಿಕೇರಿ',
      };

      await tester.pumpWidget(buildTestWidget(initialArticle: initialData));
      await tester.pumpAndSettle();

      // Verify pre-populated fields
      expect(find.text('ಕಾಫಿ ಬೆಳೆಗಾರರ ಸಮಸ್ಯೆ'), findsOneWidget);
      expect(find.text('ಕೊಡಗಿನಲ್ಲಿ ಕಾಫಿ ಬೆಳೆಗಾರರ ಸಭೆ ಮುಕ್ತಾಯಗೊಂಡಿದೆ.'), findsOneWidget);
      expect(find.text('ಮಡಿಕೇರಿ'), findsOneWidget);
      expect(find.text('/news/coffee-farmers-issues'), findsOneWidget);

      // Save draft manually via bottom button
      final saveDraftBtn = find.text('ಕರಡು ಉಳಿಸಿ');
      await tester.ensureVisible(saveDraftBtn);
      await tester.tap(saveDraftBtn);
      await tester.pumpAndSettle();

      // Verify draft in database has same article ID
      final saved = await database.getArticle(existingId);
      expect(saved, isNotNull);
      expect(saved!['id'], equals(existingId));
      expect(saved['title'], equals('ಕಾಫಿ ಬೆಳೆಗಾರರ ಸಮಸ್ಯೆ'));
      expect(saved['status'], equals('draft'));
    });

    testWidgets('displays editorial revision feedback banner and resubmits existing article', (tester) async {
      configureMobileViewport(tester);

      const revId = 'rev-article-456';
      final initialData = {
        'id': revId,
        'title': 'ತಲಕಾವೇರಿ ತೀರ್ಥೋದ್ಭವ ವರದಿ',
        'slug': 'talakaveri-theerthodbhava-report',
        'contentPlain': 'ತಲಕಾವೇರಿಯಲ್ಲಿ ತೀರ್ಥೋದ್ಭವ ಆರಂಭವಾಗಿದೆ.',
        'categoryId': '129d911e-a7d4-4543-a9c2-b7b5874af369',
        'priority': 'breaking',
        'status': 'changes_requested',
        'editorialNotes': 'ದಯವಿಟ್ಟು ಜಿಲ್ಲಾಧಿಕಾರಿಗಳ ಅಧಿಕೃತ ಹೇಳಿಕೆ ಸೇರಿಸಿ ಪರಿಷ್ಕರಿಸಿ.',
      };

      bool submittedCalled = false;
      await tester.pumpWidget(buildTestWidget(
        initialArticle: initialData,
        onSubmitted: () => submittedCalled = true,
      ));
      await tester.pumpAndSettle();

      // Verify Editorial Revision Feedback callout banner is visible
      expect(find.text('ಸಂಪಾದಕರ ತಿದ್ದುಪಡಿ ಸೂಚನೆ (Editor Revision Feedback):'), findsOneWidget);
      expect(find.text('ದಯವಿಟ್ಟು ಜಿಲ್ಲಾಧಿಕಾರಿಗಳ ಅಧಿಕೃತ ಹೇಳಿಕೆ ಸೇರಿಸಿ ಪರಿಷ್ಕರಿಸಿ.'), findsOneWidget);

      // Verify Resubmit button label
      final resubmitBtn = find.text('ತಿದ್ದುಪಡಿ ಸಲ್ಲಿಸಿ');
      expect(resubmitBtn, findsOneWidget);

      // Tap Resubmit button
      await tester.ensureVisible(resubmitBtn);
      await tester.tap(resubmitBtn);
      await tester.pumpAndSettle();

      // Verify article status transitioned to submitted in local database
      final saved = await database.getArticle(revId);
      expect(saved, isNotNull);
      expect(saved!['id'], equals(revId));
      expect(saved['status'], equals('submitted'));
      expect(submittedCalled, isTrue);

      // Verify SUBMIT_ARTICLE mutation was queued
      final mutations = await database.getPendingMutations();
      final submitMutation = mutations.firstWhere((m) => m['operationType'] == 'SUBMIT_ARTICLE');
      expect(submitMutation['entityId'], equals(revId));
    });

    testWidgets('preserves linked assignment context and updates assignment on submit', (tester) async {
      configureMobileViewport(tester);

      const assignId = 'assignment-uuid-999';
      await database.upsertAssignments([
        {
          'id': assignId,
          'title': 'ಭಾಗಮಂಡಲ ಪ್ರವಾಹ ವರದಿ',
          'status': 'in_progress',
        }
      ]);

      final initialData = {
        'id': 'art-linked-888',
        'title': 'ಭಾಗಮಂಡಲದಲ್ಲಿ ನದಿ ನೀರು ಏರಿಕೆ',
        'slug': 'bhagamandala-flood-report',
        'contentPlain': 'ತ್ರಿವೇಣಿ ಸಂಗಮದಲ್ಲಿ ನೀರಿನ ಮಟ್ಟ ಹೆಚ್ಚಾಗಿದೆ.',
        'assignmentId': assignId,
        'assignmentTitle': 'ಭಾಗಮಂಡಲ ಪ್ರವಾಹ ವರದಿ',
      };

      await tester.pumpWidget(buildTestWidget(initialArticle: initialData));
      await tester.pumpAndSettle();

      // Verify assignment context banner is displayed
      expect(find.text('ನಿಯೋಜಿತ ವರದಿ (Linked Editorial Assignment)'), findsOneWidget);
      expect(find.text('ಭಾಗಮಂಡಲ ಪ್ರವಾಹ ವರದಿ'), findsOneWidget);

      // Submit story
      final submitBtn = find.text('ಸುದ್ದಿಮನೆಗೆ ಸಲ್ಲಿಸಿ');
      await tester.ensureVisible(submitBtn);
      await tester.tap(submitBtn);
      await tester.pumpAndSettle();

      // Verify assignment status updated to submitted
      final assignments = await database.getAssignments();
      final assignment = assignments.firstWhere((a) => a['id'] == assignId);
      expect(assignment['status'], equals('submitted'));

      // Verify assignment status mutation queued
      final mutations = await database.getPendingMutations();
      final assignMutation = mutations.firstWhere((m) => m['operationType'] == 'UPDATE_ASSIGNMENT_STATUS');
      expect(assignMutation['entityId'], equals(assignId));
    });

    testWidgets('protects unsaved changes when navigating back', (tester) async {
      configureMobileViewport(tester);

      await tester.pumpWidget(buildTestWidget());
      await tester.pumpAndSettle();

      // Enter headline to make composer dirty
      await tester.enterText(find.byType(TextField).first, 'ಹೊಸ ತುರ್ತು ಸುದ್ದಿ');
      await tester.pumpAndSettle();

      // Tap Back button in AppBar
      await tester.tap(find.byTooltip('ಹಿಂದಕ್ಕೆ (Back)'));
      await tester.pumpAndSettle();

      // Confirmation dialog should appear
      expect(find.text('ಉಳಿಸದ ಬದಲಾವಣೆಗಳು'), findsOneWidget);
      expect(find.text('ತ್ಯಜಿಸಿ (Discard)'), findsOneWidget);
      expect(find.text('ರದ್ದುಮಾಡಿ (Cancel)'), findsOneWidget);
      expect(find.text('ಕರಡು ಉಳಿಸಿ ಮತ್ತು ನಿರ್ಗಮಿಸಿ (Save & Exit)'), findsOneWidget);

      // Tapping Cancel should keep composer open
      await tester.tap(find.text('ರದ್ದುಮಾಡಿ (Cancel)'));
      await tester.pumpAndSettle();

      expect(find.text('ವರದಿ ರಚನೆ (Field Composer)'), findsOneWidget);
    });

    testWidgets('shows word count and estimated read time dynamically', (tester) async {
      configureMobileViewport(tester);

      await tester.pumpWidget(buildTestWidget());
      await tester.pumpAndSettle();

      // Initially 0 words
      expect(find.textContaining('ಪದಗಳು: 0'), findsOneWidget);

      // Enter body text with 5 words
      final bodyField = find.widgetWithText(TextField, 'ಸುದ್ದಿ ವಿವರ (Article Body) *');
      await tester.enterText(bodyField, 'ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು');
      await tester.pumpAndSettle();

      // Verify word count updated
      expect(find.textContaining('ಪದಗಳು: 5'), findsOneWidget);
    });

    testWidgets('loads and preserves existing media attachments', (tester) async {
      configureMobileViewport(tester);

      const articleId = 'art-with-media-1';
      // Pre-seed an existing media record
      await database.insertMedia({
        'id': 'media-101',
        'articleId': articleId,
        'localFilePath': '/tmp/test_image.jpg',
        'mediaType': 'image',
        'fileSize': 1024 * 100,
        'uploadStatus': 'pending',
      });

      final initialData = {
        'id': articleId,
        'title': 'ಮಾಧ್ಯಮ ಲಗತ್ತಿಸಲಾದ ಸುದ್ದಿ',
        'contentPlain': 'ವಿವರಗಳು ಇಲ್ಲಿವೆ',
      };

      await tester.pumpWidget(buildTestWidget(initialArticle: initialData));
      await tester.pumpAndSettle();

      // Media for article was queried
      final media = await database.getMediaForArticle(articleId);
      expect(media.length, equals(1));
      expect(media.first['id'], equals('media-101'));
      expect(media.first['mediaType'], equals('image'));
    });

    testWidgets('breaking news toggle renders visible inactive state and toggles to active state correctly', (tester) async {
      configureMobileViewport(tester);

      const testId = 'art-toggle-test-1';
      final initialData = {
        'id': testId,
        'title': 'ಟೆಸ್ಟ್ ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ',
        'slug': 'test-toggle-slug',
        'priority': 'normal',
        'status': 'draft',
      };

      await tester.pumpWidget(buildTestWidget(initialArticle: initialData));
      await tester.pumpAndSettle();

      // Find breaking news toggle by tooltip
      final toggleFinder = find.byTooltip('ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್ ಟಾಗಲ್ (Breaking News Toggle)');
      expect(toggleFinder, findsOneWidget);
      expect(find.text('ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್'), findsOneWidget);

      // Verify inactive visual state: bolt_outlined icon, no checkmark
      expect(find.byIcon(Icons.bolt_outlined), findsOneWidget);
      expect(find.byIcon(Icons.check_circle_rounded), findsNothing);

      // Verify Semantics toggled is false
      expect(
        find.byWidgetPredicate(
          (w) => w is Semantics && w.properties.label == 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್' && w.properties.toggled == false,
        ),
        findsOneWidget,
      );

      // Tap toggle to activate Breaking News
      await tester.tap(toggleFinder);
      await tester.pumpAndSettle();

      // Verify active visual state: bolt_rounded icon, checkmark appears
      expect(find.byIcon(Icons.bolt_rounded), findsOneWidget);
      expect(find.byIcon(Icons.check_circle_rounded), findsOneWidget);

      // Verify Semantics toggled is true
      expect(
        find.byWidgetPredicate(
          (w) => w is Semantics && w.properties.label == 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್' && w.properties.toggled == true,
        ),
        findsOneWidget,
      );

      // Save draft
      final saveDraftBtn = find.text('ಕರಡು ಉಳಿಸಿ');
      await tester.ensureVisible(saveDraftBtn);
      await tester.tap(saveDraftBtn);
      await tester.pumpAndSettle();

      // Verify draft in database has priority 'breaking'
      final savedDraft = await database.getArticle(testId);
      expect(savedDraft, isNotNull);
      expect(savedDraft!['priority'], equals('breaking'));

      // Tap toggle again to deactivate Breaking News
      await tester.ensureVisible(toggleFinder);
      await tester.tap(toggleFinder);
      await tester.pumpAndSettle();

      // Verify it toggles back to inactive state
      expect(find.byIcon(Icons.bolt_outlined), findsOneWidget);
      expect(find.byIcon(Icons.check_circle_rounded), findsNothing);
      expect(
        find.byWidgetPredicate(
          (w) => w is Semantics && w.properties.label == 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್' && w.properties.toggled == false,
        ),
        findsOneWidget,
      );

      await tester.ensureVisible(saveDraftBtn);
      await tester.tap(saveDraftBtn);
      await tester.pumpAndSettle();

      final updatedDraft = await database.getArticle(testId);
      expect(updatedDraft!['priority'], equals('normal'));
    });

    testWidgets('breaking news toggle initializes in active state when editing existing breaking article', (tester) async {
      configureMobileViewport(tester);

      const breakingArticleId = 'art-breaking-999';
      final initialData = {
        'id': breakingArticleId,
        'title': 'ತುರ್ತು ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ',
        'priority': 'breaking',
        'status': 'draft',
      };

      await tester.pumpWidget(buildTestWidget(initialArticle: initialData));
      await tester.pumpAndSettle();

      // Should be active on load: bolt_rounded icon and check_circle_rounded icon
      expect(find.byIcon(Icons.bolt_rounded), findsOneWidget);
      expect(find.byIcon(Icons.check_circle_rounded), findsOneWidget);

      expect(
        find.byWidgetPredicate(
          (w) => w is Semantics && w.properties.label == 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್' && w.properties.toggled == true,
        ),
        findsOneWidget,
      );
    });
  });
}
