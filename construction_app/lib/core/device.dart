import 'dart:io';
import 'package:device_info_plus/device_info_plus.dart';
import 'storage/token_store.dart';

// The same device id is used for login sessions and push tokens.
Future<Map<String, dynamic>> deviceInput(TokenStore store) async {
  final id = await store.deviceId();
  var name = 'Mobile';
  try {
    final info = DeviceInfoPlugin();
    if (Platform.isAndroid) {
      name = (await info.androidInfo).model;
    } else if (Platform.isIOS) {
      name = (await info.iosInfo).name;
    }
  } catch (_) {
    // keep the default name
  }
  return {'deviceId': id, 'deviceName': name};
}
