import 'dart:convert';
import 'dart:typed_data';
import 'dart:io';

import 'package:flutter/foundation.dart' show kDebugMode;
import 'package:http/http.dart' as http;
import 'package:graphql/client.dart';
import 'package:gql_http_link/gql_http_link.dart' as http_link;
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

import '../device.dart';
import '../storage/token_store.dart';
import '../../features/auth/models.dart';

class ApiException implements Exception {
  const ApiException(this.message, {this.code, this.isNetworkError = false});
  final String message;
  final String? code;
  final bool isNetworkError;

  @override
  String toString() => message;
}

const _userFields = 'id companyId firstName lastName role';

const loginMutation =
    '''
mutation(\$phone: String!, \$password: String!, \$device: DeviceInput!, \$mfaCode: String) {
  login(phone: \$phone, password: \$password, device: \$device, mfaCode: \$mfaCode) {
    token
    refreshToken
    user { $_userFields }
  }
}''';

const joinMutation =
    '''
mutation(\$input: JoinWithCodeInput!) {
  joinWithCode(input: \$input) {
    token
    refreshToken
    user { $_userFields }
  }
}''';

const refreshMutation =
    '''
mutation(\$refreshToken: String, \$device: DeviceInput!) {
  refreshSession(refreshToken: \$refreshToken, device: \$device) {
    token
    refreshToken
    user { $_userFields }
  }
}''';

const meQuery = '''
query { me { $_userFields } }''';

const logoutMutation = '''
mutation(\$refreshToken: String) { logout(refreshToken: \$refreshToken) }''';

const submitReportMutation = '''
mutation(\$input: ReportInput!) {
  submitReport(input: \$input) { id status }
}''';

const createDailyReportMutation = '''
mutation(\$input: SiteDailyReportInput!) {
  createSiteDailyReport(input: \$input) { id }
}''';

const reportIncidentMutation = '''
mutation(\$input: HseIncidentInput!) {
  reportIncident(input: \$input) { id number }
}''';

const recordAttendanceMutation = '''
mutation(\$input: AttendanceInput!) {
  recordAttendance(input: \$input) { id hours }
}''';

const performInspectionMutation = '''
mutation(\$input: PerformInspectionInput!) {
  performInspection(input: \$input) { id status }
}''';

const receiveStockMutation = '''
mutation(\$input: ReceiveStockInput!) { receiveStock(input: \$input) { id } }''';

const issueStockMutation = '''
mutation(\$input: IssueStockInput!) { issueStock(input: \$input) { id } }''';

const transferStockMutation = '''
mutation(\$input: TransferStockInput!) { transferStock(input: \$input) { id } }''';

const adjustStockMutation = '''
mutation(\$input: AdjustStockInput!) { adjustStock(input: \$input) { id } }''';

class ApiClient {
  ApiClient({required this.url, required this.store});

  final String url;
  final TokenStore store;

  // Kept in memory only; the refresh token is in secure storage.
  String? accessToken;

  GraphQLClient _client({String? idempotencyKey}) {
    final headers = <String, String>{};
    final token = accessToken;
    if (token != null) headers['authorization'] = 'Bearer $token';
    if (idempotencyKey != null) headers['idempotency-key'] = idempotencyKey;
    return GraphQLClient(
      link: http_link.HttpLink(url, defaultHeaders: headers),
      cache: GraphQLCache(),
    );
  }

  Future<Map<String, dynamic>> raw(
    String query, [
    Map<String, dynamic> variables = const {},
    String? idempotencyKey,
  ]) async {
    final QueryResult result;
    try {
      result = await _client(idempotencyKey: idempotencyKey)
          .query(QueryOptions(document: gql(query), variables: variables));
    } on Exception {
      throw const ApiException(
        'Could not reach the server. Check your connection.',
        isNetworkError: true,
      );
    }
    if (result.hasException) {
      final errors = result.exception?.graphqlErrors ?? const [];
      final first = errors.isNotEmpty ? errors.first : null;
      throw ApiException(
        first?.message ??
            (kDebugMode
                ? 'Could not reach $url. Check your connection.'
                : 'Could not reach the server. Check your connection.'),
        code: first?.extensions?['code'] as String?,
        isNetworkError: first == null,
      );
    }
    return result.data ?? {};
  }

  // One quiet refresh when the access token expired, then a retry.
  Future<Map<String, dynamic>> query(
    String query, [
    Map<String, dynamic> variables = const {},
    String? idempotencyKey,
  ]) async {
    try {
      return await raw(query, variables, idempotencyKey);
    } on ApiException catch (e) {
      if (e.code != 'UNAUTHENTICATED') rethrow;
      if (!await tryRefresh()) rethrow;
      return raw(query, variables, idempotencyKey);
    }
  }

  // Serializes token refresh with the background Workmanager isolate so two
  // isolates never rotate the same one-time refresh token concurrently.
  // Uses an atomic O_EXCL lockfile because POSIX fcntl locks are per-process.
  Future<bool>? _refreshInFlight;

  Future<bool> tryRefresh() {
    final current = _refreshInFlight;
    if (current != null) return current;
    late final Future<bool> tracked;
    tracked = _tryRefreshWithLock().whenComplete(() {
      if (identical(_refreshInFlight, tracked)) _refreshInFlight = null;
    });
    _refreshInFlight = tracked;
    return tracked;
  }

  Future<bool> _tryRefreshWithLock() async {
    File? lockFile;
    try {
      final dir = await getApplicationSupportDirectory();
      final candidate = File(p.join(dir.path, 'refresh_token.lock'));
      final deadline = DateTime.now().add(const Duration(seconds: 20));
      while (true) {
        try {
          await candidate.create(exclusive: true);
          lockFile = candidate;
          break;
        } on FileSystemException {
          try {
            final stat = await candidate.stat();
            if (DateTime.now().difference(stat.modified) >
                const Duration(seconds: 60)) {
              await candidate.delete();
              continue;
            }
          } on FileSystemException {
            continue;
          }
          if (DateTime.now().isAfter(deadline)) return false;
          await Future<void>.delayed(const Duration(milliseconds: 50));
        }
      }
    } catch (_) {
      return _doRefresh();
    }
    try {
      return await _doRefresh();
    } finally {
      try {
        await lockFile.delete();
      } catch (_) {}
    }
  }

  Future<bool> _doRefresh() async {
    final refresh = await store.readRefresh();
    if (refresh == null) return false;
    try {
      final data = await raw(refreshMutation, {
        'refreshToken': refresh,
        'device': await deviceInput(store),
      });
      final session = data['refreshSession'] as Map<String, dynamic>;
      accessToken = session['token'] as String;
      await store.writeRefresh(session['refreshToken'] as String);
      return true;
    } catch (_) {
      accessToken = null;
      return false;
    }
  }

  AuthSession _session(Map<String, dynamic> payload) => AuthSession(
    token: payload['token'] as String,
    refreshToken: payload['refreshToken'] as String,
    user: AppUser.fromJson(payload['user'] as Map<String, dynamic>),
  );

  Future<AuthSession> login(
    String phone,
    String password, {
    String? mfaCode,
  }) async {
    final data = await raw(loginMutation, {
      'phone': phone,
      'password': password,
      'mfaCode': (mfaCode?.trim().isEmpty ?? true) ? null : mfaCode!.trim(),
      'device': await deviceInput(store),
    });
    final session = _session(data['login'] as Map<String, dynamic>);
    accessToken = session.token;
    return session;
  }

  Future<AuthSession> join({
    required String code,
    required String firstName,
    required String lastName,
    String? phone,
    required String password,
  }) async {
    final data = await raw(joinMutation, {
      'input': {
        'code': code.trim().toUpperCase(),
        'firstName': firstName,
        'lastName': lastName,
        'phone': (phone?.trim().isEmpty ?? true) ? null : phone!.trim(),
        'password': password,
        'device': await deviceInput(store),
      },
    });
    final session = _session(data['joinWithCode'] as Map<String, dynamic>);
    accessToken = session.token;
    return session;
  }

  Future<AppUser?> me() async {
    final data = await query(meQuery);
    final me = data['me'];
    return me == null ? null : AppUser.fromJson(me as Map<String, dynamic>);
  }

  String get _baseUrl => url.endsWith('/graphql')
      ? url.substring(0, url.length - '/graphql'.length)
      : url;

  // The REST upload used for photos and documents.
  Future<String> uploadFile(
    File file, {
    required String kind,
    required String projectId,
    String? idempotencyKey,
    bool retried = false,
  }) async {
    final request = http.MultipartRequest(
      'POST',
      Uri.parse('$_baseUrl/files/upload?kind=$kind'),
    );
    final token = accessToken;
    if (token != null) request.headers['authorization'] = 'Bearer $token';
    if (idempotencyKey != null) {
      request.headers['idempotency-key'] = idempotencyKey;
    }
    request.fields['kind'] = kind;
    request.fields['projectId'] = projectId;
    request.files.add(await http.MultipartFile.fromPath('file', file.path));

    final http.Response response;
    try {
      response = await http.Response.fromStream(await request.send());
    } on Exception {
      throw const ApiException(
        'Could not reach the server. Check your connection.',
        isNetworkError: true,
      );
    }
    if (!retried && response.statusCode == 401 && await tryRefresh()) {
      return uploadFile(
        file,
        kind: kind,
        projectId: projectId,
        idempotencyKey: idempotencyKey,
        retried: true,
      );
    }
    if (response.statusCode >= 400) {
      var message = 'Upload failed';
      try {
        message =
            (jsonDecode(response.body) as Map)['error'] as String? ?? message;
      } catch (_) {
        // keep the generic message
      }
      throw ApiException(
        message,
        code: response.statusCode >= 500 ? 'SERVER_ERROR' : null,
      );
    }
    return (jsonDecode(response.body) as Map<String, dynamic>)['fileUrl']
        as String;
  }

  // Protected files come through the API with the session token.
  Future<Uint8List> downloadFile(String key) async {
    final token = accessToken;
    final response = await http.get(
      Uri.parse(
        '$_baseUrl/files/download?key=${Uri.encodeQueryComponent(key)}',
      ),
      headers: token == null ? {} : {'authorization': 'Bearer $token'},
    );
    if (response.statusCode == 401 && await tryRefresh()) {
      return downloadFile(key);
    }
    if (response.statusCode >= 400) {
      throw const ApiException('Could not open the file');
    }
    return response.bodyBytes;
  }

  Future<void> submitReport(
    Map<String, dynamic> input, {
    String? idempotencyKey,
  }) async {
    await query(submitReportMutation, {'input': input}, idempotencyKey);
  }

  Future<void> logout() async {
    final refresh = await store.readRefresh();
    try {
      await raw(logoutMutation, {'refreshToken': refresh});
    } catch (_) {
      // Local sign-out happens anyway.
    }
    accessToken = null;
  }
}
