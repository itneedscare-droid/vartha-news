import 'dart:convert';
import 'package:flutter/foundation.dart';
import '../constants/app_constants.dart';

/// Exception thrown when Supabase configuration validation fails.
class SupabaseConfigException implements Exception {
  final String message;

  const SupabaseConfigException(this.message);

  @override
  String toString() => 'SupabaseConfigException: $message';
}

/// Result of validating a Supabase backend configuration.
class SupabaseConfigValidationResult {
  final bool isValid;
  final String? errorMessage;
  final SupabaseConfig? config;

  const SupabaseConfigValidationResult.valid(this.config)
      : isValid = true,
        errorMessage = null;

  const SupabaseConfigValidationResult.invalid(this.errorMessage)
      : isValid = false,
        config = null;
}

/// Production-hardened Supabase backend configuration.
///
/// In release mode, the app requires explicitly supplied `--dart-define=SUPABASE_URL=...`
/// and `--dart-define=SUPABASE_ANON_KEY=...` pointing to an authoritative HTTPS endpoint.
///
/// Local development / emulator addresses, HTTP URLs, demo keys, and service role keys
/// are strictly rejected in release builds before initializing Supabase.
class SupabaseConfig {
  final String url;
  final String anonKey;

  const SupabaseConfig({
    required this.url,
    required this.anonKey,
  });

  /// Factory creating configuration from compile-time environment variables.
  ///
  /// In debug mode (`isReleaseMode: false`), if environment variables are not supplied,
  /// it falls back safely to [AppConstants.defaultSupabaseUrl] and [AppConstants.defaultSupabaseAnonKey].
  ///
  /// In release mode (`isReleaseMode: true`), it strictly requires explicitly provided variables
  /// and will never fall back to local demo configuration.
  factory SupabaseConfig.fromEnvironment({
    bool isReleaseMode = kReleaseMode,
  }) {
    const rawUrl = String.fromEnvironment('SUPABASE_URL');
    const rawKey = String.fromEnvironment('SUPABASE_ANON_KEY');

    final effectiveUrl = rawUrl.isNotEmpty
        ? rawUrl
        : (isReleaseMode ? '' : AppConstants.defaultSupabaseUrl);

    final effectiveKey = rawKey.isNotEmpty
        ? rawKey
        : (isReleaseMode ? '' : AppConstants.defaultSupabaseAnonKey);

    return SupabaseConfig(
      url: effectiveUrl,
      anonKey: effectiveKey,
    );
  }

  /// Validates the configuration according to deployment mode.
  SupabaseConfigValidationResult validate({required bool isReleaseMode}) {
    final trimmedUrl = url.trim();
    final trimmedKey = anonKey.trim();

    // Rule 5: Never include a service-role key in the mobile app (in ANY mode).
    if (isServiceRoleKey(trimmedKey)) {
      return const SupabaseConfigValidationResult.invalid(
        'Service role keys cannot be used in mobile client applications.',
      );
    }

    // In debug mode, allow local development endpoints and local demo credentials.
    if (!isReleaseMode) {
      if (trimmedUrl.isEmpty || trimmedKey.isEmpty) {
        return const SupabaseConfigValidationResult.invalid(
          'SUPABASE_URL and SUPABASE_ANON_KEY cannot be empty.',
        );
      }
      final uri = Uri.tryParse(trimmedUrl);
      if (uri == null || !uri.hasScheme || uri.host.isEmpty) {
        return const SupabaseConfigValidationResult.invalid(
          'SUPABASE_URL must be a valid URI.',
        );
      }
      return SupabaseConfigValidationResult.valid(this);
    }

    // Release mode validations:
    // Rule 2 & 4: Require explicitly supplied values, reject empty values
    if (trimmedUrl.isEmpty || trimmedKey.isEmpty) {
      return const SupabaseConfigValidationResult.invalid(
        'SUPABASE_URL and SUPABASE_ANON_KEY must be provided for release builds.',
      );
    }

    // Rule 4: Reject known local demo configuration
    if (trimmedUrl == AppConstants.defaultSupabaseUrl || isDemoKey(trimmedKey)) {
      return const SupabaseConfigValidationResult.invalid(
        'Default demo configuration is not permitted in release builds.',
      );
    }

    final uri = Uri.tryParse(trimmedUrl);
    if (uri == null || !uri.hasScheme || uri.host.isEmpty) {
      return const SupabaseConfigValidationResult.invalid(
        'SUPABASE_URL must be a valid URI.',
      );
    }

    // Rule 3: Release URL must use HTTPS
    if (uri.scheme.toLowerCase() != 'https') {
      return const SupabaseConfigValidationResult.invalid(
        'Release builds require a secure HTTPS Supabase URL.',
      );
    }

    // Rule 3: Must not point to localhost, 10.0.2.2, or another development endpoint
    if (isDevelopmentHost(uri.host)) {
      return const SupabaseConfigValidationResult.invalid(
        'Development and local emulator endpoints are not permitted in release builds.',
      );
    }

    return SupabaseConfigValidationResult.valid(this);
  }

  /// Convenience method that validates the configuration or throws [SupabaseConfigException].
  void validateOrThrow({required bool isReleaseMode}) {
    final result = validate(isReleaseMode: isReleaseMode);
    if (!result.isValid) {
      throw SupabaseConfigException(result.errorMessage!);
    }
  }

  /// Determines whether the given host is a local/development host.
  static bool isDevelopmentHost(String host) {
    final lower = host.toLowerCase().trim();
    if (lower == 'localhost' ||
        lower == '127.0.0.1' ||
        lower == '10.0.2.2' ||
        lower == '10.0.3.2' ||
        lower == '0.0.0.0' ||
        lower == '::1' ||
        lower == '[::1]') {
      return true;
    }
    if (lower.endsWith('.local') ||
        lower.endsWith('.localhost') ||
        lower.endsWith('.test') ||
        lower.endsWith('.example') ||
        lower.endsWith('.invalid')) {
      return true;
    }

    // 10.x.x.x
    if (RegExp(r'^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$').hasMatch(lower)) {
      return true;
    }
    // 172.16.x.x - 172.31.x.x
    final match172 =
        RegExp(r'^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$').firstMatch(lower);
    if (match172 != null) {
      final secondOctet = int.tryParse(match172.group(1)!);
      if (secondOctet != null && secondOctet >= 16 && secondOctet <= 31) {
        return true;
      }
    }
    // 192.168.x.x
    if (RegExp(r'^192\.168\.\d{1,3}\.\d{1,3}$').hasMatch(lower)) {
      return true;
    }
    // 169.254.x.x (link-local)
    if (RegExp(r'^169\.254\.\d{1,3}\.\d{1,3}$').hasMatch(lower)) {
      return true;
    }

    return false;
  }

  /// Checks whether a key matches known local demo keys or demo JWT issuers.
  static bool isDemoKey(String key) {
    final trimmed = key.trim();
    if (trimmed == AppConstants.defaultSupabaseAnonKey) {
      return true;
    }
    try {
      final parts = trimmed.split('.');
      if (parts.length == 3) {
        final normalized = base64Url.normalize(parts[1]);
        final payload = jsonDecode(utf8.decode(base64Url.decode(normalized)));
        if (payload is Map && payload['iss'] == 'supabase-demo') {
          return true;
        }
      }
    } catch (_) {
      // Ignore parse errors
    }
    return false;
  }

  /// Detects whether a key is or contains a Supabase service role key.
  static bool isServiceRoleKey(String key) {
    final trimmed = key.trim();
    if (trimmed.contains('service_role')) {
      return true;
    }
    try {
      final parts = trimmed.split('.');
      if (parts.length == 3) {
        final normalized = base64Url.normalize(parts[1]);
        final payload = jsonDecode(utf8.decode(base64Url.decode(normalized)));
        if (payload is Map) {
          final role = payload['role']?.toString();
          if (role == 'service_role') {
            return true;
          }
        }
      }
    } catch (_) {
      // Ignore parse errors
    }
    return false;
  }
}
