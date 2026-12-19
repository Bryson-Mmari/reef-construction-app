import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/widgets/auth_scaffold.dart';
import '../../l10n/app_localizations.dart';
import 'auth_controller.dart';

class UnlockScreen extends ConsumerStatefulWidget {
  const UnlockScreen({super.key});

  @override
  ConsumerState<UnlockScreen> createState() => _UnlockScreenState();
}

class _UnlockScreenState extends ConsumerState<UnlockScreen> {
  bool _busy = false;
  String? _error;

  Future<void> _unlock() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    final ok = await ref.read(authControllerProvider.notifier).unlock();
    if (!mounted) return;
    setState(() {
      _busy = false;
      if (!ok) _error = AppLocalizations.of(context)!.tryAgain;
    });
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final name = ref.watch(authControllerProvider).savedName;
    return AuthScaffold(
      title: l10n.unlockApp,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (name != null && name.isNotEmpty)
            Text(name, style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          Text(
            l10n.unlockWithBiometrics,
            style: const TextStyle(color: Colors.black54),
          ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Text(_error!, style: const TextStyle(color: Color(0xFFD32F2F))),
          ],
          const SizedBox(height: 16),
          FilledButton.icon(
            onPressed: _busy ? null : _unlock,
            icon: const Icon(Icons.fingerprint),
            label: Text(_busy ? '...' : l10n.unlockApp),
          ),
          const SizedBox(height: 8),
          TextButton(
            onPressed: () => ref.read(authControllerProvider.notifier).logout(),
            child: Text(l10n.usePasswordInstead),
          ),
        ],
      ),
    );
  }
}
