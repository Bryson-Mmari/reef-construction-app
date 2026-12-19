import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/sync/outbox_service.dart';
import '../../core/sync/sync_service.dart';
import '../../l10n/app_localizations.dart';

class IncidentFormScreen extends ConsumerStatefulWidget {
  const IncidentFormScreen({super.key, required this.projectId});
  final String projectId;

  @override
  ConsumerState<IncidentFormScreen> createState() => _IncidentFormScreenState();
}

class _IncidentFormScreenState extends ConsumerState<IncidentFormScreen> {
  final _description = TextEditingController();
  String _type = 'NEAR_MISS';
  String _severity = 'MINOR';
  DateTime _date = DateTime.now();
  bool _busy = false;

  static const _types = ['NEAR_MISS', 'INJURY', 'PROPERTY', 'ENVIRONMENT'];
  static const _severities = ['MINOR', 'MODERATE', 'SERIOUS', 'FATAL'];

  @override
  void dispose() {
    _description.dispose();
    super.dispose();
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _date,
      firstDate: DateTime(2020),
      lastDate: DateTime.now(),
    );
    if (picked != null) setState(() => _date = picked);
  }

  Future<void> _save({required bool sendNow}) async {
    final l10n = AppLocalizations.of(context)!;
    if (_description.text.trim().length < 5) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(l10n.fieldRequired)),
      );
      return;
    }
    setState(() => _busy = true);

    await ref.read(outboxServiceProvider).enqueue(
      operation: 'REPORT_INCIDENT',
      variables: {
        'projectId': widget.projectId,
        'type': _type,
        'severity': _severity,
        'occurredAt': _date.toIso8601String().substring(0, 10),
        'description': _description.text.trim(),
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
      SnackBar(content: Text(l10n.savedOffline)),
    );
    context.pop();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return Scaffold(
      appBar: AppBar(title: Text(l10n.reportIncident)),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          DropdownButtonFormField<String>(
            initialValue: _type,
            decoration: InputDecoration(labelText: l10n.incidentType),
            items: [
              for (final t in _types)
                DropdownMenuItem(value: t, child: Text(t.replaceAll('_', ' '))),
            ],
            onChanged: (v) => setState(() => _type = v ?? _type),
          ),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            initialValue: _severity,
            decoration: InputDecoration(labelText: l10n.severityLabel),
            items: [
              for (final t in _severities)
                DropdownMenuItem(value: t, child: Text(t)),
            ],
            onChanged: (v) => setState(() => _severity = v ?? _severity),
          ),
          const SizedBox(height: 12),
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: const Icon(Icons.event_outlined),
            title: Text('${l10n.occurredAt}: ${_date.year}-${_date.month.toString().padLeft(2, '0')}-${_date.day.toString().padLeft(2, '0')}'),
            onTap: _pickDate,
          ),
          TextField(
            controller: _description,
            minLines: 3,
            maxLines: 6,
            decoration: InputDecoration(labelText: l10n.incidentDescription),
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
      ),
    );
  }
}
