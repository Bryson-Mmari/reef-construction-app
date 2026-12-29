import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:construction_app/core/api/api_client.dart';
import 'package:construction_app/core/config.dart';
import 'package:construction_app/core/db/app_database.dart';
import 'package:construction_app/core/storage/token_store.dart';
import 'package:construction_app/core/sync/outbox_service.dart';
import 'package:construction_app/core/sync/sync_service.dart';
import 'package:construction_app/features/projects/project_repository.dart';
import 'package:drift/native.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:integration_test/integration_test.dart';
import 'package:path_provider/path_provider.dart';
import 'package:uuid/uuid.dart';

const smokePhone = String.fromEnvironment('SMOKE_PHONE');
const smokeProjectId = String.fromEnvironment('SMOKE_PROJECT_ID');
const smokeTask1Id = String.fromEnvironment('SMOKE_TASK1_ID');
const smokeTask2Id = String.fromEnvironment('SMOKE_TASK2_ID');

class InMemoryTokenStore extends TokenStore {
  String? _refresh;
  final String _deviceId = const Uuid().v4();

  @override
  Future<String> deviceId() async => _deviceId;

  @override
  Future<String?> readRefresh() async => _refresh;

  @override
  Future<void> writeRefresh(String token) async => _refresh = token;

  @override
  Future<bool> readBiometric() async => false;

  @override
  Future<String?> readName() async => null;

  @override
  Future<String?> readPhone() async => null;

  @override
  Future<void> clear() async => _refresh = null;
}

class FaultHttpOverrides extends HttpOverrides {
  bool offline = false;
  String? dropNextPath;

  @override
  HttpClient createHttpClient(SecurityContext? context) =>
      _FaultHttpClient(super.createHttpClient(context), this);
}

class _FaultHttpClient implements HttpClient {
  _FaultHttpClient(this.inner, this.faults);

  final HttpClient inner;
  final FaultHttpOverrides faults;

  @override
  Future<HttpClientRequest> openUrl(String method, Uri url) async {
    if (faults.offline) {
      throw http.ClientException('Simulated offline', url);
    }
    final request = await inner.openUrl(method, url);
    return _FaultHttpRequest(request, uri: url, faults: faults);
  }

  @override
  bool get autoUncompress => inner.autoUncompress;
  @override
  set autoUncompress(bool value) => inner.autoUncompress = value;
  @override
  Duration? get connectionTimeout => inner.connectionTimeout;
  @override
  set connectionTimeout(Duration? value) => inner.connectionTimeout = value;
  @override
  Duration get idleTimeout => inner.idleTimeout;
  @override
  set idleTimeout(Duration value) => inner.idleTimeout = value;
  @override
  int? get maxConnectionsPerHost => inner.maxConnectionsPerHost;
  @override
  set maxConnectionsPerHost(int? value) => inner.maxConnectionsPerHost = value;
  @override
  String? get userAgent => inner.userAgent;
  @override
  set userAgent(String? value) => inner.userAgent = value;

  @override
  set authenticate(
    Future<bool> Function(Uri url, String scheme, String? realm)? f,
  ) => inner.authenticate = f;
  @override
  void addCredentials(
    Uri url,
    String realm,
    HttpClientCredentials credentials,
  ) => inner.addCredentials(url, realm, credentials);
  @override
  set connectionFactory(
    Future<ConnectionTask<Socket>> Function(
      Uri url,
      String? proxyHost,
      int? proxyPort,
    )?
    f,
  ) => inner.connectionFactory = f;
  @override
  set findProxy(String Function(Uri url)? f) => inner.findProxy = f;
  @override
  set authenticateProxy(
    Future<bool> Function(String host, int port, String scheme, String? realm)?
    f,
  ) => inner.authenticateProxy = f;
  @override
  void addProxyCredentials(
    String host,
    int port,
    String realm,
    HttpClientCredentials credentials,
  ) => inner.addProxyCredentials(host, port, realm, credentials);
  @override
  set badCertificateCallback(
    bool Function(X509Certificate cert, String host, int port)? callback,
  ) => inner.badCertificateCallback = callback;
  @override
  set keyLog(Function(String line)? callback) => inner.keyLog = callback;

  @override
  void close({bool force = false}) => inner.close(force: force);

  @override
  Future<HttpClientRequest> open(
    String method,
    String host,
    int port,
    String path,
  ) => inner.open(method, host, port, path);
  @override
  Future<HttpClientRequest> get(String host, int port, String path) =>
      inner.get(host, port, path);
  @override
  Future<HttpClientRequest> getUrl(Uri url) => inner.getUrl(url);
  @override
  Future<HttpClientRequest> post(String host, int port, String path) =>
      inner.post(host, port, path);
  @override
  Future<HttpClientRequest> postUrl(Uri url) => inner.postUrl(url);
  @override
  Future<HttpClientRequest> put(String host, int port, String path) =>
      inner.put(host, port, path);
  @override
  Future<HttpClientRequest> putUrl(Uri url) => inner.putUrl(url);
  @override
  Future<HttpClientRequest> patch(String host, int port, String path) =>
      inner.patch(host, port, path);
  @override
  Future<HttpClientRequest> patchUrl(Uri url) => inner.patchUrl(url);
  @override
  Future<HttpClientRequest> delete(String host, int port, String path) =>
      inner.delete(host, port, path);
  @override
  Future<HttpClientRequest> deleteUrl(Uri url) => inner.deleteUrl(url);
  @override
  Future<HttpClientRequest> head(String host, int port, String path) =>
      inner.head(host, port, path);
  @override
  Future<HttpClientRequest> headUrl(Uri url) => inner.headUrl(url);
}

class _FaultHttpRequest implements HttpClientRequest {
  _FaultHttpRequest(this.inner, {required this.uri, required this.faults});

  final HttpClientRequest inner;
  final FaultHttpOverrides faults;

  @override
  final Uri uri;

  @override
  Future<HttpClientResponse> close() async {
    final response = await inner.close();
    final pattern = faults.dropNextPath;
    if (pattern != null &&
        response.statusCode >= 200 &&
        response.statusCode < 300 &&
        uri.path.endsWith(pattern)) {
      faults.dropNextPath = null;
      await response.drain<void>();
      throw http.ClientException('Simulated lost response', uri);
    }
    return response;
  }

  @override
  Future<HttpClientResponse> get done => inner.done;
  @override
  bool get bufferOutput => inner.bufferOutput;
  @override
  set bufferOutput(bool value) => inner.bufferOutput = value;
  @override
  int get contentLength => inner.contentLength;
  @override
  set contentLength(int value) => inner.contentLength = value;
  @override
  Encoding get encoding => inner.encoding;
  @override
  set encoding(Encoding value) => inner.encoding = value;
  @override
  bool get followRedirects => inner.followRedirects;
  @override
  set followRedirects(bool value) => inner.followRedirects = value;
  @override
  HttpHeaders get headers => inner.headers;
  @override
  bool get persistentConnection => inner.persistentConnection;
  @override
  set persistentConnection(bool value) => inner.persistentConnection = value;
  @override
  String get method => inner.method;
  @override
  int get maxRedirects => inner.maxRedirects;
  @override
  set maxRedirects(int value) => inner.maxRedirects = value;
  @override
  List<Cookie> get cookies => inner.cookies;
  @override
  HttpConnectionInfo? get connectionInfo => inner.connectionInfo;
  @override
  void add(List<int> data) => inner.add(data);
  @override
  void addError(Object error, [StackTrace? stackTrace]) =>
      inner.addError(error, stackTrace);
  @override
  void writeln([Object? object]) => inner.writeln(object);
  @override
  Future addStream(Stream<List<int>> stream) => inner.addStream(stream);
  @override
  Future flush() => inner.flush();
  @override
  void write(Object? object) => inner.write(object);
  @override
  void writeAll(Iterable objects, [String separator = '']) =>
      inner.writeAll(objects, separator);
  @override
  void writeCharCode(int charCode) => inner.writeCharCode(charCode);
  @override
  void abort([Object? exception, StackTrace? stackTrace]) =>
      inner.abort(exception, stackTrace);
}

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets(
    'Android offline sync, lost responses and idempotent replay converge',
    (tester) async {
      final tempDir = await getTemporaryDirectory();
      final stamp = DateTime.now().millisecondsSinceEpoch;
      final dbFile = File('${tempDir.path}/phase_m_smoke_$stamp.sqlite');
      final db = AppDatabase(NativeDatabase(dbFile));
      final store = InMemoryTokenStore();
      final faults = FaultHttpOverrides();
      HttpOverrides.global = faults;

      addTearDown(() async {
        HttpOverrides.global = null;
        await db.close();
        if (await dbFile.exists()) await dbFile.delete();
      });

      final api = ApiClient(url: AppConfig.graphqlUrl, store: store);
      final outbox = OutboxService(db);
      final sync = SyncService(ProjectRepository(api), db, api, outbox);

      final session = await api.login(smokePhone, 'password123');
      await store.writeRefresh(session.refreshToken);
      await db.setSyncValue(
        'account',
        '${session.user.id}:${session.user.companyId}',
      );

      final applied = await sync.pullDelta();
      expect(applied, greaterThanOrEqualTo(4));
      expect(api.store, same(store));

      await sync.refreshMyTasks();
      final myTasks = await db.watchMyTasks().first;
      expect(
        myTasks.map((t) => t.id),
        unorderedEquals([smokeTask1Id, smokeTask2Id]),
      );
      expect(myTasks.every((t) => t.assigneeId == session.user.id), isTrue);
      expect(myTasks.every((t) => t.stageId != null), isTrue);

      final projectTasks = await db.watchTasks(smokeProjectId).first;
      expect(
        projectTasks.map((t) => t.id).toSet(),
        containsAll([smokeTask1Id, smokeTask2Id]),
      );

      final api2 = ApiClient(url: AppConfig.graphqlUrl, store: store);
      final refreshed = await Future.wait([
        api.tryRefresh(),
        api.tryRefresh(),
        api2.tryRefresh(),
      ]);
      expect(refreshed, everyElement(isTrue));
      expect((await api.me())?.id, session.user.id);
      expect((await api2.me())?.id, session.user.id);

      final pngBytes = base64Decode(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      );
      final photo1 = File('${tempDir.path}/smoke_a_$stamp.png');
      final photo2 = File('${tempDir.path}/smoke_b_$stamp.png');
      final photo3 = File('${tempDir.path}/smoke_c_$stamp.png');
      await photo1.writeAsBytes(pngBytes);
      await photo2.writeAsBytes(pngBytes);
      await photo3.writeAsBytes(pngBytes);

      final capturedAt = DateTime.now().toUtc().toIso8601String();
      final clientReport1 = const Uuid().v4();
      final clientReport2 = const Uuid().v4();
      final entry1Id = await outbox.enqueue(
        operation: 'SUBMIT_REPORT',
        variables: {
          'clientReportId': clientReport1,
          'taskId': smokeTask1Id,
          'projectId': smokeProjectId,
          'notes': 'USB smoke report one',
          'capturedAt': capturedAt,
          'lat': -6.8,
          'lng': 39.28,
          'accuracyM': 5,
          'progressPercent': 25,
          'photos': [photo1.path, photo2.path],
        },
      );
      await Future<void>.delayed(const Duration(milliseconds: 1200));
      final entry2Id = await outbox.enqueue(
        operation: 'SUBMIT_REPORT',
        variables: {
          'clientReportId': clientReport2,
          'taskId': smokeTask2Id,
          'projectId': smokeProjectId,
          'notes': 'USB smoke report two',
          'capturedAt': capturedAt,
          'lat': -6.8,
          'lng': 39.28,
          'accuracyM': 5,
          'progressPercent': 40,
          'photos': [photo3.path],
        },
      );

      faults.offline = true;
      expect(await db.watchMyTasks().first, hasLength(2));
      expect(await db.watchTasks(smokeProjectId).first, isNotEmpty);
      await expectLater(
        sync.refreshMyTasks(),
        throwsA(
          isA<ApiException>().having(
            (e) => e.isNetworkError,
            'network',
            isTrue,
          ),
        ),
      );
      expect(await db.watchTasks(smokeProjectId).first, isNotEmpty);

      expect(await sync.processOutbox(), 0);
      var pendingRows = await outbox.pending();
      expect(pendingRows.map((e) => e.id).toList(), [entry1Id, entry2Id]);
      expect(
        pendingRows.every((e) => e.attempts == 0),
        isTrue,
        reason: pendingRows.map((e) => e.lastError).join(' | '),
      );

      Future<String> outboxDiag() async =>
          (await db.select(db.outboxEntries).get())
              .map(
                (r) => '${r.status} attempts=${r.attempts} err=${r.lastError}',
              )
              .join(' | ');

      faults.offline = false;
      faults.dropNextPath = '/files/upload';
      expect(await sync.processOutbox(), 0, reason: await outboxDiag());
      expect(faults.dropNextPath, isNull, reason: await outboxDiag());
      pendingRows = await outbox.pending();
      expect(pendingRows.map((e) => e.id).toList(), [
        entry1Id,
        entry2Id,
      ], reason: await outboxDiag());
      expect(
        pendingRows.every((e) => e.status == 'PENDING'),
        isTrue,
        reason: await outboxDiag(),
      );
      expect(
        pendingRows.every((e) => e.attempts == 0),
        isTrue,
        reason: await outboxDiag(),
      );

      faults.dropNextPath = '/graphql';
      expect(await sync.processOutbox(), 0, reason: await outboxDiag());
      expect(faults.dropNextPath, isNull, reason: await outboxDiag());
      pendingRows = await outbox.pending();
      expect(pendingRows.map((e) => e.id).toList(), [
        entry1Id,
        entry2Id,
      ], reason: await outboxDiag());
      expect(
        pendingRows.every((e) => e.attempts == 0),
        isTrue,
        reason: await outboxDiag(),
      );

      expect(await sync.processOutbox(), 2, reason: await outboxDiag());
      expect(await outbox.pending(), isEmpty);

      await sync.pullDelta();
      await sync.refreshMyTasks();
      expect(await db.watchMyTasks().first, hasLength(2));

      await photo1.delete();
      await photo2.delete();
      await photo3.delete();
    },
    skip: smokePhone.isEmpty,
    timeout: const Timeout(Duration(minutes: 5)),
  );
}
