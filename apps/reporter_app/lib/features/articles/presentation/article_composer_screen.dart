import 'dart:async';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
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

class ArticleComposerScreen extends StatefulWidget {
  final IAppDatabase database;
  final CameraService cameraService;
  final AudioRecorderService audioService;
  final MediaPipelineService mediaPipeline;
  final DocumentService? documentService;
  final String currentReporterId;
  final Map<String, dynamic>? initialArticle;
  final VoidCallback onSubmitted;

  const ArticleComposerScreen({
    super.key,
    required this.database,
    required this.cameraService,
    required this.audioService,
    required this.mediaPipeline,
    this.documentService,
    required this.currentReporterId,
    this.initialArticle,
    required this.onSubmitted,
  });

  @override
  State<ArticleComposerScreen> createState() => _ArticleComposerScreenState();
}

class _ArticleComposerScreenState extends State<ArticleComposerScreen> {
  final _titleController = TextEditingController();
  final _contentController = TextEditingController();
  final _locationNameController = TextEditingController();
  final _uuid = const Uuid();

  late String _articleId;
  String _slug = '';
  String? _selectedCategoryId;
  String _priority = 'normal';
  double? _latitude;
  double? _longitude;
  bool _isBreaking = false;
  bool _isSaving = false;
  Timer? _debounceTimer;

  List<Map<String, dynamic>> _categories = [];
  final List<File> _capturedImages = [];
  final List<File> _capturedVideos = [];
  final List<File> _attachedDocuments = [];
  File? _recordedAudioFile;
  bool _isRecording = false;

  @override
  void initState() {
    super.initState();
    _initDraft();
    _loadCategories();
  }

  void _initDraft() {
    if (widget.initialArticle != null) {
      final a = widget.initialArticle!;
      _articleId = a['id'] as String;
      _titleController.text = a['title'] as String? ?? '';
      _slug = a['slug'] as String? ?? '';
      _contentController.text = a['contentPlain'] as String? ?? '';
      _selectedCategoryId = a['categoryId'] as String?;
      _priority = a['priority'] as String? ?? 'normal';
      _isBreaking = _priority == 'breaking';
      _locationNameController.text = a['locationName'] as String? ?? '';
      _latitude = a['locationLat'] as double?;
      _longitude = a['locationLng'] as double?;
    } else {
      _articleId = _uuid.v4();
    }
  }

  Future<void> _loadCategories() async {
    final cats = await widget.database.getCategories();
    if (mounted) {
      setState(() {
        _categories = cats;
        if (_selectedCategoryId == null && cats.isNotEmpty) {
          _selectedCategoryId = cats.first['id'] as String;
        }
      });
    }
  }

  void _onTitleChanged(String text) {
    setState(() {
      _slug = SlugTransliteration.generateSlug(text);
    });
    _triggerAutoSave();
  }

  void _triggerAutoSave() {
    _debounceTimer?.cancel();
    _debounceTimer = Timer(const Duration(milliseconds: 500), () {
      _saveDraftLocally();
    });
  }

  Future<void> _saveDraftLocally() async {
    if (!mounted || _titleController.text.trim().isEmpty) return;

    setState(() => _isSaving = true);

    final articleData = {
      'id': _articleId,
      'title': _titleController.text.trim(),
      'slug': _slug.isNotEmpty ? _slug : 'vartha-draft-$_articleId',
      'contentPlain': _contentController.text.trim(),
      'categoryId': _selectedCategoryId,
      'priority': _isBreaking ? 'breaking' : _priority,
      'status': 'draft',
      'locationName': _locationNameController.text.trim(),
      'locationLat': _latitude,
      'locationLng': _longitude,
      'updatedAt': DateTime.now().toIso8601String(),
    };

    await widget.database.upsertArticle(articleData);

    // Queue mutation for sync
    await widget.database.queueMutation({
      'localOpId': _uuid.v4(),
      'entityId': _articleId,
      'operationType': 'UPDATE_ARTICLE',
      'payloadJson': articleData.toString(),
      'idempotencyKey': _uuid.v4(),
      'retryCount': 0,
      'status': 'pending',
      'createdAt': DateTime.now().toIso8601String(),
    });

    if (mounted) {
      setState(() => _isSaving = false);
    }
  }

  Future<void> _handleOptionalLocation() async {
    // In accordance with Phase 4 User Review:
    // Location permission is STRICTLY OPTIONAL and never blocks reporting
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
      setState(() {
        _capturedImages.add(photo);
      });
      _triggerAutoSave();
    }
  }

  Future<void> _captureVideo() async {
    final video = await widget.cameraService.captureVideo();
    if (video != null && mounted) {
      setState(() {
        _capturedVideos.add(video);
      });
      _triggerAutoSave();
    }
  }

  Future<void> _pickDocument() async {
    try {
      final docService = widget.documentService;
      if (docService == null) return;
      final doc = await docService.pickDocument();
      if (doc != null && mounted) {
        setState(() {
          _attachedDocuments.add(doc);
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
      setState(() {
        _isRecording = false;
        _recordedAudioFile = file;
      });
      _triggerAutoSave();
    }
  }

  Future<void> _submitArticle() async {
    if (_titleController.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('ದಯವಿಟ್ಟು ಶೀರ್ಷಿಕೆಯನ್ನು ನಮೂದಿಸಿ (Please enter headline)')),
      );
      return;
    }

    await _saveDraftLocally();

    // Stage captured images into LocalMedia and queue UPLOAD_MEDIA mutations
    for (final img in _capturedImages) {
      final mediaId = _uuid.v4();
      final fileSize = await img.length();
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
      await widget.database.queueMutation({
        'localOpId': _uuid.v4(),
        'entityId': mediaId,
        'operationType': 'UPLOAD_MEDIA',
        'payloadJson': {
          'mediaId': mediaId,
          'articleId': _articleId,
          'filePath': img.absolute.path,
          'mediaType': 'image',
        }.toString(),
        'idempotencyKey': _uuid.v4(),
        'retryCount': 0,
        'status': 'pending',
        'createdAt': DateTime.now().toIso8601String(),
      });
    }

    // Stage captured videos into LocalMedia and queue UPLOAD_VIDEO mutations
    for (final vid in _capturedVideos) {
      final mediaId = _uuid.v4();
      final fileSize = await vid.length();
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
      await widget.database.queueMutation({
        'localOpId': _uuid.v4(),
        'entityId': mediaId,
        'operationType': 'UPLOAD_VIDEO',
        'payloadJson': {
          'mediaId': mediaId,
          'articleId': _articleId,
          'filePath': vid.absolute.path,
          'mediaType': 'video',
        }.toString(),
        'idempotencyKey': _uuid.v4(),
        'retryCount': 0,
        'status': 'pending',
        'createdAt': DateTime.now().toIso8601String(),
      });
    }

    // Stage attached documents into LocalMedia and queue UPLOAD_DOCUMENT mutations
    if (widget.documentService != null) {
      for (final doc in _attachedDocuments) {
        await widget.documentService!.stageDocument(
          documentFile: doc,
          reporterId: widget.currentReporterId,
          articleId: _articleId,
        );
      }
    }

    // Stage recorded audio note into LocalMedia and queue UPLOAD_AUDIO mutation
    if (_recordedAudioFile != null) {
      final mediaId = _uuid.v4();
      final fileSize = await _recordedAudioFile!.length();
      await widget.database.insertMedia({
        'id': mediaId,
        'articleId': _articleId,
        'localFilePath': _recordedAudioFile!.absolute.path,
        'mediaType': 'audio',
        'fileSize': fileSize,
        'captionKn': 'ಧ್ವನಿ ಟಿಪ್ಪಣಿ',
        'credit': 'ವರದಿಗಾರ (Reporter)',
        'uploadStatus': 'pending',
        'bytesUploaded': 0,
        'totalBytes': fileSize,
        'createdAt': DateTime.now().toIso8601String(),
      });
      await widget.database.queueMutation({
        'localOpId': _uuid.v4(),
        'entityId': mediaId,
        'operationType': 'UPLOAD_AUDIO',
        'payloadJson': {
          'mediaId': mediaId,
          'articleId': _articleId,
          'filePath': _recordedAudioFile!.absolute.path,
          'mediaType': 'audio',
        }.toString(),
        'idempotencyKey': _uuid.v4(),
        'retryCount': 0,
        'status': 'pending',
        'createdAt': DateTime.now().toIso8601String(),
      });
    }

    // Queue SUBMIT_ARTICLE mutation
    await widget.database.queueMutation({
      'localOpId': _uuid.v4(),
      'entityId': _articleId,
      'operationType': 'SUBMIT_ARTICLE',
      'payloadJson': {'id': _articleId}.toString(),
      'idempotencyKey': _uuid.v4(),
      'retryCount': 0,
      'status': 'pending',
      'createdAt': DateTime.now().toIso8601String(),
    });

    widget.onSubmitted();
  }

  @override
  void dispose() {
    _debounceTimer?.cancel();
    _titleController.dispose();
    _contentController.dispose();
    _locationNameController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('ವರದಿ ರಚನೆ (Field Composer)'),
        actions: [
          if (_isSaving)
            const Padding(
              padding: EdgeInsets.symmetric(horizontal: 16),
              child: Center(
                child: SizedBox(
                  width: 16,
                  height: 16,
                  child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                ),
              ),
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
                  onApplyTitle: (t) => setState(() => _titleController.text = t),
                  onApplySubtitle: (s) {},
                  onAppendContent: (c) {
                    setState(() {
                      if (_contentController.text.trim().isEmpty) {
                        _contentController.text = c;
                      } else {
                        _contentController.text += '\n\n$c';
                      }
                    });
                  },
                ),
              );
            },
          ),
          IconButton(
            icon: const Icon(Icons.send),
            tooltip: 'ಸುದ್ದಿಮನೆಗೆ ಸಲ್ಲಿಸಿ',
            onPressed: _submitArticle,
          ),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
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
                  child: DropdownButtonFormField<String>(
                    initialValue: _selectedCategoryId,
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
                      setState(() => _selectedCategoryId = val);
                      _triggerAutoSave();
                    },
                  ),
                ),
                const SizedBox(width: 12),
                FilterChip(
                  label: const Text('ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್'),
                  selected: _isBreaking,
                  selectedColor: Colors.red.shade100,
                  checkmarkColor: Colors.red.shade800,
                  onSelected: (val) {
                    setState(() => _isBreaking = val);
                    _triggerAutoSave();
                  },
                ),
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
                    onChanged: (_) => _triggerAutoSave(),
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
              onChanged: (_) => _triggerAutoSave(),
              maxLines: 10,
              decoration: const InputDecoration(
                labelText: 'ಸುದ್ದಿ ವಿವರ (Article Body)',
                hintText: 'ಘಟನೆಯ ವಿವರಗಳನ್ನು ಇಲ್ಲಿ ಬರೆಯಿರಿ...',
                alignLabelWithHint: true,
              ),
            ),
            const SizedBox(height: 20),

            // Media Capture Toolbar
            Text(
              'ಮಾಧ್ಯಮ ಲಗತ್ತುಗಳು (Media Attachments)',
              style: TextStyle(fontWeight: FontWeight.bold, color: Colors.grey.shade800),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                ElevatedButton.icon(
                  onPressed: _capturePhoto,
                  icon: const Icon(Icons.camera_alt),
                  label: const Text('ಫೋಟೋ'),
                ),
                ElevatedButton.icon(
                  onPressed: _captureVideo,
                  icon: const Icon(Icons.videocam),
                  label: const Text('ವೀಡಿಯೋ'),
                ),
                ElevatedButton.icon(
                  onPressed: _toggleAudioRecording,
                  icon: Icon(_isRecording ? Icons.stop : Icons.mic),
                  label: Text(_isRecording ? 'ನಿಲ್ಲಿಸಿ' : 'ಧ್ವನಿ ಟಿಪ್ಪಣಿ'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: _isRecording ? Colors.red : null,
                  ),
                ),
                ElevatedButton.icon(
                  onPressed: _pickDocument,
                  icon: const Icon(Icons.attach_file),
                  label: const Text('ಡಾಕ್ಯುಮೆಂಟ್'),
                ),
              ],
            ),
            const SizedBox(height: 12),

            // Captured Images Tray
            if (_capturedImages.isNotEmpty) ...[
              SizedBox(
                height: 90,
                child: ListView.builder(
                  scrollDirection: Axis.horizontal,
                  itemCount: _capturedImages.length,
                  itemBuilder: (ctx, idx) {
                    return Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: Stack(
                        children: [
                          ClipRRect(
                            borderRadius: BorderRadius.circular(8),
                            child: Image.file(
                              _capturedImages[idx],
                              width: 90,
                              height: 90,
                              fit: BoxFit.cover,
                            ),
                          ),
                          Positioned(
                            top: 2,
                            right: 2,
                            child: InkWell(
                              onTap: () {
                                setState(() => _capturedImages.removeAt(idx));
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
                    );
                  },
                ),
              ),
              const SizedBox(height: 12),
            ],

            // Captured Videos Tray
            if (_capturedVideos.isNotEmpty) ...[
              SizedBox(
                height: 90,
                child: ListView.builder(
                  scrollDirection: Axis.horizontal,
                  itemCount: _capturedVideos.length,
                  itemBuilder: (ctx, idx) {
                    final vid = _capturedVideos[idx];
                    final name = vid.path.split(Platform.pathSeparator).last;
                    return Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: Container(
                        width: 140,
                        padding: const EdgeInsets.all(8),
                        decoration: BoxDecoration(
                          color: Colors.blueGrey.shade50,
                          borderRadius: BorderRadius.circular(8),
                          border: Border.all(color: Colors.blueGrey.shade200),
                        ),
                        child: Stack(
                          children: [
                            Column(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                const Icon(Icons.videocam, size: 36, color: Colors.blueGrey),
                                const SizedBox(height: 4),
                                Text(
                                  name,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w500),
                                ),
                              ],
                            ),
                            Positioned(
                              top: 0,
                              right: 0,
                              child: InkWell(
                                onTap: () {
                                  setState(() => _capturedVideos.removeAt(idx));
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
              Column(
                children: _attachedDocuments.asMap().entries.map((entry) {
                  final idx = entry.key;
                  final doc = entry.value;
                  final name = doc.path.split(Platform.pathSeparator).last;
                  final sizeKb = (doc.lengthSync() / 1024).toStringAsFixed(1);
                  return Container(
                    margin: const EdgeInsets.only(bottom: 8),
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                    decoration: BoxDecoration(
                      color: Colors.teal.shade50,
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: Colors.teal.shade200),
                    ),
                    child: Row(
                      children: [
                        const Icon(Icons.description, color: Colors.teal),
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
                              Text('$sizeKb KB', style: TextStyle(fontSize: 11, color: Colors.grey.shade600)),
                            ],
                          ),
                        ),
                        IconButton(
                          icon: const Icon(Icons.delete_outline, color: Colors.red, size: 20),
                          onPressed: () {
                            setState(() => _attachedDocuments.removeAt(idx));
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
              Container(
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
                    const Expanded(
                      child: Text(
                        'ಧ್ವನಿ ಟಿಪ್ಪಣಿ ರೆಕಾರ್ಡ್ ಆಗಿದೆ (Voice Note Attached)',
                        style: TextStyle(fontWeight: FontWeight.w500),
                      ),
                    ),
                    IconButton(
                      icon: const Icon(Icons.play_arrow),
                      onPressed: () => widget.audioService.playAudio(_recordedAudioFile!.path),
                    ),
                    IconButton(
                      icon: const Icon(Icons.delete_outline, color: Colors.red),
                      onPressed: () => setState(() => _recordedAudioFile = null),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 20),
            ],

            // Action Buttons
            ElevatedButton(
              onPressed: _submitArticle,
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.secondaryColor,
                padding: const EdgeInsets.symmetric(vertical: 16),
              ),
              child: const Text(
                'ಸುದ್ದಿಮನೆಗೆ ಸಲ್ಲಿಸಿ (Submit to Newsroom)',
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
