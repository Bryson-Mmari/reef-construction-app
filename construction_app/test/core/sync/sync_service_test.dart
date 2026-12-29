import 'dart:convert';
import 'dart:io';

import 'package:construction_app/core/api/api_client.dart';
import 'package:construction_app/core/db/app_database.dart';
import 'package:construction_app/core/storage/token_store.dart';
import 'package:construction_app/core/sync/outbox_service.dart';
import 'package:construction_app/core/sync/sync_service.dart';
import 'package:construction_app/features/projects/project_repository.dart';
import 'package:flutter_test/flutter_test.dart';

class FakeTokenStore extends TokenStore {
  @override
  Future<String> deviceId() async => 'device-123';
}

class FakeApiClient extends ApiClient {
  FakeApiClient() : super(url: 'http://localhost/graphql', store: FakeTokenStore());

  ApiException? failWith;
  Map<String, dynamic> Function(Map<String, dynamic> variables)? onSyncPull;
  final List<String?> idempotencyKeys = [];
  final List<String?> uploadedIdempotencyKeys = [];
  final List<Map<String, dynamic>> syncPullVariables = [];

  @override
  Future<Map<String, dynamic>> query(
    String query, [
    Map<String, dynamic> variables = const {},
    String? idempotencyKey,
  ]) async {
    if (query.contains('syncPull')) {
      syncPullVariables.add(variables);
      return onSyncPull?.call(variables) ??
          {
            'syncPull': {'nextSequence': '0', 'hasMore': false, 'changes': []},
          };
    }
    idempotencyKeys.add(idempotencyKey);
    if (failWith != null) throw failWith!;
    return {};
  }

  @override
  Future<String> uploadFile(
    File file, {
    required String kind,
    required String projectId,
    String? idempotencyKey,
    bool retried = false,
  }) async {
    uploadedIdempotencyKeys.add(idempotencyKey);
    return 'c/p/photos/fake.jpg';
  }

  @override
  Future<void> submitReport(
    Map<String, dynamic> input, {
    String? idempotencyKey,
  }) async {
    if (failWith != null) throw failWith!;
    idempotencyKeys.add(idempotencyKey);
  }
}

void main() {
  late AppDatabase db;
  late OutboxService outbox;
  late FakeApiClient api;
  late SyncService sync;

  setUp(() {
    db = AppDatabase.memory();
    outbox = OutboxService(db);
    api = FakeApiClient();
    sync = SyncService(ProjectRepository(api), db, api, outbox);
  });

  tearDown(() async => db.close());

  test('network failures stay pending without burning attempts and stop the pass', () async {
    await db.setSyncValue('account', 'u1:c1');
    await outbox.enqueue(operation: 'RECORD_ATTENDANCE', variables: {'a': 1});
    await outbox.enqueue(operation: 'RECORD_ATTENDANCE', variables: {'a': 2});
    api.failWith = const ApiException('offline', isNetworkError: true);

    for (var i = 0; i < 6; i++) {
      expect(await sync.processOutbox(), 0);
    }

    final pending = await outbox.pending();
    expect(pending, hasLength(2));
    expect(pending.every((e) => e.status == 'PENDING' && e.attempts == 0), isTrue);
    expect(api.idempotencyKeys.length, 6);
  });

  test('business errors fail immediately and server errors use stable idempotency keys on retry', () async {
    await db.setSyncValue('account', 'u1:c1');
    final id = await outbox.enqueue(operation: 'RECORD_ATTENDANCE', variables: {'hours': '8'});

    api.failWith = const ApiException('Forbidden', code: 'FORBIDDEN');
    await sync.processOutbox();
    var row = await (db.select(db.outboxEntries)..where((t) => t.id.equals(id))).getSingle();
    expect(row.status, 'FAILED');
    expect(row.attempts, 1);
    expect(api.idempotencyKeys, [id]);

    api.failWith = const ApiException('Server error', code: 'INTERNAL_SERVER_ERROR');
    await outbox.retry(id);
    await sync.processOutbox();
    row = await (db.select(db.outboxEntries)..where((t) => t.id.equals(id))).getSingle();
    expect(row.status, 'PENDING');
    expect(row.attempts, 1);
    expect(api.idempotencyKeys.last, id);
  });

  test('report retries reuse entry id for every photo upload and submitReport', () async {
    await db.setSyncValue('account', 'u1:c1');
    final id = await outbox.enqueue(
      operation: 'SUBMIT_REPORT',
      variables: {
        'projectId': 'p1',
        'taskId': 't1',
        'clientReportId': 'cr-1',
        'capturedAt': '2026-12-28T10:00:00.000Z',
        'photos': ['a.jpg', 'b.jpg'],
      },
    );

    expect(await sync.processOutbox(), 1);
    expect(await outbox.pending(), isEmpty);
    expect(api.uploadedIdempotencyKeys, ['$id:photo:0', '$id:photo:1']);
    expect(api.idempotencyKeys.last, id);
  });

  test('pullDelta is a no-op when no account is bound', () async {
    expect(await sync.pullDelta(), 0);
    expect(api.syncPullVariables, isEmpty);
  });

  test('pullDelta applies task tombstones and upserts with appVersion and cursor', () async {
    await db.setSyncValue('account', 'u1:c1');
    await db.into(db.cachedTasks).insert(
      CachedTasksCompanion.insert(id: 't1', title: 'Old task', updatedAt: DateTime.now()),
    );
    api.onSyncPull = (vars) {
      if (vars['after'] == '0') {
        return {
          'syncPull': {
            'nextSequence': '6',
            'hasMore': false,
            'changes': [
              {
                'sequence': '5',
                'entityType': 'Task',
                'entityId': 't2',
                'operation': 'UPSERT',
                'payload': jsonEncode({
                  'id': 't2',
                  'projectId': 'p1',
                  'stageId': 's1',
                  'assigneeId': 'u1',
                  'title': 'From delta',
                  'progressPercent': 25,
                }),
              },
              {
                'sequence': '6',
                'entityType': 'Task',
                'entityId': 't1',
                'operation': 'DELETE',
                'payload': null,
              },
            ],
          },
        };
      }
      return {
        'syncPull': {'nextSequence': vars['after'], 'hasMore': false, 'changes': []},
      };
    };

    expect(await sync.pullDelta(), 2);
    expect(await db.syncValue('last_sequence'), '6');
    final tasks = await db.select(db.cachedTasks).get();
    expect(tasks.map((t) => t.id), ['t2']);
    expect(tasks.single.stageId, 's1');
    expect(tasks.single.assigneeId, 'u1');
    expect(api.syncPullVariables.first['appVersion'], isNotNull);
    expect((await db.watchMyTasks().first).map((t) => t.id), ['t2']);

    await sync.pullDelta();
    expect(api.syncPullVariables.last['after'], '6');
  });
}
