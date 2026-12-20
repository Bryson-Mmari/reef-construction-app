import 'dart:io';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:workmanager/workmanager.dart';
import 'app.dart';
import 'core/api/api_client.dart';
import 'core/config.dart';
import 'core/db/app_database.dart';
import 'core/storage/token_store.dart';
import 'core/sync/outbox_service.dart';
import 'core/sync/sync_service.dart';
import 'features/projects/project_repository.dart';

const _syncUniqueName = 'reef-outbox-sync';
const _syncTaskName = 'reef-outbox-sync-task';

// Runs in a separate isolate while the app is closed or in the background.
@pragma('vm:entry-point')
void callbackDispatcher() {
  Workmanager().executeTask((task, inputData) async {
    WidgetsFlutterBinding.ensureInitialized();
    final store = TokenStore();
    final api = ApiClient(url: AppConfig.graphqlUrl, store: store);
    if (!await api.tryRefresh()) return true;

    final db = AppDatabase(openAppDatabase());
    try {
      final sync = SyncService(
        ProjectRepository(api),
        db,
        api,
        OutboxService(db),
      );
      await sync.processOutbox();
    } finally {
      await db.close();
    }
    return true;
  });
}

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Android wakes the app every 15 minutes or so to send the outbox.
  // iOS decides for itself when to run background work.
  if (!kIsWeb && Platform.isAndroid) {
    await Workmanager().initialize(callbackDispatcher);
    await Workmanager().registerPeriodicTask(
      _syncUniqueName,
      _syncTaskName,
      frequency: const Duration(minutes: 15),
      constraints: Constraints(networkType: NetworkType.connected),
      existingWorkPolicy: ExistingPeriodicWorkPolicy.keep,
    );
  }

  runApp(const ProviderScope(child: ConstructionApp()));
}
