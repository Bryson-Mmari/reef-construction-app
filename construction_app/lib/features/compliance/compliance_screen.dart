import 'dart:io';
import 'package:open_filex/open_filex.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/providers.dart';
import '../../core/widgets/retry_view.dart';
import 'compliance_repository.dart';

class ComplianceScreen extends ConsumerWidget {
  const ComplianceScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final report = ref.watch(complianceReportProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Compliance register')),
      body: report.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => RetryView(
          message: '$error',
          onRetry: () => ref.invalidate(complianceReportProvider),
        ),
        data: (data) {
          final rules = (data['rules'] as List).cast<Map<String, dynamic>>();
          return RefreshIndicator(
            onRefresh: () async => ref.invalidate(complianceReportProvider),
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Wrap(
                      spacing: 20,
                      runSpacing: 8,
                      children: [
                        _Count(label: 'Rules', value: data['totalRules'] as int),
                        _Count(label: 'Verified', value: data['verifiedRules'] as int),
                        _Count(label: 'Review required', value: data['reviewRequired'] as int),
                        _Count(label: 'Missing evidence', value: data['missingEvidence'] as int),
                        _Count(label: 'Expired evidence', value: data['expiredEvidence'] as int),
                      ],
                    ),
                  ),
                ),
                if (rules.isEmpty)
                  const Padding(
                    padding: EdgeInsets.all(32),
                    child: Center(child: Text('No compliance rules have been recorded.')),
                  ),
                for (final rule in rules) _RuleCard(rule: rule),
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 12),
                  child: Text(
                    'Unreviewed requirements remain marked for legal review. This register does not make a legal compliance claim.',
                    style: TextStyle(color: Colors.black54),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _Count extends StatelessWidget {
  const _Count({required this.label, required this.value});
  final String label;
  final int value;

  @override
  Widget build(BuildContext context) => SizedBox(
        width: 125,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('$value', style: Theme.of(context).textTheme.titleLarge),
            Text(label, style: Theme.of(context).textTheme.bodySmall),
          ],
        ),
      );
}

class _RuleCard extends ConsumerWidget {
  const _RuleCard({required this.rule});
  final Map<String, dynamic> rule;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final jurisdiction = rule['jurisdiction'] as Map<String, dynamic>;
    final versions = (rule['versions'] as List).cast<Map<String, dynamic>>();
    final current = versions.isEmpty ? null : versions.first;
    final evidence = current == null
        ? <Map<String, dynamic>>[]
        : (current['evidence'] as List).cast<Map<String, dynamic>>();
    final status = current?['reviewStatus'] as String? ?? 'LEGAL_REVIEW_REQUIRED';
    return Card(
      margin: const EdgeInsets.only(top: 12),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('${rule['code']} · ${jurisdiction['name']}', style: Theme.of(context).textTheme.labelMedium),
            const SizedBox(height: 4),
            Text(rule['title'] as String, style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 8),
            Chip(label: Text(status.replaceAll('_', ' '))),
            if (current != null) ...[
              Text('Evidence required: ${current['evidenceType']}'),
              if ((current['legalSource'] as String?)?.isNotEmpty ?? false)
                Text('Source: ${current['legalSource']}'),
              if (evidence.isEmpty)
                const ListTile(contentPadding: EdgeInsets.zero, title: Text('No evidence recorded')),
              for (final item in evidence)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(item['title'] as String),
                  subtitle: Text([
                    item['status'] as String,
                    if (item['expiresAt'] != null) 'expires ${item['expiresAt']}',
                    if (item['notes'] != null) item['notes'] as String,
                  ].join(' · ')),
                  trailing: item['fileKey'] == null
                      ? null
                      : IconButton(
                          tooltip: 'Open evidence file',
                          icon: const Icon(Icons.open_in_new),
                          onPressed: () async {
                            try {
                              final bytes = await ref.read(apiClientProvider).downloadFile(item['fileKey'] as String);
                              final directory = await getTemporaryDirectory();
                              final file = File(p.join(directory.path, p.basename(item['fileKey'] as String)));
                              await file.writeAsBytes(bytes);
                              await OpenFilex.open(file.path);
                            } catch (error) {
                              if (context.mounted) {
                                ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$error')));
                              }
                            }
                          },
                        ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}
