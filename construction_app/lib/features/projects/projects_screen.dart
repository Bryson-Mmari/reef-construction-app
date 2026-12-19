import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/sync/sync_service.dart';
import '../../core/widgets/retry_view.dart';
import '../../l10n/app_localizations.dart';
import 'project_repository.dart';

class ProjectsScreen extends ConsumerStatefulWidget {
  const ProjectsScreen({super.key});

  @override
  ConsumerState<ProjectsScreen> createState() => _ProjectsScreenState();
}

class _ProjectsScreenState extends ConsumerState<ProjectsScreen> {
  @override
  void initState() {
    super.initState();
    // The list renders from the cache; this only refreshes it.
    Future.microtask(
      () => ref.read(syncServiceProvider).refreshProjects().catchError((_) {}),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final projects = ref.watch(cachedProjectsProvider);

    return projects.when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (e, _) => RetryView(
        message: '$e',
        onRetry: () => ref.invalidate(cachedProjectsProvider),
      ),
      data: (items) => RefreshIndicator(
        onRefresh: () => ref.read(syncServiceProvider).refreshProjects(),
        child: items.isEmpty
            ? ListView(
                children: [
                  const SizedBox(height: 160),
                  Center(child: Text(l10n.noProjects)),
                ],
              )
            : ListView.separated(
                padding: const EdgeInsets.all(12),
                itemCount: items.length,
                separatorBuilder: (_, _) => const Divider(height: 1),
                itemBuilder: (context, i) {
                  final p = items[i];
                  return ListTile(
                    title: Text(p.name),
                    subtitle: Text(
                      [p.clientName, p.phase].whereType<String>().join(' · '),
                    ),
                    trailing: Text('${p.progressPercent}%'),
                    onTap: () => context.push('/project/${p.id}'),
                  );
                },
              ),
      ),
    );
  }
}
