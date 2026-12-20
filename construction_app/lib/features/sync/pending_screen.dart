import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/sync/outbox_service.dart';
import '../../core/sync/sync_service.dart';
import '../../l10n/app_localizations.dart';

// Everything waiting to be sent, with what the server said when it failed.
class PendingScreen extends ConsumerWidget {
  const PendingScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final entries = ref.watch(outboxWatchProvider);

    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.pendingUploads),
        actions: [
          TextButton(
            onPressed: () => ref.read(syncServiceProvider).processOutbox(),
            child: Text(l10n.syncNow),
          ),
        ],
      ),
      body: entries.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text('$e')),
        data: (items) {
          if (items.isEmpty) return Center(child: Text(l10n.noPending));
          return ListView.separated(
            padding: const EdgeInsets.all(12),
            itemCount: items.length,
            separatorBuilder: (_, _) => const Divider(height: 1),
            itemBuilder: (context, i) {
              final e = items[i];
              final failed = e.status == 'FAILED';
              return ListTile(
                leading: Icon(
                  failed ? Icons.error_outline : Icons.hourglass_top,
                  color: failed ? Colors.red : Colors.orange,
                ),
                title: Text(e.operation),
                subtitle: Text(
                  [
                    e.status,
                    'tries: ${e.attempts}',
                    if (e.lastError != null) e.lastError!,
                  ].join(' · '),
                ),
                isThreeLine: e.lastError != null,
                trailing: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    TextButton(
                      onPressed: () => ref.read(outboxServiceProvider).retry(e.id),
                      child: Text(l10n.retryLabel),
                    ),
                    IconButton(
                      tooltip: l10n.discardLabel,
                      onPressed: () async {
                        final ok = await showDialog<bool>(
                          context: context,
                          builder: (context) => AlertDialog(
                            title: Text(l10n.discardLabel),
                            content: Text(e.operation),
                            actions: [
                              TextButton(onPressed: () => Navigator.pop(context, false), child: Text(l10n.notNow)),
                              FilledButton(onPressed: () => Navigator.pop(context, true), child: Text(l10n.discardLabel)),
                            ],
                          ),
                        );
                        if (ok == true) await ref.read(outboxServiceProvider).discard(e.id);
                      },
                      icon: const Icon(Icons.delete_outline),
                    ),
                  ],
                ),
              );
            },
          );
        },
      ),
    );
  }
}
