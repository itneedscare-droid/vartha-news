import 'dart:async';
import 'package:flutter/material.dart';
import '../../../core/database/app_database.dart';
import '../../../core/di/injection_container.dart';
import '../../../core/network/network_info.dart';
import '../../../core/theme/app_theme.dart';
import '../../auth/data/auth_repository.dart';
import '../../branding/presentation/widgets/brand_header.dart';
import '../data/assignment_repository.dart';
import '../domain/models/assignment.dart';

class AssignmentsScreen extends StatefulWidget {
  final IAppDatabase database;
  final AssignmentRepository? assignmentRepository;
  final AuthRepository? authRepository;
  final Function(Map<String, dynamic> assignment) onStartReporting;

  const AssignmentsScreen({
    super.key,
    required this.database,
    this.assignmentRepository,
    this.authRepository,
    required this.onStartReporting,
  });

  @override
  State<AssignmentsScreen> createState() => _AssignmentsScreenState();
}

class _AssignmentsScreenState extends State<AssignmentsScreen> {
  late final AssignmentRepository _assignmentRepo;
  late final AuthRepository _authRepo;
  late final NetworkInfo _networkInfo;

  List<Assignment> _assignments = [];
  bool _isLoading = true;
  bool _isRefreshing = false;
  bool _isOffline = false;
  String _selectedFilter = 'all'; // all, active, urgent, completed
  StreamSubscription? _networkSub;

  @override
  void initState() {
    super.initState();
    _assignmentRepo = widget.assignmentRepository ?? sl<AssignmentRepository>();
    _authRepo = widget.authRepository ?? sl<AuthRepository>();
    _networkInfo = sl<NetworkInfo>();

    _initData();

    _networkSub = _networkInfo.onStatusChanged.listen((status) {
      if (mounted) {
        setState(() {
          _isOffline = status == NetworkStatus.offline;
        });
        if (status != NetworkStatus.offline) {
          _refreshRemote();
        }
      }
    });

    _assignmentRepo.assignmentsNotifier.addListener(_onAssignmentsUpdated);
  }

  @override
  void dispose() {
    _networkSub?.cancel();
    _assignmentRepo.assignmentsNotifier.removeListener(_onAssignmentsUpdated);
    super.dispose();
  }

  void _onAssignmentsUpdated() {
    if (mounted) {
      setState(() {
        _assignments = _assignmentRepo.assignmentsNotifier.value;
      });
    }
  }

  Future<void> _initData() async {
    final isOnline = await _networkInfo.isConnected;
    if (mounted) {
      setState(() {
        _isOffline = !isOnline;
      });
    }

    // 1. Instantly load cached assignments from Drift database
    final cached = await _assignmentRepo.loadCachedAssignments();
    if (mounted) {
      setState(() {
        _assignments = cached;
        _isLoading = false;
      });
    }

    // 2. Fetch fresh assignments from remote Supabase if online
    if (isOnline) {
      await _refreshRemote();
    }
  }

  Future<void> _refreshRemote() async {
    if (_isRefreshing) return;
    if (mounted) setState(() => _isRefreshing = true);

    try {
      final reporterId = _authRepo.currentReporterId;
      final fresh = await _assignmentRepo.fetchRemoteAssignments(
        reporterId: reporterId,
      );
      if (mounted) {
        setState(() {
          _assignments = fresh;
          _isRefreshing = false;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() => _isRefreshing = false);
      }
    }
  }

  Future<void> _startReporting(Assignment assignment) async {
    // If status is 'assigned', transition to 'in_progress' and queue sync
    if (assignment.status == 'assigned') {
      await _assignmentRepo.updateAssignmentStatus(
        assignmentId: assignment.id,
        newStatus: 'in_progress',
      );
    }

    // Launch article composer with assignment context
    widget.onStartReporting(assignment.toJson());
  }

  Future<void> _updateStatus(Assignment assignment, String newStatus) async {
    await _assignmentRepo.updateAssignmentStatus(
      assignmentId: assignment.id,
      newStatus: newStatus,
    );

    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('ಸ್ಥಿತಿ ಬದಲಾಯಿಸಲಾಗಿದೆ: $newStatus'),
          duration: const Duration(seconds: 2),
        ),
      );
    }
  }

  List<Assignment> _getFilteredAssignments() {
    switch (_selectedFilter) {
      case 'active':
        return _assignments.where((a) => a.isActive).toList();
      case 'urgent':
        return _assignments.where((a) => a.isUrgent || a.isHigh).toList();
      case 'completed':
        return _assignments.where((a) => a.isCompleted || a.isSubmitted).toList();
      case 'all':
      default:
        return _assignments;
    }
  }

  String _formatDeadline(DateTime? deadline) {
    if (deadline == null) return '';
    final local = deadline.toLocal();
    final now = DateTime.now();
    final difference = local.difference(now);

    final formattedDate =
        '${local.year}-${local.month.toString().padLeft(2, '0')}-${local.day.toString().padLeft(2, '0')} '
        '${local.hour.toString().padLeft(2, '0')}:${local.minute.toString().padLeft(2, '0')}';

    if (difference.isNegative) {
      return '$formattedDate (ಗಡುವು ಮೀರಿದೆ / Overdue)';
    } else if (difference.inHours < 24) {
      return '$formattedDate (${difference.inHours} ಗಂಟೆ ಬಾಕಿ)';
    } else {
      return '$formattedDate (${difference.inDays} ದಿನ ಬಾಕಿ)';
    }
  }

  @override
  Widget build(BuildContext context) {
    final filtered = _getFilteredAssignments();

    return Scaffold(
      backgroundColor: AppTheme.subtleSurface,
      appBar: AppBar(
        title: const Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            BrandHeader(isCompact: true, showTagline: false),
            SizedBox(width: 8),
            Text('• ನಿಯೋಜನೆಗಳು', style: TextStyle(fontSize: 14, fontWeight: FontWeight.normal)),
          ],
        ),
        actions: [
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
                      'ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿದೆ — ಸಂಗ್ರಹಿಸಲಾದ ನಿಯೋಜನೆಗಳನ್ನು ತೋರಿಸಲಾಗುತ್ತಿದೆ',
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

          // Filter Chips
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            child: Row(
              children: [
                _buildFilterChip('all', 'ಎಲ್ಲಾ (${_assignments.length})'),
                const SizedBox(width: 8),
                _buildFilterChip(
                  'active',
                  'ಸಕ್ರಿಯ (${_assignments.where((a) => a.isActive).length})',
                ),
                const SizedBox(width: 8),
                _buildFilterChip(
                  'urgent',
                  'ತುರ್ತು (${_assignments.where((a) => a.isUrgent || a.isHigh).length})',
                ),
                const SizedBox(width: 8),
                _buildFilterChip(
                  'completed',
                  'ಪೂರ್ಣಗೊಂಡ (${_assignments.where((a) => a.isCompleted || a.isSubmitted).length})',
                ),
              ],
            ),
          ),

          // Assignments Content
          Expanded(
            child: _isLoading
                ? const Center(
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        CircularProgressIndicator(),
                        SizedBox(height: 12),
                        Text(
                          'ನಿಯೋಜನೆಗಳನ್ನು ಪಡೆಯಲಾಗುತ್ತಿದೆ...',
                          style: TextStyle(color: Colors.grey),
                        ),
                      ],
                    ),
                  )
                : RefreshIndicator(
                    onRefresh: _refreshRemote,
                    child: filtered.isEmpty
                        ? _buildEmptyState()
                        : ListView.builder(
                            padding: const EdgeInsets.fromLTRB(12, 4, 12, 24),
                            itemCount: filtered.length,
                            itemBuilder: (ctx, idx) {
                              final item = filtered[idx];
                              return _buildAssignmentCard(item);
                            },
                          ),
                  ),
          ),
        ],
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
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      children: [
        const SizedBox(height: 80),
        Icon(
          Icons.assignment_turned_in_outlined,
          size: 64,
          color: Colors.grey.shade400,
        ),
        const SizedBox(height: 16),
        Center(
          child: Text(
            'ಯಾವುದೇ ನಿಯೋಜನೆಗಳಿಲ್ಲ (No Assignments)',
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
            'ಸಂಪಾದಕರು ಹೊಸ ವರದಿ ನಿಯೋಜಿಸಿದಾಗ ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತದೆ.',
            style: TextStyle(
              fontSize: 13,
              color: Colors.grey.shade500,
            ),
          ),
        ),
        const SizedBox(height: 16),
        Center(
          child: OutlinedButton.icon(
            onPressed: _refreshRemote,
            icon: const Icon(Icons.refresh, size: 16),
            label: const Text('ಮತ್ತೊಮ್ಮೆ ಪರಿಶೀಲಿಸಿ (Refresh)'),
          ),
        ),
      ],
    );
  }

  Widget _buildAssignmentCard(Assignment item) {
    final deadlineText = _formatDeadline(item.deadline);

    return Card(
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(10),
        side: BorderSide(
          color: item.isUrgent
              ? Colors.red.shade300
              : Colors.grey.shade200,
          width: item.isUrgent ? 1.5 : 1.0,
        ),
      ),
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(14.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Priority & Status Row
            Row(
              children: [
                // Priority Badge
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: item.priorityColor.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(4),
                    border: Border.all(color: item.priorityColor),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      if (item.isUrgent) ...[
                        Icon(Icons.priority_high, size: 12, color: item.priorityColor),
                        const SizedBox(width: 2),
                      ],
                      Text(
                        item.priorityKannada,
                        style: TextStyle(
                          color: item.priorityColor,
                          fontSize: 10,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),

                // Status Badge
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: item.statusColor.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(4),
                  ),
                  child: Text(
                    item.statusKannada,
                    style: TextStyle(
                      color: item.statusColor,
                      fontSize: 10,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
                const Spacer(),

                // Status Change Action Menu
                PopupMenuButton<String>(
                  icon: Icon(Icons.more_vert, size: 18, color: Colors.grey.shade600),
                  tooltip: 'ಸ್ಥಿತಿ ಬದಲಾಯಿಸಿ (Update Status)',
                  onSelected: (newStatus) => _updateStatus(item, newStatus),
                  itemBuilder: (ctx) => [
                    if (item.status != 'assigned')
                      const PopupMenuItem(
                        value: 'assigned',
                        child: Text('ನಿಯೋಜಿಸಲಾಗಿದೆ (Assigned)'),
                      ),
                    if (item.status != 'in_progress')
                      const PopupMenuItem(
                        value: 'in_progress',
                        child: Text('ಪ್ರಗತಿಯಲ್ಲಿದೆ (In Progress)'),
                      ),
                    if (item.status != 'completed')
                      const PopupMenuItem(
                        value: 'completed',
                        child: Text('ಪೂರ್ಣಗೊಂಡಿದೆ (Completed)'),
                      ),
                  ],
                ),
              ],
            ),
            const SizedBox(height: 10),

            // Assignment Title
            Text(
              item.title,
              style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.bold,
                height: 1.3,
              ),
            ),

            // Description
            if (item.description != null && item.description!.isNotEmpty) ...[
              const SizedBox(height: 6),
              Text(
                item.description!,
                style: TextStyle(
                  fontSize: 13,
                  color: Colors.grey.shade700,
                  height: 1.3,
                ),
              ),
            ],

            // Editor Instructions Callout
            if (item.instructions != null && item.instructions!.isNotEmpty) ...[
              const SizedBox(height: 10),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: Colors.amber.shade50,
                  borderRadius: BorderRadius.circular(6),
                  border: Border.all(color: Colors.amber.shade200),
                ),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(
                      Icons.rate_review_outlined,
                      size: 16,
                      color: Colors.amber.shade900,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'ಸಂಪಾದಕರ ಸೂಚನೆ (Editor Instructions):',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.bold,
                              color: Colors.amber.shade900,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            item.instructions!,
                            style: const TextStyle(
                              fontSize: 12,
                              color: Color(0xFF78350F),
                              height: 1.2,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ],

            // Deadline Section
            if (deadlineText.isNotEmpty) ...[
              const SizedBox(height: 10),
              Row(
                children: [
                  Icon(
                    Icons.schedule_rounded,
                    size: 14,
                    color: item.isOverdue ? Colors.red.shade700 : Colors.orange.shade800,
                  ),
                  const SizedBox(width: 4),
                  Expanded(
                    child: Text(
                      'ಅಂತಿಮ ಗಡುವು: $deadlineText',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: item.isOverdue ? FontWeight.bold : FontWeight.normal,
                        color: item.isOverdue ? Colors.red.shade800 : Colors.orange.shade900,
                      ),
                    ),
                  ),
                ],
              ),
            ],

            const SizedBox(height: 12),

            // Start Story Action Button
            Align(
              alignment: Alignment.centerRight,
              child: ElevatedButton.icon(
                onPressed: () => _startReporting(item),
                icon: const Icon(Icons.edit_document, size: 16),
                label: const Text('ವರದಿ ಆರಂಭಿಸಿ (Start Story)'),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.primaryColor,
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                  textStyle: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
