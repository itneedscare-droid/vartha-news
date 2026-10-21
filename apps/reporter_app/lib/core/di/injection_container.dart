import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:get_it/get_it.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../config/supabase_config.dart';
import '../database/app_database.dart';
import '../network/network_info.dart';
import '../../features/articles/data/article_repository.dart';
import '../../features/assignments/data/assignment_repository.dart';
import '../../features/auth/data/auth_repository.dart';
import '../../features/branding/data/branding_repository.dart';
import '../../features/categories/data/category_repository.dart';
import '../../features/media/services/audio_recorder_service.dart';
import '../../features/media/services/camera_service.dart';
import '../../features/media/services/document_service.dart';
import '../../features/media/services/media_pipeline_service.dart';
import '../../features/media/services/resumable_upload_service.dart';
import '../../features/notifications/notification_service.dart';
import '../../features/sync/sync_coordinator.dart';
import '../../features/ai/services/ai_newsroom_service.dart';

final sl = GetIt.instance;

Future<void> initDependencies({
  IAppDatabase? mockDatabase,
  SupabaseClient? mockSupabase,
  NetworkInfo? mockNetworkInfo,
  SupabaseConfig? config,
  bool isReleaseMode = kReleaseMode,
}) async {
  // External clients
  SupabaseClient supabase;
  if (mockSupabase != null) {
    supabase = mockSupabase;
  } else {
    try {
      supabase = Supabase.instance.client;
    } catch (_) {
      final effectiveConfig =
          config ?? SupabaseConfig.fromEnvironment(isReleaseMode: isReleaseMode);
      effectiveConfig.validateOrThrow(isReleaseMode: isReleaseMode);

      await Supabase.initialize(
        url: effectiveConfig.url,
        // ignore: deprecated_member_use
        anonKey: effectiveConfig.anonKey,
      );
      supabase = Supabase.instance.client;
    }
  }
  sl.registerLazySingleton<SupabaseClient>(() => supabase);

  const storage = FlutterSecureStorage();
  sl.registerLazySingleton<FlutterSecureStorage>(() => storage);

  final connectivity = Connectivity();
  final networkInfo = mockNetworkInfo ?? NetworkInfoImpl(connectivity: connectivity);
  sl.registerLazySingleton<NetworkInfo>(() => networkInfo);

  // Database
  final database = mockDatabase ?? InMemoryAppDatabase();
  sl.registerLazySingleton<IAppDatabase>(() => database);

  // Repositories & Services
  sl.registerLazySingleton<AuthRepository>(() => AuthRepository(
        supabase: sl(),
        secureStorage: sl(),
      ));

  sl.registerLazySingleton<BrandingRepository>(() => BrandingRepository(
        supabase: sl(),
        secureStorage: sl(),
        networkInfo: sl(),
      ));

  sl.registerLazySingleton<CategoryRepository>(() => CategoryRepository(
        supabase: sl(),
        database: sl(),
        networkInfo: sl(),
        secureStorage: sl(),
      ));

  sl.registerLazySingleton<SyncCoordinator>(() => SyncCoordinator(
        database: sl(),
        networkInfo: sl(),
        supabase: sl(),
      ));

  sl.registerLazySingleton<AssignmentRepository>(() => AssignmentRepository(
        supabase: sl(),
        database: sl(),
        networkInfo: sl(),
        syncCoordinator: sl(),
      ));

  sl.registerLazySingleton<ArticleRepository>(() => ArticleRepository(
        supabase: sl(),
        database: sl(),
        networkInfo: sl(),
        syncCoordinator: sl(),
        secureStorage: sl(),
      ));

  sl.registerLazySingleton<CameraService>(() => CameraService());

  sl.registerLazySingleton<AudioRecorderService>(() => AudioRecorderService());

  sl.registerLazySingleton<MediaPipelineService>(() => MediaPipelineService(
        database: sl(),
      ));

  sl.registerLazySingleton<DocumentService>(() => DocumentService(
        database: sl(),
      ));

  sl.registerLazySingleton<ResumableUploadService>(() => ResumableUploadService(
        supabase: sl(),
        database: sl(),
      ));

  sl.registerLazySingleton<NotificationService>(() => NotificationService(
        supabase: sl(),
      ));

  sl.registerLazySingleton<AINewsroomService>(() => AINewsroomService(
        supabase: sl(),
        networkInfo: sl(),
        database: sl(),
      ));
}
