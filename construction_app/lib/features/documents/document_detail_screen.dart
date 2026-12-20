import 'dart:io';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import '../../core/providers.dart';
import '../../features/auth/auth_controller.dart';
import '../../l10n/app_localizations.dart';
import 'document_repository.dart';

class DocumentDetailScreen extends ConsumerStatefulWidget {
  const DocumentDetailScreen({
    super.key,
    required this.projectId,
    required this.document,
  });

  final String projectId;
  final Map<String, dynamic> document;

  @override
  ConsumerState<DocumentDetailScreen> createState() => _DocumentDetailScreenState();
}

class _DocumentDetailScreenState extends ConsumerState<DocumentDetailScreen> {
  List<Map<String, dynamic>>? _versions;
  String? _error;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final rows = await ref.read(documentRepositoryProvider).versions(
            widget.projectId,
            widget.document['category'] as String,
            widget.document['title'] as String,
          );
      if (mounted) setState(() => _versions = rows);
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  // Files are protected, so they are downloaded then handed to a viewer.
  Future<void> _open(String fileKey) async {
    try {
      final bytes = await ref.read(apiClientProvider).downloadFile(fileKey);
      final dir = await getTemporaryDirectory();
      final file = File(p.join(dir.path, p.basename(fileKey)));
      await file.writeAsBytes(bytes);
      await OpenFilex.open(file.path);
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  Future<String?> _askNote() async {
    final controller = TextEditingController();
    final note = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(AppLocalizations.of(context)!.recordSignature),
        content: TextField(
          controller: controller,
          minLines: 2,
          maxLines: 4,
          decoration: InputDecoration(labelText: AppLocalizations.of(context)!.reviewNote),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: Text(AppLocalizations.of(context)!.notNow)),
          FilledButton(onPressed: () => Navigator.pop(context, controller.text.trim()), child: Text(AppLocalizations.of(context)!.signLabel)),
        ],
      ),
    );
    controller.dispose();
    return note;
  }

  Future<void> _sign(Map<String, dynamic> version) async {
    final l10n = AppLocalizations.of(context)!;
    final role = ref.read(authControllerProvider).user?.role;
    String? note;
    if (role != 'CLIENT') {
      note = await _askNote();
      if (note == null) return;
    }

    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(documentRepositoryProvider).sign(version['id'] as String, note);
      await _load();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(l10n.savedOffline)),
        );
      }
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final d = widget.document;
    return Scaffold(
      appBar: AppBar(title: Text(d['title'] as String? ?? l10n.documents)),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(d['category'] as String? ?? '', style: const TextStyle(color: Colors.black54)),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: Text(_error!, style: const TextStyle(color: Color(0xFFD32F2F))),
            ),
          const SizedBox(height: 8),
          Text(l10n.versionsLabel, style: Theme.of(context).textTheme.titleMedium),
          if (_versions == null)
            const Padding(
              padding: EdgeInsets.all(24),
              child: Center(child: CircularProgressIndicator()),
            )
          else
            for (final v in _versions!)
              Card(
                child: ListTile(
                  title: Text('v${v['version']} · ${v['status']}'),
                  subtitle: Text(
                    [
                      if (v['isCurrent'] == true) 'current',
                      if (v['signedAt'] != null) 'signed ${v['signedAt']}',
                      if ((v['signatures'] as List).isNotEmpty)
                        'hash ${((v['signatures'] as List).first['hashSha256'] as String).substring(0, 12)}…',
                    ].join(' · '),
                  ),
                  trailing: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      TextButton(
                        onPressed: () => _open(v['fileUrl'] as String),
                        child: Text(l10n.openLabel),
                      ),
                      if (v['status'] == 'SENT')
                        FilledButton(
                          onPressed: _busy ? null : () => _sign(v),
                          child: Text(l10n.signLabel),
                        ),
                    ],
                  ),
                ),
              ),
        ],
      ),
    );
  }
}
