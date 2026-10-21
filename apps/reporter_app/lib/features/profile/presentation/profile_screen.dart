import 'package:flutter/material.dart';
import '../../../core/constants/app_constants.dart';
import '../../../core/database/app_database.dart';
import '../../../core/theme/app_theme.dart';
import '../../auth/data/auth_repository.dart';
import '../../sync/sync_coordinator.dart';

class ProfileScreen extends StatefulWidget {
  final AuthRepository authRepository;
  final IAppDatabase database;
  final SyncCoordinator syncCoordinator;
  final VoidCallback onLogout;

  const ProfileScreen({
    super.key,
    required this.authRepository,
    required this.database,
    required this.syncCoordinator,
    required this.onLogout,
  });

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  int _cachedArticlesCount = 0;
  int _pendingSyncCount = 0;
  bool _isLoading = true;

  @override
  void initState() {
    super.initState();
    _loadStats();
  }

  Future<void> _loadStats() async {
    final articles = await widget.database.getAllArticles();
    final pending = await widget.database.getPendingMutations();
    if (mounted) {
      setState(() {
        _cachedArticlesCount = articles.length;
        _pendingSyncCount = pending.length;
        _isLoading = false;
      });
    }
  }

  Future<void> _confirmLogout() async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('ಸೈನ್ ಔಟ್ ಖಚಿತಪಡಿಸಿ'),
        content: const Text('ನೀವು ಖಾತೆಯಿಂದ ನಿರ್ಗಮಿಸಲು ಬಯಸುವಿರಾ? ಆಫ್‌ಲೈನ್ ಕರಡುಗಳು ಸುರಕ್ಷಿತವಾಗಿ ಉಳಿಯುತ್ತವೆ.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('ರದ್ದುಮಾಡಿ'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, true),
            style: ElevatedButton.styleFrom(backgroundColor: AppTheme.secondaryColor),
            child: const Text('ಸೈನ್ ಔಟ್'),
          ),
        ],
      ),
    );

    if (confirm == true) {
      await widget.authRepository.logout();
      widget.onLogout();
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = widget.authRepository.currentUser;
    final reporterName = user?.fullName.isNotEmpty == true
        ? user!.fullName
        : (user?.email ?? 'ವರದಿಗಾರ');
    final email = user?.email ?? 'ಅಪರಿಚಿತ ಇಮೇಲ್';
    final role = user?.role ?? 'reporter';

    return Scaffold(
      appBar: AppBar(
        title: const Text('ಪ್ರೊಫೈಲ್ & ಸೆಟ್ಟಿಂಗ್ಸ್ (Profile)'),
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                // Reporter Profile Card
                Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: AppTheme.cardBorder),
                  ),
                  child: Column(
                    children: [
                      CircleAvatar(
                        radius: 36,
                        backgroundColor: AppTheme.primaryColor.withValues(alpha: 0.1),
                        child: Text(
                          reporterName.isNotEmpty ? reporterName[0].toUpperCase() : 'V',
                          style: const TextStyle(
                            color: AppTheme.primaryColor,
                            fontWeight: FontWeight.bold,
                            fontSize: 28,
                          ),
                        ),
                      ),
                      const SizedBox(height: 12),
                      Text(
                        reporterName,
                        style: const TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.bold,
                          color: AppTheme.neutralHeader,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        email,
                        style: const TextStyle(
                          fontSize: 13,
                          color: AppTheme.neutralSubtext,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(
                          color: AppTheme.primaryColor.withValues(alpha: 0.1),
                          borderRadius: BorderRadius.circular(6),
                        ),
                        child: Text(
                          role.toUpperCase(),
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.bold,
                            color: AppTheme.primaryColor,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 16),

                // Device Storage & Sync Statistics
                const Text(
                  'ಸಾಧನ ಮಾಹಿತಿ (Device & Storage)',
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.bold,
                    color: AppTheme.neutralHeader,
                  ),
                ),
                const SizedBox(height: 8),

                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: AppTheme.cardBorder),
                  ),
                  child: Column(
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Row(
                            children: [
                              Icon(Icons.storage_outlined, size: 18, color: AppTheme.neutralSubtext),
                              SizedBox(width: 8),
                              Text('ಸ್ಥಳೀಯ ಕರಡುಗಳು (Cached Articles)', style: TextStyle(fontSize: 13)),
                            ],
                          ),
                          Text('$_cachedArticlesCount', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                        ],
                      ),
                      const Divider(height: 24),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Row(
                            children: [
                              Icon(Icons.pending_actions, size: 18, color: AppTheme.neutralSubtext),
                              SizedBox(width: 8),
                              Text('ಸಿಂಕ್ ಬಾಕಿ ಇರುವವು (Pending Sync)', style: TextStyle(fontSize: 13)),
                            ],
                          ),
                          Text(
                            '$_pendingSyncCount',
                            style: TextStyle(
                              fontWeight: FontWeight.bold,
                              fontSize: 14,
                              color: _pendingSyncCount > 0 ? AppTheme.statusWarning : AppTheme.statusSuccess,
                            ),
                          ),
                        ],
                      ),
                      const Divider(height: 24),
                      const Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Row(
                            children: [
                              Icon(Icons.info_outline, size: 18, color: AppTheme.neutralSubtext),
                              SizedBox(width: 8),
                              Text('ಆವೃತ್ತಿ (App Version)', style: TextStyle(fontSize: 13)),
                            ],
                          ),
                          Text(AppConstants.appVersion, style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                        ],
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 24),

                // Manual Sync Action
                OutlinedButton.icon(
                  onPressed: () {
                    widget.syncCoordinator.drainQueue();
                    _loadStats();
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(content: Text('ಸಿಂಕ್ ಪ್ರಕ್ರಿಯೆ ಆರಂಭಿಸಲಾಗಿದೆ')),
                    );
                  },
                  icon: const Icon(Icons.sync),
                  label: const Text('ಬಲವಂತದ ಸಿಂಕ್ (Sync Now)'),
                  style: OutlinedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                  ),
                ),

                const SizedBox(height: 12),

                // Logout Button
                ElevatedButton.icon(
                  onPressed: _confirmLogout,
                  icon: const Icon(Icons.logout),
                  label: const Text('ಖಾತೆಯಿಂದ ನಿರ್ಗಮಿಸಿ (Log Out)'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: Colors.white,
                    foregroundColor: AppTheme.secondaryColor,
                    side: const BorderSide(color: AppTheme.secondaryColor),
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                  ),
                ),
              ],
            ),
    );
  }
}
