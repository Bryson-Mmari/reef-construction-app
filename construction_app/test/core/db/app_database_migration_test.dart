import 'dart:io';

import 'package:construction_app/core/db/app_database.dart';
import 'package:construction_app/core/sync/outbox_service.dart';
import 'package:drift/drift.dart' hide isNull;
import 'package:drift/native.dart';
import 'package:flutter_test/flutter_test.dart';

class V1Database extends AppDatabase {
  V1Database(super.e);

  @override
  int get schemaVersion => 1;

  @override
  MigrationStrategy get migration => MigrationStrategy(
    onCreate: (m) async {
      await customStatement('''
        CREATE TABLE cached_tasks (
          id TEXT NOT NULL PRIMARY KEY,
          stage_id TEXT NULL,
          project_id TEXT NULL,
          title TEXT NOT NULL,
          status TEXT NULL,
          priority TEXT NULL,
          due_date TEXT NULL,
          progress_percent INTEGER NOT NULL DEFAULT 0,
          updated_at INTEGER NOT NULL
        )
      ''');
      await customStatement('''
        CREATE TABLE sync_state (key TEXT NOT NULL PRIMARY KEY, value TEXT NOT NULL)
      ''');
      await customStatement('''
        CREATE TABLE outbox_entries (
          id TEXT NOT NULL PRIMARY KEY,
          operation TEXT NOT NULL,
          variables TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'PENDING',
          attempts INTEGER NOT NULL DEFAULT 0,
          last_error TEXT NULL,
          created_at INTEGER NOT NULL
        )
      ''');
    },
  );
}

void main() {
  test('upgrades v1 database with signed-in account into schema v3', () async {
    final dir = await Directory.systemTemp.createTemp('reef-migrate-');
    addTearDown(() => dir.deleteSync(recursive: true));
    final file = File('${dir.path}/reef.sqlite');

    final v1 = V1Database(NativeDatabase(file));
    await v1.into(v1.syncState).insertOnConflictUpdate(
      const SyncStateCompanion(key: Value('account'), value: Value('user-legacy:comp-1')),
    );
    await v1.customStatement(
      "INSERT INTO outbox_entries (id, operation, variables, status, attempts, created_at) VALUES ('ob1', 'SUBMIT_REPORT', '{}', 'PENDING', 0, 1)",
    );
    await v1.customStatement(
      "INSERT INTO cached_tasks (id, stage_id, project_id, title, updated_at) VALUES ('t1', NULL, 'p1', 'My old task', 1)",
    );
    await v1.close();

    final db = AppDatabase(NativeDatabase(file));
    addTearDown(db.close);

    final outboxRows = await db.select(db.outboxEntries).get();
    expect(outboxRows.single.accountId, 'user-legacy:comp-1');
    final taskRows = await db.select(db.cachedTasks).get();
    expect(taskRows.single.assigneeId, 'user-legacy');
    expect((await OutboxService(db).pending()).map((e) => e.id), ['ob1']);
  });

  test('upgrades signed-out v1 database without leaking old queue to next account', () async {
    final dir = await Directory.systemTemp.createTemp('reef-migrate-loggedout-');
    addTearDown(() => dir.deleteSync(recursive: true));
    final file = File('${dir.path}/reef.sqlite');

    final v1 = V1Database(NativeDatabase(file));
    await v1.customStatement(
      "INSERT INTO outbox_entries (id, operation, variables, status, attempts, created_at) VALUES ('ob2', 'RECORD_ATTENDANCE', '{}', 'PENDING', 0, 1)",
    );
    await v1.close();

    final db = AppDatabase(NativeDatabase(file));
    addTearDown(db.close);
    final outbox = OutboxService(db);

    expect((await db.select(db.outboxEntries).get()).single.accountId, isNull);
    await db.setSyncValue('account', 'user-next:comp-2');
    expect(await outbox.pending(), isEmpty);

    await outbox.retry('ob2');
    expect((await outbox.pending()).single.id, 'ob2');
  });
}
