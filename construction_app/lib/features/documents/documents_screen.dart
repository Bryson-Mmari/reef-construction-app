import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/widgets/retry_view.dart';
import '../../l10n/app_localizations.dart';
import 'document_repository.dart';

class DocumentsScreen extends ConsumerWidget {
  const DocumentsScreen({super.key, required this.projectId});
  final String projectId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final docs = ref.watch(documentsProvider(projectId));

    return Scaffold(
      appBar: AppBar(title: Text(l10n.documents)),
      body: docs.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => RetryView(
          message: '$e',
          onRetry: () => ref.invalidate(documentsProvider(projectId)),
        ),
        data: (items) {
          if (items.isEmpty) return Center(child: Text(l10n.comingSoon));
          return RefreshIndicator(
            onRefresh: () async => ref.invalidate(documentsProvider(projectId)),
            child: ListView.separated(
              padding: const EdgeInsets.all(12),
              itemCount: items.length,
              separatorBuilder: (_, _) => const Divider(height: 1),
              itemBuilder: (context, i) {
                final d = items[i];
                return ListTile(
                  leading: const Icon(Icons.description_outlined),
                  title: Text(d['title'] as String),
                  subtitle: Text(
                    [
                      d['category'],
                      'v${d['version']}',
                      if (d['signedAt'] != null) 'signed',
                    ].whereType<String>().join(' · '),
                  ),
                  trailing: Chip(label: Text(d['status'] as String)),
                  onTap: () => context.push(
                    '/document',
                    extra: {'projectId': projectId, 'document': d},
                  ),
                );
              },
            ),
          );
        },
      ),
    );
  }
}
