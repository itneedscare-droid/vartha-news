import 'package:flutter/material.dart';
import '../../../sync/sync_coordinator.dart';

class SyncStatusHeader extends StatelessWidget {
  final SyncProgress progress;
  final VoidCallback onRetryTap;

  const SyncStatusHeader({
    super.key,
    required this.progress,
    required this.onRetryTap,
  });

  @override
  Widget build(BuildContext context) {
    switch (progress.status) {
      case SyncStatus.synced:
        return Container(
          width: double.infinity,
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
          color: Colors.green.shade50,
          child: Row(
            children: [
              Icon(Icons.check_circle, color: Colors.green.shade700, size: 16),
              const SizedBox(width: 8),
              Text(
                'ಸರ್ವರ್‌ನೊಂದಿಗೆ ಸಿಂಕ್ ಆಗಿದೆ (Synced)',
                style: TextStyle(color: Colors.green.shade800, fontSize: 12, fontWeight: FontWeight.w500),
              ),
            ],
          ),
        );

      case SyncStatus.syncing:
        return Container(
          width: double.infinity,
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
          color: Colors.amber.shade50,
          child: Row(
            children: [
              SizedBox(
                width: 14,
                height: 14,
                child: CircularProgressIndicator(strokeWidth: 2, color: Colors.amber.shade800),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  progress.currentAction ?? 'ಸಿಂಕ್ ಆಗುತ್ತಿದೆ... (${progress.pendingCount} ಬಾಕಿ)',
                  style: TextStyle(color: Colors.amber.shade900, fontSize: 12, fontWeight: FontWeight.w500),
                  overflow: TextOverflow.ellipsis,
                ),
              ),
            ],
          ),
        );

      case SyncStatus.offline:
        return Container(
          width: double.infinity,
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
          color: Colors.blueGrey.shade50,
          child: Row(
            children: [
              Icon(Icons.cloud_off, color: Colors.blueGrey.shade700, size: 16),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  'ಆಫ್‌ಲೈನ್ ಮೋಡ್: ಬದಲಾವಣೆಗಳು ಸಾಧನದಲ್ಲಿ ಸುರಕ್ಷಿತವಾಗಿವೆ.',
                  style: TextStyle(color: Colors.blueGrey.shade800, fontSize: 12),
                  overflow: TextOverflow.ellipsis,
                ),
              ),
            ],
          ),
        );

      case SyncStatus.error:
        return Container(
          width: double.infinity,
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
          color: Colors.red.shade50,
          child: Row(
            children: [
              Icon(Icons.warning_amber_rounded, color: Colors.red.shade700, size: 16),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  progress.errorMessage ?? 'ಸಿಂಕ್ ವಿಫಲವಾಗಿದೆ',
                  style: TextStyle(color: Colors.red.shade800, fontSize: 12),
                  overflow: TextOverflow.ellipsis,
                ),
              ),
              TextButton(
                onPressed: onRetryTap,
                style: TextButton.styleFrom(padding: EdgeInsets.zero, visualDensity: VisualDensity.compact),
                child: const Text('ಮರುಪ್ರಯತ್ನಿಸಿ', style: TextStyle(fontSize: 12)),
              ),
            ],
          ),
        );
    }
  }
}
