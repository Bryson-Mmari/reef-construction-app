import 'dart:io';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:uuid/uuid.dart';
import '../../core/sync/outbox_service.dart';
import '../../core/sync/sync_service.dart';
import '../../l10n/app_localizations.dart';

class ReportFormScreen extends ConsumerStatefulWidget {
  const ReportFormScreen({
    super.key,
    required this.taskId,
    required this.projectId,
    required this.taskTitle,
  });

  final String taskId;
  final String projectId;
  final String taskTitle;

  @override
  ConsumerState<ReportFormScreen> createState() => _ReportFormScreenState();
}

class _ReportFormScreenState extends ConsumerState<ReportFormScreen> {
  final _notes = TextEditingController();
  double _progress = 0;
  File? _photo;
  bool _busy = false;

  @override
  void dispose() {
    _notes.dispose();
    super.dispose();
  }

  Future<void> _takePhoto() async {
    try {
      final picked = await ImagePicker().pickImage(
        source: ImageSource.camera,
        imageQuality: 70,
        maxWidth: 1600,
      );
      if (picked != null) setState(() => _photo = File(picked.path));
    } catch (_) {
      // No camera or permission denied: the report can still be sent.
    }
  }

  Future<Position?> _position() async {
    try {
      if (!await Geolocator.isLocationServiceEnabled()) return null;
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        return null;
      }
      return await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 15),
        ),
      );
    } catch (_) {
      return null;
    }
  }

  Future<void> _save({required bool sendNow}) async {
    final l10n = AppLocalizations.of(context)!;
    if (widget.projectId.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(l10n.tryAgain)),
      );
      return;
    }
    setState(() => _busy = true);
    final pos = await _position();
    final capturedAt = DateTime.now().toUtc().toIso8601String();

    await ref.read(outboxServiceProvider).enqueue(
      operation: 'SUBMIT_REPORT',
      variables: {
        'clientReportId': const Uuid().v4(),
        'taskId': widget.taskId,
        'projectId': widget.projectId,
        'notes': _notes.text.trim().isEmpty ? null : _notes.text.trim(),
        'progressPercent': _progress.round(),
        'capturedAt': capturedAt,
        'lat': pos?.latitude,
        'lng': pos?.longitude,
        'accuracyM': pos?.accuracy,
        'photos': _photo == null ? <String>[] : [_photo!.path],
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
      appBar: AppBar(title: Text(l10n.progressReport)),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(widget.taskTitle, style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 16),
          TextField(
            controller: _notes,
            minLines: 3,
            maxLines: 6,
            decoration: InputDecoration(labelText: l10n.notes),
          ),
          const SizedBox(height: 16),
          Text('${l10n.progressLabel}: ${_progress.round()}%'),
          Slider(
            value: _progress,
            max: 100,
            divisions: 20,
            onChanged: (v) => setState(() => _progress = v),
          ),
          const SizedBox(height: 8),
          if (_photo != null) ...[
            ClipRRect(
              borderRadius: BorderRadius.circular(12),
              child: Image.file(_photo!, height: 180, fit: BoxFit.cover),
            ),
            const SizedBox(height: 8),
          ],
          OutlinedButton.icon(
            onPressed: _busy ? null : _takePhoto,
            icon: const Icon(Icons.photo_camera_outlined),
            label: Text(l10n.takePhoto),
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
