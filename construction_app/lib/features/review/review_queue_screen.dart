import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/widgets/retry_view.dart';
import '../../l10n/app_localizations.dart';
import 'review_repository.dart';

class ReviewQueueScreen extends ConsumerWidget {
  const ReviewQueueScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final queue = ref.watch(reviewQueueProvider);

    return Scaffold(
      appBar: AppBar(title: Text(l10n.reviewReports)),
      body: queue.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => RetryView(
          message: '$e',
          onRetry: () => ref.invalidate(reviewQueueProvider),
        ),
        data: (items) {
          if (items.isEmpty) return Center(child: Text(l10n.noTasks));
          return RefreshIndicator(
            onRefresh: () async => ref.invalidate(reviewQueueProvider),
            child: ListView.separated(
              padding: const EdgeInsets.all(12),
              itemCount: items.length,
              separatorBuilder: (_, _) => const Divider(height: 1),
              itemBuilder: (context, i) {
                final r = items[i];
                final flags = (r['flags'] as List?)?.cast<String>() ?? const [];
                final verified = r['locationVerified'] == true;
                return ListTile(
                  leading: Icon(
                    verified ? Icons.check_circle_outline : Icons.warning_amber_outlined,
                    color: verified ? Colors.green : Colors.orange,
                  ),
                  title: Text(r['taskTitle'] as String? ?? ''),
                  subtitle: Text(
                    [
                      r['projectName'],
                      r['authorName'],
                      if (flags.isNotEmpty) flags.join(', '),
                      '${r['photoCount'] ?? 0} photos',
                    ].whereType<String>().join(' · '),
                  ),
                  onTap: () => context.push('/review/${r['id']}'),
                );
              },
            ),
          );
        },
      ),
    );
  }
}
