import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/widgets/retry_view.dart';
import '../../l10n/app_localizations.dart';
import 'project_repository.dart';

class ProjectDetailScreen extends ConsumerWidget {
  const ProjectDetailScreen({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final project = ref.watch(projectProvider(id));
    final stages = ref.watch(projectStagesProvider(id));

    return Scaffold(
      appBar: AppBar(title: Text(project.value?['name'] as String? ?? l10n.projectLabel)),
      body: project.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => RetryView(
          message: '$e',
          onRetry: () => ref.invalidate(projectProvider(id)),
        ),
        data: (p) {
          if (p == null) return Center(child: Text(l10n.noProjects));
          final client = (p['client'] as Map<String, dynamic>?)?['name'] as String?;
          final progress = (p['progressPercent'] as num?)?.toDouble() ?? 0;
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      p['name'] as String,
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                  ),
                  Chip(label: Text(p['phase'] as String? ?? '')),
                ],
              ),
              if (client != null)
                Text('${l10n.clientLabel}: $client',
                    style: const TextStyle(color: Colors.black54)),
              const SizedBox(height: 12),
              Text('${l10n.progressLabel}: ${progress.toStringAsFixed(0)}%'),
              const SizedBox(height: 6),
              LinearProgressIndicator(value: progress / 100),
              if ((p['description'] as String?)?.isNotEmpty ?? false) ...[
                const SizedBox(height: 16),
                Text(l10n.descriptionLabel,
                    style: Theme.of(context).textTheme.titleSmall),
                const SizedBox(height: 4),
                Text(p['description'] as String),
              ],
              const SizedBox(height: 20),
              Text(l10n.stagesLabel, style: Theme.of(context).textTheme.titleMedium),
              const SizedBox(height: 8),
              stages.when(
                loading: () => const Padding(
                  padding: EdgeInsets.all(16),
                  child: Center(child: CircularProgressIndicator()),
                ),
                error: (e, _) => RetryView(
                  message: '$e',
                  onRetry: () => ref.invalidate(projectStagesProvider(id)),
                ),
                data: (list) => Column(
                  children: [
                    for (final s in list)
                      Card(
                        child: ExpansionTile(
                          title: Text(s['name'] as String),
                          subtitle: Text(s['status'] as String? ?? ''),
                          children: [
                            for (final t in (s['tasks'] as List).cast<Map<String, dynamic>>())
                              ListTile(
                                dense: true,
                                title: Text(t['title'] as String),
                                subtitle: Text(t['status'] as String? ?? ''),
                                trailing: Text('${t['progressPercent'] ?? 0}%'),
                              ),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}
