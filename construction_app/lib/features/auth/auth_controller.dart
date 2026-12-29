import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api/api_client.dart';
import '../../core/providers.dart';
import 'models.dart';

enum AuthStatus { loading, signedOut, locked, signedIn }

class AuthState {
  const AuthState(
    this.status, {
    this.user,
    this.savedName,
    this.biometricEnabled = false,
  });

  final AuthStatus status;
  final AppUser? user;
  final String? savedName;
  final bool biometricEnabled;

  AuthState copyWith({
    AuthStatus? status,
    AppUser? user,
    String? savedName,
    bool? biometricEnabled,
  }) => AuthState(
    status ?? this.status,
    user: user ?? this.user,
    savedName: savedName ?? this.savedName,
    biometricEnabled: biometricEnabled ?? this.biometricEnabled,
  );
}

class AuthController extends Notifier<AuthState> {
  ApiClient get _api => ref.read(apiClientProvider);

  @override
  AuthState build() => const AuthState(AuthStatus.loading);

  // Called once by the splash screen.
  Future<void> bootstrap() async {
    if (state.status != AuthStatus.loading) return;
    final store = ref.read(tokenStoreProvider);
    final refresh = await store.readRefresh();
    if (refresh == null) {
      state = const AuthState(AuthStatus.signedOut);
      return;
    }
    final biometric = await store.readBiometric();
    final name = await store.readName();
    if (biometric) {
      state = AuthState(
        AuthStatus.locked,
        savedName: name,
        biometricEnabled: true,
      );
      return;
    }
    if (!await _api.tryRefresh()) {
      state = const AuthState(AuthStatus.signedOut);
      return;
    }
    try {
      final me = await _api.me();
      if (me == null) {
        state = const AuthState(AuthStatus.signedOut);
      } else {
        await _bindAccount(me);
        state = AuthState(AuthStatus.signedIn, user: me);
      }
    } catch (_) {
      state = const AuthState(AuthStatus.signedOut);
    }
  }

  Future<void> login(String phone, String password, {String? mfaCode}) async {
    final session = await _api.login(phone, password, mfaCode: mfaCode);
    final store = ref.read(tokenStoreProvider);
    await store.writeRefresh(session.refreshToken);
    await store.writePhone(phone);
    await store.writeName(session.user.fullName);
    await _bindAccount(session.user);
    state = AuthState(
      AuthStatus.signedIn,
      user: session.user,
      biometricEnabled: await store.readBiometric(),
    );
  }

  Future<void> join({
    required String code,
    required String firstName,
    required String lastName,
    String? phone,
    required String password,
  }) async {
    final session = await _api.join(
      code: code,
      firstName: firstName,
      lastName: lastName,
      phone: phone,
      password: password,
    );
    final store = ref.read(tokenStoreProvider);
    await store.writeRefresh(session.refreshToken);
    if (phone != null && phone.trim().isNotEmpty) await store.writePhone(phone);
    await store.writeName(session.user.fullName);
    await _bindAccount(session.user);
    state = AuthState(
      AuthStatus.signedIn,
      user: session.user,
      biometricEnabled: await store.readBiometric(),
    );
  }

  Future<bool> unlock() async {
    final ok = await ref.read(biometricProvider).authenticate();
    if (!ok) return false;
    if (!await _api.tryRefresh()) {
      state = const AuthState(AuthStatus.signedOut);
      return false;
    }
    try {
      final me = await _api.me();
      if (me == null) {
        state = const AuthState(AuthStatus.signedOut);
        return false;
      }
      await _bindAccount(me);
      state = AuthState(AuthStatus.signedIn, user: me, biometricEnabled: true);
      return true;
    } catch (_) {
      return false;
    }
  }

  // Turning it on asks the phone first, so a saved token is never left
  // behind a lock the person cannot open.
  Future<bool> setBiometrics(bool enabled) async {
    final service = ref.read(biometricProvider);
    if (enabled) {
      if (!await service.available()) return false;
      if (!await service.authenticate()) return false;
    }
    await ref.read(tokenStoreProvider).writeBiometric(enabled);
    state = state.copyWith(biometricEnabled: enabled);
    return true;
  }

  Future<void> logout() async {
    await _api.logout();
    await ref.read(tokenStoreProvider).clear();
    await ref.read(databaseProvider).clearAccountData();
    state = const AuthState(AuthStatus.signedOut);
  }

  Future<void> _bindAccount(AppUser user) async {
    final db = ref.read(databaseProvider);
    final account = '${user.id}:${user.companyId}';
    if (await db.syncValue('account') != account) {
      await db.clearAccountData();
      await db.setSyncValue('account', account);
    }
  }
}

final authControllerProvider = NotifierProvider<AuthController, AuthState>(
  AuthController.new,
);
