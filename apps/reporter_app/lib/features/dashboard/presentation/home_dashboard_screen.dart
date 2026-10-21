import 'dart:async';
import 'package:flutter/material.dart';
import '../../../core/database/app_database.dart';
import '../../../core/di/injection_container.dart';
import '../../../core/theme/app_theme.dart';
import '../../assignments/data/assignment_repository.dart';
import '../../auth/data/auth_repository.dart';
import '../../branding/data/branding_repository.dart';
import '../../branding/presentation/widgets/brand_header.dart';
import '../../sync/sync_coordinator.dart';

class HomeDashboardScreen extends StatefulWidget {
  final IAppDatabase database;
  final SyncCoordinator syncCoordinator;
  final AuthRepository authRepository;
  final VoidCallback onNewArticle;
  final VoidCallback onViewArticles;
  final VoidCallback onViewAssignments;
  final Function(Map<String, dynamic> article) onOpenArticle;

  const HomeDashboardScreen({
    super.key,
    required this.database,
    required this.syncCoordinator,
    required this.authRepository,
    required this.onNewArticle,
    required this.onViewArticles,
    required this.onViewAssignments,
    required this.onOpenArticle,
  });

  @override
  State<HomeDashboardScreen> createState() => _HomeDashboardScreenState();
}

class _HomeDashboardScreenState extends State<HomeDashboardScreen> {
  List<Map<String, dynamic>> _articles = [];
  List<Map<String, dynamic>> _assignments = [];
  bool _isLoading = true;

  SyncProgress _syncProgress = const SyncProgress(status: SyncStatus.synced);
  StreamSubscription? _syncSub;

  @override
  void initState() {
    super.initState();
    _loadData();
    _syncSub = widget.syncCoordinator.progressStream.listen((prog) {
      if (mounted) {
        setState(() => _syncProgress = prog);
        if (prog.status == SyncStatus.synced) {
          _loadData();
        }
      }
    });
  }

  @override
  void dispose() {
    _syncSub?.cancel();
    super.dispose();
  }

  Future<void> _loadData() async {
    final articles = await widget.database.getAllArticles();
    final assignments = await widget.database.getAssignments();
    if (mounted) {
      setState(() {
        _articles = articles;
        _assignments = assignments;
        _isLoading = false;
      });
    }
  }

  String _getGreeting() {
    final hour = DateTime.now().hour;
    if (hour < 12) return 'ಶುಭೋದಯ';
    if (hour < 17) return 'ಶುಭ ಮಧ್ಯಾಹ್ನ';
    return 'ಶುಭ ಸಂಜೆ';
  }

  @override
  Widget build(BuildContext context) {
    final user = widget.authRepository.currentUser;
    final reporterName = user?.fullName.isNotEmpty == true
        ? user!.fullName
        : (user?.email ?? 'ವರದಿಗಾರ');

    final draftCount = _articles.where((a) => a['status'] == 'draft').length;
    // Total articles submitted: all articles that have transitioned past draft to the newsroom
    final totalSubmittedCount = _articles.where((a) => a['status'] != 'draft').length;
    final inReviewCount = _articles.where((a) => a['status'] == 'submitted' || a['status'] == 'in_review').length;
    final changesRequestedCount = _articles.where((a) => a['status'] == 'changes_requested').length;
    final publishedCount = _articles.where((a) => a['status'] == 'published').length;
    final activeAssignmentCount = _assignments.where((a) => a['status'] == 'assigned' || a['status'] == 'in_progress').length;

    final recentArticles = _articles.take(5).toList();

    return Scaffold(
      appBar: AppBar(
        title: const BrandHeader(
          isCompact: true,
          isKannada: true,
          textColor: Colors.white,
        ),
        actions: [
          _buildSyncPill(),
          const SizedBox(width: 12),
        ],
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: () async {
                await Future.wait([
                  widget.syncCoordinator.drainQueue(),
                  sl<BrandingRepository>().fetchLatest(),
                  sl<AssignmentRepository>().fetchRemoteAssignments(
                    reporterId: widget.authRepository.currentReporterId,
                  ),
                ]);
                await _loadData();
              },
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  // Greeting & Identity Header
                  Container(
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: AppTheme.cardBorder),
                    ),
                    child: Row(
                      children: [
                        CircleAvatar(
                          radius: 22,
                          backgroundColor: AppTheme.primaryColor.withValues(alpha: 0.1),
                          child: Text(
                            reporterName.isNotEmpty ? reporterName[0].toUpperCase() : 'V',
                            style: const TextStyle(
                              color: AppTheme.primaryColor,
                              fontWeight: FontWeight.bold,
                              fontSize: 18,
                            ),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '${_getGreeting()},',
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: AppTheme.neutralSubtext,
                                  fontWeight: FontWeight.w500,
                                ),
                              ),
                              Text(
                                reporterName,
                                style: const TextStyle(
                                  fontSize: 16,
                                  fontWeight: FontWeight.bold,
                                  color: AppTheme.neutralHeader,
                                ),
                              ),
                            ],
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                          decoration: BoxDecoration(
                            color: AppTheme.primaryColor.withValues(alpha: 0.08),
                            borderRadius: BorderRadius.circular(6),
                          ),
                          child: Text(
                            (user?.role ?? 'reporter').toUpperCase(),
                            style: const TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.bold,
                              color: AppTheme.primaryColor,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 16),

                  // Alert Banner (Changes requested or urgent assignments)
                  if (changesRequestedCount > 0)
                    Container(
                      margin: const EdgeInsets.only(bottom: 16),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AppTheme.badgeWarningBg,
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: AppTheme.statusWarning),
                      ),
                      child: Row(
                        children: [
                          const Icon(Icons.warning_amber_rounded, color: AppTheme.statusWarning, size: 22),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              '$changesRequestedCount ಲೇಖನಗಳಿಗೆ ಸಂಪಾದಕರ ತಿದ್ದುಪಡಿ ಅಗತ್ಯವಿದೆ',
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                                color: Color(0xFF78350F),
                              ),
                            ),
                          ),
                          TextButton(
                            onPressed: widget.onViewArticles,
                            style: TextButton.styleFrom(
                              visualDensity: VisualDensity.compact,
                              foregroundColor: const Color(0xFF78350F),
                            ),
                            child: const Text('ನೋಡಿ', style: TextStyle(fontWeight: FontWeight.bold)),
                          ),
                        ],
                      ),
                    ),

                  // Article Metrics Grid
                  const Text(
                    'ವರದಿ ಸ್ಥಿತಿ (Statistics)',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.bold,
                      color: AppTheme.neutralHeader,
                    ),
                  ),
                  const SizedBox(height: 8),

                  // Distinct Total Articles Submitted Metric
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                    margin: const EdgeInsets.only(bottom: 10),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: AppTheme.cardBorder),
                    ),
                    child: Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(8),
                          decoration: BoxDecoration(
                            color: AppTheme.primaryColor.withValues(alpha: 0.1),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: const Icon(Icons.send_rounded, color: AppTheme.primaryColor, size: 20),
                        ),
                        const SizedBox(width: 12),
                        const Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'ಸಲ್ಲಿಕೆಯಾದ ಒಟ್ಟು ಲೇಖನಗಳು',
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.bold,
                                  color: AppTheme.neutralHeader,
                                ),
                              ),
                              Text(
                                'ಸುದ್ದಿಮನೆಗೆ ಸಲ್ಲಿಕೆಯಾದ ವರದಿಗಳು (Total Submitted)',
                                style: TextStyle(
                                  fontSize: 11,
                                  color: AppTheme.neutralSubtext,
                                ),
                              ),
                            ],
                          ),
                        ),
                        Text(
                          '$totalSubmittedCount',
                          style: const TextStyle(
                            fontSize: 22,
                            fontWeight: FontWeight.bold,
                            color: AppTheme.primaryColor,
                          ),
                        ),
                      ],
                    ),
                  ),

                  GridView.count(
                    crossAxisCount: 2,
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    crossAxisSpacing: 10,
                    mainAxisSpacing: 10,
                    childAspectRatio: 1.6,
                    children: [
                      _buildMetricCard(
                        title: 'ಕರಡುಗಳು (Drafts)',
                        count: draftCount,
                        color: AppTheme.statusDraft,
                        icon: Icons.edit_note,
                      ),
                      _buildMetricCard(
                        title: 'ಪರಿಶೀಲನೆಯಲ್ಲಿ (Review)',
                        count: inReviewCount,
                        color: AppTheme.statusWarning,
                        icon: Icons.hourglass_top,
                      ),
                      _buildMetricCard(
                        title: 'ಪ್ರಕಟವಾದವು (Published)',
                        count: publishedCount,
                        color: AppTheme.statusSuccess,
                        icon: Icons.check_circle_outline,
                      ),
                      _buildMetricCard(
                        title: 'ನಿಯೋಜನೆಗಳು (Assigned)',
                        count: activeAssignmentCount,
                        color: AppTheme.primaryColor,
                        icon: Icons.assignment_outlined,
                      ),
                    ],
                  ),

                  const SizedBox(height: 20),

                  // Quick Action Buttons
                  const Text(
                    'ತ್ವರಿತ ಕ್ರಮಗಳು (Quick Actions)',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.bold,
                      color: AppTheme.neutralHeader,
                    ),
                  ),
                  const SizedBox(height: 8),

                  Row(
                    children: [
                      Expanded(
                        child: _buildActionBtn(
                          icon: Icons.add_circle_outline,
                          label: 'ಹೊಸ ಸುದ್ದಿ',
                          onTap: widget.onNewArticle,
                          isPrimary: true,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: _buildActionBtn(
                          icon: Icons.folder_outlined,
                          label: 'ನನ್ನ ಲೇಖನಗಳು',
                          onTap: widget.onViewArticles,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: _buildActionBtn(
                          icon: Icons.task_alt,
                          label: 'ನಿಯೋಜನೆಗಳು',
                          onTap: widget.onViewAssignments,
                        ),
                      ),
                    ],
                  ),

                  const SizedBox(height: 24),

                  // Recent Articles Header
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        'ಇತ್ತೀಚಿನ ವರದಿಗಳು (Recent Articles)',
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.bold,
                          color: AppTheme.neutralHeader,
                        ),
                      ),
                      TextButton(
                        onPressed: widget.onViewArticles,
                        child: const Text('ಎಲ್ಲಾ ನೋಡಿ', style: TextStyle(fontSize: 12)),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),

                  if (recentArticles.isEmpty)
                    Container(
                      padding: const EdgeInsets.all(24),
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: AppTheme.cardBorder),
                      ),
                      child: const Text(
                        'ಯಾವುದೇ ಇತ್ತೀಚಿನ ಲೇಖನಗಳಿಲ್ಲ (No articles yet)',
                        style: TextStyle(fontSize: 12, color: AppTheme.neutralSubtext),
                      ),
                    )
                  else
                    ...recentArticles.map((item) => _buildRecentItem(item)),
                ],
              ),
            ),
    );
  }

  Widget _buildSyncPill() {
    Color bg;
    Color fg;
    String label;
    IconData icon;

    switch (_syncProgress.status) {
      case SyncStatus.synced:
        bg = AppTheme.badgeSuccessBg;
        fg = AppTheme.statusSuccess;
        label = 'ಸಿಂಕ್ ಆಗಿದೆ';
        icon = Icons.cloud_done;
        break;
      case SyncStatus.syncing:
        bg = AppTheme.badgeWarningBg;
        fg = AppTheme.statusWarning;
        label = 'ಸಿಂಕ್ ಆಗುತ್ತಿದೆ (${_syncProgress.pendingCount})';
        icon = Icons.sync;
        break;
      case SyncStatus.offline:
        bg = AppTheme.badgeDraftBg;
        fg = AppTheme.statusDraft;
        label = 'ಆಫ್‌ಲೈನ್';
        icon = Icons.cloud_off;
        break;
      case SyncStatus.error:
        bg = AppTheme.badgeErrorBg;
        fg = AppTheme.statusError;
        label = 'ದೋಷ';
        icon = Icons.error_outline;
        break;
    }

    return InkWell(
      onTap: () => widget.syncCoordinator.drainQueue(),
      borderRadius: BorderRadius.circular(16),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        decoration: BoxDecoration(
          color: bg,
          borderRadius: BorderRadius.circular(16),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 14, color: fg),
            const SizedBox(width: 4),
            Text(
              label,
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.bold,
                color: fg,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildMetricCard({
    required String title,
    required int count,
    required Color color,
    required IconData icon,
  }) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppTheme.cardBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                title,
                style: const TextStyle(fontSize: 11, color: AppTheme.neutralSubtext, fontWeight: FontWeight.w500),
              ),
              Icon(icon, size: 16, color: color),
            ],
          ),
          Text(
            '$count',
            style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold, color: color),
          ),
        ],
      ),
    );
  }

  Widget _buildActionBtn({
    required IconData icon,
    required String label,
    required VoidCallback onTap,
    bool isPrimary = false,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(10),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 12),
        decoration: BoxDecoration(
          color: isPrimary ? AppTheme.primaryColor : Colors.white,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: isPrimary ? AppTheme.primaryColor : AppTheme.cardBorder),
        ),
        child: Column(
          children: [
            Icon(icon, size: 20, color: isPrimary ? Colors.white : AppTheme.primaryColor),
            const SizedBox(height: 4),
            Text(
              label,
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.bold,
                color: isPrimary ? Colors.white : AppTheme.neutralHeader,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildRecentItem(Map<String, dynamic> item) {
    final title = item['title'] as String? ?? 'ಶೀರ್ಷಿಕೆ ರಹಿತ';
    final status = item['status'] as String? ?? 'draft';
    final isBreaking = item['priority'] == 'breaking';

    Color statusColor;
    String statusLabel;
    switch (status) {
      case 'published':
        statusColor = AppTheme.statusSuccess;
        statusLabel = 'ಪ್ರಕಟವಾಗಿದೆ';
        break;
      case 'submitted':
      case 'in_review':
        statusColor = AppTheme.statusWarning;
        statusLabel = 'ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ';
        break;
      case 'changes_requested':
        statusColor = AppTheme.statusError;
        statusLabel = 'ತಿದ್ದುಪಡಿ ಅಗತ್ಯ';
        break;
      default:
        statusColor = AppTheme.statusDraft;
        statusLabel = 'ಕರಡು';
    }

    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: InkWell(
        onTap: () => widget.onOpenArticle(item),
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (isBreaking)
                      const Padding(
                        padding: EdgeInsets.only(bottom: 4),
                        child: Text(
                          'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್',
                          style: TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.bold,
                            color: AppTheme.secondaryColor,
                          ),
                        ),
                      ),
                    Text(
                      title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: AppTheme.neutralHeader,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: statusColor.withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(4),
                ),
                child: Text(
                  statusLabel,
                  style: TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.bold,
                    color: statusColor,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
