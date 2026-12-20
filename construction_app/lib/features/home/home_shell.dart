import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import '../../l10n/app_localizations.dart';
import '../projects/projects_screen.dart';
import '../tasks/tasks_screen.dart';
import '../notifications/alerts_screen.dart';
import '../notifications/notification_repository.dart';
import '../auth/auth_controller.dart';
import 'profile_screen.dart';

class HomeShell extends ConsumerStatefulWidget {
  const HomeShell({super.key});

  @override
  ConsumerState<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends ConsumerState<HomeShell> {
  int _index = 0;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final unread = ref.watch(notificationsProvider).value?['unreadCount'] as int? ?? 0;
    final role = ref.watch(authControllerProvider).user?.role;
    // Clients have no tasks; they see their projects, alerts and profile.
    final tabs = [
      _Tab(l10n.tabProjects, Icons.folder_outlined, const ProjectsScreen()),
      if (role != 'CLIENT')
        _Tab(l10n.tabTasks, Icons.checklist, const TasksScreen()),
      _Tab(l10n.tabAlerts, Icons.notifications_outlined, const AlertsScreen(), badge: unread),
      _Tab(l10n.tabMe, Icons.person_outline, const ProfileScreen()),
    ];
    final index = _index.clamp(0, tabs.length - 1);

    return Scaffold(
      appBar: AppBar(title: Text(tabs[index].label)),
      body: tabs[index].body,
      bottomNavigationBar: NavigationBar(
        selectedIndex: index,
        onDestinationSelected: (i) => setState(() => _index = i),
        destinations: [
          for (final t in tabs)
            NavigationDestination(
              icon: t.badge > 0
                  ? Badge(label: Text('${t.badge}'), child: Icon(t.icon))
                  : Icon(t.icon),
              label: t.label,
            ),
        ],
      ),
    );
  }
}

class _Tab {
  const _Tab(this.label, this.icon, this.body, {this.badge = 0});
  final String label;
  final IconData icon;
  final Widget body;
  final int badge;
}
