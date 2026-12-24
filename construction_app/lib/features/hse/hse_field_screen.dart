import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/providers.dart';
import '../../core/sync/outbox_service.dart';
import '../../core/sync/sync_service.dart';
import '../../core/widgets/retry_view.dart';
import '../../l10n/app_localizations.dart';

final hseFieldProjectsProvider = FutureProvider<List<Map<String, dynamic>>>((ref) async {
  final data = await ref.watch(apiClientProvider).query('query { projects(take: 100) { id name } }');
  return (data['projects'] as List).cast<Map<String, dynamic>>();
});

final hseFieldRecordsProvider = FutureProvider<Map<String, dynamic>>((ref) async {
  final data = await ref.watch(apiClientProvider).query('''
query {
  hseSafetyInspections(take: 20) { id number title status inspectedAt }
  hsePpeIssues(take: 20) { id item quantity recipientName status }
  hseEnvironmentReadings(take: 20) { id category metric value unit measuredAt }
}''');
  return data;
});

class HseFieldScreen extends ConsumerStatefulWidget {
  const HseFieldScreen({super.key});

  @override
  ConsumerState<HseFieldScreen> createState() => _HseFieldScreenState();
}

class _HseFieldScreenState extends ConsumerState<HseFieldScreen> {
  String _mode = 'inspection';
  String? _projectId;
  final _title = TextEditingController();
  final _checks = TextEditingController();
  final _item = TextEditingController();
  final _recipient = TextEditingController();
  final _metric = TextEditingController();
  final _value = TextEditingController();
  final _unit = TextEditingController();
  String _category = 'OTHER';
  int _quantity = 1;
  bool _passed = true;
  bool _busy = false;

  @override
  void dispose() {
    _title.dispose();
    _checks.dispose();
    _item.dispose();
    _recipient.dispose();
    _metric.dispose();
    _value.dispose();
    _unit.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final projectId = _projectId;
    if (projectId == null) return;
    final l10n = AppLocalizations.of(context)!;
    final variables = <String, dynamic>{'projectId': projectId};
    var operation = '';
    if (_mode == 'inspection') {
      final checks = _checks.text
          .split('\n')
          .map((item) => item.trim())
          .where((item) => item.isNotEmpty)
          .toList();
      if (_title.text.trim().length < 3 || checks.isEmpty) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l10n.fieldRequired)));
        return;
      }
      operation = 'RECORD_HSE_INSPECTION';
      variables.addAll({
        'title': _title.text.trim(),
        'notes': null,
        'answers': [for (final check in checks) {'question': check, 'passed': _passed, 'note': null}],
      });
    } else if (_mode == 'ppe') {
      if (_item.text.trim().isEmpty || _recipient.text.trim().isEmpty) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l10n.fieldRequired)));
        return;
      }
      operation = 'ISSUE_PPE';
      variables.addAll({'item': _item.text.trim(), 'quantity': _quantity, 'recipientName': _recipient.text.trim(), 'notes': null});
    } else {
      if (_metric.text.trim().isEmpty || _value.text.trim().isEmpty) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l10n.fieldRequired)));
        return;
      }
      operation = 'RECORD_ENVIRONMENT';
      variables.addAll({'category': _category, 'metric': _metric.text.trim(), 'value': _value.text.trim(), 'unit': _unit.text.trim().isEmpty ? null : _unit.text.trim(), 'location': null, 'notes': null});
    }

    setState(() => _busy = true);
    await ref.read(outboxServiceProvider).enqueue(operation: operation, variables: variables);
    try {
      await ref.read(syncServiceProvider).processOutbox();
    } catch (_) {
      // A network failure leaves the record queued for sync.
    }
    if (!mounted) return;
    setState(() => _busy = false);
    ref.invalidate(hseFieldRecordsProvider);
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l10n.savedOffline)));
    _title.clear();
    _checks.clear();
    _item.clear();
    _recipient.clear();
    _metric.clear();
    _value.clear();
    _unit.clear();
  }

  @override
  Widget build(BuildContext context) {
    final projects = ref.watch(hseFieldProjectsProvider);
    final records = ref.watch(hseFieldRecordsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('HSE field records')),
      body: projects.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => RetryView(message: '$error', onRetry: () => ref.invalidate(hseFieldProjectsProvider)),
        data: (items) {
          if (items.isEmpty) return const Center(child: Text('No projects available.'));
          _projectId ??= items.first['id'] as String;
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              DropdownButtonFormField<String>(
                initialValue: _projectId,
                decoration: const InputDecoration(labelText: 'Project'),
                items: [for (final project in items) DropdownMenuItem(value: project['id'] as String, child: Text(project['name'] as String))],
                onChanged: (value) => setState(() => _projectId = value),
              ),
              const SizedBox(height: 12),
              SegmentedButton<String>(
                segments: const [
                  ButtonSegment(value: 'inspection', label: Text('Inspection')),
                  ButtonSegment(value: 'ppe', label: Text('PPE')),
                  ButtonSegment(value: 'environment', label: Text('Environment')),
                ],
                selected: {_mode},
                onSelectionChanged: (value) => setState(() => _mode = value.first),
              ),
              const SizedBox(height: 12),
              if (_mode == 'inspection') ...[
                TextField(controller: _title, decoration: const InputDecoration(labelText: 'Inspection title')),
                TextField(controller: _checks, minLines: 3, maxLines: 8, decoration: const InputDecoration(labelText: 'Checklist items, one per line')),
                SwitchListTile(title: const Text('All checks passed'), value: _passed, onChanged: (value) => setState(() => _passed = value)),
              ] else if (_mode == 'ppe') ...[
                TextField(controller: _item, decoration: const InputDecoration(labelText: 'PPE item')),
                TextField(controller: _recipient, decoration: const InputDecoration(labelText: 'Issued to')),
                DropdownButtonFormField<int>(initialValue: _quantity, decoration: const InputDecoration(labelText: 'Quantity'), items: [for (var n = 1; n <= 20; n++) DropdownMenuItem(value: n, child: Text('$n'))], onChanged: (v) => setState(() => _quantity = v ?? 1)),
              ] else ...[
                DropdownButtonFormField<String>(initialValue: _category, decoration: const InputDecoration(labelText: 'Category'), items: [for (final c in ['AIR', 'WATER', 'NOISE', 'WASTE', 'OTHER']) DropdownMenuItem(value: c, child: Text(c))], onChanged: (v) => setState(() => _category = v ?? 'OTHER')),
                TextField(controller: _metric, decoration: const InputDecoration(labelText: 'Metric')),
                Row(children: [Expanded(child: TextField(controller: _value, decoration: const InputDecoration(labelText: 'Observed value'))), const SizedBox(width: 8), Expanded(child: TextField(controller: _unit, decoration: const InputDecoration(labelText: 'Unit')))]),
              ],
              const SizedBox(height: 12),
              FilledButton(onPressed: _busy ? null : _save, child: Text(_busy ? 'Saving...' : 'Save field record')),
              const SizedBox(height: 20),
              records.when(
                loading: () => const Center(child: CircularProgressIndicator()),
                error: (error, _) => RetryView(message: '$error', onRetry: () => ref.invalidate(hseFieldRecordsProvider)),
                data: (data) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('Recent safety inspections', style: Theme.of(context).textTheme.titleMedium),
                  for (final row in (data['hseSafetyInspections'] as List).cast<Map<String, dynamic>>()) ListTile(title: Text(row['title'] as String), subtitle: Text(row['number'] as String), trailing: Text(row['status'] as String)),
                  Text('Recent PPE issues', style: Theme.of(context).textTheme.titleMedium),
                  for (final row in (data['hsePpeIssues'] as List).cast<Map<String, dynamic>>()) ListTile(title: Text(row['item'] as String), subtitle: Text('${row['recipientName']} · qty ${row['quantity']}'), trailing: Text(row['status'] as String)),
                  Text('Recent environmental observations', style: Theme.of(context).textTheme.titleMedium),
                  for (final row in (data['hseEnvironmentReadings'] as List).cast<Map<String, dynamic>>()) ListTile(title: Text('${row['category']} · ${row['metric']}'), subtitle: Text('${row['value']} ${row['unit'] ?? ''}')),
                ]),
              ),
            ],
          );
        },
      ),
    );
  }
}
