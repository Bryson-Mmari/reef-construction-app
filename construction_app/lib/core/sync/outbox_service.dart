import 'dart:convert';

import 'package:drift/drift.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:uuid/uuid.dart';

import '../db/app_database.dart';
import '../providers.dart';

// Writes that wait for a connection. Each entry keeps the exact variables
// that will be sent, so a replay is the same request.
class OutboxService {
  OutboxService(this.db);
  final AppDatabase db;

  Future<String> enqueue({
    required String operation,
    required Map<String, dynamic> variables,
  }) async {
    final accountId = await db.syncValue('account');
    if (accountId == null) {
      throw StateError('Cannot queue work before an account is bound');
    }
    final id = const Uuid().v4();
    await db
        .into(db.outboxEntries)
        .insert(
          OutboxEntriesCompanion.insert(
            id: id,
            accountId: Value(accountId),
            operation: operation,
            variables: jsonEncode(variables),
            createdAt: DateTime.now(),
          ),
        );
    return id;
  }

  Future<List<OutboxEntry>> pending() async {
    final accountId = await db.syncValue('account');
    if (accountId == null) return [];
    return (db.select(db.outboxEntries)
          ..where(
            (t) => t.status.equals('PENDING') & t.accountId.equals(accountId),
          )
          ..orderBy([(t) => OrderingTerm(expression: t.createdAt)]))
        .get();
  }

  Stream<List<OutboxEntry>> watch() => db
      .watchSyncValue('account')
      .asyncExpand(
        (accountId) => accountId == null
            ? Stream.value(<OutboxEntry>[])
            : (db.select(db.outboxEntries)
                    ..where(
                      (t) => t.accountId.equals(accountId) | t.accountId.isNull(),
                    )
                    ..orderBy([(t) => OrderingTerm(expression: t.createdAt)]))
                  .watch(),
      );

  Future<void> done(String id) =>
      (db.delete(db.outboxEntries)..where((t) => t.id.equals(id))).go();

  // Network errors keep the entry pending without burning retry attempts;
  // server errors retry up to five times and business errors stop at once.
  Future<void> attemptFailed(
    OutboxEntry entry,
    String error, {
    required bool retry,
    bool countAttempt = true,
  }) async {
    final attempts = countAttempt ? entry.attempts + 1 : entry.attempts;
    final stop = !retry || attempts >= 5;
    await (db.update(
      db.outboxEntries,
    )..where((t) => t.id.equals(entry.id))).write(
      OutboxEntriesCompanion(
        attempts: Value(attempts),
        lastError: Value(error),
        status: Value(stop ? 'FAILED' : 'PENDING'),
      ),
    );
  }

  Future<void> discard(String id) =>
      (db.delete(db.outboxEntries)..where((t) => t.id.equals(id))).go();

  // Explicit retry by the signed-in user also claims legacy unbound entries.
  Future<void> retry(String id) async {
    final accountId = await db.syncValue('account');
    await (db.update(db.outboxEntries)..where((t) => t.id.equals(id))).write(
      OutboxEntriesCompanion(
        accountId: Value(accountId),
        status: const Value('PENDING'),
        attempts: const Value(0),
        lastError: const Value(null),
      ),
    );
  }
}

final outboxServiceProvider = Provider<OutboxService>(
  (ref) => OutboxService(ref.watch(databaseProvider)),
);

final outboxWatchProvider = StreamProvider<List<OutboxEntry>>(
  (ref) => ref.watch(outboxServiceProvider).watch(),
);
