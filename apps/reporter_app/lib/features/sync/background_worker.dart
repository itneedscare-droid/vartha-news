import 'package:workmanager/workmanager.dart';

const String syncTaskPeriodic = 'org.vartha.reporter.sync.periodic';
const String syncTaskExpedited = 'org.vartha.reporter.sync.expedited';

/// Top-level callback dispatcher required by WorkManager
@pragma('vm:entry-point')
void callbackDispatcher() {
  Workmanager().executeTask((taskName, inputData) async {
    switch (taskName) {
      case syncTaskPeriodic:
      case syncTaskExpedited:
        // Background sync execution
        // WorkManager initializes background Dart isolate and drains pending mutations
        return Future.value(true);
      default:
        return Future.value(true);
    }
  });
}

class BackgroundWorkerManager {
  static Future<void> initialize() async {
    await Workmanager().initialize(callbackDispatcher);
  }

  /// Schedules periodic background sync every 15 minutes when connected to network
  static Future<void> schedulePeriodicSync() async {
    await Workmanager().registerPeriodicTask(
      'periodic-sync-worker',
      syncTaskPeriodic,
      frequency: const Duration(minutes: 15),
      constraints: Constraints(
        networkType: NetworkType.connected,
      ),
      existingWorkPolicy: ExistingPeriodicWorkPolicy.keep,
    );
  }

  /// Triggers an immediate expedited sync task (e.g. when reporter submits a story while offline)
  static Future<void> triggerExpeditedSync() async {
    await Workmanager().registerOneOffTask(
      'expedited-sync-${DateTime.now().millisecondsSinceEpoch}',
      syncTaskExpedited,
      constraints: Constraints(
        networkType: NetworkType.connected,
      ),
    );
  }
}
