import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/sync/outbox_service.dart';
import '../../core/sync/sync_service.dart';
import '../../l10n/app_localizations.dart';

class InspectionPerformScreen extends ConsumerStatefulWidget {
  const InspectionPerformScreen({super.key, required this.inspection});
  final Map<String, dynamic> inspection;

  @override
  ConsumerState<InspectionPerformScreen> createState() => _InspectionPerformScreenState();
}

class _InspectionPerformScreenState extends ConsumerState<InspectionPerformScreen> {
  late final List<Map<String, dynamic>> _items;
  final Map<String, bool> _passed = {};
  final Map<String, TextEditingController> _notes = {};
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    final checklist = widget.inspection['checklist'] as Map<String, dynamic>;
    _items = (checklist['items'] as List).cast<Map<String, dynamic>>();
    for (final item in _items) {
      _passed[item['id'] as String] = true;
      _notes[item['id'] as String] = TextEditingController();
    }
  }

  @override
  void dispose() {
    for (final c in _notes.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save({required bool sendNow}) async {
    final l10n = AppLocalizations.of(context)!;
    setState(() => _busy = true);

    await ref.read(outboxServiceProvider).enqueue(
      operation: 'PERFORM_INSPECTION',
      variables: {
        'id': widget.inspection['id'],
        'notes': null,
        'answers': [
          for (final item in _items)
            {
              'itemId': item['id'],
              'passed': _passed[item['id']] ?? true,
              'note': _notes[item['id']]!.text.trim().isEmpty
                  ? null
                  : _notes[item['id']]!.text.trim(),
            },
        ],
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
      appBar: AppBar(title: Text(l10n.performInspection)),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          for (final item in _items)
            Card(
              margin: const EdgeInsets.only(bottom: 12),
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item['question'] as String,
                      style: Theme.of(context).textTheme.titleSmall,
                    ),
                    const SizedBox(height: 8),
                    SegmentedButton<bool>(
                      segments: [
                        ButtonSegment(value: true, label: Text(l10n.passLabel)),
                        ButtonSegment(value: false, label: Text(l10n.failLabel)),
                      ],
                      selected: {_passed[item['id']] ?? true},
                      onSelectionChanged: (v) =>
                          setState(() => _passed[item['id']] = v.first),
                    ),
                    const SizedBox(height: 8),
                    TextField(
                      controller: _notes[item['id']],
                      decoration: InputDecoration(labelText: l10n.notes),
                    ),
                  ],
                ),
              ),
            ),
          const SizedBox(height: 8),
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
