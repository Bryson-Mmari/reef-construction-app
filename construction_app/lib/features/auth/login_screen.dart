import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/api/api_client.dart';
import '../../core/widgets/auth_scaffold.dart';
import '../../core/widgets/busy_button.dart';
import '../../core/widgets/error_banner.dart';
import '../../l10n/app_localizations.dart';
import 'auth_controller.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _phone = TextEditingController();
  final _password = TextEditingController();
  final _code = TextEditingController();
  bool _busy = false;
  bool _needsCode = false;
  String? _error;

  @override
  void dispose() {
    _phone.dispose();
    _password.dispose();
    _code.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final l10n = AppLocalizations.of(context)!;
    if (_phone.text.trim().isEmpty || _password.text.isEmpty) {
      setState(() => _error = l10n.fieldRequired);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(authControllerProvider.notifier).login(
            _phone.text.trim(),
            _password.text,
            mfaCode: _needsCode ? _code.text : null,
          );
    } on ApiException catch (e) {
      setState(() {
        _error = e.message;
        _needsCode = e.code == 'MFA_REQUIRED';
      });
    } catch (_) {
      setState(() => _error = l10n.noConnectionText);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return AuthScaffold(
      title: l10n.signIn,
      child: Form(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            TextField(
              controller: _phone,
              keyboardType: TextInputType.phone,
              autofillHints: const [AutofillHints.username],
              decoration: InputDecoration(labelText: l10n.phoneNumber),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _password,
              obscureText: true,
              autofillHints: const [AutofillHints.password],
              decoration: InputDecoration(labelText: l10n.password),
            ),
            if (_needsCode) ...[
              const SizedBox(height: 12),
              TextField(
                controller: _code,
                keyboardType: TextInputType.number,
                maxLength: 6,
                decoration: InputDecoration(labelText: l10n.authenticatorCode),
              ),
            ],
            if (_error != null) ...[
              const SizedBox(height: 12),
              ErrorBanner(message: _error!),
            ],
            const SizedBox(height: 16),
            BusyButton(label: l10n.signIn, busy: _busy, onPressed: _submit),
            const SizedBox(height: 12),
            TextButton(
              onPressed: () => context.push('/join'),
              child: Text('${l10n.haveInviteCode} ${l10n.joinWithCode}'),
            ),
          ],
        ),
      ),
    );
  }
}
