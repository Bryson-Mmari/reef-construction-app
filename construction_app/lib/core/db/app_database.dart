import 'dart:io';

import 'package:drift/drift.dart';
import 'package:drift/native.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

part 'app_database.g.dart';

// What the app can show without a connection.
class CachedProjects extends Table {
  TextColumn get id => text()();
  TextColumn get name => text()();
  TextColumn get type => text().nullable()();
  TextColumn get phase => text().nullable()();
  IntColumn get progressPercent => integer().withDefault(const Constant(0))();
  TextColumn get clientName => text().nullable()();
  TextColumn get description => text().nullable()();
  DateTimeColumn get updatedAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

class CachedStages extends Table {
  TextColumn get id => text()();
  TextColumn get projectId => text()();
  TextColumn get name => text()();
  TextColumn get status => text().nullable()();
  DateTimeColumn get updatedAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

class CachedTasks extends Table {
  TextColumn get id => text()();
  TextColumn get stageId => text().nullable()();
  TextColumn get projectId => text().nullable()();
  TextColumn get assigneeId => text().nullable()();
  TextColumn get title => text()();
  TextColumn get status => text().nullable()();
  TextColumn get priority => text().nullable()();
  TextColumn get dueDate => text().nullable()();
  IntColumn get progressPercent => integer().withDefault(const Constant(0))();
  DateTimeColumn get updatedAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

class SyncState extends Table {
  TextColumn get key => text()();
  TextColumn get value => text()();

  @override
  Set<Column> get primaryKey => {key};
}

// Queued writes, sent when the connection returns (next increment).
class OutboxEntries extends Table {
  TextColumn get id => text()();
  TextColumn get accountId => text().nullable()();
  TextColumn get operation => text()();
  TextColumn get variables => text()();
  TextColumn get status => text().withDefault(const Constant('PENDING'))();
  IntColumn get attempts => integer().withDefault(const Constant(0))();
  TextColumn get lastError => text().nullable()();
  TextColumn get errorCode => text().nullable()();
  IntColumn get backoffStep => integer().withDefault(const Constant(0))();
  DateTimeColumn get nextAttemptAt => dateTime().nullable()();
  TextColumn get projectId => text().nullable()();
  TextColumn get dependsOn => text().nullable()();
  DateTimeColumn get createdAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

class Conflicts extends Table {
  TextColumn get id => text()();
  TextColumn get accountId => text().nullable()();
  TextColumn get outboxId => text().nullable()();
  TextColumn get operation => text()();
  TextColumn get entityType => text().nullable()();
  TextColumn get entityId => text().nullable()();
  TextColumn get projectId => text().nullable()();
  TextColumn get kind => text().withDefault(const Constant('CONFLICT'))();
  TextColumn get code => text().nullable()();
  TextColumn get localJson => text()();
  TextColumn get serverJson => text().nullable()();
  TextColumn get reason => text()();
  TextColumn get resolution => text().nullable()();
  DateTimeColumn get resolvedAt => dateTime().nullable()();
  DateTimeColumn get createdAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

@DataClassName('QueuedAttachment')
class AttachmentQueue extends Table {
  @override
  String get tableName => 'attachment_queue';

  TextColumn get id => text()();
  TextColumn get accountId => text().nullable()();
  TextColumn get outboxId => text()();
  IntColumn get position => integer().withDefault(const Constant(0))();
  TextColumn get localPath => text()();
  TextColumn get fileName => text()();
  TextColumn get mime => text()();
  IntColumn get sizeBytes => integer()();
  TextColumn get kind => text().withDefault(const Constant('photo'))();
  TextColumn get projectId => text().nullable()();
  TextColumn get uploadId => text().nullable()();
  TextColumn get uploadedFileKey => text().nullable()();
  TextColumn get status => text().withDefault(const Constant('PENDING'))();
  RealColumn get progress => real().withDefault(const Constant(0.0))();
  TextColumn get lastError => text().nullable()();
  DateTimeColumn get createdAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

class CachedWarehouses extends Table {
  TextColumn get id => text()();
  TextColumn get name => text()();
  TextColumn get code => text().nullable()();
  TextColumn get projectId => text().nullable()();
  DateTimeColumn get updatedAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

class CachedItems extends Table {
  TextColumn get id => text()();
  TextColumn get sku => text()();
  TextColumn get name => text()();
  TextColumn get uom => text().nullable()();
  DateTimeColumn get updatedAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

class CachedStockBalances extends Table {
  TextColumn get id => text()();
  TextColumn get warehouseId => text()();
  TextColumn get itemId => text()();
  TextColumn get quantity => text()();
  DateTimeColumn get updatedAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

class CachedEmployees extends Table {
  TextColumn get id => text()();
  TextColumn get userId => text().nullable()();
  TextColumn get employeeNo => text().nullable()();
  TextColumn get firstName => text()();
  TextColumn get lastName => text()();
  TextColumn get status => text().nullable()();
  DateTimeColumn get updatedAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

class CachedInspections extends Table {
  TextColumn get id => text()();
  TextColumn get projectId => text()();
  TextColumn get number => text().nullable()();
  TextColumn get status => text().nullable()();
  TextColumn get checklistName => text().nullable()();
  TextColumn get scheduledAt => text().nullable()();
  TextColumn get itemsJson => text().withDefault(const Constant('[]'))();
  TextColumn get answersJson => text().nullable()();
  TextColumn get notes => text().nullable()();
  DateTimeColumn get updatedAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

@DriftDatabase(
  tables: [
    CachedProjects,
    CachedStages,
    CachedTasks,
    SyncState,
    OutboxEntries,
    Conflicts,
    AttachmentQueue,
    CachedWarehouses,
    CachedItems,
    CachedStockBalances,
    CachedEmployees,
    CachedInspections,
  ],
)
class AppDatabase extends _$AppDatabase {
  AppDatabase(super.e);

  AppDatabase.memory() : super(NativeDatabase.memory());

  @override
  int get schemaVersion => 4;

  @override
  MigrationStrategy get migration => MigrationStrategy(
    onUpgrade: (m, from, to) async {
      if (from < 2) {
        await m.addColumn(outboxEntries, outboxEntries.accountId);
        await customStatement('''
          UPDATE outbox_entries
          SET account_id = (SELECT value FROM sync_state WHERE key = 'account')
          WHERE account_id IS NULL
        ''');
      }
      if (from < 3) {
        await m.addColumn(cachedTasks, cachedTasks.assigneeId);
        await customStatement('''
          UPDATE cached_tasks
          SET assignee_id = substr(
            (SELECT value FROM sync_state WHERE key = 'account'),
            1,
            instr((SELECT value FROM sync_state WHERE key = 'account'), ':') - 1
          )
          WHERE stage_id IS NULL
            AND (SELECT value FROM sync_state WHERE key = 'account') LIKE '%:%'
        ''');
      }
      if (from < 4) {
        await m.addColumn(outboxEntries, outboxEntries.errorCode);
        await m.addColumn(outboxEntries, outboxEntries.backoffStep);
        await m.addColumn(outboxEntries, outboxEntries.nextAttemptAt);
        await m.addColumn(outboxEntries, outboxEntries.projectId);
        await m.addColumn(outboxEntries, outboxEntries.dependsOn);
        await m.createTable(conflicts);
        await m.createTable(attachmentQueue);
        await m.createTable(cachedWarehouses);
        await m.createTable(cachedItems);
        await m.createTable(cachedStockBalances);
        await m.createTable(cachedEmployees);
        await m.createTable(cachedInspections);
      }
    },
  );

  Stream<List<CachedProject>> watchProjects() => (select(
    cachedProjects,
  )..orderBy([(t) => OrderingTerm(expression: t.name)])).watch();

  Stream<CachedProject?> watchProject(String id) => (select(
    cachedProjects,
  )..where((t) => t.id.equals(id))).watchSingleOrNull();

  Stream<List<CachedStage>> watchStages(String projectId) =>
      (select(cachedStages)
            ..where((t) => t.projectId.equals(projectId))
            ..orderBy([(t) => OrderingTerm(expression: t.name)]))
          .watch();

  Stream<List<CachedTask>> watchTasks(String projectId) =>
      (select(cachedTasks)..where(
            (t) => t.projectId.equals(projectId) & t.stageId.isNotNull(),
          ))
          .watch();

  Stream<List<CachedTask>> watchMyTasks() =>
      watchSyncValue('account').asyncExpand((account) {
        final userId = account?.split(':').first;
        if (userId == null || userId.isEmpty) {
          return Stream.value(<CachedTask>[]);
        }
        return (select(
          cachedTasks,
        )..where((t) => t.assigneeId.equals(userId))).watch();
      });

  Future<void> setSyncValue(String key, String value) async {
    await into(
      syncState,
    ).insertOnConflictUpdate(SyncStateCompanion.insert(key: key, value: value));
  }

  Future<String?> syncValue(String key) async {
    final row = await (select(
      syncState,
    )..where((t) => t.key.equals(key))).getSingleOrNull();
    return row?.value;
  }

  Stream<String?> watchSyncValue(String key) =>
      (select(syncState)..where((t) => t.key.equals(key)))
          .watchSingleOrNull()
          .map((row) => row?.value);

  // Offline records and queued writes belong to a single user/company pair.
  // Clear them together when a different account signs in.
  Future<void> clearAccountData() async {
    await transaction(() async {
      await delete(cachedTasks).go();
      await delete(cachedStages).go();
      await delete(cachedProjects).go();
      await delete(cachedWarehouses).go();
      await delete(cachedItems).go();
      await delete(cachedStockBalances).go();
      await delete(cachedEmployees).go();
      await delete(cachedInspections).go();
      await delete(syncState).go();
    });
  }

  Stream<List<OutboxEntry>> watchOutbox() => watchSyncValue('account')
      .asyncExpand(
        (accountId) => accountId == null
            ? Stream.value(<OutboxEntry>[])
            : (select(outboxEntries)
                    ..where(
                      (t) =>
                          t.accountId.equals(accountId) | t.accountId.isNull(),
                    )
                    ..orderBy([(t) => OrderingTerm(expression: t.createdAt)]))
                  .watch(),
      );

  Stream<List<Conflict>> watchOpenConflicts() => watchSyncValue('account')
      .asyncExpand((accountId) {
        if (accountId == null) return Stream.value(<Conflict>[]);
        return (select(conflicts)
              ..where(
                (t) =>
                    t.accountId.equals(accountId) & t.resolvedAt.isNull(),
              )
              ..orderBy([(t) => OrderingTerm(expression: t.createdAt)]))
            .watch();
      });

  Stream<int> watchOpenConflictCount() =>
      watchOpenConflicts().map((rows) => rows.length);

  Future<List<Conflict>> openConflicts() async {
    final accountId = await syncValue('account');
    if (accountId == null) return [];
    return (select(conflicts)
          ..where((t) => t.accountId.equals(accountId) & t.resolvedAt.isNull())
          ..orderBy([(t) => OrderingTerm(expression: t.createdAt)]))
        .get();
  }

  Future<Conflict?> conflictForOutbox(String outboxId) =>
      (select(conflicts)..where(
            (t) => t.outboxId.equals(outboxId) & t.resolvedAt.isNull(),
          ))
          .getSingleOrNull();

  Stream<List<CachedWarehouse>> watchCachedWarehouses() =>
      (select(cachedWarehouses)..orderBy([(t) => OrderingTerm(expression: t.name)]))
          .watch();

  Future<List<CachedWarehouse>> allCachedWarehouses() =>
      (select(cachedWarehouses)..orderBy([(t) => OrderingTerm(expression: t.name)]))
          .get();

  Stream<List<CachedItem>> watchCachedItems() =>
      (select(cachedItems)..orderBy([(t) => OrderingTerm(expression: t.name)]))
          .watch();

  Future<List<CachedItem>> allCachedItems() =>
      (select(cachedItems)..orderBy([(t) => OrderingTerm(expression: t.name)]))
          .get();

  Stream<List<CachedStockBalance>> watchCachedStockBalances(String? warehouseId) =>
      (select(cachedStockBalances)
            ..where(
              (t) => warehouseId == null
                  ? const Constant(true)
                  : t.warehouseId.equals(warehouseId),
            ))
          .watch();

  Future<List<CachedStockBalance>> cachedStockBalancesFor({
    String? warehouseId,
  }) => (select(cachedStockBalances)
        ..where(
          (t) => warehouseId == null
              ? const Constant(true)
              : t.warehouseId.equals(warehouseId),
        )).get();

  Stream<CachedEmployee?> watchMyCachedEmployee() =>
      watchSyncValue('account').asyncExpand((account) {
        final userId = account?.split(':').first;
        if (userId == null || userId.isEmpty) return Stream.value(null);
        return (select(cachedEmployees)..where((t) => t.userId.equals(userId)))
            .watchSingleOrNull();
      });

  Future<List<CachedEmployee>> allCachedEmployees() =>
      (select(cachedEmployees)
            ..where((t) => t.status.equals('ACTIVE'))
            ..orderBy([(t) => OrderingTerm(expression: t.firstName)]))
          .get();

  Stream<List<CachedInspection>> watchCachedInspections({String? projectId}) =>
      (select(cachedInspections)
            ..where(
              (t) => projectId == null
                  ? const Constant(true)
                  : t.projectId.equals(projectId),
            )
            ..orderBy([(t) => OrderingTerm(expression: t.scheduledAt, mode: OrderingMode.desc)]))
          .watch();

  Future<List<CachedInspection>> allCachedInspections({String? projectId}) =>
      (select(cachedInspections)
            ..where(
              (t) => projectId == null
                  ? const Constant(true)
                  : t.projectId.equals(projectId),
            ))
          .get();

  Future<CachedInspection?> cachedInspection(String id) =>
      (select(cachedInspections)..where((t) => t.id.equals(id)))
          .getSingleOrNull();

  Future<List<QueuedAttachment>> attachmentsForOutbox(String outboxId) =>
      (select(attachmentQueue)
            ..where((t) => t.outboxId.equals(outboxId))
            ..orderBy([(t) => OrderingTerm(expression: t.position)]))
          .get();

  Stream<List<QueuedAttachment>> watchAttachmentsForOutbox(String outboxId) =>
      (select(attachmentQueue)
            ..where((t) => t.outboxId.equals(outboxId))
            ..orderBy([(t) => OrderingTerm(expression: t.position)]))
          .watch();

  Future<void> replaceProjects(List<CachedProjectsCompanion> rows) async {
    await transaction(() async {
      await delete(cachedProjects).go();
      await batch(
        (b) =>
            b.insertAll(cachedProjects, rows, mode: InsertMode.insertOrReplace),
      );
    });
  }

  Future<void> replaceProject(
    Map<String, dynamic> project,
    List<Map<String, dynamic>> stages,
  ) async {
    final projectId = project['id'] as String;
    final now = DateTime.now();
    final client = project['client'] as Map<String, dynamic>?;
    await transaction(() async {
      await into(cachedProjects).insertOnConflictUpdate(
        CachedProjectsCompanion.insert(
          id: projectId,
          name: project['name'] as String,
          type: Value(project['type'] as String?),
          phase: Value(project['phase'] as String?),
          progressPercent: Value(
            (project['progressPercent'] as num?)?.toInt() ?? 0,
          ),
          clientName: Value(client?['name'] as String?),
          description: Value(project['description'] as String?),
          updatedAt: now,
        ),
      );

      await (delete(
        cachedStages,
      )..where((t) => t.projectId.equals(projectId))).go();
      await (delete(cachedTasks)..where(
            (t) => t.projectId.equals(projectId) & t.stageId.isNotNull(),
          ))
          .go();

      for (final s in stages) {
        final stageId = s['id'] as String;
        await into(cachedStages).insertOnConflictUpdate(
          CachedStagesCompanion.insert(
            id: stageId,
            projectId: projectId,
            name: s['name'] as String,
            status: Value(s['status'] as String?),
            updatedAt: now,
          ),
        );
        for (final t
            in (s['tasks'] as List? ?? []).cast<Map<String, dynamic>>()) {
          await into(cachedTasks).insertOnConflictUpdate(
            CachedTasksCompanion.insert(
              id: t['id'] as String,
              stageId: Value(stageId),
              projectId: Value(projectId),
              assigneeId: Value(t['assigneeId'] as String?),
              title: t['title'] as String,
              status: Value(t['status'] as String?),
              priority: Value(t['priority']?.toString()),
              dueDate: Value(t['dueDate'] as String?),
              progressPercent: Value(
                (t['progressPercent'] as num?)?.toInt() ?? 0,
              ),
              updatedAt: now,
            ),
          );
        }
      }
    });
  }

  Future<void> replaceMyTasks(List<Map<String, dynamic>> tasks) async {
    final now = DateTime.now();
    final account = await syncValue('account');
    final userId = account?.split(':').first;
    await transaction(() async {
      final ids = tasks.map((t) => t['id'] as String).toList();
      final existing = ids.isEmpty
          ? <CachedTask>[]
          : await (select(cachedTasks)..where((r) => r.id.isIn(ids))).get();
      final existingById = {for (final row in existing) row.id: row};

      if (userId != null && userId.isNotEmpty) {
        final previousMine = await (select(
          cachedTasks,
        )..where((t) => t.assigneeId.equals(userId))).get();
        final staleIds = previousMine
            .map((t) => t.id)
            .where((id) => !ids.contains(id))
            .toList();
        if (staleIds.isNotEmpty) {
          await (delete(
            cachedTasks,
          )..where((t) => t.id.isIn(staleIds) & t.stageId.isNull())).go();
          await (update(cachedTasks)
                ..where((t) => t.id.isIn(staleIds) & t.stageId.isNotNull()))
              .write(const CachedTasksCompanion(assigneeId: Value(null)));
        }
      }

      await batch((b) {
        b.insertAll(
          cachedTasks,
          tasks.map((t) {
            final previous = existingById[t['id'] as String];
            return CachedTasksCompanion.insert(
              id: t['id'] as String,
              stageId: Value((t['stageId'] as String?) ?? previous?.stageId),
              projectId: Value(
                (t['projectId'] as String?) ?? previous?.projectId,
              ),
              assigneeId: Value(
                (t['assigneeId'] as String?) ??
                    (userId != null && userId.isNotEmpty
                        ? userId
                        : previous?.assigneeId),
              ),
              title: t['title'] as String,
              status: Value(t['status'] as String?),
              priority: Value(t['priority']?.toString()),
              dueDate: Value(t['dueDate'] as String?),
              progressPercent: Value(
                (t['progressPercent'] as num?)?.toInt() ?? 0,
              ),
              updatedAt: now,
            );
          }),
          mode: InsertMode.insertOrReplace,
        );
      });
    });
  }
}

LazyDatabase openAppDatabase() => LazyDatabase(() async {
  final dir = await getApplicationDocumentsDirectory();
  final file = File(p.join(dir.path, 'reef.sqlite'));
  return NativeDatabase.createInBackground(file);
});
