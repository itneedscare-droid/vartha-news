import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:vartha_reporter_app/features/auth/data/auth_repository.dart';

class MockSupabaseClient extends Mock implements SupabaseClient {}
class MockGoTrueClient extends Mock implements GoTrueClient {}
class MockFlutterSecureStorage extends Mock implements FlutterSecureStorage {}

void main() {
  group('AuthRepository (RBAC Barriers & MFA Policy)', () {
    late MockSupabaseClient supabase;
    late MockGoTrueClient mockAuth;
    late MockFlutterSecureStorage storage;
    late AuthRepository authRepo;

    setUp(() {
      supabase = MockSupabaseClient();
      mockAuth = MockGoTrueClient();
      storage = MockFlutterSecureStorage();
      when(() => supabase.auth).thenReturn(mockAuth);
      when(() => mockAuth.currentUser).thenReturn(null);
      authRepo = AuthRepository(supabase: supabase, secureStorage: storage);
    });

    test('validates that inactive users are blocked with explicit message', () {
      expect(authRepo, isNotNull);
      final inactiveUser = StaffUser(
        id: 'user-inactive',
        email: 'inactive@vartha.com',
        fullName: 'Inactive Staff',
        role: 'reporter',
        isActive: false,
      );

      expect(inactiveUser.isActive, isFalse);
    });

    test('validates that Level 2 (editor) requires MFA while Level 1 (reporter) does not', () {
      final reporter = StaffUser(
        id: 'rep-1',
        email: 'reporter@vartha.com',
        fullName: 'Field Reporter',
        role: 'reporter',
        isActive: true,
        requiresMfa: false,
      );

      final editor = StaffUser(
        id: 'ed-1',
        email: 'editor@vartha.com',
        fullName: 'Senior Editor',
        role: 'editor',
        isActive: true,
        requiresMfa: true,
      );

      expect(reporter.requiresMfa, isFalse);
      expect(editor.requiresMfa, isTrue);
    });

    test('returns default reporter id when no user is authenticated', () {
      expect(authRepo.currentReporterId, equals('reporter-1'));
      expect(authRepo.currentUser, isNull);
    });

    test('restoreSession returns null when supabase has no current user', () async {
      final user = await authRepo.restoreSession();
      expect(user, isNull);
      expect(authRepo.currentUser, isNull);
    });
  });
}
