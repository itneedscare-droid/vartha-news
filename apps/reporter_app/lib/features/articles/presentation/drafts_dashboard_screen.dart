import 'dart:async';
import 'package:flutter/material.dart';
import '../../../core/database/app_database.dart';
import '../../../core/theme/app_theme.dart';
import '../../sync/sync_coordinator.dart';
import 'widgets/sync_status_header.dart';

class DraftsDashboardScreen extends StatefulWidget {
  final IAppDatabase database;
  final SyncCoordinator syncCoordinator;
  final Function(Map<String, dynamic>?) onOpenComposer;

  const DraftsDashboardScreen({
    super.key,
    required this.database,
    required this.syncCoordinator,
    required this.onOpenComposer,
  });

  @override
  State<DraftsDashboardScreen> createState() => _DraftsDashboardScreenState();
}

class _DraftsDashboardScreenState extends State<DraftsDashboardScreen> with SingleTickerProviderStateMixin {
  late TabController _tabController;
  List<Map<String, dynamic>> _drafts = [];
  List<Map<String, dynamic>> _submitted = [];
  List<Map<String, dynamic>> _changesRequested = [];
  List<Map<String, dynamic>> _published = [];

  SyncProgress _syncProgress = const SyncProgress(status: SyncStatus.synced);
  StreamSubscription? _syncSub;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 4, vsync: this);
    _loadArticles();

    _syncSub = widget.syncCoordinator.progressStream.listen((prog) {
      if (mounted) {
        setState(() => _syncProgress = prog);
        if (prog.status == SyncStatus.synced) {
          _loadArticles();
        }
      }
    });
  }

  Future<void> _loadArticles() async {
    final all = await widget.database.getAllArticles();
    if (mounted) {
      setState(() {
        _drafts = all.where((a) => a['status'] == 'draft').toList();
        _submitted = all.where((a) => a['status'] == 'submitted' || a['status'] == 'in_review').toList();
        _changesRequested = all.where((a) => a['status'] == 'changes_requested').toList();
        _published = all.where((a) => a['status'] == 'published').toList();
      });
    }
  }

  @override
  void dispose() {
    _syncSub?.cancel();
    _tabController.dispose();
    super.dispose();
  }

  Widget _buildArticleList(List<Map<String, dynamic>> articles, {bool isChangesRequested = false}) {
    if (articles.isEmpty) {
      return Center(
        child: Text(
          'ಯಾವುದೇ ಲೇಖನಗಳಿಲ್ಲ (No articles)',
          style: TextStyle(color: Colors.grey.shade500),
        ),
      );
    }

    return ListView.builder(
      padding: const EdgeInsets.all(12),
      itemCount: articles.length,
      itemBuilder: (ctx, idx) {
        final item = articles[idx];
        final title = item['title'] as String? ?? 'ಶೀರ್ಷಿಕೆ ರಹಿತ';
        final slug = item['slug'] as String? ?? '';
        final location = item['locationName'] as String?;
        final notes = item['editorialNotes'] as String?;

        return Card(
          margin: const EdgeInsets.only(bottom: 10),
          child: Padding(
            padding: const EdgeInsets.all(12.0),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (isChangesRequested && notes != null) ...[
                  Container(
                    padding: const EdgeInsets.all(8),
                    margin: const EdgeInsets.only(bottom: 8),
                    decoration: BoxDecoration(
                      color: Colors.amber.shade100,
                      borderRadius: BorderRadius.circular(6),
                      border: Border.all(color: Colors.amber.shade300),
                    ),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Icon(Icons.feedback, size: 16, color: Colors.brown),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            'ಸಂಪಾದಕರ ಟಿಪ್ಪಣಿ: $notes',
                            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Colors.brown),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        title,
                        style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                      ),
                    ),
                    if (item['priority'] == 'breaking')
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(
                          color: Colors.red.shade100,
                          borderRadius: BorderRadius.circular(4),
                        ),
                        child: Text(
                          'ಬ್ರೇಕಿಂಗ್',
                          style: TextStyle(color: Colors.red.shade900, fontSize: 10, fontWeight: FontWeight.bold),
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  '/news/$slug',
                  style: TextStyle(fontSize: 11, color: Colors.grey.shade600, fontStyle: FontStyle.italic),
                ),
                if (location != null && location.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      Icon(Icons.location_on, size: 12, color: Colors.grey.shade600),
                      const SizedBox(width: 4),
                      Text(location, style: TextStyle(fontSize: 11, color: Colors.grey.shade600)),
                    ],
                  ),
                ],
                const SizedBox(height: 8),
                Align(
                  alignment: Alignment.centerRight,
                  child: ElevatedButton(
                    onPressed: () => widget.onOpenComposer(item),
                    style: ElevatedButton.styleFrom(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                      textStyle: const TextStyle(fontSize: 12),
                    ),
                    child: Text(isChangesRequested ? 'ತಿದ್ದುಪಡಿ ಮಾಡಿ (Revise)' : 'ವೀಕ್ಷಿಸಿ / ತಿದ್ದುಪಡಿ'),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('ವರದಿ ಕರಡುಗಳು (Drafts)'),
        bottom: TabBar(
          controller: _tabController,
          isScrollable: true,
          labelColor: Colors.white,
          unselectedLabelColor: Colors.white70,
          indicatorColor: AppTheme.secondaryColor,
          tabs: [
            Tab(text: 'ಕರಡುಗಳು (${_drafts.length})'),
            Tab(text: 'ಸಲ್ಲಿಕೆಯಾದವು (${_submitted.length})'),
            Tab(text: 'ಬದಲಾವಣೆ ಅಗತ್ಯ (${_changesRequested.length})'),
            Tab(text: 'ಪ್ರಕಟವಾದವು (${_published.length})'),
          ],
        ),
      ),
      body: Column(
        children: [
          SyncStatusHeader(
            progress: _syncProgress,
            onRetryTap: () => widget.syncCoordinator.drainQueue(),
          ),
          Expanded(
            child: TabBarView(
              controller: _tabController,
              children: [
                _buildArticleList(_drafts),
                _buildArticleList(_submitted),
                _buildArticleList(_changesRequested, isChangesRequested: true),
                _buildArticleList(_published),
              ],
            ),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => widget.onOpenComposer(null),
        backgroundColor: AppTheme.secondaryColor,
        icon: const Icon(Icons.edit, color: Colors.white),
        label: const Text('ಹೊಸ ಸುದ್ದಿ', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
      ),
    );
  }
}
