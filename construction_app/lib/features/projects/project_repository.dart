import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/api/api_client.dart';
import '../../core/providers.dart';
import '../../core/db/app_database.dart';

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
    tasks { id title status progressPercent assigneeId }
  }
}''';

const _myTasksQuery = '''
query {
  myTasks {
    id title status priority dueDate progressPercent projectId stageId assigneeId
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

// Screens watch the local database, not the network.
final cachedProjectsProvider = StreamProvider<List<CachedProject>>(
  (ref) => ref.watch(databaseProvider).watchProjects(),
);

final cachedProjectProvider =
    StreamProvider.family<CachedProject?, String>((ref, id) {
  return ref.watch(databaseProvider).watchProject(id);
});

final cachedStagesProvider =
    StreamProvider.family<List<CachedStage>, String>((ref, id) {
  return ref.watch(databaseProvider).watchStages(id);
});

final cachedTasksProvider =
    StreamProvider.family<List<CachedTask>, String>((ref, id) {
  return ref.watch(databaseProvider).watchTasks(id);
});

final cachedMyTasksProvider = StreamProvider<List<CachedTask>>(
  (ref) => ref.watch(databaseProvider).watchMyTasks(),
);
