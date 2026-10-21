import 'dart:async';
import 'package:flutter/material.dart';
import '../../../core/database/app_database.dart';
import '../../../core/di/injection_container.dart';
import '../../../core/network/network_info.dart';
import '../../../core/theme/app_theme.dart';
import '../../auth/data/auth_repository.dart';
import '../../branding/presentation/widgets/brand_header.dart';
import '../../sync/sync_coordinator.dart';
import '../data/article_repository.dart';
import '../domain/models/article.dart';
import 'widgets/sync_status_header.dart';

class DraftsDashboardScreen extends StatefulWidget {
  final IAppDatabase database;
  final SyncCoordinator syncCoordinator;
  final ArticleRepository? articleRepository;
  final AuthRepository? authRepository;
  final Function(Map<String, dynamic>?) onOpenComposer;

  const DraftsDashboardScreen({
    super.key,
    required this.database,
    required this.syncCoordinator,
    this.articleRepository,
    this.authRepository,
    required this.onOpenComposer,
  });

  @override
  State<DraftsDashboardScreen> createState() => _DraftsDashboardScreenState();
}

class _DraftsDashboardScreenState extends State<DraftsDashboardScreen> {
  late final ArticleRepository _articleRepo;
  late final AuthRepository _authRepo;
  late final NetworkInfo _networkInfo;

  final TextEditingController _searchController = TextEditingController();
  List<Article> _allArticles = [];
  bool _isLoading = true;
  bool _isRefreshing = false;
  bool _isOffline = false;
  String _selectedFilter = 'all'; // all, draft, submitted, in_review, changes_requested, published
  String _searchQuery = '';

  bool _isSelectionMode = false;
  final Set<String> _selectedDraftIds = {};
  bool _isDeleting = false;

  bool get _hasEligibleDrafts => _allArticles.any((a) => a.isDraft);

  SyncProgress _syncProgress = const SyncProgress(status: SyncStatus.synced);
  StreamSubscription? _syncSub;
  StreamSubscription? _networkSub;

  @override
  void initState() {
    super.initState();
    _articleRepo = widget.articleRepository ?? sl<ArticleRepository>();
    _authRepo = widget.authRepository ?? sl<AuthRepository>();
    _networkInfo = sl<NetworkInfo>();

    _initData();

    _syncSub = widget.syncCoordinator.progressStream.listen((prog) {
      if (mounted) {
        setState(() => _syncProgress = prog);
        if (prog.status == SyncStatus.synced) {
          _articleRepo.loadCachedArticles().then((articles) {
            if (mounted) setState(() => _allArticles = articles);
          });
        }
      }
    });

    _networkSub = _networkInfo.onStatusChanged.listen((status) {
      if (mounted) {
        setState(() => _isOffline = status == NetworkStatus.offline);
        if (status != NetworkStatus.offline) {
          _refreshRemote();
        }
      }
    });

    _articleRepo.articlesNotifier.addListener(_onArticlesUpdated);
  }

  @override
  void dispose() {
    _syncSub?.cancel();
    _networkSub?.cancel();
    _searchController.dispose();
    _articleRepo.articlesNotifier.removeListener(_onArticlesUpdated);
    super.dispose();
  }

  void _onArticlesUpdated() {
    if (mounted) {
      setState(() {
        _allArticles = _articleRepo.articlesNotifier.value;
      });
    }
  }

  Future<void> _initData() async {
    final isOnline = await _networkInfo.isConnected;
    if (mounted) {
      setState(() => _isOffline = !isOnline);
    }

    // 1. Instantly load local articles from Drift database
    final cached = await _articleRepo.loadCachedArticles();
    if (mounted) {
      setState(() {
        _allArticles = cached;
        _isLoading = false;
      });
    }

    // 2. Fetch fresh remote articles from Supabase if online
    if (isOnline) {
      await _refreshRemote();
    }
  }

  Future<void> _refreshRemote() async {
    if (_isRefreshing) return;
    if (mounted) setState(() => _isRefreshing = true);

    try {
      try {
        await widget.syncCoordinator.drainQueue();
      } catch (_) {}

      final reporterId = _authRepo.currentReporterId;
      final fresh = await _articleRepo.fetchRemoteArticles(
        reporterId: reporterId,
      );
      if (mounted) {
        setState(() {
          _allArticles = fresh;
          _isRefreshing = false;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() => _isRefreshing = false);
      }
    }
  }

  List<Article> _getFilteredArticles() {
    return _articleRepo.filterArticles(
      source: _allArticles,
      query: _searchQuery,
      statusFilter: _selectedFilter,
    );
  }

  int _countFor(String status) {
    if (status == 'all') return _allArticles.length;
    return _allArticles.where((a) => a.status.toLowerCase() == status.toLowerCase()).length;
  }

  String _formatTimestamp(DateTime? dt) {
    if (dt == null) return '';
    final local = dt.toLocal();
    final now = DateTime.now();
    final diff = now.difference(local);

    if (diff.inMinutes < 60) {
      return '${diff.inMinutes} ನಿಮಿಷದ ಹಿಂದೆ';
    } else if (diff.inHours < 24) {
      return '${diff.inHours} ಗಂಟೆಯ ಹಿಂದೆ';
    } else {
      return '${local.year}-${local.month.toString().padLeft(2, '0')}-${local.day.toString().padLeft(2, '0')}';
    }
  }

  void _enterSelectionMode() {
    setState(() {
      _isSelectionMode = true;
      _selectedDraftIds.clear();
    });
  }

  void _exitSelectionMode() {
    setState(() {
      _isSelectionMode = false;
      _selectedDraftIds.clear();
    });
  }

  void _selectAllEligibleDrafts() {
    final filtered = _getFilteredArticles();
    final eligibleDrafts = filtered.where((a) => a.isDraft).map((a) => a.id).toList();

    setState(() {
      if (_selectedDraftIds.containsAll(eligibleDrafts) && eligibleDrafts.isNotEmpty) {
        _selectedDraftIds.removeAll(eligibleDrafts);
      } else {
        _selectedDraftIds.addAll(eligibleDrafts);
      }
    });
  }

  Future<void> _confirmDeleteSingleDraft(Article item) async {
    // Strict safeguard check: only drafts can be deleted
    if (!item.isDraft) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('ಕರಡು ಸ್ಥಿತಿಯಲ್ಲಿರುವ ಲೇಖನಗಳನ್ನು ಮಾತ್ರ ಅಳಿಸಬಹುದು (Only drafts can be deleted)'),
          backgroundColor: Colors.red,
        ),
      );
      return;
    }

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Row(
          children: [
            Icon(Icons.warning_amber_rounded, color: Color(0xFFDC2626)),
            SizedBox(width: 8),
            Expanded(
              child: Text(
                'ಕರಡು ಅಳಿಸುವಿಕೆ (Delete Draft)',
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
              ),
            ),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'ಶೀರ್ಷಿಕೆ: ${item.title.isNotEmpty ? item.title : "ಶೀರ್ಷಿಕೆ ರಹಿತ ಕರಡು"}',
              style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
            ),
            const SizedBox(height: 12),
            const Text(
              'ಈ ಕರಡನ್ನು ಅಳಿಸಲು ನೀವು ಖಚಿತವಾಗಿ ಬಯಸುವಿರಾ? ಈ ಕ್ರಿಯೆಯನ್ನು ರದ್ದುಗೊಳಿಸಲಾಗುವುದಿಲ್ಲ.',
              style: TextStyle(fontSize: 13, color: Colors.black87),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('ರದ್ದುಮಾಡಿ (Cancel)'),
          ),
          ElevatedButton(
            key: const ValueKey('confirm_delete_btn'),
            onPressed: () => Navigator.of(ctx).pop(true),
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFFDC2626),
              foregroundColor: Colors.white,
            ),
            child: const Text('ಅಳಿಸಿ (Delete)'),
          ),
        ],
      ),
    );

    if (confirmed == true && mounted) {
      final res = await _articleRepo.deleteDraft(item.id);
      if (mounted) {
        setState(() {
          _allArticles.removeWhere((a) => a.id == item.id);
        });
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(res.message),
            backgroundColor: res.success ? Colors.green.shade800 : Colors.red.shade800,
          ),
        );
      }
    }
  }

  Future<void> _confirmBulkDelete() async {
    final count = _selectedDraftIds.length;
    if (count == 0) return;

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Row(
          children: [
            Icon(Icons.delete_sweep_rounded, color: Color(0xFFDC2626)),
            SizedBox(width: 8),
            Expanded(
              child: Text(
                'ಕರಡುಗಳ ಸಗಟು ಅಳಿಸುವಿಕೆ',
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
              ),
            ),
          ],
        ),
        content: Text(
          'ಆಯ್ಕೆಮಾಡಲಾದ $count ಕರಡುಗಳನ್ನು ಶಾಶ್ವತವಾಗಿ ಅಳಿಸಲು ನೀವು ಖಚಿತವಾಗಿ ಬಯಸುವಿರಾ?\n\nಈ ಕ್ರಿಯೆಯನ್ನು ರದ್ದುಗೊಳಿಸಲಾಗುವುದಿಲ್ಲ.',
          style: const TextStyle(fontSize: 14),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('ರದ್ದುಮಾಡಿ (Cancel)'),
          ),
          ElevatedButton(
            key: const ValueKey('confirm_bulk_delete_btn'),
            onPressed: () => Navigator.of(ctx).pop(true),
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFFDC2626),
              foregroundColor: Colors.white,
            ),
            child: Text('ಅಳಿಸಿ ($count) (Delete Selected)'),
          ),
        ],
      ),
    );

    if (confirmed == true && mounted) {
      final toDelete = _selectedDraftIds.toList();
      setState(() => _isDeleting = true);

      final result = await _articleRepo.bulkDeleteDrafts(toDelete);

      if (mounted) {
        setState(() {
          _allArticles.removeWhere((a) => toDelete.contains(a.id));
          _selectedDraftIds.clear();
          _isSelectionMode = false;
          _isDeleting = false;
        });

        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              result.failedCount == 0
                  ? '${result.deletedCount} ಕರಡುಗಳನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಅಳಿಸಲಾಗಿದೆ (Drafts deleted)'
                  : '${result.deletedCount} ಕರಡುಗಳನ್ನು ಅಳಿಸಲಾಗಿದೆ, ${result.failedCount} ವಿಫಲವಾಗಿದೆ',
            ),
            backgroundColor: result.failedCount == 0 ? Colors.green.shade800 : Colors.orange.shade800,
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final filtered = _getFilteredArticles();
    final eligibleFilteredDrafts = filtered.where((a) => a.isDraft).toList();
    final allEligibleSelected = eligibleFilteredDrafts.isNotEmpty &&
        eligibleFilteredDrafts.every((a) => _selectedDraftIds.contains(a.id));

    return PopScope(
      canPop: !_isSelectionMode,
      onPopInvokedWithResult: (didPop, result) {
        if (didPop) return;
        if (_isSelectionMode) {
          _exitSelectionMode();
        }
      },
      child: Scaffold(
        backgroundColor: AppTheme.subtleSurface,
        appBar: _isSelectionMode
            ? AppBar(
                backgroundColor: const Color(0xFF991B1B),
                leading: IconButton(
                  key: const ValueKey('exit_selection_mode_btn'),
                  icon: const Icon(Icons.close_rounded, color: Colors.white),
                  tooltip: 'ರದ್ದುಮಾಡಿ (Cancel)',
                  onPressed: _exitSelectionMode,
                ),
                title: Text(
                  '${_selectedDraftIds.length} ಆಯ್ಕೆಮಾಡಲಾಗಿದೆ (${_selectedDraftIds.length} Selected)',
                  style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Colors.white),
                ),
                actions: [
                  IconButton(
                    key: const ValueKey('select_all_btn'),
                    icon: Icon(
                      allEligibleSelected ? Icons.deselect_rounded : Icons.select_all_rounded,
                      color: Colors.white,
                    ),
                    tooltip: allEligibleSelected ? 'ಆಯ್ಕೆ ತೆರವು (Clear Selection)' : 'ಎಲ್ಲವನ್ನೂ ಆಯ್ಕೆ (Select All)',
                    onPressed: _selectAllEligibleDrafts,
                  ),
                  if (_selectedDraftIds.isNotEmpty)
                    IconButton(
                      key: const ValueKey('bulk_delete_action_btn'),
                      icon: const Icon(Icons.delete_forever_rounded, color: Colors.white),
                      tooltip: 'ಆಯ್ಕೆಮಾಡಿದ್ದನ್ನು ಅಳಿಸಿ (Delete Selected)',
                      onPressed: _isDeleting ? null : _confirmBulkDelete,
                    ),
                ],
              )
            : AppBar(
                title: const Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    BrandHeader(isCompact: true, showTagline: false),
                    SizedBox(width: 8),
                    Text('• ಲೇಖನಗಳು', style: TextStyle(fontSize: 14, fontWeight: FontWeight.normal)),
                  ],
                ),
                actions: [
                  if (_hasEligibleDrafts)
                    IconButton(
                      key: const ValueKey('enter_selection_mode_btn'),
                      icon: const Icon(Icons.checklist_rounded),
                      tooltip: 'ಆಯ್ಕೆ (Select)',
                      onPressed: _enterSelectionMode,
                    ),
                  if (_isRefreshing)
                    const Padding(
                      padding: EdgeInsets.symmetric(horizontal: 16),
                      child: SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: Colors.white,
                        ),
                      ),
                    )
                  else
                    IconButton(
                      icon: const Icon(Icons.refresh_rounded),
                      tooltip: 'ತಾಜಾಗೊಳಿಸಿ (Refresh)',
                      onPressed: _refreshRemote,
                    ),
                ],
              ),
        body: Column(
          children: [
            // Selection banner when in selection mode
            if (_isSelectionMode)
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                color: const Color(0xFFFEE2E2),
                child: Row(
                  children: [
                    const Icon(Icons.info_outline_rounded, color: Color(0xFF991B1B), size: 18),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        'ಕರಡುಗಳನ್ನು ಮಾತ್ರ ಆಯ್ಕೆ ಮಾಡಬಹುದು (${eligibleFilteredDrafts.length} ಲಭ್ಯ)',
                        style: const TextStyle(
                          color: Color(0xFF991B1B),
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                    TextButton(
                      key: const ValueKey('bar_select_all_btn'),
                      onPressed: _selectAllEligibleDrafts,
                      style: TextButton.styleFrom(
                        visualDensity: VisualDensity.compact,
                        padding: const EdgeInsets.symmetric(horizontal: 8),
                        foregroundColor: const Color(0xFF991B1B),
                      ),
                      child: Text(
                        allEligibleSelected ? 'ಆಯ್ಕೆ ತೆರವು (Clear)' : 'ಎಲ್ಲಾ ಆಯ್ಕೆ (Select All)',
                        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold),
                      ),
                    ),
                  ],
                ),
              ),

            // Sync Progress Header
            SyncStatusHeader(
              progress: _syncProgress,
              onRetryTap: () => widget.syncCoordinator.drainQueue(),
            ),

            // Offline Banner
            if (_isOffline)
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                color: Colors.amber.shade800,
                child: const Row(
                  children: [
                    Icon(Icons.cloud_off_rounded, color: Colors.white, size: 16),
                    SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        'ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿದೆ — ಸಂಗ್ರಹಿಸಲಾದ ಲೇಖನಗಳನ್ನು ತೋರಿಸಲಾಗುತ್ತಿದೆ',
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 12,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ),
                  ],
                ),
              ),

            // Search Field
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
              child: TextField(
                controller: _searchController,
                onChanged: (val) => setState(() => _searchQuery = val),
                decoration: InputDecoration(
                  hintText: 'ಶೀರ್ಷಿಕೆ, ಸ್ಥಳ ಅಥವಾ ಟಿಪ್ಪಣಿ ಹುಡುಕಿ...',
                  hintStyle: TextStyle(fontSize: 13, color: Colors.grey.shade500),
                  prefixIcon: const Icon(Icons.search, size: 20),
                  suffixIcon: _searchQuery.isNotEmpty
                      ? IconButton(
                          icon: const Icon(Icons.clear, size: 18),
                          onPressed: () {
                            _searchController.clear();
                            setState(() => _searchQuery = '');
                          },
                        )
                      : null,
                  contentPadding: const EdgeInsets.symmetric(vertical: 0, horizontal: 12),
                  filled: true,
                  fillColor: Colors.white,
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(10),
                    borderSide: BorderSide(color: Colors.grey.shade300),
                  ),
                  enabledBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(10),
                    borderSide: BorderSide(color: Colors.grey.shade300),
                  ),
                ),
              ),
            ),

            // Filter Chips Row
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              child: Row(
                children: [
                  _buildFilterChip('all', 'ಎಲ್ಲಾ (${_countFor('all')})'),
                  const SizedBox(width: 6),
                  _buildFilterChip('draft', 'ಕರಡು (${_countFor('draft')})'),
                  const SizedBox(width: 6),
                  _buildFilterChip('submitted', 'ಸಲ್ಲಿಕೆಯಾದವು (${_countFor('submitted')})'),
                  const SizedBox(width: 6),
                  _buildFilterChip('in_review', 'ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ (${_countFor('in_review')})'),
                  const SizedBox(width: 6),
                  _buildFilterChip('changes_requested', 'ಬದಲಾವಣೆ ಅಗತ್ಯ (${_countFor('changes_requested')})'),
                  const SizedBox(width: 6),
                  _buildFilterChip('published', 'ಪ್ರಕಟವಾದವು (${_countFor('published')})'),
                ],
              ),
            ),

            // Articles List Content
            Expanded(
              child: _isLoading
                  ? const Center(
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          CircularProgressIndicator(),
                          SizedBox(height: 12),
                          Text('ಲೇಖನಗಳನ್ನು ಪಡೆಯಲಾಗುತ್ತಿದೆ...', style: TextStyle(color: Colors.grey)),
                        ],
                      ),
                    )
                  : RefreshIndicator(
                      onRefresh: _refreshRemote,
                      child: filtered.isEmpty
                          ? _buildEmptyState()
                          : ListView.builder(
                              padding: const EdgeInsets.fromLTRB(12, 4, 12, 80),
                              itemCount: filtered.length,
                              itemBuilder: (ctx, idx) {
                                final item = filtered[idx];
                                return _buildArticleCard(item);
                              },
                            ),
                    ),
            ),
          ],
        ),
        bottomNavigationBar: _isSelectionMode && _selectedDraftIds.isNotEmpty
            ? Container(
                decoration: BoxDecoration(
                  color: Colors.white,
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.08),
                      blurRadius: 4,
                      offset: const Offset(0, -2),
                    ),
                  ],
                ),
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                child: SafeArea(
                  child: ElevatedButton.icon(
                    key: const ValueKey('bottom_bulk_delete_btn'),
                    onPressed: _isDeleting ? null : _confirmBulkDelete,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFFDC2626),
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                    ),
                    icon: _isDeleting
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                          )
                        : const Icon(Icons.delete_forever_rounded),
                    label: Text(
                      'ಆಯ್ಕೆಮಾಡಿದ್ದನ್ನು ಅಳಿಸಿ (${_selectedDraftIds.length}) (Delete Selected)',
                      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold),
                    ),
                  ),
                ),
              )
            : null,
        floatingActionButton: _isSelectionMode
            ? null
            : FloatingActionButton.extended(
                onPressed: () => widget.onOpenComposer(null),
                backgroundColor: AppTheme.secondaryColor,
                icon: const Icon(Icons.edit, color: Colors.white),
                label: const Text(
                  'ಹೊಸ ಸುದ್ದಿ',
                  style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold),
                ),
              ),
      ),
    );
  }

  Widget _buildFilterChip(String key, String label) {
    final isSelected = _selectedFilter == key;
    return ChoiceChip(
      label: Text(label),
      selected: isSelected,
      onSelected: (selected) {
        if (selected) {
          setState(() => _selectedFilter = key);
        }
      },
      selectedColor: AppTheme.primaryColor.withValues(alpha: 0.15),
      labelStyle: TextStyle(
        fontSize: 12,
        fontWeight: isSelected ? FontWeight.bold : FontWeight.normal,
        color: isSelected ? AppTheme.primaryColor : Colors.grey.shade700,
      ),
      side: BorderSide(
        color: isSelected ? AppTheme.primaryColor : Colors.grey.shade300,
      ),
    );
  }

  Widget _buildEmptyState() {
    final isDraftFilter = _selectedFilter == 'draft';
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      children: [
        const SizedBox(height: 80),
        Icon(
          isDraftFilter ? Icons.drafts_outlined : Icons.article_outlined,
          size: 64,
          color: Colors.grey.shade400,
        ),
        const SizedBox(height: 16),
        Center(
          child: Text(
            _searchQuery.isNotEmpty
                ? 'ಹುಡುಕಾಟಕ್ಕೆ ಯಾವುದೇ ಫಲಿತಾಂಶ ಸಿಗಲಿಲ್ಲ'
                : isDraftFilter
                    ? 'ಯಾವುದೇ ಕರಡುಗಳಿಲ್ಲ (No Drafts)'
                    : 'ಯಾವುದೇ ಲೇಖನಗಳಿಲ್ಲ (No Articles)',
            style: TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.bold,
              color: Colors.grey.shade700,
            ),
          ),
        ),
        const SizedBox(height: 6),
        Center(
          child: Text(
            _searchQuery.isNotEmpty
                ? 'ಬೇರೆ ಕೀವರ್ಡ್ ಮೂಲಕ ಹುಡುಕಲು ಪ್ರಯತ್ನಿಸಿ.'
                : isDraftFilter
                    ? 'ಹೊಸ ಕರಡು ರಚಿಸಲು ಕೆಳಗಿನ "ಹೊಸ ಸುದ್ದಿ" ಬಟನ್ ಒತ್ತಿ.'
                    : 'ಹೊಸ ಲೇಖನ ರಚಿಸಲು ಕೆಳಗಿನ "ಹೊಸ ಸುದ್ದಿ" ಬಟನ್ ಒತ್ತಿ.',
            style: TextStyle(
              fontSize: 13,
              color: Colors.grey.shade500,
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildArticleCard(Article item) {
    final updatedText = _formatTimestamp(item.updatedAt);
    final isSelected = _selectedDraftIds.contains(item.id);
    final canSelect = item.isDraft;

    return Card(
      elevation: isSelected ? 2 : 0,
      color: isSelected ? const Color(0xFFFEF2F2) : Colors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(10),
        side: BorderSide(
          color: isSelected
              ? const Color(0xFFDC2626)
              : item.isChangesRequested
                  ? const Color(0xFFFDA4AF)
                  : Colors.grey.shade200,
          width: isSelected || item.isChangesRequested ? 1.5 : 1.0,
        ),
      ),
      margin: const EdgeInsets.only(bottom: 12),
      child: InkWell(
        borderRadius: BorderRadius.circular(10),
        onTap: _isSelectionMode
            ? (canSelect
                ? () {
                    setState(() {
                      if (isSelected) {
                        _selectedDraftIds.remove(item.id);
                      } else {
                        _selectedDraftIds.add(item.id);
                      }
                    });
                  }
                : () {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('ಕರಡುಗಳನ್ನು ಮಾತ್ರ ಆಯ್ಕೆ ಮಾಡಬಹುದು (Only drafts can be selected)'),
                        duration: Duration(seconds: 1),
                      ),
                    );
                  })
            : null,
        child: Padding(
          padding: const EdgeInsets.all(14.0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Status & Priority Row
              Row(
                children: [
                  if (_isSelectionMode) ...[
                    if (canSelect)
                      Padding(
                        padding: const EdgeInsets.only(right: 8.0),
                        child: SizedBox(
                          width: 24,
                          height: 24,
                          child: Checkbox(
                            key: ValueKey('checkbox_${item.id}'),
                            value: isSelected,
                            activeColor: const Color(0xFFDC2626),
                            onChanged: (val) {
                              setState(() {
                                if (val == true) {
                                  _selectedDraftIds.add(item.id);
                                } else {
                                  _selectedDraftIds.remove(item.id);
                                }
                              });
                            },
                          ),
                        ),
                      )
                    else
                      Padding(
                        padding: const EdgeInsets.only(right: 8.0),
                        child: SizedBox(
                          width: 24,
                          height: 24,
                          child: Tooltip(
                            message: 'ಕರಡುಗಳನ್ನು ಮಾತ್ರ ಅಳಿಸಬಹುದು',
                            child: Icon(Icons.lock_outline_rounded, size: 18, color: Colors.grey.shade400),
                          ),
                        ),
                      ),
                  ],

                  // Status Badge
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: item.statusBgColor,
                      borderRadius: BorderRadius.circular(4),
                      border: Border.all(color: item.statusColor.withValues(alpha: 0.3)),
                    ),
                    child: Text(
                      item.statusKannada,
                      style: TextStyle(
                        color: item.statusColor,
                        fontSize: 11,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),

                  // Breaking Badge (if applicable)
                  if (item.isBreaking)
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                      decoration: BoxDecoration(
                        color: Colors.red.shade100,
                        borderRadius: BorderRadius.circular(4),
                      ),
                      child: Text(
                        'ಬ್ರೇಕಿಂಗ್',
                        style: TextStyle(
                          color: Colors.red.shade900,
                          fontSize: 10,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),

                  const Spacer(),

                  // Updated Timestamp
                  if (updatedText.isNotEmpty)
                    Text(
                      updatedText,
                      style: TextStyle(
                        fontSize: 11,
                        color: Colors.grey.shade500,
                      ),
                    ),
                ],
              ),

              // Prominent Revision Feedback Banner for changes_requested
              if (item.hasRevisionFeedback) ...[
                const SizedBox(height: 10),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFFE4E6),
                    borderRadius: BorderRadius.circular(6),
                    border: Border.all(color: const Color(0xFFFDA4AF)),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(
                        Icons.rate_review,
                        size: 18,
                        color: Color(0xFFE11D48),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'ಸಂಪಾದಕರ ತಿದ್ದುಪಡಿ ಸೂಚನೆ (Editor Revision Feedback):',
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.bold,
                                color: Color(0xFF9F1239),
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              item.editorialNotes!,
                              style: const TextStyle(
                                fontSize: 12,
                                color: Color(0xFF881337),
                                height: 1.25,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ],

              const SizedBox(height: 10),

              // Article Title
              Text(
                item.title.isNotEmpty ? item.title : 'ಶೀರ್ಷಿಕೆ ರಹಿತ ಕರಡು',
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.bold,
                  height: 1.3,
                ),
              ),

              // Slug
              if (item.slug.isNotEmpty) ...[
                const SizedBox(height: 4),
                Text(
                  '/news/${item.slug}',
                  style: TextStyle(
                    fontSize: 11,
                    color: Colors.grey.shade600,
                    fontStyle: FontStyle.italic,
                  ),
                ),
              ],

              // Location
              if (item.locationName != null && item.locationName!.isNotEmpty) ...[
                const SizedBox(height: 4),
                Row(
                  children: [
                    Icon(Icons.location_on, size: 12, color: Colors.grey.shade600),
                    const SizedBox(width: 4),
                    Text(
                      item.locationName!,
                      style: TextStyle(fontSize: 11, color: Colors.grey.shade600),
                    ),
                  ],
                ),
              ],

              const SizedBox(height: 12),

              // Action Buttons
              if (!_isSelectionMode)
                Row(
                  mainAxisAlignment: MainAxisAlignment.end,
                  children: [
                    if (item.isDraft) ...[
                      OutlinedButton.icon(
                        key: ValueKey('delete_draft_${item.id}'),
                        onPressed: () => _confirmDeleteSingleDraft(item),
                        icon: const Icon(Icons.delete_outline_rounded, size: 16, color: Color(0xFFDC2626)),
                        label: const Text(
                          'ಅಳಿಸಿ (Delete)',
                          style: TextStyle(
                            color: Color(0xFFDC2626),
                            fontSize: 12,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                        style: OutlinedButton.styleFrom(
                          side: const BorderSide(color: Color(0xFFFECACA)),
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                          foregroundColor: const Color(0xFFDC2626),
                        ),
                      ),
                      const SizedBox(width: 8),
                    ],
                    item.canEdit
                        ? ElevatedButton.icon(
                            onPressed: () => widget.onOpenComposer(item.toJson()),
                            icon: const Icon(Icons.edit_note_rounded, size: 16),
                            label: Text(
                              item.isChangesRequested
                                  ? 'ತಿದ್ದುಪಡಿ ಮಾಡಿ (Revise Story)'
                                  : 'ಕರಡು ತೆರೆಯಿರಿ (Edit Draft)',
                            ),
                            style: ElevatedButton.styleFrom(
                              backgroundColor: item.isChangesRequested
                                  ? const Color(0xFFE11D48)
                                  : AppTheme.primaryColor,
                              foregroundColor: Colors.white,
                              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                              textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold),
                            ),
                          )
                        : OutlinedButton.icon(
                            onPressed: () => widget.onOpenComposer(item.toJson()),
                            icon: const Icon(Icons.visibility_rounded, size: 16),
                            label: Text(
                              item.isPublished
                                  ? 'ಪ್ರಕಟಿತ ಸುದ್ದಿ ವೀಕ್ಷಿಸಿ (View Story)'
                                  : 'ಪರಿಶೀಲನೆಯ ವಿವರ (View Details)',
                            ),
                            style: OutlinedButton.styleFrom(
                              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                              textStyle: const TextStyle(fontSize: 12),
                            ),
                          ),
                  ],
                ),
            ],
          ),
        ),
      ),
    );
  }
}
