import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/widgets/retry_view.dart';
import '../../l10n/app_localizations.dart';
import 'notification_repository.dart';

class AlertsScreen extends ConsumerWidget {
  const AlertsScreen({super.key});

  static String _when(String iso) {
    final d = DateTime.parse(iso).toLocal();
    String two(int n) => n.toString().padLeft(2, '0');
    return '${d.year}-${two(d.month)}-${two(d.day)} ${two(d.hour)}:${two(d.minute)}';
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final unreadOnly = ref.watch(unreadOnlyProvider);
    final notifications = ref.watch(notificationsProvider);

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 12, 12, 0),
          child: Row(
            children: [
              SegmentedButton<bool>(
                segments: [
                  ButtonSegment(value: false, label: Text(l10n.tabAlerts)),
                  ButtonSegment(value: true, label: Text('Unread')),
                ],
                selected: {unreadOnly},
                onSelectionChanged: (v) =>
                    ref.read(unreadOnlyProvider.notifier).state = v.first,
              ),
              const Spacer(),
              TextButton(
                onPressed: () async {
                  await ref.read(notificationRepositoryProvider).markAll();
                  ref.invalidate(notificationsProvider);
                },
                child: Text(l10n.markAllRead),
              ),
            ],
          ),
        ),
        Expanded(
          child: notifications.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (e, _) => RetryView(
              message: '$e',
              onRetry: () => ref.invalidate(notificationsProvider),
            ),
            data: (page) {
              final items = (page['items'] as List).cast<Map<String, dynamic>>();
              if (items.isEmpty) return Center(child: Text(l10n.noAlerts));
              return RefreshIndicator(
                onRefresh: () async => ref.invalidate(notificationsProvider),
                child: ListView.separated(
                  itemCount: items.length,
                  separatorBuilder: (_, _) => const Divider(height: 1),
                  itemBuilder: (context, i) {
                    final n = items[i];
                    final read = n['readAt'] != null;
                    return ListTile(
                      leading: Icon(
                        read ? Icons.notifications_none : Icons.notifications_active,
                        color: read ? Colors.black38 : const Color(0xFFFF8F00),
                      ),
                      title: Text(
                        n['title'] as String,
                        style: TextStyle(fontWeight: read ? FontWeight.normal : FontWeight.w600),
                      ),
                      subtitle: Text('${n['body']}\n${_when(n['createdAt'] as String)}'),
                      isThreeLine: true,
                      onTap: () async {
                        if (!read) {
                          await ref.read(notificationRepositoryProvider).markRead(n['id'] as String);
                          ref.invalidate(notificationsProvider);
                        }
                        if (n['targetType'] == 'ComplianceEvidence' && context.mounted) {
                          context.push('/compliance');
                        } else if ((n['targetType'] == 'Project' || n['targetType'] == 'HseIncident') && n['projectId'] != null) {
                          if (context.mounted) context.push('/project/${n['projectId']}');
                        }
                      },
                    );
                  },
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}
