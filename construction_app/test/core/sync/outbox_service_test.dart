import 'package:construction_app/core/db/app_database.dart';
import 'package:construction_app/core/sync/outbox_service.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  late AppDatabase db;
  late OutboxService outbox;

  setUp(() {
    db = AppDatabase.memory();
    outbox = OutboxService(db);
  });

  tearDown(() async => db.close());

  test('keeps queued work scoped to the account that created it', () async {
    await db.setSyncValue('account', 'user-a:company-a');
    final id = await outbox.enqueue(
      operation: 'RECORD_ATTENDANCE',
      variables: {'employeeId': 'employee-a'},
    );
    expect((await outbox.pending()).map((entry) => entry.id), [id]);

    await db.setSyncValue('account', 'user-b:company-b');
    expect(await outbox.pending(), isEmpty);
    expect(await db.select(db.outboxEntries).get(), hasLength(1));
  });

  test(
    'account cache cleanup preserves queued work for a later sign-in',
    () async {
      await db.setSyncValue('account', 'user-a:company-a');
      final id = await outbox.enqueue(
        operation: 'RECORD_ATTENDANCE',
        variables: {'employeeId': 'employee-a'},
      );

      await db.clearAccountData();
      expect(await outbox.pending(), isEmpty);
      await db.setSyncValue('account', 'user-a:company-a');
      expect((await outbox.pending()).map((entry) => entry.id), [id]);
    },
  );

  test('network retries never burn attempts or mark work failed', () async {
    await db.setSyncValue('account', 'user-a:company-a');
    await outbox.enqueue(operation: 'RECORD_ATTENDANCE', variables: {'a': 1});

    for (var i = 0; i < 8; i++) {
      final entry = (await outbox.pending()).single;
      await outbox.attemptFailed(
        entry,
        'offline',
        retry: true,
        countAttempt: false,
      );
    }

    final entry = (await outbox.pending()).single;
    expect(entry.status, 'PENDING');
    expect(entry.attempts, 0);
    expect(entry.lastError, 'offline');
  });

  test('business failures stop at once while server failures retry up to five times', () async {
    await db.setSyncValue('account', 'user-a:company-a');
    final businessId = await outbox.enqueue(operation: 'OP_B', variables: {'n': 1});
    final serverId = await outbox.enqueue(operation: 'OP_S', variables: {'n': 2});

    await outbox.attemptFailed(
      (await outbox.pending()).firstWhere((e) => e.id == businessId),
      'forbidden',
      retry: false,
    );
    expect(
      (await outbox.pending()).where((e) => e.id == businessId),
      isEmpty,
    );

    for (var i = 0; i < 5; i++) {
      await outbox.attemptFailed(
        (await outbox.pending()).firstWhere((e) => e.id == serverId),
        'server down',
        retry: true,
      );
    }
    expect(
      (await outbox.pending()).where((e) => e.id == serverId),
      isEmpty,
    );
    final all = await db.select(db.outboxEntries).get();
    expect(all.every((e) => e.status == 'FAILED'), isTrue);
  });

  test('unbound legacy outbox rows are never auto-sent but explicit retry claims them', () async {
    final id = 'legacy-unbound';
    await db.into(db.outboxEntries).insert(
      OutboxEntriesCompanion.insert(
        id: id,
        operation: 'RECORD_ATTENDANCE',
        variables: '{}',
        createdAt: DateTime.now(),
      ),
    );

    await db.setSyncValue('account', 'user-b:company-b');
    expect(await outbox.pending(), isEmpty);
    expect((await outbox.watch().first).map((e) => e.id), contains(id));

    await outbox.retry(id);
    expect((await outbox.pending()).map((e) => e.id), contains(id));
    expect((await outbox.pending()).single.accountId, 'user-b:company-b');
  });
}
