/// Global constants for the Vartha Reporter Application
class AppConstants {
  // Application Information
  static const String appNameKn = 'ವಾರ್ತಾ ವರದಿಗಾರ';
  static const String appNameEn = 'Vartha Reporter';
  static const String appVersion = '1.0.0';

  // Branding Colors
  static const int primaryColorValue = 0xFF1A365D; // Deep Navy
  static const int secondaryColorValue = 0xFFE53E3E; // Crimson Red
  static const int surfaceColorValue = 0xFFF7FAFC; // Soft Off-White
  static const int darkSurfaceColorValue = 0xFF1A202C; // Field Dark Mode

  // Supabase Storage Buckets
  // In accordance with Phase 4 EXIF policy:
  // - publicProcessedBucket contains web-optimized files with all EXIF stripped
  // - privateOriginalBucket contains uncompressed archival copies with metadata
  static const String publicProcessedBucket = 'media-processed';
  static const String privateOriginalBucket = 'media-originals';

  // Media Capture Limits
  static const int maxImageSizeBytes = 20 * 1024 * 1024; // 20 MB
  static const int maxVideoSizeBytes = 100 * 1024 * 1024; // 100 MB
  static const int maxAudioDurationSeconds = 1800; // 30 minutes
  static const int targetImageQuality = 85; // Compression quality
  static const int targetImageWidth = 1920; // Max width for public variant

  // Offline Sync Configuration
  static const int maxSyncRetries = 5;
  static const int initialBackoffSeconds = 2;
  static const int maxBackoffSeconds = 300; // 5 minutes
  static const Duration periodicSyncInterval = Duration(minutes: 15);
  static const Duration autoSaveDebounce = Duration(milliseconds: 500);

  // Deep Link Schemes
  static const String deepLinkScheme = 'varthareporter';
  static const String deepLinkHost = 'app';

  // Supabase Local Development Configuration (Android Emulator -> Host)
  // NOTE: These fallbacks are permitted ONLY in debug builds (isReleaseMode: false).
  // Release builds strictly require explicit HTTPS SUPABASE_URL and production SUPABASE_ANON_KEY.
  static const String defaultSupabaseUrl = 'http://10.0.2.2:64321';
  static const String defaultSupabaseAnonKey =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
}
