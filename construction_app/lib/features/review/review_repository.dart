import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/providers.dart';

final reviewQueueProvider = FutureProvider<List<Map<String, dynamic>>>((ref) async {
  final api = ref.watch(apiClientProvider);
  final data = await api.query('''
query {
  reviewQueue(take: 50) {
    id projectName taskTitle authorName capturedAt locationVerified flags photoCount status
  }
}''');
  return (data['reviewQueue'] as List).cast<Map<String, dynamic>>();
});

final reportProvider = FutureProvider.family<Map<String, dynamic>?, String>((ref, id) async {
  final api = ref.watch(apiClientProvider);
  final data = await api.query('''
query(\$id: ID!) {
  report(id: \$id) {
    id notes capturedAt locationVerified flags progressPercent
    author { firstName lastName }
    media { id fileKey type }
  }
}''', {'id': id});
  return data['report'] as Map<String, dynamic>?;
});
