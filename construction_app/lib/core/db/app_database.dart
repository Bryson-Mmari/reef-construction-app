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
  TextColumn get operation => text()();
  TextColumn get variables => text()();
  TextColumn get status => text().withDefault(const Constant('PENDING'))();
  IntColumn get attempts => integer().withDefault(const Constant(0))();
  TextColumn get lastError => text().nullable()();
  DateTimeColumn get createdAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

@DriftDatabase(
  tables: [CachedProjects, CachedStages, CachedTasks, SyncState, OutboxEntries],
)
class AppDatabase extends _$AppDatabase {
  AppDatabase(super.e);

  AppDatabase.memory() : super(NativeDatabase.memory());

  @override
  int get schemaVersion => 1;

  Stream<List<CachedProject>> watchProjects() =>
      (select(cachedProjects)..orderBy([(t) => OrderingTerm(expression: t.name)])).watch();

  Stream<CachedProject?> watchProject(String id) =>
      (select(cachedProjects)..where((t) => t.id.equals(id))).watchSingleOrNull();

  Stream<List<CachedStage>> watchStages(String projectId) => (select(cachedStages)
        ..where((t) => t.projectId.equals(projectId))
        ..orderBy([(t) => OrderingTerm(expression: t.name)]))
      .watch();

  Stream<List<CachedTask>> watchTasks(String projectId) =>
      (select(cachedTasks)..where((t) => t.projectId.equals(projectId))).watch();

  Stream<List<CachedTask>> watchMyTasks() =>
      (select(cachedTasks)..where((t) => t.stageId.isNull())).watch();

  Future<void> setSyncValue(String key, String value) async {
    await into(syncState).insertOnConflictUpdate(
      SyncStateCompanion.insert(key: key, value: value),
    );
  }

  Future<String?> syncValue(String key) async {
    final row = await (select(syncState)..where((t) => t.key.equals(key))).getSingleOrNull();
    return row?.value;
  }

  Future<void> replaceProjects(List<CachedProjectsCompanion> rows) async {
    await transaction(() async {
      await delete(cachedProjects).go();
      await batch((b) => b.insertAll(cachedProjects, rows, mode: InsertMode.insertOrReplace));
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
          progressPercent: Value((project['progressPercent'] as num?)?.toInt() ?? 0),
          clientName: Value(client?['name'] as String?),
          description: Value(project['description'] as String?),
          updatedAt: now,
        ),
      );

      await (delete(cachedStages)..where((t) => t.projectId.equals(projectId))).go();
      await (delete(cachedTasks)..where((t) => t.projectId.equals(projectId))).go();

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
        for (final t in (s['tasks'] as List? ?? []).cast<Map<String, dynamic>>()) {
          await into(cachedTasks).insertOnConflictUpdate(
            CachedTasksCompanion.insert(
              id: t['id'] as String,
              stageId: Value(stageId),
              projectId: Value(projectId),
              title: t['title'] as String,
              status: Value(t['status'] as String?),
              priority: Value(t['priority']?.toString()),
              dueDate: Value(t['dueDate'] as String?),
              progressPercent: Value((t['progressPercent'] as num?)?.toInt() ?? 0),
              updatedAt: now,
            ),
          );
        }
      }
    });
  }

  Future<void> replaceMyTasks(List<Map<String, dynamic>> tasks) async {
    final now = DateTime.now();
    await transaction(() async {
      await (delete(cachedTasks)..where((t) => t.stageId.isNull())).go();
      await batch((b) {
        b.insertAll(
          cachedTasks,
          tasks.map(
            (t) => CachedTasksCompanion.insert(
              id: t['id'] as String,
              stageId: const Value(null),
              projectId: Value(t['projectId'] as String?),
              title: t['title'] as String,
              status: Value(t['status'] as String?),
              priority: Value(t['priority']?.toString()),
              dueDate: Value(t['dueDate'] as String?),
              progressPercent: Value((t['progressPercent'] as num?)?.toInt() ?? 0),
              updatedAt: now,
            ),
          ),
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
