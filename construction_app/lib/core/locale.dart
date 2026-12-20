import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'providers.dart';

// null means "follow the phone". The choice is remembered on the device.
class LocaleController extends Notifier<Locale?> {
  @override
  Locale? build() {
    _restore();
    return null;
  }

  Future<void> _restore() async {
    final code = await ref.read(tokenStoreProvider).readLanguage();
    if (code != null) state = Locale(code);
  }

  Future<void> set(String? code) async {
    await ref.read(tokenStoreProvider).writeLanguage(code);
    state = code == null ? null : Locale(code);
  }
}

final localeProvider =
    NotifierProvider<LocaleController, Locale?>(LocaleController.new);
