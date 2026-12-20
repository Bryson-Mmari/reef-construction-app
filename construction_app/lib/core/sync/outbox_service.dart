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
    final id = const Uuid().v4();
    await db.into(db.outboxEntries).insert(
          OutboxEntriesCompanion.insert(
            id: id,
            operation: operation,
            variables: jsonEncode(variables),
            createdAt: DateTime.now(),
          ),
        );
    return id;
  }

  Future<List<OutboxEntry>> pending() => (db.select(db.outboxEntries)
        ..where((t) => t.status.equals('PENDING'))
        ..orderBy([(t) => OrderingTerm(expression: t.createdAt)]))
      .get();

  Stream<List<OutboxEntry>> watch() => (db.select(db.outboxEntries)
        ..orderBy([(t) => OrderingTerm(expression: t.createdAt)]))
      .watch();

  Future<void> done(String id) =>
      (db.delete(db.outboxEntries)..where((t) => t.id.equals(id))).go();

  // A network error is retried; a business error stops after five tries.
  Future<void> attemptFailed(
    OutboxEntry entry,
    String error, {
    required bool retry,
  }) async {
    final attempts = entry.attempts + 1;
    final stop = !retry || attempts >= 5;
    await (db.update(db.outboxEntries)..where((t) => t.id.equals(entry.id)))
        .write(
      OutboxEntriesCompanion(
        attempts: Value(attempts),
        lastError: Value(error),
        status: Value(stop ? 'FAILED' : 'PENDING'),
      ),
    );
  }

  Future<void> discard(String id) =>
      (db.delete(db.outboxEntries)..where((t) => t.id.equals(id))).go();

  Future<void> retry(String id) =>
      (db.update(db.outboxEntries)..where((t) => t.id.equals(id))).write(
        const OutboxEntriesCompanion(
          status: Value('PENDING'),
          attempts: Value(0),
          lastError: Value(null),
        ),
      );
}

final outboxServiceProvider =
    Provider<OutboxService>((ref) => OutboxService(ref.watch(databaseProvider)));

final outboxWatchProvider = StreamProvider<List<OutboxEntry>>(
  (ref) => ref.watch(outboxServiceProvider).watch(),
);
