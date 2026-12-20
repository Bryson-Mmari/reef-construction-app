import 'dart:typed_data';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/providers.dart';
import '../../core/widgets/retry_view.dart';
import '../../l10n/app_localizations.dart';
import 'review_repository.dart';

class ReportReviewScreen extends ConsumerStatefulWidget {
  const ReportReviewScreen({super.key, required this.id});
  final String id;

  @override
  ConsumerState<ReportReviewScreen> createState() => _ReportReviewScreenState();
}

class _ReportReviewScreenState extends ConsumerState<ReportReviewScreen> {
  final _note = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _decide(bool approve) async {
    final l10n = AppLocalizations.of(context)!;
    if (!approve && _note.text.trim().isEmpty) {
      setState(() => _error = l10n.fieldRequired);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(apiClientProvider).query(
        'mutation(\$id: ID!, \$approve: Boolean!, \$note: String) { reviewReport(id: \$id, approve: \$approve, note: \$note) { id } }',
        {
          'id': widget.id,
          'approve': approve,
          'note': _note.text.trim().isEmpty ? null : _note.text.trim(),
        },
      );
      ref.invalidate(reviewQueueProvider);
      if (mounted) context.pop();
    } catch (e) {
      setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final report = ref.watch(reportProvider(widget.id));

    return Scaffold(
      appBar: AppBar(title: Text(l10n.reviewReports)),
      body: report.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => RetryView(
          message: '$e',
          onRetry: () => ref.invalidate(reportProvider(widget.id)),
        ),
        data: (r) {
          if (r == null) return Center(child: Text(l10n.noTasks));
          final author = r['author'] as Map<String, dynamic>?;
          final media = (r['media'] as List).cast<Map<String, dynamic>>();
          final photos = media.where((m) => m['type'] == 'PHOTO').toList();
          final flags = (r['flags'] as List?)?.cast<String>() ?? const [];

          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                '${author?['firstName'] ?? ''} ${author?['lastName'] ?? ''}',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              Text('${r['capturedAt']}', style: const TextStyle(color: Colors.black54)),
              const SizedBox(height: 8),
              Row(
                children: [
                  Icon(
                    r['locationVerified'] == true ? Icons.check_circle : Icons.warning_amber,
                    color: r['locationVerified'] == true ? Colors.green : Colors.orange,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      r['locationVerified'] == true
                          ? 'Location verified'
                          : 'Location not verified: ${flags.join(', ')}',
                    ),
                  ),
                ],
              ),
              if (r['progressPercent'] != null)
                Text('${l10n.progressLabel}: ${r['progressPercent']}%'),
              if ((r['notes'] as String?)?.isNotEmpty ?? false) ...[
                const SizedBox(height: 8),
                Text(r['notes'] as String),
              ],
              const SizedBox(height: 16),
              for (final p in photos) _ProtectedPhoto(fileKey: p['fileKey'] as String),
              const SizedBox(height: 16),
              TextField(
                controller: _note,
                minLines: 2,
                maxLines: 4,
                decoration: InputDecoration(
                  labelText: l10n.reviewNote,
                  helperText: 'A note is needed to reject or to approve an unverified report.',
                ),
              ),
              if (_error != null) ...[
                const SizedBox(height: 8),
                Text(_error!, style: const TextStyle(color: Color(0xFFD32F2F))),
              ],
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _busy ? null : () => _decide(true),
                child: Text(l10n.approveLabel),
              ),
              const SizedBox(height: 8),
              OutlinedButton(
                onPressed: _busy ? null : () => _decide(false),
                child: Text(l10n.rejectLabel),
              ),
            ],
          );
        },
      ),
    );
  }
}

// The photo endpoint needs the session token, so it is loaded in memory.
class _ProtectedPhoto extends ConsumerStatefulWidget {
  const _ProtectedPhoto({required this.fileKey});
  final String fileKey;

  @override
  ConsumerState<_ProtectedPhoto> createState() => _ProtectedPhotoState();
}

class _ProtectedPhotoState extends ConsumerState<_ProtectedPhoto> {
  late final Future<Uint8List> _bytes =
      ref.read(apiClientProvider).downloadFile(widget.fileKey);

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<Uint8List>(
      future: _bytes,
      builder: (context, snap) {
        if (snap.hasError) {
          return const Padding(
            padding: EdgeInsets.all(8),
            child: Icon(Icons.broken_image_outlined),
          );
        }
        if (!snap.hasData) {
          return const SizedBox(
            height: 120,
            child: Center(child: CircularProgressIndicator()),
          );
        }
        return Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(12),
            child: Image.memory(snap.data!, fit: BoxFit.cover),
          ),
        );
      },
    );
  }
}
