import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import 'package:uuid/uuid.dart';
import '../../../core/database/app_database.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/slug_transliteration.dart';
import '../../media/services/audio_recorder_service.dart';
import '../../media/services/camera_service.dart';
import '../../media/services/document_service.dart';
import '../../media/services/media_pipeline_service.dart';
import '../../../core/di/injection_container.dart';
import '../../ai/services/ai_newsroom_service.dart';
import '../../ai/presentation/widgets/ai_assist_bottom_sheet.dart';
import '../../categories/data/category_repository.dart';
import '../../categories/domain/synthetic_category_mapping.dart';
import '../../sync/sync_coordinator.dart';

class ArticleComposerScreen extends StatefulWidget {
  final IAppDatabase database;
  final CategoryRepository? categoryRepository;
  final CameraService cameraService;
  final AudioRecorderService audioService;
  final MediaPipelineService mediaPipeline;
  final DocumentService? documentService;
  final String currentReporterId;
  final Map<String, dynamic>? initialArticle;
  final VoidCallback onSubmitted;
  final Future<Directory> Function()? getMediaDirectory;

  const ArticleComposerScreen({
    super.key,
    required this.database,
    this.categoryRepository,
    required this.cameraService,
    required this.audioService,
    required this.mediaPipeline,
    this.documentService,
    required this.currentReporterId,
    this.initialArticle,
    required this.onSubmitted,
    this.getMediaDirectory,
  });

  @override
  State<ArticleComposerScreen> createState() => _ArticleComposerScreenState();
}

class _ArticleComposerScreenState extends State<ArticleComposerScreen> {
  final _titleController = TextEditingController();
  final _contentController = TextEditingController();
  final _locationNameController = TextEditingController();
  final _uuid = const Uuid();

  String? _linkedAssignmentId;
  String? _linkedAssignmentTitle;
  String? _editorialFeedback;
  late String _articleId;
  late String _currentStatus;
  String _slug = '';
  String? _selectedCategoryId;
  String _priority = 'normal';
  double? _latitude;
  double? _longitude;
  bool _isBreaking = false;
  bool _isSaving = false;
  bool _isSubmitting = false;
  bool _isDirty = false;
  Timer? _debounceTimer;

  List<Map<String, dynamic>> _categories = [];
  final List<File> _capturedImages = [];
  final List<File> _capturedVideos = [];
  final List<File> _attachedDocuments = [];
  File? _recordedAudioFile;
  bool _isRecording = false;

  final Map<String, String> _mediaStatusMap = {};
  final Map<String, String> _fileMediaIdMap = {};

  @override
  void initState() {
    super.initState();
    _initDraft();
    _loadCategories();
    _loadExistingMedia();

    _titleController.addListener(_markDirty);
    _contentController.addListener(_markDirty);
    _locationNameController.addListener(_markDirty);
  }

  void _markDirty() {
    if (!_isDirty && mounted) {
      setState(() => _isDirty = true);
    }
  }

  void _initDraft() {
    if (widget.initialArticle != null) {
      final a = widget.initialArticle!;
      _articleId = a['id'] as String;
      _currentStatus = (a['status'] as String?) ?? 'draft';
      _titleController.text = a['title'] as String? ?? '';
      _slug = a['slug'] as String? ?? '';
      _contentController.text = (a['contentPlain'] ?? a['content_plain'] ?? '') as String;
      _selectedCategoryId = (a['categoryId'] ?? a['category_id']) as String?;
      _priority = a['priority'] as String? ?? 'normal';
      _isBreaking = _priority == 'breaking';
      _locationNameController.text = (a['locationName'] ?? a['location_name'] ?? '') as String;
      _latitude = (a['locationLat'] ?? a['location_lat']) as double?;
      _longitude = (a['locationLng'] ?? a['location_lng']) as double?;
      _linkedAssignmentId = a['assignmentId'] as String?;
      _linkedAssignmentTitle = a['assignmentTitle'] as String? ?? (a['assignmentId'] != null ? a['title'] as String? : null);
      _editorialFeedback = a['editorialNotes'] as String? ?? a['editorial_notes'] as String?;
      if (_editorialFeedback == null && a['ai_generated_fields'] is Map) {
        _editorialFeedback = (a['ai_generated_fields'] as Map)['review_note']?.toString();
      }
    } else {
      _articleId = _uuid.v4();
      _currentStatus = 'draft';
    }

    _isDirty = false;
  }

  Future<void> _loadCategories() async {
    List<Map<String, dynamic>> cats = [];
    if (widget.categoryRepository != null) {
      cats = await widget.categoryRepository!.getCategories();
    } else if (sl.isRegistered<CategoryRepository>()) {
      cats = await sl<CategoryRepository>().getCategories();
    } else {
      cats = await widget.database.getCategories();
    }

    if (!mounted) return;

    String? warningMessage;

    setState(() {
      _categories = cats;

      // Handle synthetic legacy category resolution
      if (_selectedCategoryId != null && !SyntheticCategoryMapping.isValidUuid(_selectedCategoryId)) {
        final resolved = SyntheticCategoryMapping.resolveToUuid(_selectedCategoryId, cats);
        if (resolved != null) {
          _selectedCategoryId = resolved;
          _isDirty = true;
        } else {
          // Ambiguous or missing match: preserve draft, clear invalid ID, warn user
          _selectedCategoryId = null;
          warningMessage = 'ಹಿಂದಿನ ಕರಡಿನ ವರ್ಗವು ಹೊಂದಾಣಿಕೆಯಾಗುತ್ತಿಲ್ಲ. ದಯವಿಟ್ಟು ಸೂಕ್ತವಾದ ವರ್ಗವನ್ನು ಆರಿಸಿ. (Please re-select category for this draft)';
        }
      }

      final hasSelected = cats.any((c) => c['id'] == _selectedCategoryId);
      if (!hasSelected && cats.isNotEmpty) {
        _selectedCategoryId ??= cats.first['id'] as String;
      }
    });

    if (warningMessage != null && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(warningMessage!),
          backgroundColor: Colors.orange.shade800,
          duration: const Duration(seconds: 5),
        ),
      );
    }
  }

  Future<void> _loadExistingMedia() async {
    if (widget.initialArticle != null) {
      try {
        final mediaList = await widget.database.getMediaForArticle(_articleId);
        if (!mounted || mediaList.isEmpty) return;

        setState(() {
          for (final m in mediaList) {
            final type = m['mediaType'] as String? ?? 'image';
            final path = m['localFilePath'] as String? ?? '';
            final mId = m['id'] as String? ?? _uuid.v4();
            final status = m['uploadStatus'] as String? ?? 'pending';
            if (path.isEmpty) continue;
            final file = File(path);

            _fileMediaIdMap[file.path] = mId;
            _mediaStatusMap[file.path] = status;

            if (type == 'image') {
              if (!_capturedImages.any((f) => f.path == file.path)) {
                _capturedImages.add(file);
              }
            } else if (type == 'video') {
              if (!_capturedVideos.any((f) => f.path == file.path)) {
                _capturedVideos.add(file);
              }
            } else if (type == 'document') {
              if (!_attachedDocuments.any((f) => f.path == file.path)) {
                _attachedDocuments.add(file);
              }
            } else if (type == 'audio') {
              _recordedAudioFile ??= file;
            }
          }
        });
      } catch (e) {
        debugPrint('[Composer] Failed to load existing media: $e');
      }
    }
  }

  void _onTitleChanged(String text) {
    setState(() {
      _slug = SlugTransliteration.generateSlug(text);
      _isDirty = true;
    });
    _triggerAutoSave();
  }

  void _triggerAutoSave() {
    _debounceTimer?.cancel();
    _debounceTimer = Timer(const Duration(milliseconds: 600), () {
      _saveDraftLocally(showFeedback: false);
    });
  }

  int get _wordCount {
    final text = _contentController.text.trim();
    if (text.isEmpty) return 0;
    return text.split(RegExp(r'\s+')).where((s) => s.isNotEmpty).length;
  }

  int get _readingTimeMinutes {
    final count = _wordCount;
    if (count == 0) return 0;
    return (count / 130).ceil();
  }

  Future<void> _saveDraftLocally({bool showFeedback = false}) async {
    if (!mounted || _titleController.text.trim().isEmpty) {
      if (showFeedback && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('ಕರಡು ಉಳಿಸಲು ಕನಿಷ್ಠ ಶೀರ್ಷಿಕೆ ನಮೂದಿಸಿ (Please enter headline to save draft)')),
        );
      }
      return;
    }

    setState(() => _isSaving = true);

    try {
      final effectiveStatus = _currentStatus == 'changes_requested' ? 'changes_requested' : 'draft';

      final articleData = {
        'id': _articleId,
        'title': _titleController.text.trim(),
        'slug': _slug.isNotEmpty ? _slug : 'vartha-draft-$_articleId',
        'contentPlain': _contentController.text.trim(),
        'categoryId': _selectedCategoryId,
        'priority': _isBreaking ? 'breaking' : _priority,
        'is_breaking': _isBreaking,
        'status': effectiveStatus,
        'locationName': _locationNameController.text.trim(),
        'locationLat': _latitude,
        'locationLng': _longitude,
        'editorialNotes': _editorialFeedback,
        'isLocallyModified': true,
        'updatedAt': DateTime.now().toIso8601String(),
      };

      await widget.database.upsertArticle(articleData);
      await _persistMediaAttachmentsLocally();

      // Queue mutation for sync
      await widget.database.queueMutation({
        'localOpId': _uuid.v4(),
        'entityId': _articleId,
        'operationType': 'UPDATE_ARTICLE',
        'payloadJson': jsonEncode(articleData),
        'idempotencyKey': 'update-$_articleId-${DateTime.now().millisecondsSinceEpoch}',
        'retryCount': 0,
        'status': 'pending',
        'createdAt': DateTime.now().toIso8601String(),
      });

      try {
        if (sl.isRegistered<SyncCoordinator>()) {
          unawaited(sl<SyncCoordinator>().drainQueue());
        }
      } catch (_) {}

      if (mounted) {
        setState(() {
          _isSaving = false;
          _isDirty = false;
        });
        if (showFeedback) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('ಕರಡು ಯಶಸ್ವಿಯಾಗಿ ಉಳಿಸಲಾಗಿದೆ (Draft saved successfully)'),
              duration: Duration(seconds: 2),
            ),
          );
        }
      }
    } catch (e) {
      debugPrint('[DEBUG] _choosePhotos error: $e');
      if (mounted) {
        setState(() => _isSaving = false);
        if (showFeedback) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text('ಕರಡು ಉಳಿಸಲು ವಿಫಲವಾಗಿದೆ: $e')),
          );
        }
      }
    }
  }

  Future<void> _persistMediaAttachmentsLocally() async {
    for (final img in _capturedImages) {
      final mId = _fileMediaIdMap[img.path] ??= _uuid.v4();
      final status = _mediaStatusMap[img.path] ?? 'local';
      int fileSize = 0;
      try {
        if (img.existsSync()) fileSize = img.lengthSync();
      } catch (_) {}
      await widget.database.insertMedia({
        'id': mId,
        'articleId': _articleId,
        'localFilePath': img.absolute.path,
        'mediaType': 'image',
        'fileSize': fileSize,
        'captionKn': 'ವರದಿಗಾರರ ಫೋಟೋ',
        'credit': 'ವರದಿಗಾರ (Reporter)',
        'uploadStatus': status,
        'bytesUploaded': status == 'confirmed' ? fileSize : 0,
        'totalBytes': fileSize,
        'createdAt': DateTime.now().toIso8601String(),
      });
    }

    for (final vid in _capturedVideos) {
      final mId = _fileMediaIdMap[vid.path] ??= _uuid.v4();
      final status = _mediaStatusMap[vid.path] ?? 'local';
      int fileSize = 0;
      try {
        if (vid.existsSync()) fileSize = vid.lengthSync();
      } catch (_) {}
      await widget.database.insertMedia({
        'id': mId,
        'articleId': _articleId,
        'localFilePath': vid.absolute.path,
        'mediaType': 'video',
        'fileSize': fileSize,
        'captionKn': 'ವರದಿಗಾರರ ವೀಡಿಯೋ',
        'credit': 'ವರದಿಗಾರ (Reporter)',
        'uploadStatus': status,
        'bytesUploaded': status == 'confirmed' ? fileSize : 0,
        'totalBytes': fileSize,
        'createdAt': DateTime.now().toIso8601String(),
      });
    }

    for (final doc in _attachedDocuments) {
      final mId = _fileMediaIdMap[doc.path] ??= _uuid.v4();
      final status = _mediaStatusMap[doc.path] ?? 'local';
      int fileSize = 0;
      try {
        if (doc.existsSync()) fileSize = doc.lengthSync();
      } catch (_) {}
      await widget.database.insertMedia({
        'id': mId,
        'articleId': _articleId,
        'localFilePath': doc.absolute.path,
        'mediaType': 'document',
        'fileSize': fileSize,
        'uploadStatus': status,
        'bytesUploaded': status == 'confirmed' ? fileSize : 0,
        'totalBytes': fileSize,
        'createdAt': DateTime.now().toIso8601String(),
      });
    }

    if (_recordedAudioFile != null) {
      final audio = _recordedAudioFile!;
      final mId = _fileMediaIdMap[audio.path] ??= _uuid.v4();
      final status = _mediaStatusMap[audio.path] ?? 'local';
      int fileSize = 0;
      try {
        if (audio.existsSync()) fileSize = audio.lengthSync();
      } catch (_) {}
      await widget.database.insertMedia({
        'id': mId,
        'articleId': _articleId,
        'localFilePath': audio.absolute.path,
        'mediaType': 'audio',
        'fileSize': fileSize,
        'captionKn': 'ಧ್ವನಿ ಟಿಪ್ಪಣಿ',
        'credit': 'ವರದಿಗಾರ (Reporter)',
        'uploadStatus': status,
        'bytesUploaded': status == 'confirmed' ? fileSize : 0,
        'totalBytes': fileSize,
        'createdAt': DateTime.now().toIso8601String(),
      });
    }
  }

  bool _isDuplicateFile(File file, List<File> list) {
    if (list.any((f) => f.path == file.path)) return true;
    try {
      final name = p.basename(file.path);
      final len = file.existsSync() ? file.lengthSync() : 0;
      return list.any((f) {
        if (p.basename(f.path) == name) {
          final fLen = f.existsSync() ? f.lengthSync() : 0;
          return fLen == len;
        }
        return false;
      });
    } catch (_) {
      return false;
    }
  }

  Future<File> _persistToAppStorage(File source, String subfolder) async {
    try {
      Directory appDir;
      if (widget.getMediaDirectory != null) {
        appDir = await widget.getMediaDirectory!();
      } else {
        try {
          appDir = await getApplicationDocumentsDirectory()
              .timeout(const Duration(milliseconds: 500));
        } catch (_) {
          appDir = Directory.systemTemp;
        }
      }
      final targetDir = Directory(p.join(appDir.path, 'media', subfolder));
      if (!targetDir.existsSync()) {
        targetDir.createSync(recursive: true);
      }
      if (p.isWithin(targetDir.path, source.path)) {
        return source;
      }
      final ext = p.extension(source.path);
      final baseName = p.basenameWithoutExtension(source.path);
      final safeName = '${DateTime.now().millisecondsSinceEpoch}_$baseName$ext';
      final targetFile = File(p.join(targetDir.path, safeName));
      final copied = source.copySync(targetFile.path);
      return copied;
    } catch (e) {
      debugPrint('[Composer] persistToAppStorage fallback: $e');
      return source;
    }
  }

  Future<bool> _showDiscardConfirmDialog() async {
    final result = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Row(
          children: [
            Icon(Icons.warning_amber_rounded, color: Colors.amber),
            SizedBox(width: 8),
            Expanded(child: Text('ಉಳಿಸದ ಬದಲಾವಣೆಗಳು')),
          ],
        ),
        content: const Text(
          'ನಿಮ್ಮ ವರದಿಯಲ್ಲಿ ಉಳಿಸದ ಬದಲಾವಣೆಗಳಿವೆ. ಕರಡಾಗಿ ಉಳಿಸಿ ನಿರ್ಗಮಿಸಲು ಬಯಸುವಿರಾ ಅಥವಾ ಬದಲಾವಣೆಗಳನ್ನು ತ್ಯಜಿಸಲು ಬಯಸುವಿರಾ?',
          style: TextStyle(fontSize: 14),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop('discard'),
            child: const Text('ತ್ಯಜಿಸಿ (Discard)', style: TextStyle(color: Colors.red)),
          ),
          OutlinedButton(
            onPressed: () => Navigator.of(ctx).pop('cancel'),
            child: const Text('ರದ್ದುಮಾಡಿ (Cancel)'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(ctx).pop('save'),
            style: FilledButton.styleFrom(backgroundColor: AppTheme.primaryColor),
            child: const Text('ಕರಡು ಉಳಿಸಿ ಮತ್ತು ನಿರ್ಗಮಿಸಿ (Save & Exit)'),
          ),
        ],
      ),
    );

    if (result == 'discard') {
      return true;
    } else if (result == 'save') {
      await _saveDraftLocally(showFeedback: true);
      return true;
    }
    return false;
  }

  Future<void> _handleOptionalLocation() async {
    try {
      LocationPermission permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }

      if (permission == LocationPermission.whileInUse || permission == LocationPermission.always) {
        final pos = await Geolocator.getCurrentPosition(
          locationSettings: const LocationSettings(accuracy: LocationAccuracy.medium),
        );
        if (!mounted) return;
        setState(() {
          _latitude = pos.latitude;
          _longitude = pos.longitude;
          if (_locationNameController.text.isEmpty) {
            _locationNameController.text = 'ಕೊಡಗು (${pos.latitude.toStringAsFixed(3)}, ${pos.longitude.toStringAsFixed(3)})';
          }
          _isDirty = true;
        });
        _triggerAutoSave();
      } else {
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('ಸ್ಥಳ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ನೀವು ಸ್ಥಳದ ಹೆಸರನ್ನು ನೇರವಾಗಿ ನಮೂದಿಸಬಹುದು.')),
        );
      }
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('GPS ಪಡೆಯಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ: $e')),
      );
    }
  }

  Future<void> _capturePhoto() async {
    final photo = await widget.cameraService.capturePhoto();
    if (photo != null && mounted) {
      if (_isDuplicateFile(photo, _capturedImages)) return;
      final saved = await _persistToAppStorage(photo, 'photos');
      final mId = _uuid.v4();
      _fileMediaIdMap[saved.path] = mId;
      _mediaStatusMap[saved.path] = 'local';
      setState(() {
        _capturedImages.add(saved);
        _isDirty = true;
      });
      _triggerAutoSave();
    }
  }

  Future<void> _choosePhotos() async {
    try {
      final pickedFiles = await widget.cameraService.pickMultipleImages();
      if (pickedFiles.isEmpty || !mounted) return;

      final List<File> toAdd = [];
      for (final file in pickedFiles) {
        try {
          if (file.existsSync() && file.lengthSync() > 20 * 1024 * 1024) {
            if (mounted) {
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(content: Text('ಫೋಟೋ ಗಾತ್ರ 20 MB ಗಿಂತ ಹೆಚ್ಚಾಗಿದೆ: ${p.basename(file.path)}')),
              );
            }
            continue;
          }
        } catch (_) {}

        if (_isDuplicateFile(file, _capturedImages) || _isDuplicateFile(file, toAdd)) continue;

        final saved = await _persistToAppStorage(file, 'photos');
        final mId = _uuid.v4();
        _fileMediaIdMap[saved.path] = mId;
        _mediaStatusMap[saved.path] = 'local';
        toAdd.add(saved);
      }

      if (toAdd.isNotEmpty && mounted) {
        setState(() {
          _capturedImages.addAll(toAdd);
          _isDirty = true;
        });
        _triggerAutoSave();
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('ಫೋಟೋ ಆಯ್ಕೆ ದೋಷ: $e')),
        );
      }
    }
  }

  Future<void> _captureVideo() async {
    final video = await widget.cameraService.captureVideo();
    if (video != null && mounted) {
      try {
        if (video.existsSync() && video.lengthSync() > 50 * 1024 * 1024) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('ವೀಡಿಯೋ ಗಾತ್ರ 50 MB ಗಿಂತ ಹೆಚ್ಚಾಗಿದೆ (Video exceeds 50 MB limit)')),
          );
          return;
        }
      } catch (_) {}

      if (_isDuplicateFile(video, _capturedVideos)) return;
      final saved = await _persistToAppStorage(video, 'videos');
      final mId = _uuid.v4();
      _fileMediaIdMap[saved.path] = mId;
      _mediaStatusMap[saved.path] = 'local';
      setState(() {
        _capturedVideos.add(saved);
        _isDirty = true;
      });
      _triggerAutoSave();
    }
  }

  Future<void> _chooseVideo() async {
    try {
      final picked = await widget.cameraService.pickVideoFromGallery();
      if (picked == null || !mounted) return;

      try {
        if (picked.existsSync() && picked.lengthSync() > 50 * 1024 * 1024) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('ವೀಡಿಯೋ ಗಾತ್ರ 50 MB ಗಿಂತ ಹೆಚ್ಚಾಗಿದೆ (Video exceeds 50 MB limit)')),
          );
          return;
        }
      } catch (_) {}

      if (_isDuplicateFile(picked, _capturedVideos)) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('ಈ ವೀಡಿಯೋ ಈಗಾಗಲೇ ಲಗತ್ತಿಸಲಾಗಿದೆ (Video already attached)')),
        );
        return;
      }

      final saved = await _persistToAppStorage(picked, 'videos');
      final mId = _uuid.v4();
      _fileMediaIdMap[saved.path] = mId;
      _mediaStatusMap[saved.path] = 'local';
      setState(() {
        _capturedVideos.add(saved);
        _isDirty = true;
      });
      _triggerAutoSave();
    } catch (e) {
      debugPrint('[DEBUG] _choosePhotos error: $e');
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('ವೀಡಿಯೋ ಆಯ್ಕೆ ದೋಷ: $e')),
        );
      }
    }
  }

  Future<void> _chooseAudioOrDocument() async {
    await showModalBottomSheet(
      context: context,
      builder: (ctx) => SafeArea(
        child: Wrap(
          children: [
            ListTile(
              leading: const Icon(Icons.audio_file_outlined, color: Colors.orange),
              title: const Text('ಧ್ವನಿ ಕಡತ ಆರಿಸಿ (Choose Audio Recording)'),
              subtitle: const Text('m4a, mp3, wav, aac, ogg, opus (Max 50 MB)'),
              onTap: () {
                Navigator.of(ctx).pop();
                _pickAudioFile();
              },
            ),
            ListTile(
              leading: const Icon(Icons.attach_file, color: Colors.teal),
              title: const Text('ದಾಖಲೆ / ಕಡತ ಆರಿಸಿ (Choose Document)'),
              subtitle: const Text('pdf, doc, docx, txt (Max 25 MB)'),
              onTap: () {
                Navigator.of(ctx).pop();
                _pickDocument();
              },
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _pickAudioFile() async {
    try {
      final picked = await widget.audioService.pickAudioFile();
      if (picked == null || !mounted) return;

      try {
        if (picked.existsSync() && picked.lengthSync() > 50 * 1024 * 1024) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('ಧ್ವನಿ ಕಡತ 50 MB ಗಿಂತ ಹೆಚ್ಚಾಗಿದೆ (Audio exceeds 50 MB limit)')),
          );
          return;
        }
      } catch (_) {}

      final saved = await _persistToAppStorage(picked, 'audio');
      final mId = _uuid.v4();
      _fileMediaIdMap[saved.path] = mId;
      _mediaStatusMap[saved.path] = 'local';
      setState(() {
        _recordedAudioFile = saved;
        _isDirty = true;
      });
      _triggerAutoSave();
    } catch (e) {
      debugPrint('[DEBUG] _choosePhotos error: $e');
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('ಧ್ವನಿ ಕಡತ ಆಯ್ಕೆ ದೋಷ: $e')),
        );
      }
    }
  }

  Future<void> _pickDocument() async {
    try {
      final docService = widget.documentService;
      if (docService == null) return;
      final doc = await docService.pickDocument();
      if (doc != null && mounted) {
        if (_isDuplicateFile(doc, _attachedDocuments)) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('ಈ ದಾಖಲೆ ಈಗಾಗಲೇ ಲಗತ್ತಿಸಲಾಗಿದೆ (Document already attached)')),
          );
          return;
        }
        final mId = _uuid.v4();
        _fileMediaIdMap[doc.path] = mId;
        _mediaStatusMap[doc.path] = 'local';
        setState(() {
          _attachedDocuments.add(doc);
          _isDirty = true;
        });
        _triggerAutoSave();
      }
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('ದಾಖಲೆ ದೋಷ (Document error): $e')),
      );
    }
  }

  Future<void> _toggleAudioRecording() async {
    if (!_isRecording) {
      await widget.audioService.startRecording();
      setState(() => _isRecording = true);
    } else {
      final file = await widget.audioService.stopRecording();
      if (file != null && mounted) {
        final saved = await _persistToAppStorage(file, 'audio');
        final mId = _uuid.v4();
        _fileMediaIdMap[saved.path] = mId;
        _mediaStatusMap[saved.path] = 'local';
        setState(() {
          _isRecording = false;
          _recordedAudioFile = saved;
          _isDirty = true;
        });
        _triggerAutoSave();
      } else if (mounted) {
        setState(() => _isRecording = false);
      }
    }
  }

  Future<void> _submitArticle() async {
    if (_titleController.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('ದಯವಿಟ್ಟು ಶೀರ್ಷಿಕೆಯನ್ನು ನಮೂದಿಸಿ (Please enter headline)')),
      );
      return;
    }

    if (_contentController.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('ದಯವಿಟ್ಟು ಸುದ್ದಿಯ ವಿವರವನ್ನು ನಮೂದಿಸಿ (Please enter article content)')),
      );
      return;
    }

    // Category validation: must resolve to a verified UUID
    String? effectiveCategoryId = _selectedCategoryId;
    if (effectiveCategoryId == null || !SyntheticCategoryMapping.isValidUuid(effectiveCategoryId)) {
      final resolved = SyntheticCategoryMapping.resolveToUuid(effectiveCategoryId, _categories);
      if (resolved != null) {
        effectiveCategoryId = resolved;
        _selectedCategoryId = resolved;
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('ದಯವಿಟ್ಟು ಮಾನ್ಯವಾದ ವರ್ಗವನ್ನು ಆಯ್ಕೆಮಾಡಿ (Please select a valid category)'),
            backgroundColor: Colors.red,
          ),
        );
        return;
      }
    }

    setState(() => _isSubmitting = true);

    try {
      // 1. Save locally with submitted status
      final articleData = {
        'id': _articleId,
        'title': _titleController.text.trim(),
        'slug': _slug.isNotEmpty ? _slug : 'vartha-draft-$_articleId',
        'contentPlain': _contentController.text.trim(),
        'categoryId': _selectedCategoryId,
        'priority': _isBreaking ? 'breaking' : _priority,
        'is_breaking': _isBreaking,
        'status': 'submitted',
        'locationName': _locationNameController.text.trim(),
        'locationLat': _latitude,
        'locationLng': _longitude,
        'editorialNotes': _editorialFeedback,
        'isLocallyModified': true,
        'updatedAt': DateTime.now().toIso8601String(),
      };

      await widget.database.upsertArticle(articleData);

      // Queue UPDATE_ARTICLE mutation to ensure content is saved
      await widget.database.queueMutation({
        'localOpId': _uuid.v4(),
        'entityId': _articleId,
        'operationType': 'UPDATE_ARTICLE',
        'payloadJson': jsonEncode(articleData),
        'idempotencyKey': 'update-$_articleId-${DateTime.now().millisecondsSinceEpoch}',
        'retryCount': 0,
        'status': 'pending',
        'createdAt': DateTime.now().toIso8601String(),
      });

      try {
        if (sl.isRegistered<SyncCoordinator>()) {
          unawaited(sl<SyncCoordinator>().drainQueue());
        }
      } catch (_) {}

      // 2. Stage captured images with MediaPipeline (EXIF stripping) and queue UPLOAD_MEDIA mutations
      for (final img in _capturedImages) {
        final mediaId = _fileMediaIdMap[img.path] ??= _uuid.v4();
        final currentStatus = _mediaStatusMap[img.path] ?? 'local';
        if (currentStatus == 'confirmed') continue;

        int fileSize = 0;
        try {
          if (img.existsSync()) fileSize = img.lengthSync();
        } catch (_) {}

        try {
          await widget.mediaPipeline.processImage(
            rawImageFile: img,
            reporterId: widget.currentReporterId,
            articleId: _articleId,
            captionKn: 'ವರದಿಗಾರರ ಫೋಟೋ',
            credit: 'ವರದಿಗಾರ (Reporter)',
            attachLocation: _latitude != null,
            optionalLat: _latitude,
            optionalLng: _longitude,
          );
        } catch (e) {
          // Fallback if native image compress plugin is unavailable (e.g. host test runner)
          await widget.database.insertMedia({
            'id': mediaId,
            'articleId': _articleId,
            'localFilePath': img.absolute.path,
            'mediaType': 'image',
            'fileSize': fileSize,
            'captionKn': 'ವರದಿಗಾರರ ಫೋಟೋ',
            'credit': 'ವರದಿಗಾರ (Reporter)',
            'uploadStatus': 'pending',
            'bytesUploaded': 0,
            'totalBytes': fileSize,
            'createdAt': DateTime.now().toIso8601String(),
          });
        }

        _mediaStatusMap[img.path] = 'pending';

        await widget.database.queueMutation({
          'localOpId': _uuid.v4(),
          'entityId': mediaId,
          'operationType': 'UPLOAD_MEDIA',
          'payloadJson': jsonEncode({
            'mediaId': mediaId,
            'articleId': _articleId,
            'filePath': img.absolute.path,
            'mediaType': 'image',
          }),
          'idempotencyKey': 'media-img-$mediaId',
          'retryCount': 0,
          'status': 'pending',
          'createdAt': DateTime.now().toIso8601String(),
        });
      }

      // 3. Stage captured videos and queue UPLOAD_VIDEO mutations
      for (final vid in _capturedVideos) {
        final mediaId = _fileMediaIdMap[vid.path] ??= _uuid.v4();
        final currentStatus = _mediaStatusMap[vid.path] ?? 'local';
        if (currentStatus == 'confirmed') continue;

        int fileSize = 0;
        try {
          if (vid.existsSync()) fileSize = vid.lengthSync();
        } catch (_) {}

        await widget.database.insertMedia({
          'id': mediaId,
          'articleId': _articleId,
          'localFilePath': vid.absolute.path,
          'mediaType': 'video',
          'fileSize': fileSize,
          'captionKn': 'ವರದಿಗಾರರ ವೀಡಿಯೋ',
          'credit': 'ವರದಿಗಾರ (Reporter)',
          'uploadStatus': 'pending',
          'bytesUploaded': 0,
          'totalBytes': fileSize,
          'createdAt': DateTime.now().toIso8601String(),
        });

        _mediaStatusMap[vid.path] = 'pending';

        await widget.database.queueMutation({
          'localOpId': _uuid.v4(),
          'entityId': mediaId,
          'operationType': 'UPLOAD_VIDEO',
          'payloadJson': jsonEncode({
            'mediaId': mediaId,
            'articleId': _articleId,
            'filePath': vid.absolute.path,
            'mediaType': 'video',
          }),
          'idempotencyKey': 'media-vid-$mediaId',
          'retryCount': 0,
          'status': 'pending',
          'createdAt': DateTime.now().toIso8601String(),
        });
      }

      // 4. Stage attached documents
      if (widget.documentService != null) {
        for (final doc in _attachedDocuments) {
          final mediaId = _fileMediaIdMap[doc.path] ??= _uuid.v4();
          final currentStatus = _mediaStatusMap[doc.path] ?? 'local';
          if (currentStatus == 'confirmed') continue;

          try {
            await widget.documentService!.stageDocument(
              documentFile: doc,
              reporterId: widget.currentReporterId,
              articleId: _articleId,
            );
          } catch (e) {
            await widget.database.insertMedia({
              'id': mediaId,
              'articleId': _articleId,
              'localFilePath': doc.absolute.path,
              'mediaType': 'document',
              'fileSize': doc.existsSync() ? doc.lengthSync() : 0,
              'uploadStatus': 'pending',
              'createdAt': DateTime.now().toIso8601String(),
            });
            await widget.database.queueMutation({
              'localOpId': _uuid.v4(),
              'entityId': mediaId,
              'operationType': 'UPLOAD_DOCUMENT',
              'payloadJson': jsonEncode({
                'mediaId': mediaId,
                'articleId': _articleId,
                'filePath': doc.absolute.path,
                'mediaType': 'document',
              }),
              'idempotencyKey': 'media-doc-$mediaId',
              'retryCount': 0,
              'status': 'pending',
              'createdAt': DateTime.now().toIso8601String(),
            });
          }

          _mediaStatusMap[doc.path] = 'pending';
        }
      }

      // 5. Stage recorded audio note
      if (_recordedAudioFile != null) {
        final audio = _recordedAudioFile!;
        final mediaId = _fileMediaIdMap[audio.path] ??= _uuid.v4();
        final currentStatus = _mediaStatusMap[audio.path] ?? 'local';
        if (currentStatus != 'confirmed') {
          int fileSize = 0;
          try {
            if (audio.existsSync()) fileSize = audio.lengthSync();
          } catch (_) {}
          await widget.database.insertMedia({
            'id': mediaId,
            'articleId': _articleId,
            'localFilePath': audio.absolute.path,
            'mediaType': 'audio',
            'fileSize': fileSize,
            'captionKn': 'ಧ್ವನಿ ಟಿಪ್ಪಣಿ',
            'credit': 'ವರದಿಗಾರ (Reporter)',
            'uploadStatus': 'pending',
            'bytesUploaded': 0,
            'totalBytes': fileSize,
            'createdAt': DateTime.now().toIso8601String(),
          });

          _mediaStatusMap[audio.path] = 'pending';

          await widget.database.queueMutation({
            'localOpId': _uuid.v4(),
            'entityId': mediaId,
            'operationType': 'UPLOAD_AUDIO',
            'payloadJson': jsonEncode({
              'mediaId': mediaId,
              'articleId': _articleId,
              'filePath': audio.absolute.path,
              'mediaType': 'audio',
            }),
            'idempotencyKey': 'media-aud-$mediaId',
            'retryCount': 0,
            'status': 'pending',
            'createdAt': DateTime.now().toIso8601String(),
          });
        }
      }

      // 6. Queue SUBMIT_ARTICLE mutation
      await widget.database.queueMutation({
        'localOpId': _uuid.v4(),
        'entityId': _articleId,
        'operationType': 'SUBMIT_ARTICLE',
        'payloadJson': jsonEncode({
          'id': _articleId,
          'title': _titleController.text.trim(),
          'slug': _slug.isNotEmpty ? _slug : 'vartha-draft-$_articleId',
          'contentPlain': _contentController.text.trim(),
          'categoryId': _selectedCategoryId,
          'priority': _isBreaking ? 'breaking' : _priority,
          'is_breaking': _isBreaking,
          'locationName': _locationNameController.text.trim(),
          'locationLat': _latitude,
          'locationLng': _longitude,
        }),
        'idempotencyKey': 'submit-$_articleId-${DateTime.now().millisecondsSinceEpoch}',
        'retryCount': 0,
        'status': 'pending',
        'createdAt': DateTime.now().toIso8601String(),
      });

      try {
        if (sl.isRegistered<SyncCoordinator>()) {
          unawaited(sl<SyncCoordinator>().drainQueue());
        }
      } catch (_) {}

      // 7. If linked to an assignment, update assignment status to submitted
      if (_linkedAssignmentId != null) {
        await widget.database.updateAssignmentStatus(_linkedAssignmentId!, 'submitted');
        await widget.database.queueMutation({
          'localOpId': _uuid.v4(),
          'entityId': _linkedAssignmentId!,
          'operationType': 'UPDATE_ASSIGNMENT_STATUS',
          'payloadJson': jsonEncode({
            'id': _linkedAssignmentId!,
            'status': 'submitted',
            'articleId': _articleId,
          }),
          'idempotencyKey': 'assign-submit-$_linkedAssignmentId-$_articleId',
          'retryCount': 0,
          'status': 'pending',
          'createdAt': DateTime.now().toIso8601String(),
        });
      }

      if (mounted) {
        setState(() {
          _isSubmitting = false;
          _isDirty = false;
        });
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              _currentStatus == 'changes_requested'
                  ? 'ಪರಿಷ್ಕೃತ ವರದಿಯನ್ನು ಸುದ್ದಿಮನೆಗೆ ಸಲ್ಲಿಸಲಾಗಿದೆ (Revised story submitted)'
                  : 'ವರದಿಯನ್ನು ಸುದ್ದಿಮನೆಗೆ ಸಲ್ಲಿಸಲಾಗಿದೆ (Submitted to newsroom)',
            ),
            backgroundColor: Colors.green.shade800,
          ),
        );
      }

      widget.onSubmitted();
    } catch (e) {
      debugPrint('[DEBUG] _choosePhotos error: $e');
      if (mounted) {
        setState(() => _isSubmitting = false);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('ಸಲ್ಲಿಸಲು ವಿಫಲವಾಗಿದೆ: $e')),
        );
      }
    }
  }

  @override
  void dispose() {
    _debounceTimer?.cancel();
    _titleController.removeListener(_markDirty);
    _contentController.removeListener(_markDirty);
    _locationNameController.removeListener(_markDirty);
    _titleController.dispose();
    _contentController.dispose();
    _locationNameController.dispose();
    super.dispose();
  }

  Widget _buildMediaStatusBadge(String status) {
    Color bg;
    Color fg;
    String label;
    IconData icon;

    switch (status) {
      case 'confirmed':
      case 'uploaded':
        bg = Colors.green.shade100;
        fg = Colors.green.shade800;
        label = 'ಅಪ್‌ಲೋಡ್ ಆಗಿದೆ';
        icon = Icons.cloud_done;
        break;
      case 'uploading':
        bg = Colors.blue.shade100;
        fg = Colors.blue.shade800;
        label = 'ಅಪ್‌ಲೋಡ್ ಆಗುತ್ತಿದೆ';
        icon = Icons.cloud_upload;
        break;
      case 'failed':
        bg = Colors.red.shade100;
        fg = Colors.red.shade800;
        label = 'ವಿಫಲವಾಗಿದೆ';
        icon = Icons.error_outline;
        break;
      case 'pending':
        bg = Colors.amber.shade100;
        fg = Colors.amber.shade900;
        label = 'ಸರತಿಯಲ್ಲಿದೆ';
        icon = Icons.access_time;
        break;
      case 'local':
      default:
        bg = Colors.grey.shade200;
        fg = Colors.grey.shade800;
        label = 'ಸ್ಥಳೀಯ';
        icon = Icons.phone_android;
        break;
    }

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(4),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 10, color: fg),
          const SizedBox(width: 3),
          Text(label, style: TextStyle(fontSize: 9, color: fg, fontWeight: FontWeight.w600)),
        ],
      ),
    );
  }

  void _previewImage(File imageFile, String status) {
    final sizeKb = (imageFile.existsSync() ? imageFile.lengthSync() / 1024 : 0).toStringAsFixed(1);
    final name = p.basename(imageFile.path);

    showDialog(
      context: context,
      builder: (ctx) => Dialog(
        clipBehavior: Clip.antiAlias,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Stack(
              children: [
                if (imageFile.existsSync())
                  ConstrainedBox(
                    constraints: const BoxConstraints(maxHeight: 320),
                    child: Image.file(imageFile, fit: BoxFit.contain, width: double.infinity),
                  )
                else
                  Container(
                    height: 200,
                    color: Colors.grey.shade200,
                    child: const Center(child: Icon(Icons.broken_image, size: 48, color: Colors.grey)),
                  ),
                Positioned(
                  top: 8,
                  right: 8,
                  child: IconButton.filled(
                    style: IconButton.styleFrom(backgroundColor: Colors.black54),
                    icon: const Icon(Icons.close, color: Colors.white, size: 18),
                    onPressed: () => Navigator.of(ctx).pop(),
                  ),
                ),
              ],
            ),
            Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(name, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13), maxLines: 1, overflow: TextOverflow.ellipsis),
                  const SizedBox(height: 6),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text('$sizeKb KB', style: TextStyle(fontSize: 11, color: Colors.grey.shade600)),
                      _buildMediaStatusBadge(status),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildMediaActionButton({
    required IconData icon,
    required String labelKn,
    required String labelEn,
    required VoidCallback onPressed,
    Color? color,
    bool isActive = false,
  }) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onPressed,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
        decoration: BoxDecoration(
          color: isActive ? Colors.red.shade50 : Colors.white,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(
            color: isActive ? Colors.red : (color?.withValues(alpha: 0.3) ?? Colors.grey.shade300),
            width: isActive ? 1.5 : 1,
          ),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.02),
              blurRadius: 3,
              offset: const Offset(0, 1),
            ),
          ],
        ),
        child: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(
                color: (isActive ? Colors.red : (color ?? AppTheme.primaryColor)).withValues(alpha: 0.1),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Icon(
                icon,
                size: 20,
                color: isActive ? Colors.red : (color ?? AppTheme.primaryColor),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    labelKn,
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.bold,
                      color: isActive ? Colors.red : Colors.grey.shade800,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  Text(
                    labelEn,
                    style: TextStyle(
                      fontSize: 10,
                      color: Colors.grey.shade600,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildBreakingNewsToggle() {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    // High-contrast colors for both light and dark themes
    final Color bgColor = _isBreaking
        ? (isDark ? const Color(0xFF7F1D1D) : const Color(0xFFFEE2E2))
        : (isDark ? const Color(0xFF262626) : const Color(0xFFF3F4F6));

    final Color borderColor = _isBreaking
        ? const Color(0xFFDC2626)
        : (isDark ? const Color(0xFF6B7280) : const Color(0xFF9CA3AF));

    final Color textColor = _isBreaking
        ? (isDark ? const Color(0xFFFECACA) : const Color(0xFF991B1B))
        : (isDark ? const Color(0xFFF9FAFB) : const Color(0xFF1F2937));

    final Color iconColor = _isBreaking
        ? const Color(0xFFDC2626)
        : (isDark ? const Color(0xFFD1D5DB) : const Color(0xFF4B5563));

    return Semantics(
      button: true,
      toggled: _isBreaking,
      label: 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್',
      child: Tooltip(
        message: 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್ ಟಾಗಲ್ (Breaking News Toggle)',
        child: Material(
          color: Colors.transparent,
          child: InkWell(
            onTap: () {
              setState(() {
                _isBreaking = !_isBreaking;
                _isDirty = true;
              });
              _triggerAutoSave();
            },
            borderRadius: BorderRadius.circular(10),
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 200),
              height: 54,
              padding: const EdgeInsets.symmetric(horizontal: 12),
              decoration: BoxDecoration(
                color: bgColor,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: borderColor, width: _isBreaking ? 1.8 : 1.5),
                boxShadow: _isBreaking
                    ? [
                        BoxShadow(
                          color: const Color(0xFFDC2626).withValues(alpha: 0.15),
                          blurRadius: 4,
                          offset: const Offset(0, 1),
                        ),
                      ]
                    : null,
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  Icon(
                    _isBreaking ? Icons.bolt_rounded : Icons.bolt_outlined,
                    color: iconColor,
                    size: 20,
                  ),
                  const SizedBox(width: 6),
                  Text(
                    'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: _isBreaking ? FontWeight.bold : FontWeight.w600,
                      color: textColor,
                    ),
                  ),
                  if (_isBreaking) ...[
                    const SizedBox(width: 6),
                    const Icon(
                      Icons.check_circle_rounded,
                      color: Color(0xFFDC2626),
                      size: 15,
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !_isDirty && !_isSubmitting,
      onPopInvokedWithResult: (didPop, result) async {
        if (didPop) return;
        final shouldLeave = await _showDiscardConfirmDialog();
        if (shouldLeave == true && context.mounted) {
          Navigator.of(context).pop();
        }
      },
      child: Scaffold(
        appBar: AppBar(
          leading: IconButton(
            icon: const Icon(Icons.arrow_back),
            tooltip: 'ಹಿಂದಕ್ಕೆ (Back)',
            onPressed: () async {
              if (_isDirty && !_isSubmitting) {
                final shouldLeave = await _showDiscardConfirmDialog();
                if (shouldLeave == true && context.mounted) {
                  Navigator.of(context).pop();
                }
              } else {
                Navigator.of(context).pop();
              }
            },
          ),
          title: const Text('ವರದಿ ರಚನೆ (Field Composer)'),
          actions: [
            if (_isSaving)
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: 8),
                child: Center(
                  child: SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                  ),
                ),
              ),
            IconButton(
              icon: const Icon(Icons.save_outlined),
              tooltip: 'ಕರಡು ಉಳಿಸಿ (Save Draft)',
              onPressed: _isSaving || _isSubmitting ? null : () => _saveDraftLocally(showFeedback: true),
            ),
            IconButton(
              icon: const Icon(Icons.auto_awesome),
              tooltip: 'AI ಸುದ್ದಿ ಸಹಾಯಕ (AI Assist)',
              onPressed: () {
                showModalBottomSheet(
                  context: context,
                  isScrollControlled: true,
                  builder: (_) => AIAssistBottomSheet(
                    aiService: sl<AINewsroomService>(),
                    currentTitle: _titleController.text,
                    currentContent: _contentController.text,
                    recordedAudio: _recordedAudioFile,
                    attachedDocument: _attachedDocuments.isNotEmpty ? _attachedDocuments.first : null,
                    onApplyTitle: (t) => setState(() {
                      _titleController.text = t;
                      _isDirty = true;
                    }),
                    onApplySubtitle: (s) {},
                    onAppendContent: (c) {
                      setState(() {
                        if (_contentController.text.trim().isEmpty) {
                          _contentController.text = c;
                        } else {
                          _contentController.text += '\n\n$c';
                        }
                        _isDirty = true;
                      });
                    },
                  ),
                );
              },
            ),
            IconButton(
              icon: Icon(
                _currentStatus == 'changes_requested'
                    ? Icons.published_with_changes_rounded
                    : Icons.send_rounded,
              ),
              tooltip: _currentStatus == 'changes_requested'
                  ? 'ತಿದ್ದುಪಡಿ ಸಲ್ಲಿಸಿ (Resubmit Revision)'
                  : 'ಸುದ್ದಿಮನೆಗೆ ಸಲ್ಲಿಸಿ (Submit)',
              onPressed: _isSubmitting || _isSaving ? null : _submitArticle,
            ),
          ],
        ),
        body: SingleChildScrollView(
          padding: const EdgeInsets.all(16.0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Linked Assignment Context Callout
              if (_linkedAssignmentId != null) ...[
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                  decoration: BoxDecoration(
                    color: Colors.blue.shade50,
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: Colors.blue.shade200),
                  ),
                  child: Row(
                    children: [
                      Icon(Icons.assignment_turned_in, size: 20, color: Colors.blue.shade700),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'ನಿಯೋಜಿತ ವರದಿ (Linked Editorial Assignment)',
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.bold,
                                color: Colors.blue.shade900,
                              ),
                            ),
                            if (_linkedAssignmentTitle != null && _linkedAssignmentTitle!.isNotEmpty) ...[
                              const SizedBox(height: 2),
                              Text(
                                _linkedAssignmentTitle!,
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w600,
                                  color: Colors.blue.shade800,
                                ),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ],
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
              ],

              // Editorial Revision Feedback Callout
              if (_editorialFeedback != null && _editorialFeedback!.trim().isNotEmpty) ...[
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFFE4E6),
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: const Color(0xFFFDA4AF)),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(Icons.rate_review, size: 20, color: Color(0xFFE11D48)),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'ಸಂಪಾದಕರ ತಿದ್ದುಪಡಿ ಸೂಚನೆ (Editor Revision Feedback):',
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.bold,
                                color: Color(0xFF9F1239),
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              _editorialFeedback!,
                              style: const TextStyle(
                                fontSize: 13,
                                color: Color(0xFF881337),
                                height: 1.3,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
              ],

              // Headline Input
              TextField(
                controller: _titleController,
                onChanged: _onTitleChanged,
                maxLines: 2,
                style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                decoration: const InputDecoration(
                  labelText: 'ಕನ್ನಡ ಶೀರ್ಷಿಕೆ (Headline) *',
                  hintText: 'ಉದಾ: ಮಡಿಕೇರಿ ಸುತ್ತಮುತ್ತ ಭಾರಿ ಮಳೆ',
                ),
              ),
              const SizedBox(height: 8),

              // Transliterated English Slug Preview
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                decoration: BoxDecoration(
                  color: Colors.grey.shade100,
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.link, size: 14, color: Colors.grey),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text(
                        _slug.isNotEmpty ? '/news/$_slug' : '/news/slug-preview',
                        style: TextStyle(fontSize: 12, color: Colors.grey.shade700, fontStyle: FontStyle.italic),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // Category & Breaking News Row
              Row(
                children: [
                  Expanded(
                    child: Builder(
                      builder: (context) {
                        final hasSelected = _categories.any((c) => c['id'] == _selectedCategoryId);
                        final effectiveValue = hasSelected
                            ? _selectedCategoryId
                            : (_categories.isNotEmpty ? _categories.first['id'] as String : null);
                        return DropdownButtonFormField<String>(
                          isExpanded: true,
                          initialValue: effectiveValue,
                          decoration: const InputDecoration(
                            labelText: 'ವರ್ಗ (Category)',
                          ),
                          items: _categories.map((c) {
                            return DropdownMenuItem<String>(
                              value: c['id'] as String,
                              child: Text(c['nameKn'] as String? ?? 'ವರ್ಗ'),
                            );
                          }).toList(),
                          onChanged: (val) {
                            setState(() {
                              _selectedCategoryId = val;
                              _isDirty = true;
                            });
                            _triggerAutoSave();
                          },
                        );
                      },
                    ),
                  ),
                  const SizedBox(width: 12),
                  _buildBreakingNewsToggle(),
                ],
              ),
              const SizedBox(height: 16),

              // Optional Location Row
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _locationNameController,
                      decoration: const InputDecoration(
                        labelText: 'ವರದಿ ಸ್ಥಳ (Location)',
                        prefixIcon: Icon(Icons.location_on_outlined),
                      ),
                      onChanged: (_) {
                        _markDirty();
                        _triggerAutoSave();
                      },
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filledTonal(
                    icon: const Icon(Icons.my_location),
                    tooltip: 'GPS ನಿಂದ ಪಡೆಯಿರಿ (Optional)',
                    onPressed: _handleOptionalLocation,
                  ),
                ],
              ),
              const SizedBox(height: 16),

              // Body Content
              TextField(
                controller: _contentController,
                onChanged: (_) {
                  _markDirty();
                  _triggerAutoSave();
                },
                maxLines: 10,
                decoration: const InputDecoration(
                  labelText: 'ಸುದ್ದಿ ವಿವರ (Article Body) *',
                  hintText: 'ಘಟನೆಯ ವಿವರಗಳನ್ನು ಇಲ್ಲಿ ಬರೆಯಿರಿ...',
                  alignLabelWithHint: true,
                ),
              ),
              const SizedBox(height: 6),

              // Word Count & Read Time Bar
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 4),
                child: Row(
                  children: [
                    Expanded(
                      child: Row(
                        children: [
                          Icon(Icons.notes_rounded, size: 14, color: Colors.grey.shade600),
                          const SizedBox(width: 4),
                          Flexible(
                            child: Text(
                              'ಪದಗಳು: $_wordCount  •  $_readingTimeMinutes ನಿ.',
                              style: TextStyle(fontSize: 12, color: Colors.grey.shade700, fontWeight: FontWeight.w500),
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    if (_isDirty)
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Container(
                            width: 8,
                            height: 8,
                            decoration: const BoxDecoration(
                              color: Colors.amber,
                              shape: BoxShape.circle,
                            ),
                          ),
                          const SizedBox(width: 4),
                          Text(
                            'ಉಳಿಸಿಲ್ಲ (Unsaved)',
                            style: TextStyle(fontSize: 11, color: Colors.amber.shade900, fontWeight: FontWeight.w600),
                          ),
                        ],
                      )
                    else
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.check_circle_outline, size: 14, color: Colors.green),
                          const SizedBox(width: 4),
                          Text(
                            'ಉಳಿಸಲಾಗಿದೆ (Saved)',
                            style: TextStyle(fontSize: 11, color: Colors.green.shade800),
                          ),
                        ],
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 20),

              // Media Capture Toolbar
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: Text(
                      'ಮಾಧ್ಯಮ ಲಗತ್ತುಗಳು (Media Attachments)',
                      style: TextStyle(fontWeight: FontWeight.bold, color: Colors.grey.shade800, fontSize: 14),
                    ),
                  ),
                  if (_capturedImages.isNotEmpty || _capturedVideos.isNotEmpty || _attachedDocuments.isNotEmpty || _recordedAudioFile != null)
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                      decoration: BoxDecoration(
                        color: AppTheme.primaryColor.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Text(
                        'ಒಟ್ಟು: ${_capturedImages.length + _capturedVideos.length + _attachedDocuments.length + (_recordedAudioFile != null ? 1 : 0)}',
                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: AppTheme.primaryColor),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 10),

              // 6-Action Kannada-First Media Grid
              Row(
                children: [
                  Expanded(
                    child: _buildMediaActionButton(
                      icon: Icons.camera_alt,
                      labelKn: 'ಫೋಟೋ ತೆಗೆಯಿರಿ',
                      labelEn: 'Take Photo',
                      color: Colors.indigo,
                      onPressed: _capturePhoto,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _buildMediaActionButton(
                      icon: Icons.photo_library,
                      labelKn: 'ಫೋಟೋಗಳನ್ನು ಆರಿಸಿ',
                      labelEn: 'Choose Photos',
                      color: Colors.blue,
                      onPressed: _choosePhotos,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: _buildMediaActionButton(
                      icon: Icons.videocam,
                      labelKn: 'ವೀಡಿಯೋ ರೆಕಾರ್ಡ್',
                      labelEn: 'Record Video',
                      color: Colors.purple,
                      onPressed: _captureVideo,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _buildMediaActionButton(
                      icon: Icons.video_library,
                      labelKn: 'ವೀಡಿಯೋ ಆರಿಸಿ',
                      labelEn: 'Choose Video',
                      color: Colors.teal,
                      onPressed: _chooseVideo,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: _buildMediaActionButton(
                      icon: _isRecording ? Icons.stop : Icons.mic,
                      labelKn: _isRecording ? 'ರೆಕಾರ್ಡಿಂಗ್ ನಿಲ್ಲಿಸಿ' : 'ಧ್ವನಿ ರೆಕಾರ್ಡ್',
                      labelEn: _isRecording ? 'Stop Recording' : 'Record Audio',
                      color: Colors.deepOrange,
                      isActive: _isRecording,
                      onPressed: _toggleAudioRecording,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _buildMediaActionButton(
                      icon: Icons.attachment,
                      labelKn: 'ಧ್ವನಿ/ದಾಖಲೆ ಆರಿಸಿ',
                      labelEn: 'Choose Audio/File',
                      color: Colors.brown,
                      onPressed: _chooseAudioOrDocument,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),

              // Captured Images Tray
              if (_capturedImages.isNotEmpty) ...[
                Row(
                  children: [
                    const Icon(Icons.image, size: 16, color: Colors.blue),
                    const SizedBox(width: 4),
                    Expanded(
                      child: Text(
                        'ಫೋಟೋಗಳು (${_capturedImages.length}) - ಪೂರ್ವವೀಕ್ಷಣೆಗೆ ಸ್ಪರ್ಶಿಸಿ',
                        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Colors.grey.shade700),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                SizedBox(
                  height: 110,
                  child: ListView.builder(
                    scrollDirection: Axis.horizontal,
                    itemCount: _capturedImages.length,
                    itemBuilder: (ctx, idx) {
                      final img = _capturedImages[idx];
                      final status = _mediaStatusMap[img.path] ?? 'local';
                      return Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: GestureDetector(
                          onTap: () => _previewImage(img, status),
                          child: Stack(
                            children: [
                              Container(
                                width: 100,
                                height: 110,
                                decoration: BoxDecoration(
                                  borderRadius: BorderRadius.circular(8),
                                  border: Border.all(color: Colors.grey.shade300),
                                ),
                                child: ClipRRect(
                                  borderRadius: BorderRadius.circular(8),
                                  child: Image.file(
                                    img,
                                    width: 100,
                                    height: 110,
                                    fit: BoxFit.cover,
                                    errorBuilder: (_, __, ___) => Container(
                                      color: Colors.grey.shade200,
                                      child: const Icon(Icons.broken_image, color: Colors.grey),
                                    ),
                                  ),
                                ),
                              ),
                              Positioned(
                                bottom: 4,
                                left: 4,
                                child: _buildMediaStatusBadge(status),
                              ),
                              Positioned(
                                top: 2,
                                right: 2,
                                child: InkWell(
                                  onTap: () {
                                    setState(() {
                                      _capturedImages.removeAt(idx);
                                      _isDirty = true;
                                    });
                                    _triggerAutoSave();
                                  },
                                  child: Container(
                                    padding: const EdgeInsets.all(3),
                                    decoration: const BoxDecoration(
                                      color: Colors.black54,
                                      shape: BoxShape.circle,
                                    ),
                                    child: const Icon(Icons.close, size: 14, color: Colors.white),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),
                const SizedBox(height: 12),
              ],

              // Captured Videos Tray
              if (_capturedVideos.isNotEmpty) ...[
                Row(
                  children: [
                    const Icon(Icons.videocam, size: 16, color: Colors.teal),
                    const SizedBox(width: 4),
                    Expanded(
                      child: Text(
                        'ವೀಡಿಯೋಗಳು (${_capturedVideos.length})',
                        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Colors.grey.shade700),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                SizedBox(
                  height: 105,
                  child: ListView.builder(
                    scrollDirection: Axis.horizontal,
                    itemCount: _capturedVideos.length,
                    itemBuilder: (ctx, idx) {
                      final vid = _capturedVideos[idx];
                      final name = p.basename(vid.path);
                      final sizeMb = (vid.existsSync() ? vid.lengthSync() / (1024 * 1024) : 0).toStringAsFixed(1);
                      final status = _mediaStatusMap[vid.path] ?? 'local';
                      return Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: Container(
                          width: 150,
                          padding: const EdgeInsets.all(8),
                          decoration: BoxDecoration(
                            color: Colors.teal.shade50,
                            borderRadius: BorderRadius.circular(8),
                            border: Border.all(color: Colors.teal.shade200),
                          ),
                          child: Stack(
                            children: [
                              Column(
                                mainAxisAlignment: MainAxisAlignment.center,
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      const Icon(Icons.videocam, size: 24, color: Colors.teal),
                                      const SizedBox(width: 4),
                                      Text('$sizeMb MB', style: TextStyle(fontSize: 10, color: Colors.teal.shade800, fontWeight: FontWeight.bold)),
                                    ],
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    name,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
                                  ),
                                  const Spacer(),
                                  _buildMediaStatusBadge(status),
                                ],
                              ),
                              Positioned(
                                top: 0,
                                right: 0,
                                child: InkWell(
                                  onTap: () {
                                    setState(() {
                                      _capturedVideos.removeAt(idx);
                                      _isDirty = true;
                                    });
                                    _triggerAutoSave();
                                  },
                                  child: Container(
                                    padding: const EdgeInsets.all(2),
                                    decoration: const BoxDecoration(
                                      color: Colors.black54,
                                      shape: BoxShape.circle,
                                    ),
                                    child: const Icon(Icons.close, size: 14, color: Colors.white),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),
                const SizedBox(height: 12),
              ],

              // Attached Documents Tray
              if (_attachedDocuments.isNotEmpty) ...[
                Row(
                  children: [
                    const Icon(Icons.description, size: 16, color: Colors.brown),
                    const SizedBox(width: 4),
                    Expanded(
                      child: Text(
                        'ದಾಖಲೆಗಳು (${_attachedDocuments.length})',
                        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Colors.grey.shade700),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Column(
                  children: _attachedDocuments.asMap().entries.map((entry) {
                    final idx = entry.key;
                    final doc = entry.value;
                    final name = p.basename(doc.path);
                    final sizeKb = (doc.existsSync() ? doc.lengthSync() / 1024 : 0).toStringAsFixed(1);
                    final status = _mediaStatusMap[doc.path] ?? 'local';
                    return Container(
                      margin: const EdgeInsets.only(bottom: 8),
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                      decoration: BoxDecoration(
                        color: Colors.brown.shade50,
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(color: Colors.brown.shade200),
                      ),
                      child: Row(
                        children: [
                          const Icon(Icons.description, color: Colors.brown),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  name,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontWeight: FontWeight.w500, fontSize: 13),
                                ),
                                const SizedBox(height: 2),
                                Row(
                                  children: [
                                    Text('$sizeKb KB', style: TextStyle(fontSize: 11, color: Colors.grey.shade600)),
                                    const SizedBox(width: 8),
                                    _buildMediaStatusBadge(status),
                                  ],
                                ),
                              ],
                            ),
                          ),
                          IconButton(
                            icon: const Icon(Icons.delete_outline, color: Colors.red, size: 20),
                            onPressed: () {
                              setState(() {
                                _attachedDocuments.removeAt(idx);
                                _isDirty = true;
                              });
                              _triggerAutoSave();
                            },
                          ),
                        ],
                      ),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 12),
              ],

              // Recorded Audio Preview
              if (_recordedAudioFile != null) ...[
                Builder(
                  builder: (context) {
                    final audio = _recordedAudioFile!;
                    final name = p.basename(audio.path);
                    final sizeKb = (audio.existsSync() ? audio.lengthSync() / 1024 : 0).toStringAsFixed(1);
                    final status = _mediaStatusMap[audio.path] ?? 'local';
                    return Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: Colors.orange.shade50,
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(color: Colors.orange.shade200),
                      ),
                      child: Row(
                        children: [
                          const Icon(Icons.audiotrack, color: Colors.orange),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  name,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
                                ),
                                const SizedBox(height: 2),
                                Row(
                                  children: [
                                    Text('$sizeKb KB', style: TextStyle(fontSize: 11, color: Colors.grey.shade600)),
                                    const SizedBox(width: 8),
                                    _buildMediaStatusBadge(status),
                                  ],
                                ),
                              ],
                            ),
                          ),
                          IconButton(
                            icon: const Icon(Icons.play_arrow, color: Colors.orange),
                            tooltip: 'ಪ್ಲೇ ಮಾಡಿ (Play)',
                            onPressed: () => widget.audioService.playAudio(audio.path),
                          ),
                          IconButton(
                            icon: const Icon(Icons.delete_outline, color: Colors.red),
                            tooltip: 'ಅಳಿಸಿ (Delete)',
                            onPressed: () => setState(() {
                              _recordedAudioFile = null;
                              _isDirty = true;
                            }),
                          ),
                        ],
                      ),
                    );
                  },
                ),
                const SizedBox(height: 20),
              ],

              // Workflow Actions: Save Draft vs Submit
              const Divider(height: 32),
              Row(
                children: [
                  Expanded(
                    flex: 2,
                    child: OutlinedButton.icon(
                      onPressed: _isSaving || _isSubmitting ? null : () => _saveDraftLocally(showFeedback: true),
                      icon: _isSaving
                          ? const SizedBox(
                              width: 16,
                              height: 16,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(Icons.save_outlined),
                      label: Text(_isSaving ? 'ಉಳಿಸಲಾಗುತ್ತಿದೆ...' : 'ಕರಡು ಉಳಿಸಿ'),
                      style: OutlinedButton.styleFrom(
                        padding: const EdgeInsets.symmetric(vertical: 14),
                        side: const BorderSide(color: AppTheme.primaryColor),
                        foregroundColor: AppTheme.primaryColor,
                      ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    flex: 3,
                    child: ElevatedButton.icon(
                      onPressed: _isSubmitting || _isSaving ? null : _submitArticle,
                      icon: _isSubmitting
                          ? const SizedBox(
                              width: 16,
                              height: 16,
                              child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                            )
                          : Icon(
                              _currentStatus == 'changes_requested'
                                  ? Icons.published_with_changes_rounded
                                  : Icons.send_rounded,
                            ),
                      label: Text(
                        _isSubmitting
                            ? 'ಸಲ್ಲಿಸಲಾಗುತ್ತಿದೆ...'
                            : (_currentStatus == 'changes_requested'
                                ? 'ತಿದ್ದುಪಡಿ ಸಲ್ಲಿಸಿ'
                                : 'ಸುದ್ದಿಮನೆಗೆ ಸಲ್ಲಿಸಿ'),
                        style: const TextStyle(fontWeight: FontWeight.bold),
                      ),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: _currentStatus == 'changes_requested'
                            ? const Color(0xFFE11D48)
                            : AppTheme.secondaryColor,
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(vertical: 14),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Center(
                child: Text(
                  'ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿಯೂ ಕರಡು ಉಳಿಸಬಹುದು ಮತ್ತು ಸಲ್ಲಿಸಬಹುದು. ನೆಟ್‌ವರ್ಕ್ ಬಂದಾಗ ಸಿಂಕ್ ಆಗುತ್ತದೆ.',
                  style: TextStyle(fontSize: 11, color: Colors.grey.shade600),
                  textAlign: TextAlign.center,
                ),
              ),
              const SizedBox(height: 16),
            ],
          ),
        ),
      ),
    );
  }
}
