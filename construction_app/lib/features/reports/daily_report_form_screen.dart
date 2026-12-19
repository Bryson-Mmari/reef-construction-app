import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/sync/outbox_service.dart';
import '../../core/sync/sync_service.dart';
import '../../l10n/app_localizations.dart';

class _Line {
  final description = TextEditingController();
  final quantity = TextEditingController();
  final uom = TextEditingController();
  final people = TextEditingController();
  final plant = TextEditingController();

  void dispose() {
    description.dispose();
    quantity.dispose();
    uom.dispose();
    people.dispose();
    plant.dispose();
  }
}

class DailyReportFormScreen extends ConsumerStatefulWidget {
  const DailyReportFormScreen({super.key, required this.projectId});
  final String projectId;

  @override
  ConsumerState<DailyReportFormScreen> createState() => _DailyReportFormScreenState();
}

class _DailyReportFormScreenState extends ConsumerState<DailyReportFormScreen> {
  final _weather = TextEditingController();
  final _notes = TextEditingController();
  final _lines = [_Line()];
  DateTime _date = DateTime.now();
  bool _busy = false;

  @override
  void dispose() {
    _weather.dispose();
    _notes.dispose();
    for (final l in _lines) {
      l.dispose();
    }
    super.dispose();
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _date,
      firstDate: DateTime(2020),
      lastDate: DateTime.now().add(const Duration(days: 1)),
    );
    if (picked != null) setState(() => _date = picked);
  }

  Future<void> _save({required bool sendNow}) async {
    final l10n = AppLocalizations.of(context)!;
    final lines = _lines.where((l) => l.description.text.trim().isNotEmpty);
    if (lines.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(l10n.fieldRequired)),
      );
      return;
    }
    setState(() => _busy = true);

    await ref.read(outboxServiceProvider).enqueue(
      operation: 'CREATE_DAILY_REPORT',
      variables: {
        'projectId': widget.projectId,
        'date': _date.toIso8601String().substring(0, 10),
        'weather': _weather.text.trim().isEmpty ? null : _weather.text.trim(),
        'notes': _notes.text.trim().isEmpty ? null : _notes.text.trim(),
        'lines': lines
            .map((l) => {
                  'description': l.description.text.trim(),
                  'quantity': l.quantity.text.trim().isEmpty ? null : l.quantity.text.trim(),
                  'uom': l.uom.text.trim().isEmpty ? null : l.uom.text.trim(),
                  'labourCount': int.tryParse(l.people.text.trim()) ?? 0,
                  'equipmentHours': l.plant.text.trim().isEmpty ? null : l.plant.text.trim(),
                })
            .toList(),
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
      appBar: AppBar(title: Text(l10n.dailyReport)),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: const Icon(Icons.event_outlined),
            title: Text('${_date.year}-${_date.month.toString().padLeft(2, '0')}-${_date.day.toString().padLeft(2, '0')}'),
            onTap: _pickDate,
          ),
          TextField(
            controller: _weather,
            decoration: InputDecoration(labelText: l10n.weatherLabel),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _notes,
            minLines: 2,
            maxLines: 4,
            decoration: InputDecoration(labelText: l10n.notes),
          ),
          const SizedBox(height: 16),
          Text(l10n.workDescription, style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          for (var i = 0; i < _lines.length; i++) _lineCard(context, i),
          OutlinedButton.icon(
            onPressed: () => setState(() => _lines.add(_Line())),
            icon: const Icon(Icons.add),
            label: Text(l10n.addLine),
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

  Widget _lineCard(BuildContext context, int i) {
    final l10n = AppLocalizations.of(context)!;
    final l = _lines[i];
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          children: [
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: l.description,
                    decoration: InputDecoration(labelText: l10n.workDescription),
                  ),
                ),
                IconButton(
                  onPressed: _lines.length > 1
                      ? () => setState(() {
                            _lines.removeAt(i).dispose();
                          })
                      : null,
                  icon: const Icon(Icons.delete_outline),
                ),
              ],
            ),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: l.quantity,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Quantity'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: TextField(
                    controller: l.uom,
                    decoration: const InputDecoration(labelText: 'Unit'),
                  ),
                ),
              ],
            ),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: l.people,
                    keyboardType: TextInputType.number,
                    decoration: InputDecoration(labelText: l10n.peopleLabel),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: TextField(
                    controller: l.plant,
                    keyboardType: TextInputType.number,
                    decoration: InputDecoration(labelText: l10n.plantHoursLabel),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
