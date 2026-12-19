import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/providers.dart';

// Inspections waiting for someone to perform them.
final requestedInspectionsProvider =
    FutureProvider<List<Map<String, dynamic>>>((ref) async {
  final api = ref.watch(apiClientProvider);
  final data = await api.query('''
query {
  qualityInspections(status: REQUESTED, take: 50) {
    id number
    project { name }
    checklist { title items { id question } }
  }
}''');
  return (data['qualityInspections'] as List).cast<Map<String, dynamic>>();
});
