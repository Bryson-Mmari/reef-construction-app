import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/widgets/retry_view.dart';
import '../../l10n/app_localizations.dart';
import 'inspection_repository.dart';

class InspectionsScreen extends ConsumerWidget {
  const InspectionsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final list = ref.watch(requestedInspectionsProvider);

    return Scaffold(
      appBar: AppBar(title: Text(l10n.inspections)),
      body: list.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => RetryView(
          message: '$e',
          onRetry: () => ref.invalidate(requestedInspectionsProvider),
        ),
        data: (items) {
          if (items.isEmpty) {
            return Center(child: Text(l10n.noTasks));
          }
          return ListView.separated(
            padding: const EdgeInsets.all(12),
            itemCount: items.length,
            separatorBuilder: (_, _) => const Divider(height: 1),
            itemBuilder: (context, i) {
              final inspection = items[i];
              final checklist = inspection['checklist'] as Map<String, dynamic>;
              final project = inspection['project'] as Map<String, dynamic>?;
              return ListTile(
                leading: const Icon(Icons.fact_check_outlined),
                title: Text('${inspection['number']} · ${checklist['title']}'),
                subtitle: Text(project?['name'] as String? ?? ''),
                onTap: () => context.push('/inspection', extra: inspection),
              );
            },
          );
        },
      ),
    );
  }
}
