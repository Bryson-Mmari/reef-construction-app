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
            {
              'id': 't1',
              'title': 'Dig trenches',
              'status': 'IN_PROGRESS',
              'progressPercent': 20,
            },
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
    await db.setSyncValue('account', 'user-1:company-1');

    await db.replaceMyTasks([
      {
        'id': 'm1',
        'title': 'First',
        'status': 'NOT_STARTED',
        'progressPercent': 0,
      },
    ]);
    await db.replaceMyTasks([
      {'id': 'm2', 'title': 'Second', 'status': 'DONE', 'progressPercent': 100},
    ]);

    final tasks = await db.watchMyTasks().first;
    expect(tasks.map((t) => t.title), ['Second']);
  });

  test('my tasks and project stage tasks do not clobber each other', () async {
    final db = AppDatabase.memory();
    addTearDown(db.close);
    await db.setSyncValue('account', 'user-1:company-1');

    final stages = [
      {
        'id': 's1',
        'name': 'Stage 1',
        'tasks': [
          {
            'id': 't1',
            'title': 'Mine from delta',
            'assigneeId': 'user-1',
            'progressPercent': 10,
          },
          {
            'id': 't2',
            'title': 'Other user task',
            'assigneeId': 'user-2',
            'progressPercent': 0,
          },
        ],
      },
    ];
    await db.replaceProject({
      'id': 'p1',
      'name': 'Project One',
      'progressPercent': 0,
    }, stages);

    await db.replaceMyTasks([
      {
        'id': 't1',
        'title': 'Mine from delta',
        'projectId': 'p1',
        'status': 'IN_PROGRESS',
      },
      {
        'id': 't3',
        'title': 'Mine not in delta',
        'projectId': 'p1',
        'status': 'NOT_STARTED',
      },
    ]);

    final projectTasks = await db.watchTasks('p1').first;
    expect(projectTasks.map((t) => t.id).toSet(), {'t1', 't2'});
    final t1 = projectTasks.firstWhere((t) => t.id == 't1');
    expect(t1.stageId, 's1');

    final myTasks = await db.watchMyTasks().first;
    expect(myTasks.map((t) => t.id).toSet(), {'t1', 't3'});

    await db.replaceProject({
      'id': 'p1',
      'name': 'Project One',
      'progressPercent': 0,
    }, stages);
    expect((await db.watchMyTasks().first).map((t) => t.id).toSet(), {
      't1',
      't3',
    });

    await db.replaceMyTasks([]);
    expect(await db.watchMyTasks().first, isEmpty);
    expect(await db.watchTasks('p1').first, hasLength(2));
  });

  test('projects are replaced, not appended', () async {
    final db = AppDatabase.memory();
    addTearDown(db.close);

    await db.replaceProjects([
      CachedProjectsCompanion.insert(
        id: 'a',
        name: 'A',
        updatedAt: DateTime.now(),
      ),
      CachedProjectsCompanion.insert(
        id: 'b',
        name: 'B',
        updatedAt: DateTime.now(),
      ),
    ]);
    await db.replaceProjects([
      CachedProjectsCompanion.insert(
        id: 'a',
        name: 'A2',
        updatedAt: DateTime.now(),
      ),
    ]);

    final projects = await db.watchProjects().first;
    expect(projects.map((p) => p.name), ['A2']);
  });

  test('outbox keeps a write until it is sent', () async {
    final db = AppDatabase.memory();
    addTearDown(db.close);
    final outbox = OutboxService(db);
    await db.setSyncValue('account', 'user-1:company-1');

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
