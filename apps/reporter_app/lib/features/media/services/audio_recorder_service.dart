import 'dart:async';
import 'dart:io';
import 'package:audioplayers/audioplayers.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/foundation.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:record/record.dart';

enum RecordingState {
  idle,
  recording,
  paused,
  stopped,
}

/// Field Audio Recorder Service for voice reporting notes and quotes
/// Phase 4 Boundary: Encapsulates local recording and playback. Cloud AI transcription belongs to Phase 5.
class AudioRecorderService {
  final AudioRecorder _recorder = AudioRecorder();
  final AudioPlayer _player = AudioPlayer();

  RecordingState _state = RecordingState.idle;
  RecordingState get state => _state;

  String? _currentRecordingPath;
  String? get currentRecordingPath => _currentRecordingPath;

  Timer? _timer;
  int _elapsedSeconds = 0;
  int get elapsedSeconds => _elapsedSeconds;

  final StreamController<int> _timerController = StreamController<int>.broadcast();
  Stream<int> get timerStream => _timerController.stream;

  /// Requests microphone permission JIT
  Future<bool> requestMicPermission() async {
    final status = await Permission.microphone.status;
    if (status.isGranted) return true;
    final result = await Permission.microphone.request();
    return result.isGranted;
  }

  /// Starts AAC high-fidelity voice recording
  Future<void> startRecording() async {
    final hasPerm = await requestMicPermission();
    if (!hasPerm) {
      throw Exception('ಮೈಕ್ರೊಫೋನ್ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ (Microphone permission denied)');
    }

    final tempDir = await getTemporaryDirectory();
    final fileName = 'audio_note_${DateTime.now().millisecondsSinceEpoch}.m4a';
    final filePath = p.join(tempDir.path, fileName);
    _currentRecordingPath = filePath;

    await _recorder.start(
      const RecordConfig(
        encoder: AudioEncoder.aacLc,
        bitRate: 64000, // 64 kbps mono - optimal clarity & cellular upload size
        sampleRate: 44100,
        numChannels: 1,
      ),
      path: filePath,
    );

    _state = RecordingState.recording;
    _elapsedSeconds = 0;
    _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
      _elapsedSeconds++;
      _timerController.add(_elapsedSeconds);
    });
  }

  /// Pauses active recording
  Future<void> pauseRecording() async {
    if (_state == RecordingState.recording) {
      await _recorder.pause();
      _timer?.cancel();
      _state = RecordingState.paused;
    }
  }

  /// Resumes paused recording
  Future<void> resumeRecording() async {
    if (_state == RecordingState.paused) {
      await _recorder.resume();
      _state = RecordingState.recording;
      _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
        _elapsedSeconds++;
        _timerController.add(_elapsedSeconds);
      });
    }
  }

  /// Stops recording and returns file
  Future<File?> stopRecording() async {
    _timer?.cancel();
    final path = await _recorder.stop();
    _state = RecordingState.stopped;

    if (path != null) {
      return File(path);
    }
    return null;
  }

  /// Plays back recorded audio for reporter preview
  Future<void> playAudio(String filePath) async {
    await _player.play(DeviceFileSource(filePath));
  }

  /// Picks an existing audio file from device storage
  Future<File?> pickAudioFile() async {
    try {
      final result = await FilePicker.pickFiles(
        type: FileType.custom,
        allowedExtensions: ['m4a', 'mp3', 'wav', 'aac', 'ogg', 'opus'],
        allowMultiple: false,
      );
      if (result != null && result.files.isNotEmpty && result.files.single.path != null) {
        return File(result.files.single.path!);
      }
    } catch (e) {
      debugPrint('[AudioRecorderService] pickAudioFile error: $e');
    }
    return null;
  }

  /// Pauses playback
  Future<void> pauseAudio() async {
    await _player.pause();
  }

  /// Stops playback
  Future<void> stopAudio() async {
    await _player.stop();
  }

  void dispose() {
    _timer?.cancel();
    _timerController.close();
    _recorder.dispose();
    _player.dispose();
  }
}
