import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/api/api_client.dart';
import '../../core/providers.dart';

const _listQuery = '''
query(\$unreadOnly: Boolean, \$skip: Int, \$take: Int) {
  notifications(unreadOnly: \$unreadOnly, skip: \$skip, take: \$take) {
    items { id type title body projectId targetType targetId readAt createdAt }
    unreadCount
  }
}''';

class NotificationRepository {
  NotificationRepository(this.api);
  final ApiClient api;

  Future<Map<String, dynamic>> list({bool unreadOnly = false}) async {
    final data = await api.query(_listQuery, {
      'unreadOnly': unreadOnly,
      'skip': 0,
      'take': 50,
    });
    return data['notifications'] as Map<String, dynamic>;
  }

  Future<void> markRead(String id) =>
      api.query('mutation(\$id: ID!) { markNotificationRead(id: \$id) }', {'id': id});

  Future<void> markAll() => api.query('mutation { markAllNotificationsRead }');

  Future<List<Map<String, dynamic>>> settings() async {
    final data = await api.query('query { notificationSettings { type push } }');
    return (data['notificationSettings'] as List).cast<Map<String, dynamic>>();
  }

  Future<void> setSetting(String type, bool push) => api.query(
        'mutation(\$type: NotificationType!, \$push: Boolean!) { setNotificationSetting(type: \$type, push: \$push) { type } }',
        {'type': type, 'push': push},
      );
}

final notificationRepositoryProvider = Provider(
  (ref) => NotificationRepository(ref.watch(apiClientProvider)),
);

final unreadOnlyProvider = StateProvider<bool>((ref) => false);

final notificationsProvider = FutureProvider<Map<String, dynamic>>((ref) {
  final unreadOnly = ref.watch(unreadOnlyProvider);
  return ref.watch(notificationRepositoryProvider).list(unreadOnly: unreadOnly);
});

final notificationSettingsProvider = FutureProvider<List<Map<String, dynamic>>>(
  (ref) => ref.watch(notificationRepositoryProvider).settings(),
);
