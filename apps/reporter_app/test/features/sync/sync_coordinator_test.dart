import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:vartha_reporter_app/core/database/app_database.dart';
import 'package:vartha_reporter_app/core/network/network_info.dart';
import 'package:vartha_reporter_app/features/sync/sync_coordinator.dart';

class MockNetworkInfo extends Mock implements NetworkInfo {}
class MockSupabaseClient extends Mock implements SupabaseClient {}

void main() {
  group('SyncCoordinator (Offline-First Sync Engine)', () {
    late InMemoryAppDatabase db;
    late MockNetworkInfo networkInfo;
    late MockSupabaseClient supabase;
    late SyncCoordinator coordinator;

    setUp(() {
      db = InMemoryAppDatabase();
      networkInfo = MockNetworkInfo();
      supabase = MockSupabaseClient();
      when(() => networkInfo.onStatusChanged).thenAnswer((_) => const Stream.empty());
      when(() => networkInfo.isConnected).thenAnswer((_) async => true);

      coordinator = SyncCoordinator(
        database: db,
        networkInfo: networkInfo,
        supabase: supabase,
      );
    });

    test('calculates exponential backoff delay correctly', () {
      expect(coordinator.calculateBackoff(0), equals(Duration.zero));
      expect(coordinator.calculateBackoff(1), equals(const Duration(seconds: 4)));
      expect(coordinator.calculateBackoff(2), equals(const Duration(seconds: 8)));
      expect(coordinator.calculateBackoff(3), equals(const Duration(seconds: 16)));
      expect(coordinator.calculateBackoff(4), equals(const Duration(seconds: 32)));
      // Capped at 300 seconds
      expect(coordinator.calculateBackoff(10).inSeconds, lessThanOrEqualTo(300));
    });

    test('retains failed mutations in queue with error and retry time', () async {
      await db.queueMutation({
        'localOpId': 'op-fail-1',
        'entityId': 'art-fail-1',
        'operationType': 'CREATE_ARTICLE',
        'payloadJson': '{"id": "art-fail-1", "title": "Test"}',
        'idempotencyKey': 'idem-fail-1',
        'retryCount': 0,
        'status': 'pending',
        'createdAt': DateTime.now().toIso8601String(),
      });

      // Simulate execution failure
      final backoff = coordinator.calculateBackoff(1);
      final nextAttempt = DateTime.now().add(backoff);
      await db.updateMutationStatus('op-fail-1', 'failed', error: 'Network timeout', nextRetry: nextAttempt);

      final mutations = await db.getPendingMutations();
      expect(mutations.length, equals(1));
      expect(mutations.first['status'], equals('failed'));
      expect(mutations.first['retryCount'], equals(1));
      expect(mutations.first['lastError'], equals('Network timeout'));
    });
  });
}
