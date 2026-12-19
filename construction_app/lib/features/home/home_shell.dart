import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import '../../l10n/app_localizations.dart';
import '../projects/projects_screen.dart';
import '../tasks/tasks_screen.dart';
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
    final tabs = [
      _Tab(l10n.tabProjects, Icons.folder_outlined, const ProjectsScreen()),
      _Tab(l10n.tabTasks, Icons.checklist, const TasksScreen()),
      _Tab(l10n.tabAlerts, Icons.notifications_outlined, const _ComingSoon()),
      _Tab(l10n.tabMe, Icons.person_outline, const ProfileScreen()),
    ];

    return Scaffold(
      appBar: AppBar(title: Text(tabs[_index].label)),
      body: tabs[_index].body,
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (i) => setState(() => _index = i),
        destinations: [
          for (final t in tabs)
            NavigationDestination(icon: Icon(t.icon), label: t.label),
        ],
      ),
    );
  }
}

class _Tab {
  const _Tab(this.label, this.icon, this.body);
  final String label;
  final IconData icon;
  final Widget body;
}

class _ComingSoon extends StatelessWidget {
  const _ComingSoon();

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.construction, size: 48, color: Colors.black26),
          const SizedBox(height: 12),
          Text(l10n.comingSoon, style: const TextStyle(color: Colors.black54)),
        ],
      ),
    );
  }
}
