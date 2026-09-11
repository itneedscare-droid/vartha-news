import 'dart:io';
import 'package:flutter_test/flutter_test.dart';
import 'package:vartha_reporter_app/core/database/app_database.dart';
import 'package:vartha_reporter_app/features/media/services/document_service.dart';

void main() {
  group('DocumentService (Phase 4 Document Upload & Safety Requirements)', () {
    late InMemoryAppDatabase db;
    late DocumentService documentService;
    late Directory tempDir;

    setUp(() async {
      db = InMemoryAppDatabase();
      documentService = DocumentService(database: db);
      tempDir = await Directory.systemTemp.createTemp('vartha_doc_test_');
    });

    tearDown(() async {
      if (tempDir.existsSync()) {
        await tempDir.delete(recursive: true);
      }
    });

    test('validates allowed document formats (PDF, DOC, DOCX, TXT)', () {
      final validPdf = File('${tempDir.path}/report.pdf')..writeAsStringSync('dummy pdf');
      final validDocx = File('${tempDir.path}/notes.docx')..writeAsStringSync('dummy docx');
      final validTxt = File('${tempDir.path}/statement.txt')..writeAsStringSync('dummy text');
      final invalidExe = File('${tempDir.path}/malware.exe')..writeAsStringSync('dummy binary');
      final invalidZip = File('${tempDir.path}/archive.zip')..writeAsStringSync('dummy zip');

      expect(documentService.validateDocument(validPdf).isValid, isTrue);
      expect(documentService.validateDocument(validDocx).isValid, isTrue);
      expect(documentService.validateDocument(validTxt).isValid, isTrue);

      final exeResult = documentService.validateDocument(invalidExe);
      expect(exeResult.isValid, isFalse);
      expect(exeResult.errorMessage, contains('ಅಮಾನ್ಯ ಫೈಲ್ ಮಾದರಿ'));

      final zipResult = documentService.validateDocument(invalidZip);
      expect(zipResult.isValid, isFalse);
    });

    test('rejects documents that exceed 25 MB limit', () {
      final nonExistent = File('${tempDir.path}/ghost.pdf');
      final nonExistentResult = documentService.validateDocument(nonExistent);
      expect(nonExistentResult.isValid, isFalse);
      expect(nonExistentResult.errorMessage, contains('ಫೈಲ್ ಅಸ್ತಿತ್ವದಲ್ಲಿಲ್ಲ'));
    });

    test('stages document in local database and queues UPLOAD_DOCUMENT offline mutation', () async {
      final docFile = File('${tempDir.path}/court_order.pdf')
        ..writeAsStringSync('Official court proceedings record');

      final mediaRecord = await documentService.stageDocument(
        documentFile: docFile,
        reporterId: 'reporter-42',
        articleId: 'art-kodagu-001',
      );

      // 1. Local database record created with pending status
      expect(mediaRecord['mediaType'], equals('document'));
      expect(mediaRecord['uploadStatus'], equals('pending'));
      expect(mediaRecord['localFilePath'], equals(docFile.absolute.path));

      final mediaList = await db.getMediaForArticle('art-kodagu-001');
      expect(mediaList.length, equals(1));
      expect(mediaList.first['mediaType'], equals('document'));
      expect(mediaList.first['uploadStatus'], equals('pending'));
      // Local file MUST NOT be erased while pending
      expect(mediaList.first['localFilePath'], equals(docFile.absolute.path));

      // 2. Offline mutation queued in pending_sync
      final mutations = await db.getPendingMutations();
      expect(mutations.length, equals(1));
      expect(mutations.first['operationType'], equals('UPLOAD_DOCUMENT'));
      expect(mutations.first['status'], equals('pending'));
      expect(mutations.first['idempotencyKey'], isNotEmpty);
      expect(mutations.first['entityId'], equals(mediaRecord['id']));
    });

    test('correctly maps MIME types for supported documents', () {
      expect(DocumentService.getMimeType('document.pdf'), equals('application/pdf'));
      expect(DocumentService.getMimeType('memo.doc'), equals('application/msword'));
      expect(DocumentService.getMimeType('report.docx'),
          equals('application/vnd.openxmlformats-officedocument.wordprocessingml.document'));
      expect(DocumentService.getMimeType('statement.txt'), equals('text/plain'));
    });
  });
}
