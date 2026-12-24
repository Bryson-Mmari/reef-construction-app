import 'dart:convert';
import 'dart:io';
import 'package:drift/drift.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../api/api_client.dart';
import '../db/app_database.dart';
import '../providers.dart';
import 'outbox_service.dart';
import '../../features/projects/project_repository.dart';

// Pulls the API data into the local database and sends queued writes.
// Reads always come from the database, so a failed refresh leaves the last
// good copy on screen.
class SyncService {
  SyncService(this.repo, this.db, this.api, this.outbox);

  final ProjectRepository repo;
  final AppDatabase db;
  final ApiClient api;
  final OutboxService outbox;

  Future<void> refreshProjects() async {
    final items = await repo.list();
    final now = DateTime.now();
    await db.replaceProjects(
      items.map((p) {
        final client = p['client'] as Map<String, dynamic>?;
        return CachedProjectsCompanion.insert(
          id: p['id'] as String,
          name: p['name'] as String,
          type: Value(p['type'] as String?),
          phase: Value(p['phase'] as String?),
          progressPercent: Value((p['progressPercent'] as num?)?.toInt() ?? 0),
          clientName: Value(client?['name'] as String?),
          updatedAt: now,
        );
      }).toList(),
    );
  }

  Future<void> refreshProject(String id) async {
    final project = await repo.one(id);
    if (project == null) return;
    final stages = await repo.stages(id);
    await db.replaceProject(project, stages);
  }

  Future<void> refreshMyTasks() async {
    await db.replaceMyTasks(await repo.myTasks());
  }

  // Replays the outbox in order. Entries stay until the server accepts them.
  Future<int> processOutbox() async {
    final entries = await outbox.pending();
    var sent = 0;
    for (final entry in entries) {
      try {
        final vars = jsonDecode(entry.variables) as Map<String, dynamic>;
        if (entry.operation == 'SUBMIT_REPORT') {
          await _sendReport(vars);
        } else if (entry.operation == 'CREATE_DAILY_REPORT') {
          await _sendDailyReport(vars);
        } else if (entry.operation == 'REPORT_INCIDENT') {
          await api.query(reportIncidentMutation, {'input': vars});
        } else if (entry.operation == 'RECORD_ATTENDANCE') {
          await api.query(recordAttendanceMutation, {'input': vars});
        } else if (entry.operation == 'PERFORM_INSPECTION') {
          await api.query(performInspectionMutation, {'input': vars});
        } else if (entry.operation == 'RECEIVE_STOCK') {
          await api.query(receiveStockMutation, {'input': vars});
        } else if (entry.operation == 'ISSUE_STOCK') {
          await api.query(issueStockMutation, {'input': vars});
        } else if (entry.operation == 'TRANSFER_STOCK') {
          await api.query(transferStockMutation, {'input': vars});
        } else if (entry.operation == 'ADJUST_STOCK') {
          await api.query(adjustStockMutation, {'input': vars});
        } else if (entry.operation == 'RECORD_HSE_INSPECTION') {
          await api.query(recordHseInspectionMutation, {'input': vars});
        } else if (entry.operation == 'ISSUE_PPE') {
          await api.query(issuePpeMutation, {'input': vars});
        } else if (entry.operation == 'RETURN_PPE') {
          await api.query(returnPpeMutation, {'input': vars});
        } else if (entry.operation == 'RECORD_ENVIRONMENT') {
          await api.query(recordEnvironmentMutation, {'input': vars});
        }
        await outbox.done(entry.id);
        sent++;
      } on ApiException catch (e) {
        // Network trouble is retried; a rejected request stops after 5 tries.
        final retry = e.code == null && e.message.startsWith('Could not reach');
        await outbox.attemptFailed(entry, e.message, retry: retry);
      } catch (e) {
        await outbox.attemptFailed(entry, '$e', retry: false);
      }
    }
    return sent;
  }

  Future<void> _sendDailyReport(Map<String, dynamic> vars) async {
    await api.query(createDailyReportMutation, {
      'input': {
        'projectId': vars['projectId'],
        'date': vars['date'],
        'weather': vars['weather'],
        'notes': vars['notes'],
        'lines': vars['lines'],
      },
    });
  }

  Future<void> _sendReport(Map<String, dynamic> vars) async {
    final photos = (vars['photos'] as List? ?? []).cast<String>();
    final projectId = vars['projectId'] as String?;
    if (projectId == null || projectId.isEmpty) {
      throw const ApiException(
        'This task has no project, so its photos cannot be uploaded',
      );
    }

    final media = <Map<String, dynamic>>[];
    for (final path in photos) {
      final key = await api.uploadFile(
        File(path),
        kind: 'photo',
        projectId: projectId,
      );
      media.add({
        'type': 'PHOTO',
        'fileKey': key,
        'capturedAt': vars['capturedAt'],
        'lat': vars['lat'],
        'lng': vars['lng'],
      });
    }

    await api.submitReport({
      'clientReportId': vars['clientReportId'],
      'taskId': vars['taskId'],
      'notes': vars['notes'],
      'capturedAt': vars['capturedAt'],
      'lat': vars['lat'],
      'lng': vars['lng'],
      'accuracyM': vars['accuracyM'],
      'mockLocation': false,
      'progressPercent': vars['progressPercent'],
      'media': media,
    });
  }
}

const recordHseInspectionMutation = '''
mutation(\$input: HseSafetyInspectionInput!) {
  recordHseSafetyInspection(input: \$input) { id }
}''';

const issuePpeMutation = '''
mutation(\$input: HsePpeIssueInput!) { issuePpe(input: \$input) { id } }
''';

const returnPpeMutation = '''
mutation(\$input: HsePpeReturnInput!) { returnPpe(input: \$input) { id } }
''';

const recordEnvironmentMutation = '''
mutation(\$input: HseEnvironmentReadingInput!) {
  recordEnvironmentalMonitoring(input: \$input) { id }
}''';

final syncServiceProvider = Provider<SyncService>(
  (ref) => SyncService(
    ref.watch(projectRepositoryProvider),
    ref.watch(databaseProvider),
    ref.watch(apiClientProvider),
    ref.watch(outboxServiceProvider),
  ),
);
