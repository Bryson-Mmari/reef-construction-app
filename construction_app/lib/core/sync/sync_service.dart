import 'dart:convert';
import 'dart:io';

import 'package:drift/drift.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:package_info_plus/package_info_plus.dart';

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
    await pullDelta();
  }

  String? _cachedAppVersion;
  bool _appVersionLoaded = false;

  Future<String?> _appVersion() async {
    if (_appVersionLoaded) return _cachedAppVersion;
    try {
      final info = await PackageInfo.fromPlatform();
      _cachedAppVersion = '${info.version}+${info.buildNumber}';
    } catch (_) {
      _cachedAppVersion = '1.0.0';
    }
    _appVersionLoaded = true;
    return _cachedAppVersion;
  }

  // Pull pages into one Drift transaction per page. The cursor is committed
  // only after all changes in that page have been applied locally.
  Future<int> pullDelta({int pageSize = 100}) async {
    final accountId = await db.syncValue('account');
    if (accountId == null) return 0;
    final appVersion = await _appVersion();
    var after = await db.syncValue('last_sequence') ?? '0';
    final deviceId = await api.store.deviceId();
    var applied = 0;
    while (true) {
      final data = await api.query(
        '''
query(\$after: String, \$deviceId: String!, \$deviceName: String, \$appVersion: String, \$take: Int) {
  syncPull(after: \$after, deviceId: \$deviceId, deviceName: \$deviceName, appVersion: \$appVersion, take: \$take) {
    nextSequence hasMore changes { sequence entityType entityId operation payload }
  }
}''',
        {
          'after': after,
          'deviceId': deviceId,
          'deviceName': Platform.operatingSystem,
          'appVersion': appVersion,
          'take': pageSize,
        },
      );
      final delta = data['syncPull'] as Map<String, dynamic>;
      final changes = (delta['changes'] as List).cast<Map<String, dynamic>>();
      final next = delta['nextSequence'] as String;

      await db.transaction(() async {
        for (final change in changes) {
          final payloadText = change['payload'] as String?;
          final payload = payloadText == null
              ? null
              : Map<String, dynamic>.from(jsonDecode(payloadText) as Map);
          await _applyChange(
            change['entityType'] as String,
            change['entityId'] as String,
            change['operation'] as String,
            payload,
          );
        }
        await db.setSyncValue('last_sequence', next);
      });
      after = next;
      applied += changes.length;
      if (changes.isNotEmpty) {
        await api.query(
          '''
mutation(\$deviceId: String!, \$sequence: String!) {
  acknowledgeSync(deviceId: \$deviceId, sequence: \$sequence)
}''',
          {'deviceId': deviceId, 'sequence': next},
        );
      }
      if (delta['hasMore'] != true || next == after || accountId != await db.syncValue('account')) {
        return applied;
      }
    }
  }

  Future<void> _applyChange(
    String entityType,
    String entityId,
    String operation,
    Map<String, dynamic>? payload,
  ) async {
    if (operation == 'DELETE' || payload == null) {
      if (entityType == 'Project') {
        await (db.delete(
          db.cachedProjects,
        )..where((row) => row.id.equals(entityId))).go();
        await (db.delete(
          db.cachedStages,
        )..where((row) => row.projectId.equals(entityId))).go();
        await (db.delete(
          db.cachedTasks,
        )..where((row) => row.projectId.equals(entityId))).go();
      } else if (entityType == 'Stage') {
        await (db.delete(
          db.cachedStages,
        )..where((row) => row.id.equals(entityId))).go();
        await (db.delete(
          db.cachedTasks,
        )..where((row) => row.stageId.equals(entityId))).go();
      } else if (entityType == 'Task') {
        await (db.delete(
          db.cachedTasks,
        )..where((row) => row.id.equals(entityId))).go();
      }
      return;
    }

    final now = DateTime.now();
    if (entityType == 'Project') {
      await db
          .into(db.cachedProjects)
          .insertOnConflictUpdate(
            CachedProjectsCompanion.insert(
              id: payload['id'] as String,
              name: payload['name'] as String,
              type: Value(payload['type'] as String?),
              phase: Value(payload['phase'] as String?),
              progressPercent: Value(
                (payload['progressPercent'] as num?)?.round() ?? 0,
              ),
              clientName: Value(payload['clientName'] as String?),
              updatedAt: now,
            ),
          );
    } else if (entityType == 'Stage') {
      await db
          .into(db.cachedStages)
          .insertOnConflictUpdate(
            CachedStagesCompanion.insert(
              id: payload['id'] as String,
              projectId: payload['projectId'] as String,
              name: payload['name'] as String,
              status: Value(payload['status'] as String?),
              updatedAt: now,
            ),
          );
    } else if (entityType == 'Task') {
      await db
          .into(db.cachedTasks)
          .insertOnConflictUpdate(
            CachedTasksCompanion.insert(
              id: payload['id'] as String,
              stageId: Value(payload['stageId'] as String?),
              projectId: Value(payload['projectId'] as String?),
              assigneeId: Value(payload['assigneeId'] as String?),
              title: payload['title'] as String,
              status: Value(payload['status'] as String?),
              priority: Value(payload['priority']?.toString()),
              dueDate: Value(payload['dueDate'] as String?),
              progressPercent: Value(
                (payload['progressPercent'] as num?)?.toInt() ?? 0,
              ),
              updatedAt: now,
            ),
          );
    }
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
          await _sendReport(vars, idempotencyKey: entry.id);
        } else if (entry.operation == 'CREATE_DAILY_REPORT') {
          await _sendDailyReport(vars, idempotencyKey: entry.id);
        } else if (entry.operation == 'REPORT_INCIDENT') {
          await api.query(reportIncidentMutation, {'input': vars}, entry.id);
        } else if (entry.operation == 'RECORD_ATTENDANCE') {
          await api.query(recordAttendanceMutation, {'input': vars}, entry.id);
        } else if (entry.operation == 'PERFORM_INSPECTION') {
          await api.query(performInspectionMutation, {'input': vars}, entry.id);
        } else if (entry.operation == 'RECEIVE_STOCK') {
          await api.query(receiveStockMutation, {'input': vars}, entry.id);
        } else if (entry.operation == 'ISSUE_STOCK') {
          await api.query(issueStockMutation, {'input': vars}, entry.id);
        } else if (entry.operation == 'TRANSFER_STOCK') {
          await api.query(transferStockMutation, {'input': vars}, entry.id);
        } else if (entry.operation == 'ADJUST_STOCK') {
          await api.query(adjustStockMutation, {'input': vars}, entry.id);
        } else if (entry.operation == 'RECORD_HSE_INSPECTION') {
          await api.query(recordHseInspectionMutation, {
            'input': vars,
          }, entry.id);
        } else if (entry.operation == 'ISSUE_PPE') {
          await api.query(issuePpeMutation, {'input': vars}, entry.id);
        } else if (entry.operation == 'RETURN_PPE') {
          await api.query(returnPpeMutation, {'input': vars}, entry.id);
        } else if (entry.operation == 'RECORD_ENVIRONMENT') {
          await api.query(recordEnvironmentMutation, {'input': vars}, entry.id);
        }
        await outbox.done(entry.id);
        sent++;
      } on ApiException catch (e) {
        if (e.isNetworkError) {
          await outbox.attemptFailed(
            entry,
            e.message,
            retry: true,
            countAttempt: false,
          );
          break;
        }
        final retryableServer = e.code == 'INTERNAL_SERVER_ERROR' ||
            e.code == 'SERVICE_UNAVAILABLE' ||
            e.code == 'SERVER_ERROR' ||
            e.code == 'UNAUTHENTICATED';
        await outbox.attemptFailed(entry, e.message, retry: retryableServer);
      } catch (e) {
        await outbox.attemptFailed(entry, '$e', retry: false);
      }
    }
    return sent;
  }

  Future<void> _sendDailyReport(
    Map<String, dynamic> vars, {
    required String idempotencyKey,
  }) async {
    await api.query(createDailyReportMutation, {
      'input': {
        'projectId': vars['projectId'],
        'date': vars['date'],
        'weather': vars['weather'],
        'notes': vars['notes'],
        'lines': vars['lines'],
      },
    }, idempotencyKey);
  }

  Future<void> _sendReport(
    Map<String, dynamic> vars, {
    required String idempotencyKey,
  }) async {
    final photos = (vars['photos'] as List? ?? []).cast<String>();
    final projectId = vars['projectId'] as String?;
    if (projectId == null || projectId.isEmpty) {
      throw const ApiException(
        'This task has no project, so its photos cannot be uploaded',
      );
    }

    final media = <Map<String, dynamic>>[];
    for (var index = 0; index < photos.length; index++) {
      final path = photos[index];
      final key = await api.uploadFile(
        File(path),
        kind: 'photo',
        projectId: projectId,
        idempotencyKey: '$idempotencyKey:photo:$index',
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
    }, idempotencyKey: idempotencyKey);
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
