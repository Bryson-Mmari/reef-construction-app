import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/widgets/retry_view.dart';
import '../../l10n/app_localizations.dart';
import '../projects/project_repository.dart';

class TasksScreen extends ConsumerWidget {
  const TasksScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final tasks = ref.watch(myTasksProvider);

    return tasks.when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (e, _) => RetryView(
        message: '$e',
        onRetry: () => ref.invalidate(myTasksProvider),
      ),
      data: (items) {
        if (items.isEmpty) return Center(child: Text(l10n.noTasks));
        return ListView.separated(
          padding: const EdgeInsets.all(12),
          itemCount: items.length,
          separatorBuilder: (_, _) => const Divider(height: 1),
          itemBuilder: (context, i) {
            final t = items[i];
            return ListTile(
              leading: const Icon(Icons.task_alt),
              title: Text(t['title'] as String),
              subtitle: Text(
                [
                  t['status'],
                  if ((t['dueDate'] as String?) != null) 'due ${t['dueDate']}',
                ].whereType<String>().join(' · '),
              ),
              trailing: Text('${t['progressPercent'] ?? 0}%'),
            );
          },
        );
      },
    );
  }
}
