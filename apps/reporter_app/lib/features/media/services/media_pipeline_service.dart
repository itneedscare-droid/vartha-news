import 'dart:io';
import 'package:flutter_image_compress/flutter_image_compress.dart';
import 'package:path/path.dart' as p;
import 'package:uuid/uuid.dart';
import '../../../core/constants/app_constants.dart';
import '../../../core/database/app_database.dart';

/// Processed Media Result
class ProcessedMediaResult {
  final String mediaId;
  final File originalFile;
  final File publicProcessedFile;
  final int publicFileSize;
  final Map<String, dynamic> editorialMetadata;

  ProcessedMediaResult({
    required this.mediaId,
    required this.originalFile,
    required this.publicProcessedFile,
    required this.publicFileSize,
    required this.editorialMetadata,
  });
}

/// Media Pipeline Service enforcing the Three-Tier Media Separation
/// 1. Original/Private: Stored locally and in private storage for newsroom archives
/// 2. Public/Processed: Stripped of all EXIF/GPS, compressed to WebP/JPEG for public serving
/// 3. Editorial Metadata: Stored separately in database records
class MediaPipelineService {
  final IAppDatabase database;
  final _uuid = const Uuid();

  MediaPipelineService({required this.database});

  /// Prepares an image for newsroom archival and public publication
  Future<ProcessedMediaResult> processImage({
    required File rawImageFile,
    required String reporterId,
    String? articleId,
    String? credit,
    String? captionKn,
    double? optionalLat,
    double? optionalLng,
    bool attachLocation = false,
  }) async {
    final mediaId = _uuid.v4();
    final tempDir = Directory.systemTemp;
    final processedTarget = File(p.join(tempDir.path, 'public_$mediaId.jpg'));

    // Compress and strip all EXIF metadata (including GPS tags)
    final compressedBytes = await FlutterImageCompress.compressWithFile(
      rawImageFile.absolute.path,
      minWidth: AppConstants.targetImageWidth,
      quality: AppConstants.targetImageQuality,
      format: CompressFormat.jpeg,
      keepExif: false, // Strictly strips sensitive device and location EXIF
    );

    if (compressedBytes == null) {
      throw Exception('ಚಿತ್ರ ಸಂಸ್ಕರಣೆ ವಿಫಲವಾಗಿದೆ (Image compression failed)');
    }

    await processedTarget.writeAsBytes(compressedBytes);

    // Prepare separate editorial metadata
    final editorialMetadata = <String, dynamic>{
      'id': mediaId,
      'article_id': articleId,
      'uploaded_by': reporterId,
      'file_name': p.basename(rawImageFile.path),
      'media_type': 'image',
      'credit': credit ?? 'ವರದಿಗಾರ (Reporter)',
      'caption_kn': captionKn,
      'captured_at': DateTime.now().toIso8601String(),
      'exif_stripped': true,
      'has_location': attachLocation,
      'location_lat': attachLocation ? optionalLat : null,
      'location_lng': attachLocation ? optionalLng : null,
    };

    // Save media record locally
    // In accordance with Phase 4 Media Safety: Local copy is retained until server confirms receipt
    await database.insertMedia({
      'id': mediaId,
      'articleId': articleId,
      'localFilePath': rawImageFile.absolute.path,
      'mediaType': 'image',
      'fileSize': await processedTarget.length(),
      'captionKn': captionKn,
      'credit': credit,
      'hasLocation': attachLocation,
      'uploadStatus': 'pending',
      'bytesUploaded': 0,
      'totalBytes': await processedTarget.length(),
      'createdAt': DateTime.now().toIso8601String(),
    });

    return ProcessedMediaResult(
      mediaId: mediaId,
      originalFile: rawImageFile,
      publicProcessedFile: processedTarget,
      publicFileSize: await processedTarget.length(),
      editorialMetadata: editorialMetadata,
    );
  }
}
