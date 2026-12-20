import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/widgets/retry_view.dart';
import '../../l10n/app_localizations.dart';
import 'notification_repository.dart';

class NotificationSettingsScreen extends ConsumerWidget {
  const NotificationSettingsScreen({super.key});

  static String _label(String type) => type
      .toLowerCase()
      .split('_')
      .map((w) => w.isEmpty ? w : '${w[0].toUpperCase()}${w.substring(1)}')
      .join(' ');

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final settings = ref.watch(notificationSettingsProvider);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.notificationSettings)),
      body: settings.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => RetryView(
          message: '$e',
          onRetry: () => ref.invalidate(notificationSettingsProvider),
        ),
        data: (rows) => ListView(
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: Text(l10n.notificationSettingsHint),
            ),
            for (final row in rows)
              SwitchListTile(
                title: Text(_label(row['type'] as String)),
                value: row['push'] as bool,
                onChanged: (v) async {
                  await ref
                      .read(notificationRepositoryProvider)
                      .setSetting(row['type'] as String, v);
                  ref.invalidate(notificationSettingsProvider);
                },
              ),
          ],
        ),
      ),
    );
  }
}
