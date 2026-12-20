import 'dart:convert';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/api/api_client.dart';
import '../../core/db/app_database.dart';
import '../../core/providers.dart';

// Warehouses and items are cached as JSON, so the form still opens offline.
class StoreRepository {
  StoreRepository(this.api, this.db);
  final ApiClient api;
  final AppDatabase db;

  Future<Map<String, dynamic>> catalog() async {
    try {
      final data = await api.query('''
query {
  warehouses { id name }
  stockItems { id sku name baseUom }
}''');
      await db.setSyncValue('catalog', jsonEncode(data));
      return data;
    } catch (_) {
      final cached = await db.syncValue('catalog');
      if (cached != null) return jsonDecode(cached) as Map<String, dynamic>;
      rethrow;
    }
  }

  Future<List<Map<String, dynamic>>> balances(String warehouseId) async {
    final data = await api.query('''
query(\$w: ID!) {
  stockBalances(warehouseId: \$w, take: 100) {
    quantity value averageCost
    item { sku name baseUom }
  }
}''', {'w': warehouseId});
    return (data['stockBalances'] as List).cast<Map<String, dynamic>>();
  }
}

final storeRepositoryProvider = Provider<StoreRepository>(
  (ref) => StoreRepository(
    ref.watch(apiClientProvider),
    ref.watch(databaseProvider),
  ),
);

final catalogProvider = FutureProvider<Map<String, dynamic>>(
  (ref) => ref.watch(storeRepositoryProvider).catalog(),
);

final balancesProvider =
    FutureProvider.family<List<Map<String, dynamic>>, String>(
  (ref, warehouseId) =>
      ref.watch(storeRepositoryProvider).balances(warehouseId),
);
