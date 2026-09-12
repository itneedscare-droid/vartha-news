import 'dart:io';
import 'package:flutter/material.dart';
import '../../services/ai_newsroom_service.dart';

class AIAssistBottomSheet extends StatefulWidget {
  final AINewsroomService aiService;
  final String currentTitle;
  final String currentContent;
  final File? recordedAudio;
  final File? attachedDocument;
  final ValueChanged<String> onApplyTitle;
  final ValueChanged<String> onApplySubtitle;
  final ValueChanged<String> onAppendContent;
  final ValueChanged<String>? onApplyThumbnailUrl;

  const AIAssistBottomSheet({
    super.key,
    required this.aiService,
    required this.currentTitle,
    required this.currentContent,
    this.recordedAudio,
    this.attachedDocument,
    required this.onApplyTitle,
    required this.onApplySubtitle,
    required this.onAppendContent,
    this.onApplyThumbnailUrl,
  });

  @override
  State<AIAssistBottomSheet> createState() => _AIAssistBottomSheetState();
}

class _AIAssistBottomSheetState extends State<AIAssistBottomSheet> {
  bool _isLoading = false;
  String? _message;
  List<String> _headlineOptions = [];
  String? _summaryText;
  String? _transcriptionText;
  String? _thumbnailPreviewUrl;

  Future<void> _handleTranscribe() async {
    if (widget.recordedAudio == null) {
      setState(() => _message = 'ದಯವಿಟ್ಟು ಮೊದಲು ಧ್ವನಿ ರೆಕಾರ್ಡ್ ಮಾಡಿ (Record audio first).');
      return;
    }
    setState(() {
      _isLoading = true;
      _message = null;
    });

    final res = await widget.aiService.transcribeAudio(audioFile: widget.recordedAudio!);
    setState(() {
      _isLoading = false;
      if (res.isSuccess) {
        _transcriptionText = res.data;
      } else {
        _message = res.errorMessage;
      }
    });
  }

  Future<void> _handleHeadlines() async {
    setState(() {
      _isLoading = true;
      _message = null;
    });

    final res = await widget.aiService.generateHeadlineSuggestions(
      title: widget.currentTitle,
      content: widget.currentContent,
    );
    setState(() {
      _isLoading = false;
      if (res.isSuccess) {
        _headlineOptions = res.data ?? [];
      } else {
        _message = res.errorMessage;
      }
    });
  }

  Future<void> _handleSummary() async {
    setState(() {
      _isLoading = true;
      _message = null;
    });

    final res = await widget.aiService.generateSummary(
      title: widget.currentTitle,
      content: widget.currentContent,
    );
    setState(() {
      _isLoading = false;
      if (res.isSuccess) {
        _summaryText = res.data;
      } else {
        _message = res.errorMessage;
      }
    });
  }

  Future<void> _handleThumbnailIdea() async {
    setState(() {
      _isLoading = true;
      _message = null;
    });

    final prompt = widget.currentTitle.trim().isNotEmpty
        ? widget.currentTitle
        : 'ಕರ್ನಾಟಕ ಸುದ್ದಿ ದೃಶ್ಯ ಪರಿಕಲ್ಪನೆ';
    final res = await widget.aiService.generateThumbnailCreative(prompt: prompt);
    setState(() {
      _isLoading = false;
      if (res.isSuccess) {
        _thumbnailPreviewUrl = res.data?['preview_url'] as String?;
      } else {
        _message = res.errorMessage;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Row(
                  children: [
                    Icon(Icons.auto_awesome, color: Colors.indigo),
                    SizedBox(width: 8),
                    Text(
                      'AI ಸುದ್ದಿ ಸಹಾಯಕ (AI Assist)',
                      style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                    ),
                  ],
                ),
                IconButton(
                  icon: const Icon(Icons.close),
                  onPressed: () => Navigator.pop(context),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              margin: const EdgeInsets.only(bottom: 12),
              decoration: BoxDecoration(
                color: Colors.amber.shade50,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: Colors.amber.shade300),
              ),
              child: Row(
                children: [
                  Icon(Icons.info_outline, size: 16, color: Colors.amber.shade800),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'ಸ್ಥಳೀಯ ಅಭಿವೃದ್ಧಿ ಮೋಡ್ (Local Dev Mode - Fixture Data)',
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                        color: Colors.amber.shade900,
                      ),
                    ),
                  ),
                ],
              ),
            ),

            // Action Chips
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                ActionChip(
                  avatar: const Icon(Icons.mic, size: 16),
                  label: const Text('ಧ್ವನಿ -> ಪಠ್ಯ (Transcribe)'),
                  onPressed: _isLoading ? null : _handleTranscribe,
                ),
                ActionChip(
                  avatar: const Icon(Icons.title, size: 16),
                  label: const Text('ಶೀರ್ಷಿಕೆಗಳು (Headlines)'),
                  onPressed: _isLoading ? null : _handleHeadlines,
                ),
                ActionChip(
                  avatar: const Icon(Icons.short_text, size: 16),
                  label: const Text('ಸಾರಾಂಶ (Summary)'),
                  onPressed: _isLoading ? null : _handleSummary,
                ),
                ActionChip(
                  avatar: const Icon(Icons.image, size: 16),
                  label: const Text('ಥಂಬ್‌ನೇಲ್ (Thumbnail)'),
                  onPressed: _isLoading ? null : _handleThumbnailIdea,
                ),
              ],
            ),
            const SizedBox(height: 16),

            if (_isLoading)
              const Center(
                child: Padding(
                  padding: EdgeInsets.all(24.0),
                  child: CircularProgressIndicator(),
                ),
              ),

            if (_message != null)
              Container(
                padding: const EdgeInsets.all(12),
                margin: const EdgeInsets.only(bottom: 12),
                decoration: BoxDecoration(
                  color: Colors.amber.shade50,
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: Colors.amber.shade300),
                ),
                child: Text(
                  _message!,
                  style: TextStyle(color: Colors.amber.shade900, fontSize: 13),
                ),
              ),

            // Transcription Result
            if (_transcriptionText != null) ...[
              const Text('ಲಿಪ್ಯಂತರಗೊಂಡ ಪಠ್ಯ (Transcribed Text):', style: TextStyle(fontWeight: FontWeight.bold)),
              const SizedBox(height: 6),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: Colors.grey.shade100,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(_transcriptionText!),
              ),
              const SizedBox(height: 8),
              ElevatedButton.icon(
                icon: const Icon(Icons.check, size: 16),
                label: const Text('ವರದಿಗೆ ಸೇರಿಸಿ (Insert into Article)'),
                onPressed: () {
                  widget.onAppendContent(_transcriptionText!);
                  Navigator.pop(context);
                },
              ),
              const SizedBox(height: 12),
            ],

            // Headline Suggestions Result
            if (_headlineOptions.isNotEmpty) ...[
              const Text('ಶೀರ್ಷಿಕೆ ಸಲಹೆಗಳು (Headline Options):', style: TextStyle(fontWeight: FontWeight.bold)),
              const SizedBox(height: 6),
              ..._headlineOptions.map((h) => Card(
                    margin: const EdgeInsets.only(bottom: 8),
                    child: ListTile(
                      title: Text(h, style: const TextStyle(fontSize: 14)),
                      trailing: TextButton(
                        child: const Text('ಬಳಸಿ'),
                        onPressed: () {
                          widget.onApplyTitle(h);
                          Navigator.pop(context);
                        },
                      ),
                    ),
                  )),
              const SizedBox(height: 12),
            ],

            // Summary Result
            if (_summaryText != null) ...[
              const Text('ಸಾರಾಂಶ (Summary / Dek):', style: TextStyle(fontWeight: FontWeight.bold)),
              const SizedBox(height: 6),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: Colors.grey.shade100,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(_summaryText!),
              ),
              const SizedBox(height: 8),
              ElevatedButton.icon(
                icon: const Icon(Icons.check, size: 16),
                label: const Text('ಉಪಶೀರ್ಷಿಕೆಗೆ ಅನ್ವಯಿಸಿ (Apply to Subtitle)'),
                onPressed: () {
                  widget.onApplySubtitle(_summaryText!);
                  Navigator.pop(context);
                },
              ),
              const SizedBox(height: 12),
            ],

            // Thumbnail Concept Result
            if (_thumbnailPreviewUrl != null) ...[
              const Text('AI ಥಂಬ್‌ನೇಲ್ ಕಲ್ಪನೆ (Thumbnail Concept):', style: TextStyle(fontWeight: FontWeight.bold)),
              const SizedBox(height: 6),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: Colors.grey.shade100,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'ಸಾಂಕೇತಿಕ AI ದೃಶ್ಯ ಪರಿಕಲ್ಪನೆ (Illustrative concept ready for newsroom review)',
                      style: TextStyle(fontSize: 13),
                    ),
                    const SizedBox(height: 8),
                    if (widget.onApplyThumbnailUrl != null)
                      ElevatedButton.icon(
                        icon: const Icon(Icons.check, size: 16),
                        label: const Text('ಥಂಬ್‌ನೇಲ್‌ಗೆ ಆರಿಸಿ (Use Concept)'),
                        onPressed: () {
                          widget.onApplyThumbnailUrl!(_thumbnailPreviewUrl!);
                          Navigator.pop(context);
                        },
                      ),
                  ],
                ),
              ),
            ],
          ],

        ),
      ),
    );
  }
}
