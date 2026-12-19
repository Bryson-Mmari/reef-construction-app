import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'api/api_client.dart';
import 'auth/biometric_service.dart';
import 'config.dart';
import 'storage/token_store.dart';
import 'db/app_database.dart';

final tokenStoreProvider = Provider<TokenStore>((ref) => TokenStore());
final biometricProvider = Provider<BiometricService>((ref) => BiometricService());
final apiClientProvider = Provider<ApiClient>(
  (ref) => ApiClient(url: AppConfig.graphqlUrl, store: ref.watch(tokenStoreProvider)),
);

final databaseProvider = Provider<AppDatabase>((ref) {
  final db = AppDatabase(openAppDatabase());
  ref.onDispose(db.close);
  return db;
});
