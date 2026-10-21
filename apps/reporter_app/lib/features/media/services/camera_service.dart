import 'dart:io';
import 'package:image_picker/image_picker.dart';
import 'package:permission_handler/permission_handler.dart';

class CameraService {
  final ImagePicker _picker = ImagePicker();

  /// Requests camera permission JIT with user explanation
  Future<bool> requestCameraPermission() async {
    final status = await Permission.camera.status;
    if (status.isGranted) return true;
    final result = await Permission.camera.request();
    return result.isGranted;
  }

  /// Requests microphone permission JIT when recording video or voice
  Future<bool> requestMicrophonePermission() async {
    final status = await Permission.microphone.status;
    if (status.isGranted) return true;
    final result = await Permission.microphone.request();
    return result.isGranted;
  }

  /// Captures a photo using the device camera
  Future<File?> capturePhoto() async {
    final hasPerm = await requestCameraPermission();
    if (!hasPerm) return null;

    final picked = await _picker.pickImage(
      source: ImageSource.camera,
      maxWidth: 2560,
      maxHeight: 1440,
      imageQuality: 90,
    );

    return picked != null ? File(picked.path) : null;
  }

  /// Captures a short video clip using the device camera
  Future<File?> captureVideo() async {
    final hasCam = await requestCameraPermission();
    final hasMic = await requestMicrophonePermission();
    if (!hasCam || !hasMic) return null;

    final picked = await _picker.pickVideo(
      source: ImageSource.camera,
      maxDuration: const Duration(minutes: 5),
    );

    return picked != null ? File(picked.path) : null;
  }

  /// Picks an existing image from the device gallery
  Future<File?> pickFromGallery() async {
    final picked = await _picker.pickImage(
      source: ImageSource.gallery,
      maxWidth: 2560,
      maxHeight: 1440,
      imageQuality: 90,
    );

    return picked != null ? File(picked.path) : null;
  }

  /// Picks multiple existing images from device photo picker / gallery
  Future<List<File>> pickMultipleImages() async {
    try {
      final pickedList = await _picker.pickMultiImage(
        maxWidth: 2560,
        maxHeight: 1440,
        imageQuality: 90,
      );
      return pickedList.map((x) => File(x.path)).toList();
    } catch (_) {
      return [];
    }
  }

  /// Picks an existing video from device gallery
  Future<File?> pickVideoFromGallery() async {
    try {
      final picked = await _picker.pickVideo(
        source: ImageSource.gallery,
        maxDuration: const Duration(minutes: 10),
      );
      return picked != null ? File(picked.path) : null;
    } catch (_) {
      return null;
    }
  }
}
