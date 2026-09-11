import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:go_router/go_router.dart';
import 'core/constants/app_constants.dart';
import 'core/database/app_database.dart';
import 'core/di/injection_container.dart';
import 'core/theme/app_theme.dart';
import 'features/articles/presentation/article_composer_screen.dart';
import 'features/articles/presentation/drafts_dashboard_screen.dart';
import 'features/assignments/presentation/assignments_screen.dart';
import 'features/auth/data/auth_repository.dart';
import 'features/auth/presentation/login_screen.dart';
import 'features/media/services/audio_recorder_service.dart';
import 'features/media/services/camera_service.dart';
import 'features/media/services/document_service.dart';
import 'features/media/services/media_pipeline_service.dart';
import 'features/notifications/notification_service.dart';
import 'features/sync/background_worker.dart';
import 'features/sync/sync_coordinator.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Initialize Background Sync Worker
  try {
    await BackgroundWorkerManager.initialize();
    await BackgroundWorkerManager.schedulePeriodicSync();
  } catch (_) {
    // Graceful fallback in environments without Android WorkManager support
  }

  // Initialize Dependency Injection
  await initDependencies();

  // Pre-seed Kodagu categories into local database
  await _seedInitialCategories(sl<IAppDatabase>());

  // Initialize notifications
  final notifService = sl<NotificationService>();
  try {
    await notifService.initialize();
  } catch (_) {
    // Graceful fallback when Firebase is not initialized
  }

  runApp(const VarthaReporterApp());
}

Future<void> _seedInitialCategories(IAppDatabase db) async {
  final existing = await db.getCategories();
  if (existing.isEmpty) {
    await db.cacheCategories([
      {'id': 'cat-1', 'nameKn': 'ಜಿಲ್ಲಾ ಸುದ್ದಿ', 'nameEn': 'District News', 'slug': 'district-news', 'sortOrder': 1},
      {'id': 'cat-2', 'nameKn': 'ಮಡಿಕೇರಿ', 'nameEn': 'Madikeri', 'slug': 'madikeri', 'sortOrder': 2},
      {'id': 'cat-3', 'nameKn': 'ವಿರಾಜಪೇಟೆ', 'nameEn': 'Virajpet', 'slug': 'virajpet', 'sortOrder': 3},
      {'id': 'cat-4', 'nameKn': 'ಸೋಮವಾರಪೇಟೆ', 'nameEn': 'Somwarpet', 'slug': 'somwarpet', 'sortOrder': 4},
      {'id': 'cat-5', 'nameKn': 'ಕಾಫಿ & ಕೃಷಿ', 'nameEn': 'Coffee & Agriculture', 'slug': 'coffee-agriculture', 'sortOrder': 5},
      {'id': 'cat-6', 'nameKn': 'ಮಳೆ & ಹವಾಮಾನ', 'nameEn': 'Rain & Weather', 'slug': 'rain-weather', 'sortOrder': 6},
      {'id': 'cat-7', 'nameKn': 'ಪ್ರವಾಸೋದ್ಯಮ', 'nameEn': 'Tourism', 'slug': 'tourism', 'sortOrder': 7},
      {'id': 'cat-8', 'nameKn': 'ರಾಜಕೀಯ', 'nameEn': 'Politics', 'slug': 'politics', 'sortOrder': 8},
      {'id': 'cat-9', 'nameKn': 'ಅಪರಾಧ', 'nameEn': 'Crime', 'slug': 'crime', 'sortOrder': 9},
      {'id': 'cat-10', 'nameKn': 'ಕ್ರೀಡೆ', 'nameEn': 'Sports', 'slug': 'sports', 'sortOrder': 10},
    ]);
  }
}

class VarthaReporterApp extends StatefulWidget {
  const VarthaReporterApp({super.key});

  @override
  State<VarthaReporterApp> createState() => _VarthaReporterAppState();
}

class _VarthaReporterAppState extends State<VarthaReporterApp> {
  late final GoRouter _router;
  bool _isLoggedIn = false;

  @override
  void initState() {
    super.initState();
    _initRouter();
  }

  void _initRouter() {
    _router = GoRouter(
      initialLocation: '/',
      routes: [
        GoRoute(
          path: '/',
          builder: (context, state) {
            if (!_isLoggedIn) {
              return LoginScreen(
                authRepository: sl<AuthRepository>(),
                onLoginSuccess: () {
                  setState(() => _isLoggedIn = true);
                  _router.go('/drafts');
                },
              );
            }
            return DraftsDashboardScreen(
              database: sl<IAppDatabase>(),
              syncCoordinator: sl<SyncCoordinator>(),
              onOpenComposer: (article) {
                _router.push('/composer', extra: article);
              },
            );
          },
        ),
        GoRoute(
          path: '/drafts',
          builder: (context, state) => DraftsDashboardScreen(
            database: sl<IAppDatabase>(),
            syncCoordinator: sl<SyncCoordinator>(),
            onOpenComposer: (article) {
              _router.push('/composer', extra: article);
            },
          ),
        ),
        GoRoute(
          path: '/composer',
          builder: (context, state) {
            final article = state.extra as Map<String, dynamic>?;
            return ArticleComposerScreen(
              database: sl<IAppDatabase>(),
              cameraService: sl<CameraService>(),
              audioService: sl<AudioRecorderService>(),
              mediaPipeline: sl<MediaPipelineService>(),
              documentService: sl<DocumentService>(),
              currentReporterId: 'reporter-1',
              initialArticle: article,
              onSubmitted: () {
                _router.pop();
              },
            );
          },
        ),
        GoRoute(
          path: '/assignments',
          builder: (context, state) => AssignmentsScreen(
            database: sl<IAppDatabase>(),
            onStartReporting: (assignment) {
              _router.push('/composer', extra: {
                'id': 'draft-${DateTime.now().millisecondsSinceEpoch}',
                'title': assignment['title'],
                'contentPlain': assignment['instructions'] ?? '',
              });
            },
          ),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(
      title: AppConstants.appNameKn,
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      darkTheme: AppTheme.darkTheme,
      themeMode: ThemeMode.system,
      routerConfig: _router,
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      supportedLocales: const [
        Locale('kn', 'IN'),
        Locale('en', 'US'),
      ],
    );
  }
}
