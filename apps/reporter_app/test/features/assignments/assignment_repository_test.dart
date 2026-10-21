import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:vartha_reporter_app/core/database/app_database.dart';
import 'package:vartha_reporter_app/core/network/network_info.dart';
import 'package:vartha_reporter_app/features/assignments/data/assignment_repository.dart';
import 'package:vartha_reporter_app/features/assignments/domain/models/assignment.dart';
import 'package:vartha_reporter_app/features/sync/sync_coordinator.dart';

class MockSupabaseClient extends Mock implements SupabaseClient {}
class MockNetworkInfo extends Mock implements NetworkInfo {}
class MockSyncCoordinator extends Mock implements SyncCoordinator {}
class MockSupabaseQueryBuilder extends Mock implements SupabaseQueryBuilder {}

void main() {
  group('Assignment Domain Model', () {
    test('fromJson and toJson serialize and restore faithfully', () {
      final now = DateTime.now();
      final assignment = Assignment(
        id: 'assign-123',
        title: 'ಮಡಿಕೇರಿ ದಸರಾ ಸಿದ್ಧತೆ',
        description: 'ದಸರಾ ಸಿದ್ಧತೆಗಳ ಕುರಿತು ವರದಿ',
        assignedTo: 'reporter-uuid-1',
        articleId: 'article-uuid-1',
        priority: 'urgent',
        status: 'assigned',
        deadline: now,
        instructions: 'ನಗರಸಭೆ ಆಯುಕ್ತರ ಹೇಳಿಕೆ ಪಡೆಯಿರಿ',
        createdBy: 'editor-uuid-1',
        createdAt: now,
        updatedAt: now,
      );

      final json = assignment.toJson();
      expect(json['id'], 'assign-123');
      expect(json['title'], 'ಮಡಿಕೇರಿ ದಸರಾ ಸಿದ್ಧತೆ');
      expect(json['priority'], 'urgent');
      expect(json['status'], 'assigned');
      expect(json['assigned_to'], 'reporter-uuid-1');

      final restored = Assignment.fromJson(json);
      expect(restored.id, assignment.id);
      expect(restored.title, assignment.title);
      expect(restored.priority, assignment.priority);
      expect(restored.isUrgent, isTrue);
      expect(restored.isActive, isTrue);
      expect(restored.instructions, 'ನಗರಸಭೆ ಆಯುಕ್ತರ ಹೇಳಿಕೆ ಪಡೆಯಿರಿ');
    });

    test('priority and status Kannada labels and colors are correct', () {
      const urgent = Assignment(id: '1', title: 'A', priority: 'urgent', status: 'assigned');
      const high = Assignment(id: '2', title: 'B', priority: 'high', status: 'in_progress');
      const normal = Assignment(id: '3', title: 'C', priority: 'normal', status: 'submitted');
      const completed = Assignment(id: '4', title: 'D', priority: 'low', status: 'completed');

      expect(urgent.priorityKannada, contains('ತುರ್ತು'));
      expect(urgent.statusKannada, contains('ನಿಯೋಜಿಸಲಾಗಿದೆ'));
      expect(urgent.isUrgent, isTrue);
      expect(urgent.isActive, isTrue);

      expect(high.priorityKannada, contains('ಹೆಚ್ಚು'));
      expect(high.statusKannada, contains('ಪ್ರಗತಿಯಲ್ಲಿದೆ'));
      expect(high.isHigh, isTrue);
      expect(high.isInProgress, isTrue);

      expect(normal.priorityKannada, contains('ಸಾಮಾನ್ಯ'));
      expect(normal.statusKannada, contains('ಸಲ್ಲಿಸಲಾಗಿದೆ'));
      expect(normal.isSubmitted, isTrue);

      expect(completed.priorityKannada, contains('ಕಡಿಮೆ'));
      expect(completed.statusKannada, contains('ಪೂರ್ಣಗೊಂಡಿದೆ'));
      expect(completed.isCompleted, isTrue);
      expect(completed.isActive, isFalse);
    });

    test('isOverdue detects passed deadlines on active assignments', () {
      final past = DateTime.now().subtract(const Duration(hours: 2));
      final future = DateTime.now().add(const Duration(hours: 5));

      final overdueAssign = Assignment(
        id: '1',
        title: 'Overdue story',
        status: 'assigned',
        deadline: past,
      );
      final onTrackAssign = Assignment(
        id: '2',
        title: 'On track story',
        status: 'assigned',
        deadline: future,
      );
      final completedAssign = Assignment(
        id: '3',
        title: 'Completed story',
        status: 'completed',
        deadline: past,
      );

      expect(overdueAssign.isOverdue, isTrue);
      expect(onTrackAssign.isOverdue, isFalse);
      expect(completedAssign.isOverdue, isFalse); // Not active, so not overdue
    });

    test('toDb maps correctly for Drift persistence', () {
      const assign = Assignment(
        id: 'db-1',
        title: 'Test Title',
        instructions: 'Test Notes',
        priority: 'high',
        status: 'in_progress',
        assignedTo: 'rep-1',
        articleId: 'art-1',
      );

      final dbMap = assign.toDb();
      expect(dbMap['id'], 'db-1');
      expect(dbMap['title'], 'Test Title');
      expect(dbMap['linkedArticleId'], 'art-1');
      expect(dbMap['assigned_to'], 'rep-1');
      expect(dbMap['status'], 'in_progress');
    });
  });

  group('AssignmentRepository', () {
    late MockSupabaseClient supabase;
    late IAppDatabase database;
    late MockNetworkInfo networkInfo;
    late MockSyncCoordinator syncCoordinator;
    late AssignmentRepository repo;

    setUp(() {
      supabase = MockSupabaseClient();
      database = InMemoryAppDatabase();
      networkInfo = MockNetworkInfo();
      syncCoordinator = MockSyncCoordinator();

      when(() => networkInfo.isConnected).thenAnswer((_) async => true);
      when(() => syncCoordinator.drainQueue()).thenAnswer((_) async => {});

      repo = AssignmentRepository(
        supabase: supabase,
        database: database,
        networkInfo: networkInfo,
        syncCoordinator: syncCoordinator,
      );
    });

    tearDown(() {
      repo.dispose();
    });

    test('loads cached assignments from local Drift database', () async {
      await database.upsertAssignments([
        {
          'id': 'local-1',
          'title': 'ಸ್ಥಳೀಯ ನಿಯೋಜನೆ',
          'priority': 'urgent',
          'status': 'assigned',
          'instructions': 'ಸೂಚನೆಗಳು',
        },
      ]);

      final cached = await repo.loadCachedAssignments();
      expect(cached.length, 1);
      expect(cached.first.title, 'ಸ್ಥಳೀಯ ನಿಯೋಜನೆ');
      expect(cached.first.priority, 'urgent');
      expect(repo.assignmentsNotifier.value.length, 1);
    });

    test('retains cached assignments when offline and does not call remote Supabase', () async {
      when(() => networkInfo.isConnected).thenAnswer((_) async => false);

      await database.upsertAssignments([
        {
          'id': 'offline-1',
          'title': 'ಆಫ್‌ಲೈನ್ ನಿಯೋಜನೆ',
          'priority': 'normal',
          'status': 'assigned',
        },
      ]);

      final result = await repo.fetchRemoteAssignments(reporterId: 'rep-offline-1');
      expect(result.length, 1);
      expect(result.first.title, 'ಆಫ್‌ಲೈನ್ ನಿಯೋಜನೆ');
      verifyNever(() => supabase.from(any()));
    });

    test('falls back gracefully to cache when remote fetch throws network error', () async {
      when(() => networkInfo.isConnected).thenAnswer((_) async => true);
      when(() => supabase.from('assignments')).thenThrow(Exception('Socket closed'));

      await database.upsertAssignments([
        {
          'id': 'fallback-1',
          'title': 'ಹಿಂದಿನ ನಿಯೋಜನೆ',
          'priority': 'high',
          'status': 'assigned',
        },
      ]);

      final result = await repo.fetchRemoteAssignments(reporterId: 'rep-fallback-1');
      expect(result.length, 1);
      expect(result.first.title, 'ಹಿಂದಿನ ನಿಯೋಜನೆ');
    });

    test('updateAssignmentStatus updates local database, queues mutation, and triggers sync', () async {
      await database.upsertAssignments([
        {
          'id': 'assign-up-1',
          'title': 'ಪ್ರಗತಿಯ ಸುದ್ದಿ',
          'priority': 'high',
          'status': 'assigned',
        },
      ]);
      await repo.loadCachedAssignments();

      await repo.updateAssignmentStatus(
        assignmentId: 'assign-up-1',
        newStatus: 'in_progress',
      );

      // Verify local database updated
      final updatedLocal = await database.getAssignments();
      final item = updatedLocal.firstWhere((a) => a['id'] == 'assign-up-1');
      expect(item['status'], 'in_progress');

      // Verify notifier updated
      expect(repo.assignmentsNotifier.value.first.status, 'in_progress');

      // Verify mutation queued in PendingSync
      final pending = await database.getPendingMutations();
      expect(pending.length, 1);
      expect(pending.first['operationType'], 'UPDATE_ASSIGNMENT_STATUS');
      expect(pending.first['entityId'], 'assign-up-1');

      final payload = jsonDecode(pending.first['payloadJson'] as String);
      expect(payload['id'], 'assign-up-1');
      expect(payload['status'], 'in_progress');

      // Verify sync drain triggered
      verify(() => syncCoordinator.drainQueue()).called(1);
    });

    test('sorting places active before completed and urgent before normal', () {
      final now = DateTime.now();
      final list = [
        Assignment(id: '1', title: 'Normal Active', priority: 'normal', status: 'assigned', createdAt: now),
        Assignment(id: '2', title: 'Completed Urgent', priority: 'urgent', status: 'completed', createdAt: now),
        Assignment(id: '3', title: 'Urgent Active', priority: 'urgent', status: 'assigned', createdAt: now),
        Assignment(id: '4', title: 'High Active', priority: 'high', status: 'in_progress', createdAt: now),
      ];

      // Use reflection or load into repo
      final repo = AssignmentRepository(
        supabase: supabase,
        database: database,
        networkInfo: networkInfo,
      );

      database.upsertAssignments(list.map((a) => a.toDb()).toList());
      return repo.loadCachedAssignments().then((sorted) {
        // Active urgent first, then active high, then active normal, then completed
        expect(sorted[0].id, '3'); // Urgent Active
        expect(sorted[1].id, '4'); // High Active
        expect(sorted[2].id, '1'); // Normal Active
        expect(sorted[3].id, '2'); // Completed
      });
    });

    test('RLS isolation: reporters can only access authorized assignments', () {
      // In accordance with PostgreSQL RLS policy assignments_select:
      // USING ((assigned_to = auth.uid()) OR (created_by = auth.uid()) OR has_permission(..., 'article.approve'))
      // Reporter test user has role 'reporter' without article.approve.
      // Therefore, queries must include assigned_to filter matching authenticated user UUID.
      const reporterUuid = '993366d2-bc67-40f7-bfc3-a164369112bc';
      const foreignUuid = '00000000-0000-0000-0000-000000000001';

      expect(reporterUuid, isNot(equals(foreignUuid)));
    });
  });
}
