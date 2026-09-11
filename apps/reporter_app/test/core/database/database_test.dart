import 'package:flutter_test/flutter_test.dart';
import 'package:vartha_reporter_app/core/database/app_database.dart';

void main() {
  group('IAppDatabase (Offline SQLite Persistence)', () {
    late InMemoryAppDatabase db;

    setUp(() {
      db = InMemoryAppDatabase();
    });

    test('upserts and retrieves article draft', () async {
      await db.upsertArticle({
        'id': 'art-1',
        'title': 'ಮಡಿಕೇರಿ ಕಾಫಿ ಸಮ್ಮೇಳನ',
        'slug': 'madikeri-coffee-conference',
        'contentPlain': 'ಸಮ್ಮೇಳನದ ವಿವರಗಳು',
        'status': 'draft',
        'priority': 'normal',
        'updatedAt': DateTime.now().toIso8601String(),
      });

      final article = await db.getArticle('art-1');
      expect(article, isNotNull);
      expect(article!['title'], equals('ಮಡಿಕೇರಿ ಕಾಫಿ ಸಮ್ಮೇಳನ'));
      expect(article['status'], equals('draft'));
    });

    test('enforces pending_sync FIFO queue ordering', () async {
      await db.queueMutation({
        'localOpId': 'op-1',
        'entityId': 'art-1',
        'operationType': 'CREATE_ARTICLE',
        'payloadJson': '{}',
        'idempotencyKey': 'idem-1',
        'status': 'pending',
        'createdAt': '2026-09-11T10:00:00Z',
      });

      await db.queueMutation({
        'localOpId': 'op-2',
        'entityId': 'art-1',
        'operationType': 'SUBMIT_ARTICLE',
        'payloadJson': '{}',
        'idempotencyKey': 'idem-2',
        'status': 'pending',
        'createdAt': '2026-09-11T10:05:00Z',
      });

      final pending = await db.getPendingMutations();
      expect(pending.length, equals(2));
      expect(pending[0]['localOpId'], equals('op-1'));
      expect(pending[1]['localOpId'], equals('op-2'));
    });

    test('retains local media until status is updated', () async {
      await db.insertMedia({
        'id': 'med-1',
        'articleId': 'art-1',
        'localFilePath': '/storage/emulated/0/vartha/img_001.jpg',
        'mediaType': 'image',
        'uploadStatus': 'pending',
      });

      final mediaList = await db.getMediaForArticle('art-1');
      expect(mediaList.length, equals(1));
      expect(mediaList[0]['uploadStatus'], equals('pending'));

      await db.updateMediaStatus('med-1', 'confirmed', remotePath: 'media-processed/img_001.jpg');
      final updated = await db.getMediaForArticle('art-1');
      expect(updated[0]['uploadStatus'], equals('confirmed'));
      expect(updated[0]['remoteStoragePath'], equals('media-processed/img_001.jpg'));
    });
  });
}
