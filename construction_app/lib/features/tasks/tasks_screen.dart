import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/sync/sync_service.dart';
import '../../l10n/app_localizations.dart';
import '../projects/project_repository.dart';

class TasksScreen extends ConsumerStatefulWidget {
  const TasksScreen({super.key});

  @override
  ConsumerState<TasksScreen> createState() => _TasksScreenState();
}

class _TasksScreenState extends ConsumerState<TasksScreen> {
  @override
  void initState() {
    super.initState();
    Future.microtask(
      () => ref.read(syncServiceProvider).refreshMyTasks().catchError((_) {}),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final tasks = ref.watch(cachedMyTasksProvider);

    return tasks.when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (e, _) => Center(child: Text('$e')),
      data: (items) => RefreshIndicator(
        onRefresh: () => ref.read(syncServiceProvider).refreshMyTasks(),
        child: items.isEmpty
            ? ListView(
                children: [
                  const SizedBox(height: 160),
                  Center(child: Text(l10n.noTasks)),
                ],
              )
            : ListView.separated(
                padding: const EdgeInsets.all(12),
                itemCount: items.length,
                separatorBuilder: (_, _) => const Divider(height: 1),
                itemBuilder: (context, i) {
                  final t = items[i];
                  return ListTile(
                    leading: const Icon(Icons.task_alt),
                    title: Text(t.title),
                    subtitle: Text(
                      [
                        t.status,
                        if (t.dueDate != null) 'due ${t.dueDate}',
                      ].whereType<String>().join(' · '),
                    ),
                    trailing: Text('${t.progressPercent}%'),
                  );
                },
              ),
      ),
    );
  }
}
