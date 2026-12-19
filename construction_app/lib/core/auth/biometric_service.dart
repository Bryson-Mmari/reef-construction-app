import 'package:local_auth/local_auth.dart';

// The phone's own fingerprint, face or PIN screen.
class BiometricService {
  final LocalAuthentication _auth = LocalAuthentication();

  Future<bool> available() async {
    try {
      return await _auth.canCheckBiometrics || await _auth.isDeviceSupported();
    } catch (_) {
      return false;
    }
  }

  Future<bool> authenticate() async {
    try {
      return await _auth.authenticate(
        localizedReason: 'Unlock the app',
        options: const AuthenticationOptions(stickyAuth: true),
      );
    } catch (_) {
      return false;
    }
  }
}
