import 'package:construction_app/core/db/app_database.dart';
import 'package:construction_app/core/sync/outbox_service.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('cached project, stages and tasks round-trip', () async {
    final db = AppDatabase.memory();
    addTearDown(db.close);

    await db.replaceProject(
      {
        'id': 'p1',
        'name': 'Project One',
        'type': 'HOUSE',
        'phase': 'CONSTRUCTION',
        'progressPercent': 40,
        'description': 'A test project',
        'client': {'name': 'Client Co'},
      },
      [
        {
          'id': 's1',
          'name': 'Foundation',
          'status': 'IN_PROGRESS',
          'tasks': [
            {'id': 't1', 'title': 'Dig trenches', 'status': 'IN_PROGRESS', 'progressPercent': 20},
          ],
        },
      ],
    );

    final projects = await db.watchProjects().first;
    expect(projects.single.name, 'Project One');
    expect(projects.single.clientName, 'Client Co');

    final stages = await db.watchStages('p1').first;
    expect(stages.single.name, 'Foundation');

    final tasks = await db.watchTasks('p1').first;
    expect(tasks.single.title, 'Dig trenches');
    expect(tasks.single.stageId, 's1');
  });

  test('my tasks are replaced as a set', () async {
    final db = AppDatabase.memory();
    addTearDown(db.close);

    await db.replaceMyTasks([
      {'id': 'm1', 'title': 'First', 'status': 'NOT_STARTED', 'progressPercent': 0},
    ]);
    await db.replaceMyTasks([
      {'id': 'm2', 'title': 'Second', 'status': 'DONE', 'progressPercent': 100},
    ]);

    final tasks = await db.watchMyTasks().first;
    expect(tasks.map((t) => t.title), ['Second']);
  });

  test('projects are replaced, not appended', () async {
    final db = AppDatabase.memory();
    addTearDown(db.close);

    await db.replaceProjects([
      CachedProjectsCompanion.insert(id: 'a', name: 'A', updatedAt: DateTime.now()),
      CachedProjectsCompanion.insert(id: 'b', name: 'B', updatedAt: DateTime.now()),
    ]);
    await db.replaceProjects([
      CachedProjectsCompanion.insert(id: 'a', name: 'A2', updatedAt: DateTime.now()),
    ]);

    final projects = await db.watchProjects().first;
    expect(projects.map((p) => p.name), ['A2']);
  });


  test('outbox keeps a write until it is sent', () async {
    final db = AppDatabase.memory();
    addTearDown(db.close);
    final outbox = OutboxService(db);

    final id = await outbox.enqueue(
      operation: 'SUBMIT_REPORT',
      variables: {'taskId': 't1'},
    );
    expect(await outbox.pending(), hasLength(1));

    final entry = (await outbox.pending()).single;
    await outbox.attemptFailed(entry, 'offline', retry: true);
    final again = (await outbox.pending()).single;
    expect(again.attempts, 1);
    expect(again.lastError, 'offline');

    await outbox.done(id);
    expect(await outbox.pending(), isEmpty);
  });
}
