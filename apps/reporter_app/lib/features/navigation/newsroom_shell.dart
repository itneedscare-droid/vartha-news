import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../core/di/injection_container.dart';
import '../branding/data/branding_repository.dart';
import '../branding/domain/models/publication_branding.dart';

/// Newsroom Shell providing persistent bottom navigation across primary workspaces:
/// - Branch 0: Home Dashboard
/// - Branch 1: My Articles (Drafts & Stories)
/// - Branch 2: Assignments
/// - Branch 3: Profile & Settings
class NewsroomShell extends StatelessWidget {
  final StatefulNavigationShell navigationShell;

  const NewsroomShell({
    super.key,
    required this.navigationShell,
  });

  void _onTap(BuildContext context, int index) {
    navigationShell.goBranch(
      index,
      initialLocation: index == navigationShell.currentIndex,
    );
  }

  @override
  Widget build(BuildContext context) {
    try {
      final repo = sl<BrandingRepository>();
      return ValueListenableBuilder<PublicationBranding>(
        valueListenable: repo.brandingNotifier,
        builder: (context, branding, _) {
          return _buildShell(context, branding);
        },
      );
    } catch (_) {
      return _buildShell(context, PublicationBranding.defaults());
    }
  }

  Widget _buildShell(BuildContext context, PublicationBranding branding) {
    return Scaffold(
      body: navigationShell,
      bottomNavigationBar: NavigationBarTheme(
        data: NavigationBarThemeData(
          indicatorColor: branding.primaryColor.withValues(alpha: 0.14),
          iconTheme: WidgetStateProperty.resolveWith((states) {
            if (states.contains(WidgetState.selected)) {
              return IconThemeData(color: branding.primaryColor);
            }
            return const IconThemeData(color: Colors.grey);
          }),
        ),
        child: NavigationBar(
          selectedIndex: navigationShell.currentIndex,
          onDestinationSelected: (index) => _onTap(context, index),
          destinations: const [
            NavigationDestination(
              icon: Icon(Icons.dashboard_outlined),
              selectedIcon: Icon(Icons.dashboard),
              label: 'ಮುಖಪುಟ',
            ),
            NavigationDestination(
              icon: Icon(Icons.article_outlined),
              selectedIcon: Icon(Icons.article),
              label: 'ಲೇಖನಗಳು',
            ),
            NavigationDestination(
              icon: Icon(Icons.assignment_outlined),
              selectedIcon: Icon(Icons.assignment),
              label: 'ನಿಯೋಜನೆಗಳು',
            ),
            NavigationDestination(
              icon: Icon(Icons.person_outline),
              selectedIcon: Icon(Icons.person),
              label: 'ಪ್ರೊಫೈಲ್',
            ),
          ],
        ),
      ),
    );
  }
}
