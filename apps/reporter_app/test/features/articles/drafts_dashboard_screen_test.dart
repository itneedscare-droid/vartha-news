import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_it/get_it.dart';
import 'package:mocktail/mocktail.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:vartha_reporter_app/core/database/app_database.dart';
import 'package:vartha_reporter_app/core/network/network_info.dart';
import 'package:vartha_reporter_app/features/articles/data/article_repository.dart';
import 'package:vartha_reporter_app/features/articles/presentation/drafts_dashboard_screen.dart';
import 'package:vartha_reporter_app/features/auth/data/auth_repository.dart';
import 'package:vartha_reporter_app/features/branding/data/branding_repository.dart';
import 'package:vartha_reporter_app/features/branding/domain/models/publication_branding.dart';
import 'package:vartha_reporter_app/features/sync/sync_coordinator.dart';

class MockSupabaseClient extends Mock implements SupabaseClient {}
class MockNetworkInfo extends Mock implements NetworkInfo {}
class MockAuthRepository extends Mock implements AuthRepository {}
class MockSyncCoordinator extends Mock implements SyncCoordinator {}
class MockBrandingRepository extends Mock implements BrandingRepository {}

void main() {
  final sl = GetIt.instance;
  late IAppDatabase database;
  late MockNetworkInfo networkInfo;
  late MockAuthRepository authRepo;
  late MockSupabaseClient supabase;
  late MockSyncCoordinator syncCoordinator;
  late MockBrandingRepository brandingRepo;
  late ArticleRepository articleRepo;
  late StreamController<NetworkStatus> networkStatusController;
  late StreamController<SyncProgress> syncProgressController;

  setUp(() {
    database = InMemoryAppDatabase();
    networkInfo = MockNetworkInfo();
    authRepo = MockAuthRepository();
    supabase = MockSupabaseClient();
    syncCoordinator = MockSyncCoordinator();
    brandingRepo = MockBrandingRepository();
    networkStatusController = StreamController<NetworkStatus>.broadcast();
    syncProgressController = StreamController<SyncProgress>.broadcast();

    when(() => networkInfo.isConnected).thenAnswer((_) async => true);
    when(() => networkInfo.onStatusChanged).thenAnswer((_) => networkStatusController.stream);
    when(() => authRepo.currentReporterId).thenReturn('reporter-test-uuid');
    when(() => syncCoordinator.drainQueue()).thenAnswer((_) async => {});
    when(() => syncCoordinator.progressStream).thenAnswer((_) => syncProgressController.stream);
    when(() => supabase.from(any())).thenThrow(Exception('Mock network offline fallback'));

    final brandingNotifier = ValueNotifier<PublicationBranding>(PublicationBranding.defaults());
    when(() => brandingRepo.brandingNotifier).thenReturn(brandingNotifier);

    if (sl.isRegistered<NetworkInfo>()) sl.unregister<NetworkInfo>();
    if (sl.isRegistered<BrandingRepository>()) sl.unregister<BrandingRepository>();
    if (sl.isRegistered<ArticleRepository>()) sl.unregister<ArticleRepository>();
    if (sl.isRegistered<AuthRepository>()) sl.unregister<AuthRepository>();

    sl.registerSingleton<NetworkInfo>(networkInfo);
    sl.registerSingleton<BrandingRepository>(brandingRepo);

    articleRepo = ArticleRepository(
      supabase: supabase,
      database: database,
      networkInfo: networkInfo,
      syncCoordinator: syncCoordinator,
    );
    sl.registerSingleton<ArticleRepository>(articleRepo);
    sl.registerSingleton<AuthRepository>(authRepo);
  });

  tearDown(() {
    networkStatusController.close();
    syncProgressController.close();
    articleRepo.dispose();
    sl.reset();
  });

  Widget createWidgetUnderTest({
    required Function(Map<String, dynamic>?) onOpenComposer,
  }) {
    return MaterialApp(
      home: DraftsDashboardScreen(
        database: database,
        syncCoordinator: syncCoordinator,
        articleRepository: articleRepo,
        authRepository: authRepo,
        onOpenComposer: onOpenComposer,
      ),
    );
  }

  testWidgets('renders search box, filter chips, and empty state when no articles', (tester) async {
    await tester.pumpWidget(createWidgetUnderTest(onOpenComposer: (_) {}));
    await tester.pumpAndSettle();

    // Verify search box
    expect(find.byType(TextField), findsOneWidget);
    expect(find.text('ಶೀರ್ಷಿಕೆ, ಸ್ಥಳ ಅಥವಾ ಟಿಪ್ಪಣಿ ಹುಡುಕಿ...'), findsOneWidget);

    // Verify filter chips exist
    expect(find.textContaining('ಎಲ್ಲಾ'), findsOneWidget);
    expect(find.textContaining('ಕರಡು'), findsOneWidget);
    expect(find.textContaining('ಸಲ್ಲಿಕೆಯಾದವು'), findsOneWidget);
    expect(find.textContaining('ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ'), findsOneWidget);
    expect(find.textContaining('ಬದಲಾವಣೆ ಅಗತ್ಯ'), findsOneWidget);
    expect(find.textContaining('ಪ್ರಕಟವಾದವು'), findsOneWidget);

    // Verify empty state
    expect(find.text('ಯಾವುದೇ ಲೇಖನಗಳಿಲ್ಲ (No Articles)'), findsOneWidget);
  });

  testWidgets('displays articles with status badges and revision feedback banner', (tester) async {
    // Seed 2 articles in database
    await database.upsertArticle({
      'id': 'art-rev-1',
      'slug': 'coffee-pest-issue',
      'title': 'ಕಾಫಿ ತೋಟಗಳಲ್ಲಿ ಕೀಟಬಾಧೆ ತೀವ್ರ',
      'contentPlain': 'ವಿರಾಜಪೇಟೆ ಸುತ್ತಮುತ್ತ ತೋಟಗಳಲ್ಲಿ ಕೀಟಬಾಧೆ ಹೆಚ್ಚಿದೆ.',
      'status': 'changes_requested',
      'priority': 'breaking',
      'author_id': 'reporter-test-uuid',
      'editorialNotes': 'ಕೃಷಿ ವಿಜ್ಞಾನ ಕೇಂದ್ರದ ವಿಜ್ಞಾನಿಗಳ ಸಲಹೆ ಮತ್ತು ಹೇಳಿಕೆಗಳನ್ನು ಲೇಖನದಲ್ಲಿ ಕಡ್ಡಾಯವಾಗಿ ಸೇರಿಸಿ.',
      'locationName': 'ವಿರಾಜಪೇಟೆ',
      'updatedAt': DateTime.now().toIso8601String(),
    });

    await database.upsertArticle({
      'id': 'art-pub-1',
      'slug': 'madikeri-clean-drive',
      'title': 'ಮಡಿಕೇರಿ ನಗರದಲ್ಲಿ ಸ್ವಚ್ಛತಾ ಅಭಿಯಾನ',
      'contentPlain': 'ನಗರಸಭೆ ವತಿಯಿಂದ ಬೃಹತ್ ಸ್ವಚ್ಛತಾ ಅಭಿಯಾನ.',
      'status': 'published',
      'priority': 'normal',
      'author_id': 'reporter-test-uuid',
      'locationName': 'ಮಡಿಕೇರಿ',
      'updatedAt': DateTime.now().toIso8601String(),
    });

    await tester.pumpWidget(createWidgetUnderTest(onOpenComposer: (_) {}));
    await tester.pumpAndSettle();

    // Verify titles are displayed
    expect(find.text('ಕಾಫಿ ತೋಟಗಳಲ್ಲಿ ಕೀಟಬಾಧೆ ತೀವ್ರ'), findsOneWidget);
    expect(find.text('ಮಡಿಕೇರಿ ನಗರದಲ್ಲಿ ಸ್ವಚ್ಛತಾ ಅಭಿಯಾನ'), findsOneWidget);

    // Verify breaking badge
    expect(find.text('ಬ್ರೇಕಿಂಗ್'), findsOneWidget);

    // Verify status badges
    expect(find.textContaining('ಬದಲಾವಣೆ ಅಗತ್ಯ'), findsWidgets);
    expect(find.textContaining('ಪ್ರಕಟವಾಗಿದೆ'), findsWidgets);

    // Verify prominent revision feedback callout
    expect(find.text('ಸಂಪಾದಕರ ತಿದ್ದುಪಡಿ ಸೂಚನೆ (Editor Revision Feedback):'), findsOneWidget);
    expect(find.text('ಕೃಷಿ ವಿಜ್ಞಾನ ಕೇಂದ್ರದ ವಿಜ್ಞಾನಿಗಳ ಸಲಹೆ ಮತ್ತು ಹೇಳಿಕೆಗಳನ್ನು ಲೇಖನದಲ್ಲಿ ಕಡ್ಡಾಯವಾಗಿ ಸೇರಿಸಿ.'), findsOneWidget);

    // Verify action buttons
    expect(find.text('ತಿದ್ದುಪಡಿ ಮಾಡಿ (Revise Story)'), findsOneWidget);
    expect(find.text('ಪ್ರಕಟಿತ ಸುದ್ದಿ ವೀಕ್ಷಿಸಿ (View Story)'), findsOneWidget);
  });

  testWidgets('tapping Revise Story opens composer with article data', (tester) async {
    Map<String, dynamic>? openedArticle;

    await database.upsertArticle({
      'id': 'art-to-edit',
      'slug': 'road-work-delay',
      'title': 'ರಸ್ತೆ ಕಾಮಗಾರಿ ವಿಳಂಬ',
      'contentPlain': 'ಸೋಮವಾರಪೇಟೆಯಲ್ಲಿ ರಸ್ತೆ ಕಾಮಗಾರಿ ವಿಳಂಬ.',
      'status': 'changes_requested',
      'author_id': 'reporter-test-uuid',
      'editorialNotes': 'ಗುತ್ತಿಗೆದಾರರ ವಿವರಗಳನ್ನು ಸೇರಿಸಿ.',
      'updatedAt': DateTime.now().toIso8601String(),
    });

    await tester.pumpWidget(createWidgetUnderTest(
      onOpenComposer: (art) {
        openedArticle = art;
      },
    ));
    await tester.pumpAndSettle();

    final reviseBtn = find.text('ತಿದ್ದುಪಡಿ ಮಾಡಿ (Revise Story)');
    expect(reviseBtn, findsOneWidget);
    await tester.tap(reviseBtn);
    await tester.pumpAndSettle();

    expect(openedArticle, isNotNull);
    expect(openedArticle?['id'], 'art-to-edit');
    expect(openedArticle?['title'], 'ರಸ್ತೆ ಕಾಮಗಾರಿ ವಿಳಂಬ');
    expect(openedArticle?['status'], 'changes_requested');
    expect(openedArticle?['editorialNotes'], 'ಗುತ್ತಿಗೆದಾರರ ವಿವರಗಳನ್ನು ಸೇರಿಸಿ.');
  });

  testWidgets('filtering by chip filters articles accurately', (tester) async {
    await database.upsertArticle({
      'id': 'draft-1',
      'slug': 'draft-news-1',
      'title': 'ಕರಡು ಸುದ್ದಿ ಸಂಖ್ಯೆ 1',
      'status': 'draft',
      'author_id': 'reporter-test-uuid',
      'updatedAt': DateTime.now().toIso8601String(),
    });

    await database.upsertArticle({
      'id': 'pub-1',
      'slug': 'published-news-1',
      'title': 'ಪ್ರಕಟಿತ ಸುದ್ದಿ ಸಂಖ್ಯೆ 1',
      'status': 'published',
      'author_id': 'reporter-test-uuid',
      'updatedAt': DateTime.now().toIso8601String(),
    });

    await tester.pumpWidget(createWidgetUnderTest(onOpenComposer: (_) {}));
    await tester.pumpAndSettle();

    expect(find.text('ಕರಡು ಸುದ್ದಿ ಸಂಖ್ಯೆ 1'), findsOneWidget);
    expect(find.text('ಪ್ರಕಟಿತ ಸುದ್ದಿ ಸಂಖ್ಯೆ 1'), findsOneWidget);

    // Tap 'ಕರಡು' filter chip
    await tester.tap(find.widgetWithText(ChoiceChip, 'ಕರಡು (1)'));
    await tester.pumpAndSettle();

    expect(find.text('ಕರಡು ಸುದ್ದಿ ಸಂಖ್ಯೆ 1'), findsOneWidget);
    expect(find.text('ಪ್ರಕಟಿತ ಸುದ್ದಿ ಸಂಖ್ಯೆ 1'), findsNothing);

    // Tap 'ಪ್ರಕಟವಾದವು' filter chip
    final publishedChip = find.widgetWithText(ChoiceChip, 'ಪ್ರಕಟವಾದವು (1)');
    await tester.ensureVisible(publishedChip);
    await tester.tap(publishedChip);
    await tester.pumpAndSettle();

    expect(find.text('ಕರಡು ಸುದ್ದಿ ಸಂಖ್ಯೆ 1'), findsNothing);
    expect(find.text('ಪ್ರಕಟಿತ ಸುದ್ದಿ ಸಂಖ್ಯೆ 1'), findsOneWidget);
  });

  testWidgets('single draft delete shows confirmation dialog and removes draft on confirm', (tester) async {
    await database.upsertArticle({
      'id': 'draft-to-delete',
      'slug': 'draft-to-delete',
      'title': 'ಅಳಿಸಬೇಕಾದ ಕರಡು ಸುದ್ದಿ',
      'status': 'draft',
      'author_id': 'reporter-test-uuid',
      'updatedAt': DateTime.now().toIso8601String(),
    });

    await database.upsertArticle({
      'id': 'published-keep',
      'slug': 'published-keep',
      'title': 'ಉಳಿಸಿಕೊಳ್ಳಬೇಕಾದ ಪ್ರಕಟಿತ ಸುದ್ದಿ',
      'status': 'published',
      'author_id': 'reporter-test-uuid',
      'updatedAt': DateTime.now().toIso8601String(),
    });

    await tester.pumpWidget(createWidgetUnderTest(onOpenComposer: (_) {}));
    await tester.pumpAndSettle();

    // Verify Delete button appears for draft but not published
    expect(find.byKey(const ValueKey('delete_draft_draft-to-delete')), findsOneWidget);
    expect(find.byKey(const ValueKey('delete_draft_published-keep')), findsNothing);

    // Tap Delete button
    await tester.tap(find.byKey(const ValueKey('delete_draft_draft-to-delete')));
    await tester.pumpAndSettle();

    // Verify confirmation dialog displays headline
    expect(find.text('ಕರಡು ಅಳಿಸುವಿಕೆ (Delete Draft)'), findsOneWidget);
    expect(find.text('ಶೀರ್ಷಿಕೆ: ಅಳಿಸಬೇಕಾದ ಕರಡು ಸುದ್ದಿ'), findsOneWidget);

    // Tap Cancel
    await tester.tap(find.text('ರದ್ದುಮಾಡಿ (Cancel)'));
    await tester.pumpAndSettle();

    // Verify draft is still present
    expect(find.text('ಅಳಿಸಬೇಕಾದ ಕರಡು ಸುದ್ದಿ'), findsOneWidget);

    // Tap Delete again and confirm
    await tester.tap(find.byKey(const ValueKey('delete_draft_draft-to-delete')));
    await tester.pumpAndSettle();

    final confirmBtn = find.byKey(const ValueKey('confirm_delete_btn'));
    expect(confirmBtn, findsOneWidget);
    await tester.tap(confirmBtn);
    await tester.pumpAndSettle();

    // Verify draft is removed and published article remains
    expect(find.text('ಅಳಿಸಬೇಕಾದ ಕರಡು ಸುದ್ದಿ'), findsNothing);
    expect(find.text('ಉಳಿಸಿಕೊಳ್ಳಬೇಕಾದ ಪ್ರಕಟಿತ ಸುದ್ದಿ'), findsOneWidget);
  });

  testWidgets('multi-select mode allows selecting and bulk deleting drafts', (tester) async {
    await database.upsertArticle({
      'id': 'bulk-draft-1',
      'slug': 'bulk-draft-1',
      'title': 'ಸಗಟು ಕರಡು 1',
      'status': 'draft',
      'author_id': 'reporter-test-uuid',
      'updatedAt': DateTime.now().toIso8601String(),
    });

    await database.upsertArticle({
      'id': 'bulk-draft-2',
      'slug': 'bulk-draft-2',
      'title': 'ಸಗಟು ಕರಡು 2',
      'status': 'draft',
      'author_id': 'reporter-test-uuid',
      'updatedAt': DateTime.now().toIso8601String(),
    });

    await tester.pumpWidget(createWidgetUnderTest(onOpenComposer: (_) {}));
    await tester.pumpAndSettle();

    expect(find.text('ಸಗಟು ಕರಡು 1'), findsOneWidget);
    expect(find.text('ಸಗಟು ಕರಡು 2'), findsOneWidget);

    // Enter selection mode
    final selectModeBtn = find.byKey(const ValueKey('enter_selection_mode_btn'));
    expect(selectModeBtn, findsOneWidget);
    await tester.tap(selectModeBtn);
    await tester.pumpAndSettle();

    // Verify selection bar and checkboxes appear
    expect(find.textContaining('0 ಆಯ್ಕೆಮಾಡಲಾಗಿದೆ'), findsOneWidget);
    expect(find.byKey(const ValueKey('checkbox_bulk-draft-1')), findsOneWidget);
    expect(find.byKey(const ValueKey('checkbox_bulk-draft-2')), findsOneWidget);

    // Select All
    final selectAllBtn = find.byKey(const ValueKey('select_all_btn'));
    await tester.tap(selectAllBtn);
    await tester.pumpAndSettle();

    expect(find.textContaining('2 ಆಯ್ಕೆಮಾಡಲಾಗಿದೆ (2 Selected)'), findsOneWidget);

    // Tap Bulk Delete action in AppBar
    final bulkDelBtn = find.byKey(const ValueKey('bulk_delete_action_btn'));
    expect(bulkDelBtn, findsOneWidget);
    await tester.tap(bulkDelBtn);
    await tester.pumpAndSettle();

    // Verify bulk confirmation dialog
    expect(find.text('ಕರಡುಗಳ ಸಗಟು ಅಳಿಸುವಿಕೆ'), findsOneWidget);
    expect(find.textContaining('2 ಕರಡುಗಳನ್ನು'), findsOneWidget);

    // Confirm bulk delete
    final confirmBulkBtn = find.byKey(const ValueKey('confirm_bulk_delete_btn'));
    await tester.tap(confirmBulkBtn);
    await tester.pumpAndSettle();

    // Both drafts are deleted and empty state is rendered
    expect(find.text('ಸಗಟು ಕರಡು 1'), findsNothing);
    expect(find.text('ಸಗಟು ಕರಡು 2'), findsNothing);
    expect(find.text('ಯಾವುದೇ ಲೇಖನಗಳಿಲ್ಲ (No Articles)'), findsOneWidget);
  });
}
