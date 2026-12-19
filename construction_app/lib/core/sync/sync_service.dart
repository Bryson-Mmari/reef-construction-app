import 'package:drift/drift.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../db/app_database.dart';
import '../providers.dart';
import '../../features/projects/project_repository.dart';

// Pulls the API data into the local database. Reads always come from the
// database, so a failed refresh leaves the last good copy on screen.
class SyncService {
  SyncService(this.repo, this.db);

  final ProjectRepository repo;
  final AppDatabase db;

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
}

final syncServiceProvider = Provider<SyncService>(
  (ref) => SyncService(
    ref.watch(projectRepositoryProvider),
    ref.watch(databaseProvider),
  ),
);
