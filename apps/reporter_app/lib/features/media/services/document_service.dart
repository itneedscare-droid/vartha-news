import 'dart:io';
import 'package:file_picker/file_picker.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import 'package:uuid/uuid.dart';
import '../../../core/database/app_database.dart';

/// Result of document format and size validation
class DocumentValidationResult {
  final bool isValid;
  final String? errorMessage;

  const DocumentValidationResult({required this.isValid, this.errorMessage});

  static const valid = DocumentValidationResult(isValid: true);
  factory DocumentValidationResult.invalid(String message) =>
      DocumentValidationResult(isValid: false, errorMessage: message);
}

/// Document Upload Service for Vartha Field Reporter App (Phase 4)
///
/// Supports PDF, DOC, DOCX, and TXT attachments for news reporting.
/// Enforces local private storage, SQLite staging, and idempotent offline queueing.
/// Note: AI/OCR/document extraction belongs strictly to Phase 5.
class DocumentService {
  final IAppDatabase database;
  final _uuid = const Uuid();

  // Maximum allowed document size: 25 MB
  static const int maxFileSizeBytes = 25 * 1024 * 1024;
  static const List<String> allowedExtensions = ['pdf', 'doc', 'docx', 'txt'];

  DocumentService({required this.database});

  /// Validates document extension and file size
  DocumentValidationResult validateDocument(File file) {
    if (!file.existsSync()) {
      return DocumentValidationResult.invalid('ಫೈಲ್ ಅಸ್ತಿತ್ವದಲ್ಲಿಲ್ಲ (File does not exist)');
    }

    final ext = p.extension(file.path).replaceAll('.', '').toLowerCase();
    if (!allowedExtensions.contains(ext)) {
      return DocumentValidationResult.invalid(
        'ಅಮಾನ್ಯ ಫೈಲ್ ಮಾದರಿ: .$ext. ಅನುಮತಿಸಲಾದ ಮಾದರಿಗಳು: ${allowedExtensions.map((e) => ".$e").join(", ")} (Invalid file format)',
      );
    }

    final size = file.lengthSync();
    if (size > maxFileSizeBytes) {
      final sizeMb = (size / (1024 * 1024)).toStringAsFixed(1);
      return DocumentValidationResult.invalid(
        'ಫೈಲ್ ಗಾತ್ರ $sizeMb MB ಗರಿಷ್ಠ ಮಿತಿ 25 MB ಗಿಂತ ಹೆಚ್ಚಾಗಿದೆ (File exceeds 25 MB limit)',
      );
    }

    return DocumentValidationResult.valid;
  }

  /// Picks a document via native system file picker and secures it locally
  Future<File?> pickDocument() async {
    final result = await FilePicker.pickFiles(
      type: FileType.custom,
      allowedExtensions: allowedExtensions,
      allowMultiple: false,
    );

    if (result == null || result.files.isEmpty || result.files.single.path == null) {
      return null;
    }

    final originalFile = File(result.files.single.path!);
    final validation = validateDocument(originalFile);
    if (!validation.isValid) {
      throw Exception(validation.errorMessage);
    }

    // Copy to app's secure private directory so external changes don't delete it
    final appDir = await getApplicationDocumentsDirectory();
    final docsDir = Directory(p.join(appDir.path, 'documents'));
    if (!docsDir.existsSync()) {
      docsDir.createSync(recursive: true);
    }

    final fileName = '${DateTime.now().millisecondsSinceEpoch}_${p.basename(originalFile.path)}';
    final destination = File(p.join(docsDir.path, fileName));
    return await originalFile.copy(destination.path);
  }

  /// Stages document into local database and queues offline sync mutation
  /// Enforces: Local copy is retained until server confirms receipt
  Future<Map<String, dynamic>> stageDocument({
    required File documentFile,
    required String reporterId,
    String? articleId,
  }) async {
    final validation = validateDocument(documentFile);
    if (!validation.isValid) {
      throw Exception(validation.errorMessage);
    }

    final mediaId = _uuid.v4();
    final fileSize = await documentFile.length();
    final fileName = p.basename(documentFile.path);

    // 1. Insert into local media table (uploadStatus: pending)
    final mediaRecord = {
      'id': mediaId,
      'articleId': articleId,
      'localFilePath': documentFile.absolute.path,
      'mediaType': 'document',
      'fileSize': fileSize,
      'captionKn': fileName,
      'credit': 'ದಾಖಲೆ (Document)',
      'uploadStatus': 'pending',
      'bytesUploaded': 0,
      'totalBytes': fileSize,
      'createdAt': DateTime.now().toIso8601String(),
    };
    await database.insertMedia(mediaRecord);

    // 2. Queue mutation into pending_sync with idempotency key
    final localOpId = _uuid.v4();
    await database.queueMutation({
      'localOpId': localOpId,
      'entityId': mediaId,
      'operationType': 'UPLOAD_DOCUMENT',
      'payloadJson': {
        'mediaId': mediaId,
        'articleId': articleId,
        'filePath': documentFile.absolute.path,
        'fileName': fileName,
        'fileSize': fileSize,
        'mimeType': getMimeType(fileName),
        'uploadedBy': reporterId,
      }.toString(),
      'idempotencyKey': _uuid.v4(),
      'retryCount': 0,
      'status': 'pending',
      'createdAt': DateTime.now().toIso8601String(),
    });

    return mediaRecord;
  }

  static String getMimeType(String fileName) {
    final ext = p.extension(fileName).toLowerCase();
    switch (ext) {
      case '.pdf':
        return 'application/pdf';
      case '.doc':
        return 'application/msword';
      case '.docx':
        return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      case '.txt':
        return 'text/plain';
      default:
        return 'application/octet-stream';
    }
  }
}
