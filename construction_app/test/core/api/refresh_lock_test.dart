import 'dart:convert';
import 'dart:io';

import 'package:construction_app/core/api/api_client.dart';
import 'package:construction_app/core/storage/token_store.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

class _MemoryStore extends TokenStore {
  String? refresh = 'token-0';

  @override
  Future<String> deviceId() async => 'test-device';

  @override
  Future<String?> readRefresh() async => refresh;

  @override
  Future<void> writeRefresh(String token) async => refresh = token;
}

class _RealHttpOverrides extends HttpOverrides {
  @override
  HttpClient createHttpClient(SecurityContext? context) =>
      super.createHttpClient(context);
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('concurrent refreshes across ApiClient instances never reuse a rotated token', () {
    return HttpOverrides.runWithHttpOverrides(_runTest, _RealHttpOverrides());
  });
}

Future<void> _runTest() async {
  final tempDir = await Directory.systemTemp.createTemp('refresh_lock_test');
  addTearDown(() => tempDir.delete(recursive: true));

  const channel = MethodChannel('plugins.flutter.io/path_provider');
  TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
      .setMockMethodCallHandler(channel, (call) async => tempDir.path);
  addTearDown(
    () => TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, null),
  );

  var currentRefresh = 'token-0';
  var counter = 0;
  var rejected = 0;
  final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
  addTearDown(() => server.close(force: true));

  server.listen((req) async {
    final body = await utf8.decoder.bind(req).join();
    final vars = jsonDecode(body) as Map<String, dynamic>;
    final input = vars['variables'] as Map<String, dynamic>;
    final token = input['refreshToken'] as String;
    await Future<void>.delayed(const Duration(milliseconds: 40));
    req.response.headers.contentType = ContentType.json;
    if (token != currentRefresh) {
      rejected++;
      req.response.write(
        jsonEncode({
          'data': null,
          'errors': [
            {
              'message': 'Refresh token reused',
              'extensions': {'code': 'UNAUTHENTICATED'},
            },
          ],
        }),
      );
    } else {
      counter++;
      currentRefresh = 'token-$counter';
      req.response.write(
        jsonEncode({
          'data': {
            '__typename': 'Mutation',
            'refreshSession': {
              '__typename': 'AuthPayload',
              'token': 'access-$counter',
              'refreshToken': currentRefresh,
              'user': {
                '__typename': 'User',
                'id': 'u1',
                'companyId': 'c1',
                'firstName': 'A',
                'lastName': 'B',
                'role': 'ENGINEER',
              },
            },
          },
        }),
      );
    }
    await req.response.close();
  });

  final store = _MemoryStore();
  final url = 'http://127.0.0.1:${server.port}/graphql';
  final clients = List.generate(4, (_) => ApiClient(url: url, store: store));

  final results = await Future.wait([
    for (final client in clients)
      ...List.generate(3, (_) => client.tryRefresh()),
  ]);

  expect(results, everyElement(isTrue));
  expect(rejected, 0);
  expect(counter, 4);
  expect(store.refresh, currentRefresh);
  expect(File('${tempDir.path}/refresh_token.lock').existsSync(), isFalse);
  for (final client in clients) {
    expect(client.accessToken, isNotNull);
  }
}
