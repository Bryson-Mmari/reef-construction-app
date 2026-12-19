import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/sync/outbox_service.dart';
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

  Future<void> _sync() async {
    await ref.read(syncServiceProvider).processOutbox();
    await ref.read(syncServiceProvider).refreshMyTasks();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final tasks = ref.watch(cachedMyTasksProvider);
    final outbox = ref.watch(outboxWatchProvider);
    final pending = outbox.value ?? [];

    final body = tasks.when(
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
                    onTap: () => context.push(
                      '/report/${t.id}?projectId=${Uri.encodeQueryComponent(t.projectId ?? '')}&title=${Uri.encodeQueryComponent(t.title)}',
                    ),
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

    return Column(
      children: [
        if (pending.isNotEmpty)
          Card(
            margin: const EdgeInsets.fromLTRB(12, 12, 12, 0),
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          '${l10n.waitingToSend} (${pending.length})',
                          style: Theme.of(context).textTheme.titleSmall,
                        ),
                      ),
                      TextButton(onPressed: _sync, child: Text(l10n.syncNow)),
                    ],
                  ),
                  for (final e in pending.take(3))
                    Text(
                      '${e.operation} · ${e.status}${e.lastError == null ? '' : ' · ${e.lastError}'}',
                      style: TextStyle(
                        fontSize: 12,
                        color: e.status == 'FAILED' ? Colors.red : Colors.black54,
                      ),
                    ),
                ],
              ),
            ),
          ),
        Expanded(child: body),
      ],
    );
  }
}
