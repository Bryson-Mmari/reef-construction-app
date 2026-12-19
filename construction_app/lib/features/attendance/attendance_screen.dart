import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/providers.dart';
import '../../core/sync/outbox_service.dart';
import '../../core/sync/sync_service.dart';
import '../../l10n/app_localizations.dart';

final myEmployeeProvider = FutureProvider<Map<String, dynamic>?>((ref) async {
  final api = ref.watch(apiClientProvider);
  final data = await api.query(
    'query { myEmployee { id employeeNo firstName lastName } }',
  );
  return data['myEmployee'] as Map<String, dynamic>?;
});

class AttendanceScreen extends ConsumerStatefulWidget {
  const AttendanceScreen({super.key});

  @override
  ConsumerState<AttendanceScreen> createState() => _AttendanceScreenState();
}

class _AttendanceScreenState extends ConsumerState<AttendanceScreen> {
  final _hours = TextEditingController(text: '8');
  final _overtime = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _hours.dispose();
    _overtime.dispose();
    super.dispose();
  }

  Future<void> _save({required bool sendNow}) async {
    final employee = ref.read(myEmployeeProvider).value;
    if (employee == null) return;
    setState(() => _busy = true);

    final today = DateTime.now().toIso8601String().substring(0, 10);
    await ref.read(outboxServiceProvider).enqueue(
      operation: 'RECORD_ATTENDANCE',
      variables: {
        'employeeId': employee['id'],
        'date': today,
        'hours': _hours.text.trim().isEmpty ? null : _hours.text.trim(),
        'overtimeHours': _overtime.text.trim().isEmpty ? null : _overtime.text.trim(),
      },
    );

    if (sendNow) {
      try {
        await ref.read(syncServiceProvider).processOutbox();
      } catch (_) {
        // stays in the outbox
      }
    }

    if (!mounted) return;
    setState(() => _busy = false);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(AppLocalizations.of(context)!.savedOffline)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final employee = ref.watch(myEmployeeProvider);

    return Scaffold(
      appBar: AppBar(title: Text(l10n.attendance)),
      body: employee.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text('$e')),
        data: (e) {
          if (e == null) return Center(child: Padding(padding: const EdgeInsets.all(24), child: Text(l10n.noEmployeeRecord)));
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text('${e['firstName']} ${e['lastName']} · ${e['employeeNo']}',
                  style: Theme.of(context).textTheme.titleMedium),
              const SizedBox(height: 16),
              TextField(
                controller: _hours,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: InputDecoration(labelText: l10n.hoursLabel),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _overtime,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: InputDecoration(labelText: l10n.overtimeLabel),
              ),
              const SizedBox(height: 20),
              FilledButton(
                onPressed: _busy ? null : () => _save(sendNow: true),
                child: Text(l10n.sendNow),
              ),
              const SizedBox(height: 8),
              TextButton(
                onPressed: _busy ? null : () => _save(sendNow: false),
                child: Text(l10n.saveForLater),
              ),
            ],
          );
        },
      ),
    );
  }
}
