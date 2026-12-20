import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/api/api_client.dart';
import '../../core/providers.dart';

class DocumentRepository {
  DocumentRepository(this.api);
  final ApiClient api;

  Future<List<Map<String, dynamic>>> list(String projectId) async {
    final data = await api.query('''
query(\$id: ID!) {
  documents(projectId: \$id, take: 100) {
    id category title version status isCurrent fileUrl signedAt signedNote
  }
}''', {'id': projectId});
    return (data['documents'] as List).cast<Map<String, dynamic>>();
  }

  Future<List<Map<String, dynamic>>> versions(
    String projectId,
    String category,
    String title,
  ) async {
    final data = await api.query('''
query(\$p: ID!, \$c: DocumentCategory!, \$t: String!) {
  documentVersions(projectId: \$p, category: \$c, title: \$t) {
    id version status fileUrl isCurrent signedAt
    approvals { id decision note }
    signatures { id hashSha256 }
  }
}''', {'p': projectId, 'c': category, 't': title});
    return (data['documentVersions'] as List).cast<Map<String, dynamic>>();
  }

  Future<void> sign(String versionId, String? note) => api.query(
        'mutation(\$id: ID!, \$note: String) { signDocumentVersion(versionId: \$id, note: \$note) { id } }',
        {'id': versionId, 'note': note},
      );
}

final documentRepositoryProvider = Provider<DocumentRepository>(
  (ref) => DocumentRepository(ref.watch(apiClientProvider)),
);

final documentsProvider =
    FutureProvider.family<List<Map<String, dynamic>>, String>((ref, projectId) {
  return ref.watch(documentRepositoryProvider).list(projectId);
});
