import 'dart:async';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

enum NotificationType {
  newAssignment,
  changesRequested,
  articlePublished,
  systemAlert,
}

class PushPayload {
  final NotificationType type;
  final String? entityId;
  final String title;
  final String body;
  final String deepLink;

  PushPayload({
    required this.type,
    this.entityId,
    required this.title,
    required this.body,
    required this.deepLink,
  });
}

/// Staff Push Notification Service
/// Complies with Phase 4 User Review Decision Q1:
/// - Gracefully degrades when Firebase is not configured (offline/dev mode)
/// - Does not fake production FCM APIs
/// - Provides decoupled deep-link router testable without live FCM
class NotificationService {
  final SupabaseClient supabase;
  bool _isFirebaseConfigured = false;
  bool get isFirebaseConfigured => _isFirebaseConfigured;

  final StreamController<PushPayload> _deepLinkController =
      StreamController<PushPayload>.broadcast();
  Stream<PushPayload> get deepLinkStream => _deepLinkController.stream;

  NotificationService({required this.supabase});

  /// Initializes notifications, checking Firebase availability
  Future<void> initialize() async {
    try {
      // Check if Firebase is initialized
      if (Firebase.apps.isNotEmpty) {
        _isFirebaseConfigured = true;
        _setupFcmHandlers();
      }
    } catch (e) {
      // Firebase not configured; degrade gracefully without crashing
      _isFirebaseConfigured = false;
    }
  }

  void _setupFcmHandlers() {
    // Request permission for push notifications (Android 13+)
    FirebaseMessaging.instance.requestPermission();

    // Listen to foreground notifications
    FirebaseMessaging.onMessage.listen((RemoteMessage message) {
      final payload = parseRemoteMessage(message.data, message.notification?.title ?? '', message.notification?.body ?? '');
      _deepLinkController.add(payload);
    });

    // Handle notification click when app is opened from background
    FirebaseMessaging.onMessageOpenedApp.listen((RemoteMessage message) {
      final payload = parseRemoteMessage(message.data, message.notification?.title ?? '', message.notification?.body ?? '');
      _deepLinkController.add(payload);
    });
  }

  /// Registers device FCM token into Supabase push_subscriptions table
  Future<void> registerDeviceToken() async {
    if (!_isFirebaseConfigured) return;

    try {
      final token = await FirebaseMessaging.instance.getToken();
      final user = supabase.auth.currentUser;

      if (token != null && user != null) {
        await supabase.from('push_subscriptions').upsert({
          'user_id': user.id,
          'fcm_token': token,
          'device_type': 'android',
          'channel': 'staff', // Staff channel strictly separated from public
          'is_active': true,
          'updated_at': DateTime.now().toIso8601String(),
        }, onConflict: 'fcm_token');
      }
    } catch (_) {
      // Gracefully handle token registration errors
    }
  }

  /// Decoupled payload parser allowing unit testing of deep links without live FCM
  static PushPayload parseRemoteMessage(Map<String, dynamic> data, String title, String body) {
    final typeStr = data['type'] as String? ?? 'system';
    final entityId = data['entity_id'] as String?;

    NotificationType type;
    String deepLink = '/drafts';

    switch (typeStr) {
      case 'assignment_new':
        type = NotificationType.newAssignment;
        deepLink = entityId != null ? '/assignments/$entityId' : '/assignments';
        break;
      case 'article_changes_requested':
        type = NotificationType.changesRequested;
        deepLink = entityId != null ? '/articles/$entityId/edit' : '/drafts';
        break;
      case 'article_published':
        type = NotificationType.articlePublished;
        deepLink = entityId != null ? '/articles/$entityId/published' : '/drafts';
        break;
      default:
        type = NotificationType.systemAlert;
        deepLink = '/drafts';
    }

    return PushPayload(
      type: type,
      entityId: entityId,
      title: title.isNotEmpty ? title : 'ವಾರ್ತಾ ಅಧಿಸೂಚನೆ',
      body: body,
      deepLink: deepLink,
    );
  }

  /// Simulates incoming notification for testing deep-linking navigation
  void simulateNotificationForTesting(PushPayload payload) {
    _deepLinkController.add(payload);
  }

  void dispose() {
    _deepLinkController.close();
  }
}
