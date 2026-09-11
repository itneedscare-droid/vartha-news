import 'package:flutter_test/flutter_test.dart';
import 'package:vartha_reporter_app/core/database/app_database.dart';

void main() {
  group('MediaPipelineService & Safety Requirements', () {
    late InMemoryAppDatabase db;

    setUp(() {
      db = InMemoryAppDatabase();
    });

    test('enforces local media retention until server confirmation', () async {
      const mediaId = 'test-media-123';
      const localPath = '/data/user/0/org.vartha.reporter/app_flutter/captured_001.jpg';

      // 1. Initial capture stores locally with pending status
      await db.insertMedia({
        'id': mediaId,
        'articleId': 'art-100',
        'localFilePath': localPath,
        'mediaType': 'image',
        'fileSize': 1024 * 500, // 500 KB
        'uploadStatus': 'pending',
        'createdAt': DateTime.now().toIso8601String(),
      });

      var records = await db.getMediaForArticle('art-100');
      expect(records.length, equals(1));
      expect(records.first['uploadStatus'], equals('pending'));
      expect(records.first['localFilePath'], equals(localPath));

      // 2. Simulated upload in progress
      await db.updateMediaStatus(mediaId, 'uploading');
      records = await db.getMediaForArticle('art-100');
      expect(records.first['uploadStatus'], equals('uploading'));
      // Local path MUST NOT be erased while uploading
      expect(records.first['localFilePath'], equals(localPath));

      // 3. Simulated network failure -> status becomes failed, local copy preserved
      await db.updateMediaStatus(mediaId, 'failed');
      records = await db.getMediaForArticle('art-100');
      expect(records.first['uploadStatus'], equals('failed'));
      expect(records.first['localFilePath'], equals(localPath));

      // 4. Successful retry and server confirmation
      await db.updateMediaStatus(
        mediaId,
        'confirmed',
        remotePath: 'media-processed/captured_001.webp',
      );
      records = await db.getMediaForArticle('art-100');
      expect(records.first['uploadStatus'], equals('confirmed'));
      expect(records.first['remoteStoragePath'], equals('media-processed/captured_001.webp'));
    });

    test('enforces video media retention and offline queue mutation', () async {
      const videoId = 'test-video-456';
      const videoPath = '/data/user/0/org.vartha.reporter/app_flutter/field_report.mp4';

      await db.insertMedia({
        'id': videoId,
        'articleId': 'art-200',
        'localFilePath': videoPath,
        'mediaType': 'video',
        'fileSize': 1024 * 1024 * 8, // 8 MB
        'captionKn': 'ವರದಿಗಾರರ ವೀಡಿಯೋ',
        'uploadStatus': 'pending',
        'createdAt': DateTime.now().toIso8601String(),
      });

      await db.queueMutation({
        'localOpId': 'op-vid-001',
        'entityId': videoId,
        'operationType': 'UPLOAD_VIDEO',
        'payloadJson': '{"mediaId":"$videoId","articleId":"art-200","mediaType":"video"}',
        'idempotencyKey': 'idem-vid-001',
        'retryCount': 0,
        'status': 'pending',
        'createdAt': DateTime.now().toIso8601String(),
      });

      final mediaRecords = await db.getMediaForArticle('art-200');
      expect(mediaRecords.length, equals(1));
      expect(mediaRecords.first['mediaType'], equals('video'));
      expect(mediaRecords.first['uploadStatus'], equals('pending'));
      expect(mediaRecords.first['localFilePath'], equals(videoPath));

      final pendingMutations = await db.getPendingMutations();
      final vidMutation = pendingMutations.firstWhere((m) => m['entityId'] == videoId);
      expect(vidMutation['operationType'], equals('UPLOAD_VIDEO'));
      expect(vidMutation['status'], equals('pending'));
    });
  });
}
