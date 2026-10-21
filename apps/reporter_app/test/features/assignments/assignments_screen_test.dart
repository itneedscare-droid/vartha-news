import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_it/get_it.dart';
import 'package:mocktail/mocktail.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:vartha_reporter_app/core/database/app_database.dart';
import 'package:vartha_reporter_app/core/network/network_info.dart';
import 'package:vartha_reporter_app/features/assignments/data/assignment_repository.dart';
import 'package:vartha_reporter_app/features/assignments/presentation/assignments_screen.dart';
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
  late AssignmentRepository assignmentRepo;
  late StreamController<NetworkStatus> networkStatusController;

  setUp(() {
    database = InMemoryAppDatabase();
    networkInfo = MockNetworkInfo();
    authRepo = MockAuthRepository();
    supabase = MockSupabaseClient();
    syncCoordinator = MockSyncCoordinator();
    brandingRepo = MockBrandingRepository();
    networkStatusController = StreamController<NetworkStatus>.broadcast();

    when(() => networkInfo.isConnected).thenAnswer((_) async => true);
    when(() => networkInfo.onStatusChanged).thenAnswer((_) => networkStatusController.stream);
    when(() => authRepo.currentReporterId).thenReturn('reporter-uuid-test');
    when(() => syncCoordinator.drainQueue()).thenAnswer((_) async => {});

    final brandingNotifier = ValueNotifier<PublicationBranding>(PublicationBranding.defaults());
    when(() => brandingRepo.brandingNotifier).thenReturn(brandingNotifier);

    if (sl.isRegistered<NetworkInfo>()) sl.unregister<NetworkInfo>();
    if (sl.isRegistered<BrandingRepository>()) sl.unregister<BrandingRepository>();
    if (sl.isRegistered<AssignmentRepository>()) sl.unregister<AssignmentRepository>();
    if (sl.isRegistered<AuthRepository>()) sl.unregister<AuthRepository>();

    sl.registerSingleton<NetworkInfo>(networkInfo);
    sl.registerSingleton<BrandingRepository>(brandingRepo);

    assignmentRepo = AssignmentRepository(
      supabase: supabase,
      database: database,
      networkInfo: networkInfo,
      syncCoordinator: syncCoordinator,
    );
    sl.registerSingleton<AssignmentRepository>(assignmentRepo);
    sl.registerSingleton<AuthRepository>(authRepo);
  });

  tearDown(() {
    networkStatusController.close();
    assignmentRepo.dispose();
    sl.reset();
  });

  Widget createWidgetUnderTest({
    required Function(Map<String, dynamic>) onStartReporting,
  }) {
    return MaterialApp(
      home: AssignmentsScreen(
        database: database,
        assignmentRepository: assignmentRepo,
        authRepository: authRepo,
        onStartReporting: onStartReporting,
      ),
    );
  }

  group('AssignmentsScreen Widget Tests', () {
    testWidgets('renders empty state when there are no assignments', (tester) async {
      await tester.pumpWidget(createWidgetUnderTest(onStartReporting: (_) {}));
      await tester.pumpAndSettle();

      expect(find.text('ಯಾವುದೇ ನಿಯೋಜನೆಗಳಿಲ್ಲ (No Assignments)'), findsOneWidget);
      expect(find.text('ಸಂಪಾದಕರು ಹೊಸ ವರದಿ ನಿಯೋಜಿಸಿದಾಗ ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತದೆ.'), findsOneWidget);
    });

    testWidgets('renders assignment card with urgent priority and details', (tester) async {
      await database.upsertAssignments([
        {
          'id': 'assign-urgent-1',
          'title': 'ತುರ್ತು ಪ್ರವಾಹ ವರದಿ',
          'description': 'ಭಾಗಮಂಡಲ ತ್ರಿವೇಣಿ ಸಂಗಮದಲ್ಲಿ ಪ್ರವಾಹ ಪರಿಸ್ಥಿತಿ.',
          'priority': 'urgent',
          'status': 'assigned',
          'instructions': 'ಸ್ಥಳೀಯ ಮುಖಂಡರು ಮತ್ತು ರಕ್ಷಣಾ ತಂಡದ ಮಾಹಿತಿ ಸಂಗ್ರಹಿಸಿ.',
        },
      ]);

      await tester.pumpWidget(createWidgetUnderTest(onStartReporting: (_) {}));
      await tester.pumpAndSettle();

      expect(find.text('ತುರ್ತು ಪ್ರವಾಹ ವರದಿ'), findsOneWidget);
      expect(find.text('ಭಾಗಮಂಡಲ ತ್ರಿವೇಣಿ ಸಂಗಮದಲ್ಲಿ ಪ್ರವಾಹ ಪರಿಸ್ಥಿತಿ.'), findsOneWidget);
      expect(find.text('ತುರ್ತು (Urgent)'), findsOneWidget);
      expect(find.text('ನಿಯೋಜಿಸಲಾಗಿದೆ (Assigned)'), findsOneWidget);
      expect(find.text('ಸಂಪಾದಕರ ಸೂಚನೆ (Editor Instructions):'), findsOneWidget);
      expect(find.text('ಸ್ಥಳೀಯ ಮುಖಂಡರು ಮತ್ತು ರಕ್ಷಣಾ ತಂಡದ ಮಾಹಿತಿ ಸಂಗ್ರಹಿಸಿ.'), findsOneWidget);
      expect(find.text('ವರದಿ ಆರಂಭಿಸಿ (Start Story)'), findsOneWidget);
    });

    testWidgets('tapping Start Story transitions status to in_progress and fires callback', (tester) async {
      Map<String, dynamic>? receivedContext;

      await database.upsertAssignments([
        {
          'id': 'assign-start-1',
          'title': 'ದಸರಾ ಸಿದ್ಧತೆ',
          'description': 'ಮಡಿಕೇರಿ ದಸರಾ ವರದಿ',
          'priority': 'high',
          'status': 'assigned',
          'instructions': 'ವಿಶೇಷ ಫೋಟೋಗಳನ್ನು ಸೆರೆಹಿಡಿಯಿರಿ',
        },
      ]);

      await tester.pumpWidget(createWidgetUnderTest(
        onStartReporting: (ctx) {
          receivedContext = ctx;
        },
      ));
      await tester.pumpAndSettle();

      final startButton = find.text('ವರದಿ ಆರಂಭಿಸಿ (Start Story)');
      expect(startButton, findsOneWidget);

      await tester.tap(startButton);
      await tester.pumpAndSettle();

      expect(receivedContext, isNotNull);
      expect(receivedContext!['id'], 'assign-start-1');
      expect(receivedContext!['title'], 'ದಸರಾ ಸಿದ್ಧತೆ');

      // Verify status updated to in_progress
      final inProgressBadges = find.text('ಪ್ರಗತಿಯಲ್ಲಿದೆ (In Progress)');
      expect(inProgressBadges, findsOneWidget);
    });

    testWidgets('filter chips filter assignments correctly', (tester) async {
      await database.upsertAssignments([
        {
          'id': '1',
          'title': 'Urgent Story',
          'priority': 'urgent',
          'status': 'assigned',
        },
        {
          'id': '2',
          'title': 'Completed Story',
          'priority': 'low',
          'status': 'completed',
        },
      ]);

      await tester.pumpWidget(createWidgetUnderTest(onStartReporting: (_) {}));
      await tester.pumpAndSettle();

      // In 'all', both stories visible
      expect(find.text('Urgent Story'), findsOneWidget);
      expect(find.text('Completed Story'), findsOneWidget);

      // Tap 'urgent' filter
      await tester.tap(find.text('ತುರ್ತು (1)'));
      await tester.pumpAndSettle();

      expect(find.text('Urgent Story'), findsOneWidget);
      expect(find.text('Completed Story'), findsNothing);

      // Tap 'completed' filter
      await tester.tap(find.text('ಪೂರ್ಣಗೊಂಡ (1)'));
      await tester.pumpAndSettle();

      expect(find.text('Urgent Story'), findsNothing);
      expect(find.text('Completed Story'), findsOneWidget);
    });
  });
}
