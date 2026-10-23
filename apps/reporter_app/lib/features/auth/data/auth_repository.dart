import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

class StaffUser {
  final String id;
  final String email;
  final String fullName;
  final String role; // reporter, editor
  final bool isActive;
  final bool requiresMfa;

  StaffUser({
    required this.id,
    required this.email,
    required this.fullName,
    required this.role,
    required this.isActive,
    this.requiresMfa = false,
  });
}

class AuthResult {
  final bool isSuccess;
  final StaffUser? user;
  final bool needsMfaChallenge;
  final String? mfaFactorId;
  final String? errorMessage;

  AuthResult({
    required this.isSuccess,
    this.user,
    this.needsMfaChallenge = false,
    this.mfaFactorId,
    this.errorMessage,
  });
}

class AuthRepository {
  final SupabaseClient supabase;
  final FlutterSecureStorage secureStorage;

  static const String _keySession = 'vartha_staff_session';
  static const String _keyUserRole = 'vartha_staff_role';

  StaffUser? _currentUser;
  StaffUser? get currentUser => _currentUser;
  String get currentReporterId => _currentUser?.id ?? supabase.auth.currentUser?.id ?? 'reporter-1';

  AuthRepository({
    required this.supabase,
    required this.secureStorage,
  });

  /// Restores active session on app launch
  Future<StaffUser?> restoreSession() async {
    try {
      final user = supabase.auth.currentUser;
      if (user == null) {
        _currentUser = null;
        return null;
      }

      // Barrier 0: Temporary password enforcement
      if (user.appMetadata['must_reset_password'] == true) {
        await supabase.auth.signOut();
        _currentUser = null;
        return null;
      }

      // Try fetching live profile from Supabase
      try {
        final profile = await supabase
            .from('profiles')
            .select('id, email, full_name, role, is_active')
            .eq('id', user.id)
            .maybeSingle();

        if (profile != null && profile['is_active'] == true) {
          final role = profile['role'] as String? ?? 'reporter';
          _currentUser = StaffUser(
            id: user.id,
            email: user.email ?? '',
            fullName: profile['full_name'] as String? ?? user.email ?? '',
            role: role,
            isActive: true,
          );
          await secureStorage.write(key: _keyUserRole, value: role);
          return _currentUser;
        }
      } catch (_) {
        // Network or offline: fall back to cached session metadata
      }

      // Offline fallback if Supabase user exists in local session
      final cachedRole = await secureStorage.read(key: _keyUserRole) ?? 'reporter';
      _currentUser = StaffUser(
        id: user.id,
        email: user.email ?? '',
        fullName: user.userMetadata?['full_name'] as String? ?? user.email ?? 'ವರದಿಗಾರ',
        role: cachedRole,
        isActive: true,
      );
      return _currentUser;
    } catch (_) {
      _currentUser = null;
      return null;
    }
  }

  /// Authenticates staff user, verifies active status, enforces role boundaries, and evaluates MFA
  Future<AuthResult> login({
    required String email,
    required String password,
  }) async {
    try {
      // 1. Supabase Auth authentication
      final authResponse = await supabase.auth.signInWithPassword(
        email: email.trim(),
        password: password,
      );

      final user = authResponse.user;
      if (user == null) {
        return AuthResult(
          isSuccess: false,
          errorMessage: 'ದೃಢೀಕರಣ ವಿಫಲವಾಗಿದೆ (Authentication failed)',
        );
      }

      // Barrier 0: Temporary password enforcement
      final mustResetPassword = user.appMetadata['must_reset_password'] == true;
      if (mustResetPassword) {
        await supabase.auth.signOut();
        return AuthResult(
          isSuccess: false,
          errorMessage: 'ತಾತ್ಕಾಲಿಕ ಪಾಸ್‌ವರ್ಡ್ ಬದಲಾಯಿಸುವುದು ಕಡ್ಡಾಯವಾಗಿದೆ. ದಯವಿಟ್ಟು ವೆಬ್ ಪೋರ್ಟಲ್‌ನಲ್ಲಿ ಲಾಗಿನ್ ಆಗಿ ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ ಹೊಂದಿಸಿ. (Temporary password must be changed before accessing the app. Please reset your password on the web newsroom portal.)',
        );
      }

      // 2. Fetch profile from database to verify active status and editorial role
      final profile = await supabase
          .from('profiles')
          .select('id, email, full_name, role, is_active')
          .eq('id', user.id)
          .maybeSingle();

      if (profile == null) {
        await supabase.auth.signOut();
        return AuthResult(
          isSuccess: false,
          errorMessage: 'ಸಿಬ್ಬಂದಿ ವಿವರ ಕಂಡುಬಂದಿಲ್ಲ (Staff profile not found)',
        );
      }

      final isActive = profile['is_active'] as bool? ?? false;
      final role = profile['role'] as String? ?? 'anon';
      final fullName = profile['full_name'] as String? ?? user.email ?? '';

      // Barrier 1: Inactive account rejection
      if (!isActive) {
        await supabase.auth.signOut();
        return AuthResult(
          isSuccess: false,
          errorMessage: 'ಖಾತೆಯನ್ನು ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಲಾಗಿದೆ. ಸಂಪಾದಕರನ್ನು ಸಂಪರ್ಕಿಸಿ (Account deactivated. Contact Chief Editor)',
        );
      }

      // Barrier 2: Role check - ONLY Level 1 Reporter and Level 2 Editor are allowed
      if (role != 'reporter' && role != 'editor' && role != 'chief_editor') {
        await supabase.auth.signOut();
        return AuthResult(
          isSuccess: false,
          errorMessage: 'ಕೇವಲ ಸುದ್ದಿಮನೆ ಸಿಬ್ಬಂದಿಗೆ ಮಾತ್ರ ಪ್ರವೇಶವಿದೆ (Newsroom staff only)',
        );
      }

      // 3. MFA Evaluation in accordance with Phase 1 decisions:
      // Level 2 (Editor) requires MFA. Level 1 (Reporter) does not initially require MFA.
      if (role == 'editor' || role == 'chief_editor') {
        final mfaFactors = await supabase.auth.mfa.listFactors();
        final verifiedFactors = mfaFactors.totp.where((f) => f.status == FactorStatus.verified).toList();

        if (verifiedFactors.isNotEmpty) {
          final factorId = verifiedFactors.first.id;
          // Prompt for TOTP verification
          return AuthResult(
            isSuccess: false,
            needsMfaChallenge: true,
            mfaFactorId: factorId,
            user: StaffUser(
              id: user.id,
              email: user.email ?? '',
              fullName: fullName,
              role: role,
              isActive: isActive,
              requiresMfa: true,
            ),
          );
        }
      }

      // Persist session securely for offline access
      await secureStorage.write(key: _keySession, value: authResponse.session?.accessToken ?? '');
      await secureStorage.write(key: _keyUserRole, value: role);

      final staffUser = StaffUser(
        id: user.id,
        email: user.email ?? '',
        fullName: fullName,
        role: role,
        isActive: isActive,
      );
      _currentUser = staffUser;

      return AuthResult(
        isSuccess: true,
        user: staffUser,
      );
    } catch (e) {
      return AuthResult(
        isSuccess: false,
        errorMessage: 'ಲಾಗಿನ್ ದೋಷ: ${e.toString()}',
      );
    }
  }

  /// Verifies MFA TOTP code for Level 2 users
  Future<AuthResult> verifyMfaCode({
    required String factorId,
    required String totpCode,
    required StaffUser user,
  }) async {
    try {
      final challenge = await supabase.auth.mfa.challenge(factorId: factorId);
      final verifyRes = await supabase.auth.mfa.verify(
        factorId: factorId,
        challengeId: challenge.id,
        code: totpCode.trim(),
      );

      if (verifyRes.accessToken.isNotEmpty) {
        await secureStorage.write(key: _keyUserRole, value: user.role);
        _currentUser = user;
        return AuthResult(
          isSuccess: true,
          user: user,
        );
      } else {
        return AuthResult(
          isSuccess: false,
          errorMessage: 'ತಪ್ಪು MFA ಕೋಡ್ (Invalid MFA code)',
        );
      }
    } catch (e) {
      return AuthResult(
        isSuccess: false,
        errorMessage: 'MFA ಪರಿಶೀಲನೆ ವಿಫಲವಾಗಿದೆ: ${e.toString()}',
      );
    }
  }

  /// Signs out and clears secure storage
  Future<void> logout() async {
    try {
      await supabase.auth.signOut();
    } catch (_) {}
    _currentUser = null;
    await secureStorage.delete(key: _keySession);
    await secureStorage.delete(key: _keyUserRole);
  }
}
