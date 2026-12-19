import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/api/api_client.dart';
import '../../core/providers.dart';

const _listQuery = '''
query(\$skip: Int, \$take: Int) {
  projects(skip: \$skip, take: \$take) {
    id name type phase progressPercent
    client { name }
  }
}''';

const _oneQuery = '''
query(\$id: ID!) {
  project(id: \$id) {
    id name type phase progressPercent description
    client { name }
  }
}''';

const _stagesQuery = '''
query(\$id: ID!) {
  stages(projectId: \$id) {
    id name status
    tasks { id title status progressPercent }
  }
}''';

const _myTasksQuery = '''
query {
  myTasks {
    id title status priority dueDate progressPercent
  }
}''';

class ProjectRepository {
  ProjectRepository(this.api);
  final ApiClient api;

  Future<List<Map<String, dynamic>>> list({int skip = 0, int take = 50}) async {
    final data = await api.query(_listQuery, {'skip': skip, 'take': take});
    return (data['projects'] as List).cast<Map<String, dynamic>>();
  }

  Future<Map<String, dynamic>?> one(String id) async {
    final data = await api.query(_oneQuery, {'id': id});
    return data['project'] as Map<String, dynamic>?;
  }

  Future<List<Map<String, dynamic>>> stages(String id) async {
    final data = await api.query(_stagesQuery, {'id': id});
    return (data['stages'] as List).cast<Map<String, dynamic>>();
  }

  Future<List<Map<String, dynamic>>> myTasks() async {
    final data = await api.query(_myTasksQuery);
    return (data['myTasks'] as List).cast<Map<String, dynamic>>();
  }
}

final projectRepositoryProvider = Provider<ProjectRepository>(
  (ref) => ProjectRepository(ref.watch(apiClientProvider)),
);

final projectsProvider = FutureProvider<List<Map<String, dynamic>>>(
  (ref) => ref.watch(projectRepositoryProvider).list(),
);

final projectProvider =
    FutureProvider.family<Map<String, dynamic>?, String>((ref, id) {
  return ref.watch(projectRepositoryProvider).one(id);
});

final projectStagesProvider =
    FutureProvider.family<List<Map<String, dynamic>>, String>((ref, id) {
  return ref.watch(projectRepositoryProvider).stages(id);
});

final myTasksProvider = FutureProvider<List<Map<String, dynamic>>>(
  (ref) => ref.watch(projectRepositoryProvider).myTasks(),
);
