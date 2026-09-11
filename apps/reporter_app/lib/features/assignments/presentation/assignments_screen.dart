import 'package:flutter/material.dart';
import '../../../core/database/app_database.dart';
import '../../../core/theme/app_theme.dart';

class AssignmentsScreen extends StatefulWidget {
  final IAppDatabase database;
  final Function(Map<String, dynamic> assignment) onStartReporting;

  const AssignmentsScreen({
    super.key,
    required this.database,
    required this.onStartReporting,
  });

  @override
  State<AssignmentsScreen> createState() => _AssignmentsScreenState();
}

class _AssignmentsScreenState extends State<AssignmentsScreen> {
  List<Map<String, dynamic>> _assignments = [];
  bool _isLoading = true;

  @override
  void initState() {
    super.initState();
    _loadAssignments();
  }

  Future<void> _loadAssignments() async {
    final list = await widget.database.getAssignments();
    if (mounted) {
      setState(() {
        _assignments = list;
        _isLoading = false;
      });
    }
  }

  Color _getPriorityColor(String priority) {
    switch (priority) {
      case 'urgent':
        return Colors.red;
      case 'high':
        return Colors.deepOrange;
      default:
        return Colors.blueGrey;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('ವರದಿ ನಿಯೋಜನೆಗಳು (Assignments)'),
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : _assignments.isEmpty
              ? Center(
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(Icons.assignment_outlined, size: 64, color: Colors.grey.shade400),
                      const SizedBox(height: 12),
                      Text(
                        'ಯಾವುದೇ ಹೊಸ ನಿಯೋಜನೆಗಳಿಲ್ಲ',
                        style: TextStyle(fontSize: 16, color: Colors.grey.shade600),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'ಸಂಪಾದಕರು ಹೊಸ ವರದಿ ನಿಯೋಜಿಸಿದಾಗ ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತದೆ.',
                        style: TextStyle(fontSize: 12, color: Colors.grey.shade500),
                      ),
                    ],
                  ),
                )
              : ListView.builder(
                  padding: const EdgeInsets.all(12),
                  itemCount: _assignments.length,
                  itemBuilder: (ctx, idx) {
                    final item = _assignments[idx];
                    final title = item['title'] as String? ?? '';
                    final priority = item['priority'] as String? ?? 'normal';
                    final status = item['status'] as String? ?? 'assigned';
                    final instructions = item['instructions'] as String?;
                    final deadline = item['deadline'] as String?;

                    return Card(
                      margin: const EdgeInsets.only(bottom: 12),
                      child: Padding(
                        padding: const EdgeInsets.all(14.0),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                                  decoration: BoxDecoration(
                                    color: _getPriorityColor(priority).withValues(alpha: 0.15),
                                    borderRadius: BorderRadius.circular(4),
                                    border: Border.all(color: _getPriorityColor(priority)),
                                  ),
                                  child: Text(
                                    priority.toUpperCase(),
                                    style: TextStyle(
                                      color: _getPriorityColor(priority),
                                      fontSize: 10,
                                      fontWeight: FontWeight.bold,
                                    ),
                                  ),
                                ),
                                const Spacer(),
                                Text(
                                  'ಸ್ಥಿತಿ: $status',
                                  style: TextStyle(fontSize: 11, color: Colors.grey.shade600),
                                ),
                              ],
                            ),
                            const SizedBox(height: 8),
                            Text(
                              title,
                              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                            ),
                            if (instructions != null && instructions.isNotEmpty) ...[
                              const SizedBox(height: 6),
                              Text(
                                instructions,
                                style: TextStyle(fontSize: 13, color: Colors.grey.shade700),
                              ),
                            ],
                            if (deadline != null) ...[
                              const SizedBox(height: 8),
                              Row(
                                children: [
                                  Icon(Icons.schedule, size: 14, color: Colors.orange.shade800),
                                  const SizedBox(width: 4),
                                  Text(
                                    'ಅಂತಿಮ ಗಡುವು: $deadline',
                                    style: TextStyle(fontSize: 12, color: Colors.orange.shade900),
                                  ),
                                ],
                              ),
                            ],
                            const SizedBox(height: 12),
                            Align(
                              alignment: Alignment.centerRight,
                              child: ElevatedButton.icon(
                                onPressed: () => widget.onStartReporting(item),
                                icon: const Icon(Icons.edit_document, size: 16),
                                label: const Text('ವರದಿ ಆರಂಭಿಸಿ (Start Story)'),
                                style: ElevatedButton.styleFrom(
                                  backgroundColor: AppTheme.primaryColor,
                                  foregroundColor: Colors.white,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
    );
  }
}
