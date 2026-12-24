import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../l10n/app_localizations.dart';
import '../auth/auth_controller.dart';
import '../../core/locale.dart';

class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final auth = ref.watch(authControllerProvider);
    final user = auth.user;
    final l10n = AppLocalizations.of(context)!;
    // Inspections and stores are for the people who can record them.
    final canField =
        const ['OWNER', 'ENGINEER', 'SUPERVISOR'].contains(user?.role);
    final canReadCompliance = const ['OWNER', 'ENGINEER', 'SUPERVISOR', 'ACCOUNTANT'].contains(user?.role);

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (user != null)
          Card(
            child: ListTile(
              leading: CircleAvatar(
                backgroundColor: const Color(0xFFFFB400),
                child: Text(
                  user.firstName.isEmpty ? '?' : user.firstName[0].toUpperCase(),
                  style: const TextStyle(fontWeight: FontWeight.bold),
                ),
              ),
              title: Text(user.fullName),
              subtitle: Text('${l10n.role}: ${user.role}'),
            ),
          ),
        if (const ['OWNER', 'ENGINEER', 'SUPERVISOR']
            .contains(user?.role))
          ListTile(
            leading: const Icon(Icons.rate_review_outlined),
            title: Text(l10n.reviewReports),
            onTap: () => context.push('/review'),
          ),
        ListTile(
          leading: const Icon(Icons.access_time),
          title: Text(l10n.attendance),
          onTap: () => context.push('/attendance'),
        ),
        if (canField)
          ListTile(
            leading: const Icon(Icons.fact_check_outlined),
            title: Text(l10n.inspections),
            onTap: () => context.push('/inspections'),
          ),
        if (canField)
          ListTile(
            leading: const Icon(Icons.health_and_safety_outlined),
            title: const Text('HSE field records'),
            onTap: () => context.push('/hse-field'),
          ),
        if (canReadCompliance)
          ListTile(
            leading: const Icon(Icons.gavel_outlined),
            title: const Text('Compliance register'),
            onTap: () => context.push('/compliance'),
          ),
        if (canField)
          ListTile(
            leading: const Icon(Icons.warehouse_outlined),
            title: Text(l10n.stores),
            onTap: () => context.push('/stores'),
          ),
        ListTile(
          leading: const Icon(Icons.translate),
          title: Text(l10n.language),
          subtitle: Text(
            ref.watch(localeProvider) == null
                ? l10n.languageSystem
                : ref.watch(localeProvider)!.languageCode == 'sw'
                    ? 'Kiswahili'
                    : 'English',
          ),
          onTap: () => _pickLanguage(context, ref),
        ),
        ListTile(
          leading: const Icon(Icons.notifications_outlined),
          title: Text(l10n.notificationSettings),
          onTap: () => context.push('/notification-settings'),
        ),
        ListTile(
          leading: const Icon(Icons.sync_problem_outlined),
          title: Text(l10n.pendingUploads),
          onTap: () => context.push('/pending'),
        ),
        SwitchListTile(
          title: Text(
            auth.biometricEnabled ? l10n.disableBiometrics : l10n.enableBiometrics,
          ),
          subtitle: Text(l10n.enableBiometricText),
          value: auth.biometricEnabled,
          onChanged: (v) async {
            final ok = await ref.read(authControllerProvider.notifier).setBiometrics(v);
            if (!ok && context.mounted) {
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(content: Text(l10n.tryAgain)),
              );
            }
          },
        ),
        ListTile(
          leading: const Icon(Icons.logout),
          title: Text(l10n.signOut),
          onTap: () => ref.read(authControllerProvider.notifier).logout(),
        ),
      ],
    );
  }
}

Future<void> _pickLanguage(BuildContext context, WidgetRef ref) async {
  final l10n = AppLocalizations.of(context)!;
  final current = ref.read(localeProvider)?.languageCode;
  final choice = await showDialog<String>(
    context: context,
    builder: (context) => SimpleDialog(
      title: Text(l10n.language),
      children: [
        for (final option in [
          ('system', l10n.languageSystem),
          ('en', 'English'),
          ('sw', 'Kiswahili'),
        ])
          SimpleDialogOption(
            onPressed: () => Navigator.pop(context, option.$1),
            child: Row(
              children: [
                Expanded(child: Text(option.$2)),
                if ((current ?? 'system') == option.$1) const Icon(Icons.check),
              ],
            ),
          ),
      ],
    ),
  );
  if (choice == null) return;
  await ref.read(localeProvider.notifier).set(choice == 'system' ? null : choice);
}
