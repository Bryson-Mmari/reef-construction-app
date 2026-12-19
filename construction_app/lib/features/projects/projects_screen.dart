import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/widgets/retry_view.dart';
import '../../l10n/app_localizations.dart';
import 'project_repository.dart';

class ProjectsScreen extends ConsumerWidget {
  const ProjectsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final projects = ref.watch(projectsProvider);

    return projects.when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (e, _) => RetryView(
        message: '$e',
        onRetry: () => ref.invalidate(projectsProvider),
      ),
      data: (items) {
        if (items.isEmpty) {
          return Center(child: Text(l10n.noProjects));
        }
        return ListView.separated(
          padding: const EdgeInsets.all(12),
          itemCount: items.length,
          separatorBuilder: (_, _) => const Divider(height: 1),
          itemBuilder: (context, i) {
            final p = items[i];
            final client = (p['client'] as Map<String, dynamic>?)?['name'] as String?;
            return ListTile(
              title: Text(p['name'] as String),
              subtitle: Text(
                [client, p['phase']].whereType<String>().join(' · '),
              ),
              trailing: Text('${p['progressPercent'] ?? 0}%'),
              onTap: () => context.push('/project/${p['id']}'),
            );
          },
        );
      },
    );
  }
}
