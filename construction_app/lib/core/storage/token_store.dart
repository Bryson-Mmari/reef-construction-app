import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:uuid/uuid.dart';

// The refresh token and preferences live in the phone's protected storage.
// The access token is kept in memory only.
class TokenStore {
  TokenStore([FlutterSecureStorage? storage])
      : _storage = storage ?? const FlutterSecureStorage();

  final FlutterSecureStorage _storage;

  static const _refreshKey = 'refresh_token';
  static const _biometricKey = 'biometric_enabled';
  static const _phoneKey = 'saved_phone';
  static const _nameKey = 'saved_name';
  static const _deviceKey = 'device_id';
  static const _languageKey = 'language';

  Future<String> deviceId() async {
    final existing = await _storage.read(key: _deviceKey);
    if (existing != null) return existing;
    final id = const Uuid().v4();
    await _storage.write(key: _deviceKey, value: id);
    return id;
  }

  Future<String?> readRefresh() => _storage.read(key: _refreshKey);
  Future<void> writeRefresh(String token) => _storage.write(key: _refreshKey, value: token);

  Future<bool> readBiometric() async =>
      (await _storage.read(key: _biometricKey)) == 'true';
  Future<void> writeBiometric(bool enabled) =>
      _storage.write(key: _biometricKey, value: enabled ? 'true' : 'false');

  Future<String?> readPhone() => _storage.read(key: _phoneKey);
  Future<void> writePhone(String phone) => _storage.write(key: _phoneKey, value: phone);

  Future<String?> readName() => _storage.read(key: _nameKey);
  Future<void> writeName(String name) => _storage.write(key: _nameKey, value: name);

  // A device preference, kept across sign-outs.
  Future<String?> readLanguage() => _storage.read(key: _languageKey);
  Future<void> writeLanguage(String? code) async {
    if (code == null) {
      await _storage.delete(key: _languageKey);
    } else {
      await _storage.write(key: _languageKey, value: code);
    }
  }

  // Signing out removes everything except the device id and language.
  Future<void> clear() async {
    await _storage.delete(key: _refreshKey);
    await _storage.delete(key: _biometricKey);
    await _storage.delete(key: _phoneKey);
    await _storage.delete(key: _nameKey);
  }
}
