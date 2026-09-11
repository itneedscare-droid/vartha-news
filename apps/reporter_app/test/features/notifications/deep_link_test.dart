import 'package:flutter_test/flutter_test.dart';
import 'package:vartha_reporter_app/features/notifications/notification_service.dart';

void main() {
  group('NotificationService (Decoupled Deep-Linking)', () {
    test('parses new assignment payload and generates assignment deep link', () {
      final payload = NotificationService.parseRemoteMessage(
        {
          'type': 'assignment_new',
          'entity_id': 'asgn-456',
        },
        'ಹೊಸ ವರದಿ ನಿಯೋಜನೆ',
        'ಮಡಿಕೇರಿ ಮಳೆ ವಿವರ ಸಂಗ್ರಹಿಸಿ',
      );

      expect(payload.type, equals(NotificationType.newAssignment));
      expect(payload.entityId, equals('asgn-456'));
      expect(payload.deepLink, equals('/assignments/asgn-456'));
      expect(payload.title, equals('ಹೊಸ ವರದಿ ನಿಯೋಜನೆ'));
    });

    test('parses changes requested payload and generates article edit deep link', () {
      final payload = NotificationService.parseRemoteMessage(
        {
          'type': 'article_changes_requested',
          'entity_id': 'art-789',
        },
        'ಬದಲಾವಣೆ ಅಗತ್ಯವಿದೆ',
        'ದಯವಿಟ್ಟು ಸ್ಥಳೀಯ ಅಧಿಕಾರಿಗಳ ಹೇಳಿಕೆ ಸೇರಿಸಿ',
      );

      expect(payload.type, equals(NotificationType.changesRequested));
      expect(payload.entityId, equals('art-789'));
      expect(payload.deepLink, equals('/articles/art-789/edit'));
    });

    test('handles fallback to general drafts route for unknown notification types', () {
      final payload = NotificationService.parseRemoteMessage(
        {},
        '',
        'ಸಾಮಾನ್ಯ ಅಧಿಸೂಚನೆ',
      );

      expect(payload.type, equals(NotificationType.systemAlert));
      expect(payload.deepLink, equals('/drafts'));
    });
  });
}
