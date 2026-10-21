import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:go_router/go_router.dart';
import 'core/config/configuration_error_app.dart';
import 'core/config/supabase_config.dart';
import 'core/constants/app_constants.dart';
import 'core/database/app_database.dart';
import 'core/di/injection_container.dart';
import 'core/theme/app_theme.dart';
import 'features/articles/data/article_repository.dart';
import 'features/articles/presentation/article_composer_screen.dart';
import 'features/articles/presentation/drafts_dashboard_screen.dart';
import 'features/assignments/data/assignment_repository.dart';
import 'features/assignments/presentation/assignments_screen.dart';
import 'features/auth/data/auth_repository.dart';
import 'features/auth/presentation/login_screen.dart';
import 'features/branding/data/branding_repository.dart';
import 'features/categories/data/category_repository.dart';
import 'features/dashboard/presentation/home_dashboard_screen.dart';
import 'features/media/services/audio_recorder_service.dart';
import 'features/media/services/camera_service.dart';
import 'features/media/services/document_service.dart';
import 'features/media/services/media_pipeline_service.dart';
import 'features/navigation/newsroom_shell.dart';
import 'features/notifications/notification_service.dart';
import 'features/profile/presentation/profile_screen.dart';
import 'features/sync/background_worker.dart';
import 'features/sync/sync_coordinator.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Validate backend configuration before initializing services
  final config = SupabaseConfig.fromEnvironment();
  final validation = config.validate(isReleaseMode: kReleaseMode);

  if (!validation.isValid) {
    runApp(ConfigurationErrorApp(errorMessage: validation.errorMessage!));
    return;
  }

  // Initialize Background Sync Worker
  try {
    await BackgroundWorkerManager.initialize();
    await BackgroundWorkerManager.schedulePeriodicSync();
  } catch (_) {
    // Graceful fallback in environments without Android WorkManager support
  }

  // Initialize Dependency Injection
  await initDependencies(config: config);

  // Initialize Publication Branding Synchronization (restore cache & fetch in background)
  final brandingRepo = sl<BrandingRepository>();
  try {
    await brandingRepo.initialize();
    unawaited(brandingRepo.fetchLatest());
  } catch (_) {
    // Non-fatal fallback to defaults
  }

  // Initialize Authoritative Category Synchronization (restore cache & fetch from Supabase)
  final categoryRepo = sl<CategoryRepository>();
  try {
    await categoryRepo.initialize();
  } catch (_) {
    // Non-fatal fallback to cached categories
  }

  // Initialize notifications
  final notifService = sl<NotificationService>();
  try {
    await notifService.initialize();
  } catch (_) {
    // Graceful fallback when Firebase is not initialized
  }

  runApp(const VarthaReporterApp());
}

// Authoritative categories are synchronized dynamically from Supabase public.categories
// via CategoryRepository.initialize() with local SQLite & secure storage caching.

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
    _isLoggedIn = sl<AuthRepository>().currentUser != null;
    _initRouter();
    _restoreSessionAsync();
  }

  Future<void> _restoreSessionAsync() async {
    final user = await sl<AuthRepository>().restoreSession();
    if (mounted && user != null && !_isLoggedIn) {
      setState(() {
        _isLoggedIn = true;
      });
      _router.go('/home');
    }
  }

  void _initRouter() {
    _router = GoRouter(
      initialLocation: _isLoggedIn ? '/home' : '/login',
      routes: [
        GoRoute(
          path: '/login',
          builder: (context, state) => LoginScreen(
            authRepository: sl<AuthRepository>(),
            onLoginSuccess: () {
              setState(() => _isLoggedIn = true);
              _router.go('/home');
            },
          ),
        ),
        // Modern Newsroom Persistent Navigation Shell
        StatefulShellRoute.indexedStack(
          builder: (context, state, navigationShell) {
            return NewsroomShell(navigationShell: navigationShell);
          },
          branches: [
            // Branch 0: Home Dashboard
            StatefulShellBranch(
              routes: [
                GoRoute(
                  path: '/home',
                  builder: (context, state) => HomeDashboardScreen(
                    database: sl<IAppDatabase>(),
                    syncCoordinator: sl<SyncCoordinator>(),
                    authRepository: sl<AuthRepository>(),
                    onNewArticle: () => _router.push('/composer'),
                    onViewArticles: () => _router.go('/articles'),
                    onViewAssignments: () => _router.go('/assignments'),
                    onOpenArticle: (article) => _router.push('/composer', extra: article),
                  ),
                ),
              ],
            ),
            // Branch 1: My Articles (Drafts & Stories)
            StatefulShellBranch(
              routes: [
                GoRoute(
                  path: '/articles',
                  builder: (context, state) => DraftsDashboardScreen(
                    database: sl<IAppDatabase>(),
                    syncCoordinator: sl<SyncCoordinator>(),
                    articleRepository: sl<ArticleRepository>(),
                    authRepository: sl<AuthRepository>(),
                    onOpenComposer: (article) {
                      _router.push('/composer', extra: article);
                    },
                  ),
                ),
              ],
            ),
            // Branch 2: Assignments
            StatefulShellBranch(
              routes: [
                GoRoute(
                  path: '/assignments',
                  builder: (context, state) => AssignmentsScreen(
                    database: sl<IAppDatabase>(),
                    assignmentRepository: sl<AssignmentRepository>(),
                    authRepository: sl<AuthRepository>(),
                    onStartReporting: (assignment) {
                      _router.push('/composer', extra: {
                        'id': 'draft-${DateTime.now().millisecondsSinceEpoch}',
                        'title': assignment['title'],
                        'contentPlain': assignment['instructions'] ?? assignment['description'] ?? '',
                        'priority': assignment['priority'] ?? 'normal',
                        'assignmentId': assignment['id'],
                        'assignmentTitle': assignment['title'],
                      });
                    },
                  ),
                ),
              ],
            ),
            // Branch 3: Profile & Settings
            StatefulShellBranch(
              routes: [
                GoRoute(
                  path: '/profile',
                  builder: (context, state) => ProfileScreen(
                    authRepository: sl<AuthRepository>(),
                    database: sl<IAppDatabase>(),
                    syncCoordinator: sl<SyncCoordinator>(),
                    onLogout: () {
                      setState(() => _isLoggedIn = false);
                      _router.go('/login');
                    },
                  ),
                ),
              ],
            ),
          ],
        ),
        // Dedicated Composer Route (Outside the shell so full viewport is available)
        GoRoute(
          path: '/composer',
          builder: (context, state) {
            final article = state.extra as Map<String, dynamic>?;
            final currentReporterId = sl<AuthRepository>().currentReporterId;
            return ArticleComposerScreen(
              database: sl<IAppDatabase>(),
              categoryRepository: sl<CategoryRepository>(),
              cameraService: sl<CameraService>(),
              audioService: sl<AudioRecorderService>(),
              mediaPipeline: sl<MediaPipelineService>(),
              documentService: sl<DocumentService>(),
              currentReporterId: currentReporterId,
              initialArticle: article,
              onSubmitted: () {
                _router.pop();
              },
            );
          },
        ),
        // Aliases and Deep Link Redirects
        GoRoute(
          path: '/',
          redirect: (context, state) => _isLoggedIn ? '/home' : '/login',
        ),
        GoRoute(
          path: '/drafts',
          redirect: (context, state) => '/articles',
        ),
        GoRoute(
          path: '/assignments/:id',
          redirect: (context, state) => '/assignments',
        ),
        GoRoute(
          path: '/articles/:id/edit',
          redirect: (context, state) => '/composer',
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
