import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/sync/sync_service.dart';
import '../../l10n/app_localizations.dart';
import '../auth/auth_controller.dart';
import 'project_repository.dart';

class ProjectDetailScreen extends ConsumerStatefulWidget {
  const ProjectDetailScreen({super.key, required this.id});
  final String id;

  @override
  ConsumerState<ProjectDetailScreen> createState() => _ProjectDetailScreenState();
}

class _ProjectDetailScreenState extends ConsumerState<ProjectDetailScreen> {
  @override
  void initState() {
    super.initState();
    Future.microtask(
      () => ref
          .read(syncServiceProvider)
          .refreshProject(widget.id)
          .catchError((_) {}),
    );
  }

  Future<void> _refresh() =>
      ref.read(syncServiceProvider).refreshProject(widget.id);

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final project = ref.watch(cachedProjectProvider(widget.id));
    final stages = ref.watch(cachedStagesProvider(widget.id));
    final tasks = ref.watch(cachedTasksProvider(widget.id));

    final role = ref.watch(authControllerProvider).user?.role;
    final canWrite = const ['OWNER', 'ENGINEER', 'SUPERVISOR'].contains(role);

    return Scaffold(
      appBar: AppBar(
        title: Text(project.value?.name ?? l10n.projectLabel),
        actions: [
          if (canWrite)
            IconButton(
              tooltip: l10n.reportIncident,
              onPressed: () => context.push('/incident/${widget.id}'),
              icon: const Icon(Icons.report_problem_outlined),
            ),
        ],
      ),
      floatingActionButton: canWrite
          ? FloatingActionButton.extended(
              onPressed: () => context.push('/daily-report/${widget.id}'),
              icon: const Icon(Icons.assignment_outlined),
              label: Text(l10n.dailyReport),
            )
          : null,
      body: project.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text('$e')),
        data: (p) {
          if (p == null) return Center(child: Text(l10n.noProjects));
          final progress = p.progressPercent.toDouble();
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        p.name,
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
                    ),
                    Chip(label: Text(p.phase ?? '')),
                  ],
                ),
                if (p.clientName != null)
                  Text('${l10n.clientLabel}: ${p.clientName}',
                      style: const TextStyle(color: Colors.black54)),
                const SizedBox(height: 12),
                Text('${l10n.progressLabel}: ${progress.toStringAsFixed(0)}%'),
                const SizedBox(height: 6),
                LinearProgressIndicator(value: progress / 100),
                if ((p.description ?? '').isNotEmpty) ...[
                  const SizedBox(height: 16),
                  Text(l10n.descriptionLabel,
                      style: Theme.of(context).textTheme.titleSmall),
                  const SizedBox(height: 4),
                  Text(p.description!),
                ],
                const SizedBox(height: 20),
                Text(l10n.stagesLabel,
                    style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 8),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.description_outlined),
                  title: Text(l10n.documents),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => context.push('/documents/${widget.id}'),
                ),
                for (final s in stages.value ?? [])
                  Card(
                    child: ExpansionTile(
                      title: Text(s.name),
                      subtitle: Text(s.status ?? ''),
                      children: [
                        for (final t in (tasks.value ?? []).where((t) => t.stageId == s.id))
                          ListTile(
                            dense: true,
                            onTap: () => context.push(
                              '/report/${t.id}?projectId=${Uri.encodeQueryComponent(widget.id)}&title=${Uri.encodeQueryComponent(t.title)}',
                            ),
                            title: Text(t.title),
                            subtitle: Text(t.status ?? ''),
                            trailing: Text('${t.progressPercent}%'),
                          ),
                      ],
                    ),
                  ),
              ],
            ),
          );
        },
      ),
    );
  }
}
