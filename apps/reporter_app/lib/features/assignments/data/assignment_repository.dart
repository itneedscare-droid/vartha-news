import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../core/database/app_database.dart';
import '../../../core/network/network_info.dart';
import '../../sync/sync_coordinator.dart';
import '../domain/models/assignment.dart';

class AssignmentRepository {
  final SupabaseClient supabase;
  final IAppDatabase database;
  final NetworkInfo networkInfo;
  final SyncCoordinator? syncCoordinator;

  final ValueNotifier<List<Assignment>> assignmentsNotifier =
      ValueNotifier<List<Assignment>>([]);

  AssignmentRepository({
    required this.supabase,
    required this.database,
    required this.networkInfo,
    this.syncCoordinator,
  });

  /// Loads cached assignments from local database
  Future<List<Assignment>> loadCachedAssignments() async {
    try {
      final rawList = await database.getAssignments();
      final assignments = rawList.map((m) => Assignment.fromJson(m)).toList();
      _sortByPriorityAndDeadline(assignments);
      assignmentsNotifier.value = assignments;
      return assignments;
    } catch (e) {
      debugPrint('[AssignmentRepository] Failed to read cached assignments: $e');
      return [];
    }
  }

  /// Fetches remote assignments from Supabase for the authenticated reporter.
  /// Enforces RLS and local offline caching in Drift SQLite database.
  Future<List<Assignment>> fetchRemoteAssignments({required String reporterId}) async {
    final isOnline = await networkInfo.isConnected;
    if (!isOnline) {
      return loadCachedAssignments();
    }

    try {
      // Query Supabase table 'assignments' filtered by assigned_to.
      // RLS policy assignments_select strictly ensures the reporter only sees their authorized rows.
      final response = await supabase
          .from('assignments')
          .select()
          .eq('assigned_to', reporterId)
          .order('created_at', ascending: false);

      final List<Assignment> remoteAssignments = (response as List<dynamic>)
          .map((item) => Assignment.fromJson(item as Map<String, dynamic>))
          .toList();

      // Persist into local Drift database for offline operation
      if (remoteAssignments.isNotEmpty) {
        await database.upsertAssignments(
          remoteAssignments.map((a) => a.toDb()).toList(),
        );
      }

      // Read back all stored assignments to merge with any local pending state
      final cached = await database.getAssignments();
      final all = cached.map((m) => Assignment.fromJson(m)).toList();
      _sortByPriorityAndDeadline(all);
      assignmentsNotifier.value = all;
      return all;
    } catch (e) {
      debugPrint('[AssignmentRepository] Remote fetch failed, falling back to cache: $e');
      return loadCachedAssignments();
    }
  }

  /// Updates assignment status locally and queues synchronization mutation
  Future<void> updateAssignmentStatus({
    required String assignmentId,
    required String newStatus,
  }) async {
    // 1. Immediately update local database for zero-latency UI response
    await database.updateAssignmentStatus(assignmentId, newStatus);

    // Update in-memory reactive notifier
    final currentList = List<Assignment>.from(assignmentsNotifier.value);
    final index = currentList.indexWhere((a) => a.id == assignmentId);
    if (index != -1) {
      currentList[index] = currentList[index].copyWith(
        status: newStatus,
        updatedAt: DateTime.now(),
      );
      assignmentsNotifier.value = currentList;
    }

    // 2. Queue mutation in SyncCoordinator
    final mutationPayload = {
      'id': assignmentId,
      'status': newStatus,
      'updated_at': DateTime.now().toIso8601String(),
    };

    final localOpId = 'sync-assign-${DateTime.now().millisecondsSinceEpoch}';
    await database.queueMutation({
      'localOpId': localOpId,
      'entityId': assignmentId,
      'operationType': 'UPDATE_ASSIGNMENT_STATUS',
      'payloadJson': jsonEncode(mutationPayload),
      'idempotencyKey': 'assign-status-$assignmentId-$newStatus',
      'status': 'pending',
      'retryCount': 0,
      'createdAt': DateTime.now().toIso8601String(),
    });

    // 3. Attempt sync if online
    final isOnline = await networkInfo.isConnected;
    if (isOnline) {
      await syncCoordinator?.drainQueue();
    }
  }

  void _sortByPriorityAndDeadline(List<Assignment> list) {
    const priorityWeight = {
      'urgent': 4,
      'high': 3,
      'normal': 2,
      'low': 1,
    };

    list.sort((a, b) {
      // 1. Sort active assignments before completed/cancelled
      if (a.isActive && !b.isActive) return -1;
      if (!a.isActive && b.isActive) return 1;

      // 2. Sort by priority weight descending (urgent > high > normal > low)
      final pA = priorityWeight[a.priority.toLowerCase()] ?? 0;
      final pB = priorityWeight[b.priority.toLowerCase()] ?? 0;
      if (pA != pB) return pB.compareTo(pA);

      // 3. Sort by deadline ascending (earliest deadline first)
      if (a.deadline != null && b.deadline != null) {
        return a.deadline!.compareTo(b.deadline!);
      }
      if (a.deadline != null) return -1;
      if (b.deadline != null) return 1;

      // 4. Fallback to createdAt descending
      final dateA = a.createdAt ?? DateTime.fromMillisecondsSinceEpoch(0);
      final dateB = b.createdAt ?? DateTime.fromMillisecondsSinceEpoch(0);
      return dateB.compareTo(dateA);
    });
  }

  void dispose() {
    assignmentsNotifier.dispose();
  }
}
