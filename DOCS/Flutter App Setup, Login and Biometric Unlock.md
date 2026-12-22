# Flutter App: Setup, Login and Biometric Unlock

This is part one of the Flutter app. It creates the project, sets the brand design, connects to the GraphQL API, and builds login with phone and password, joining with an invitation code, and unlocking with fingerprint, face or phone PIN. At the end you have an app that signs in against your real API, stays signed in, refreshes its own session, and opens to an empty home screen that already knows the person's role. Later parts add projects, tasks, the camera with location stamping, the offline queue and notifications.

The API side is already built in the earlier guides: the Authentication Guide, the Biometric Login and refresh token change file, and the Security Guide. This app talks to those exact mutations.

A word of honesty first. I cannot run this code on your computer. Package versions move quickly, so run `flutter analyze` after each step and fix small differences. The versions below are pinned to major versions that the code was written for.

This guide is written in three parts inside this one document. Part A covers the setup, platform settings, text files and design. Part B covers storage, the API client, and the sign-in logic. Part C covers the router, the screens, and testing.

## 1. What this part builds

- A new Flutter project with a clear folder structure.
- The amber and charcoal brand design, with large buttons that are easy to press on a site.
- English and Swahili text from the first screen, so nothing needs rewriting later.
- An API client that refreshes an expired login quietly and retries the request once.
- A secure place on the phone for the refresh token, with the access token kept only in memory.
- Login, join with a code, biometric unlock, an offline screen, and a home screen with tabs that depend on the role.

## 2. What you need installed

- The current stable Flutter SDK, which includes Dart 3. Run `flutter doctor` and fix every item it marks, for Android at least.
- Android Studio, for the Android tools and an emulator.
- Optional for iPhone builds: a Mac with Xcode. You can build for Android first and add iOS later.
- A real Android phone is best for testing the camera and GPS later. Turn on Developer options and USB debugging, connect it by cable, and `flutter devices` should list it.

## 3. Create the project

Choose the package name now. On Google Play it cannot be changed after the first publish, so use your company's real domain in reverse order.

```bash
flutter create --org tz.co.yourcompany --project-name construction_app --platforms android,ios construction_app
cd construction_app
```

Run it once, with nothing changed, to prove the toolchain works.

```bash
flutter run
```

When the demo counter app opens on your phone or emulator, continue.

## 4. Packages

Add them with these commands. They pin the major versions this guide was written for, and `pub add` chooses the newest compatible release inside each.

```bash
flutter pub add flutter_riverpod:^2.5.1
flutter pub add go_router:^14.2.0
flutter pub add graphql:^5.2.0
flutter pub add flutter_secure_storage:^9.2.2
flutter pub add local_auth:^2.3.0
flutter pub add device_info_plus:^10.1.0
flutter pub add uuid:^4.4.0
flutter pub add flutter_localizations --sdk=flutter
flutter pub add intl:any
```

- **flutter\_riverpod**: shared state, such as who is signed in.
- **go\_router**: screens and the rules for which person may open which screen.
- **graphql**: the plain Dart GraphQL client. It gives full control over refreshing the session.
- **flutter\_secure\_storage**: the phone's protected storage, Keychain on iPhone and encrypted storage on Android.
- **local\_auth**: the phone's own fingerprint, face and PIN screen.
- **device\_info\_plus**: the phone's name, shown in the list of signed-in devices.
- **uuid**: the random ID that identifies this installation.
- **intl and flutter\_localizations**: English and Swahili.

In `pubspec.yaml`, turn on code generation for the text files, under the `flutter:` section.

```yaml
flutter:
  uses-material-design: true
  generate: true
```

The `local_auth` package changed its way of calling in version 3, which is why version 2 is pinned here. If you upgrade later, read its notes first.

## 5. Folder structure

```text
lib/
  main.dart
  app.dart
  l10n/
    app_en.arb
    app_sw.arb
  core/
    config.dart
    theme.dart
    device.dart
    providers.dart
    router.dart
    api/api_client.dart
    storage/token_store.dart
    auth/biometric_service.dart
    widgets/
      auth_scaffold.dart
      busy_button.dart
      error_banner.dart
  features/
    auth/
      models.dart
      auth_api.dart
      auth_controller.dart
      splash_screen.dart
      login_screen.dart
      join_screen.dart
      unlock_screen.dart
      offline_screen.dart
    home/
      home_shell.dart
      profile_screen.dart
```

Each later feature, such as projects, tasks and reports, gets its own folder under `features`.

## 6. Platform settings

### 6.1 Android

**Minimum version.** The secure storage package needs Android 6 or newer. In `android/app/build.gradle` or `build.gradle.kts`, set the minimum SDK.

```gradle
minSdk = 23
```

In the older Groovy file it reads `minSdkVersion 23`. Replace whatever value points at `flutter.minSdkVersion`.

**Main activity.** The fingerprint screen needs a different base class. Open `android/app/src/main/kotlin/.../MainActivity.kt` and change it to this, keeping your own package line at the top.

```kotlin
import io.flutter.embedding.android.FlutterFragmentActivity

class MainActivity : FlutterFragmentActivity()
```

**Permissions.** In `android/app/src/main/AndroidManifest.xml`, add these two lines inside the `manifest` tag, above `application`. Flutter adds internet permission only for debug builds, so without the first line a release app cannot reach your API.

```xml
<uses-permission android:name="android.permission.INTERNET"/>
<uses-permission android:name="android.permission.USE_BIOMETRIC"/>
```

Also change the `android:label` of the application to the name people will see, for example Construction.

**Testing against your own computer.** During development the API runs on plain HTTP. Android blocks that by default, so allow it for debug builds only. Create `android/app/src/debug/AndroidManifest.xml` with this content.

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET"/>
    <application android:usesCleartextTraffic="true"/>
</manifest>
```

Release builds never allow plain HTTP. They must use your HTTPS address.

### 6.2 iPhone, when you are ready

In `ios/Runner/Info.plist`, add the reason that Face ID shows to the person.

```xml
<key>NSFaceIDUsageDescription</key>
<string>Use Face ID to open the app without typing your password.</string>
<key>NSAppTransportSecurity</key>
<dict>
    <key>NSAllowsLocalNetworking</key>
    <true/>
</dict>
```

The second block allows plain HTTP to computers on your local network during development only. Use an iOS deployment target of 13 or newer.

## 7. Settings for the API address

Create `lib/core/config.dart`. The address is given when the app is started, so no address is written into the code.

```dart
class AppConfig {
  // The Android emulator reaches your computer at 10.0.2.2
  static const apiUrl = String.fromEnvironment(
    'API_URL',
    defaultValue: 'http://10.0.2.2:4000',
  );

  static String get graphqlUrl => '$apiUrl/graphql';
}
```

How to start it in each case.

```bash
# Android emulator, API on your computer
flutter run

# Real phone on the same Wi-Fi, use your computer's address
flutter run --dart-define=API_URL=http://192.168.1.20:4000

# Staging or production, always HTTPS
flutter run --dart-define=API_URL=https://api.yourdomain.com
flutter build apk --release --dart-define=API_URL=https://api.yourdomain.com
```

For a real phone, find your computer's address on the Wi-Fi network, and allow port 4000 through its firewall. The API listens on all addresses by default.

The mobile app sends no browser origin, so nothing needs adding to the API's list of allowed origins for the app itself.

## 8. English and Swahili text

Setting this up now costs almost nothing. Adding it later means touching every screen.

Create `l10n.yaml` in the project root.

```yaml
arb-dir: lib/l10n
template-arb-file: app_en.arb
output-localization-file: app_localizations.dart
synthetic-package: false
```

If your Flutter version reports that `synthetic-package` is unknown, delete that line, and import the generated file as `package:flutter_gen/gen_l10n/app_localizations.dart` instead.

Create `lib/l10n/app_en.arb`.

```json
{
  "@@locale": "en",
  "appName": "Construction",
  "signIn": "Sign in",
  "phoneNumber": "Phone number",
  "password": "Password",
  "joinWithCode": "Join with a code",
  "haveInviteCode": "Have an invitation code?",
  "joinYourCompany": "Join your company",
  "invitationCode": "Invitation code",
  "fullName": "Full name",
  "join": "Join",
  "unlockApp": "Unlock the app",
  "unlockWithBiometrics": "Unlock with fingerprint or face",
  "usePasswordInstead": "Use password instead",
  "enableBiometricTitle": "Use fingerprint or face next time?",
  "enableBiometricText": "You will open the app with your fingerprint, face or phone PIN, without typing your password.",
  "yes": "Yes",
  "notNow": "Not now",
  "signOut": "Sign out",
  "noConnection": "No connection",
  "noConnectionText": "We could not reach the server. Check your internet and try again.",
  "tryAgain": "Try again",
  "tabProjects": "Projects",
  "tabTasks": "My tasks",
  "tabAlerts": "Alerts",
  "tabMe": "Me",
  "fieldRequired": "This field is required",
  "passwordMin": "Use at least 8 characters",
  "biometricLogin": "Fingerprint or face login",
  "comingSoon": "This screen is built in the next part."
}
```

Create `lib/l10n/app_sw.arb`. These are a careful first draft. Ask a Swahili speaker on your team to read every line before real users see them.

```json
{
  "@@locale": "sw",
  "appName": "Construction",
  "signIn": "Ingia",
  "phoneNumber": "Namba ya simu",
  "password": "Nenosiri",
  "joinWithCode": "Jiunge kwa msimbo",
  "haveInviteCode": "Una msimbo wa mwaliko?",
  "joinYourCompany": "Jiunge na kampuni yako",
  "invitationCode": "Msimbo wa mwaliko",
  "fullName": "Jina kamili",
  "join": "Jiunge",
  "unlockApp": "Fungua programu",
  "unlockWithBiometrics": "Fungua kwa alama ya kidole au uso",
  "usePasswordInstead": "Tumia nenosiri badala yake",
  "enableBiometricTitle": "Tumia alama ya kidole au uso wakati ujao?",
  "enableBiometricText": "Utafungua programu kwa alama ya kidole, uso au PIN ya simu, bila kuandika nenosiri.",
  "yes": "Ndiyo",
  "notNow": "Si sasa",
  "signOut": "Toka",
  "noConnection": "Hakuna mtandao",
  "noConnectionText": "Hatukuweza kufikia seva. Angalia intaneti yako kisha jaribu tena.",
  "tryAgain": "Jaribu tena",
  "tabProjects": "Miradi",
  "tabTasks": "Kazi zangu",
  "tabAlerts": "Taarifa",
  "tabMe": "Mimi",
  "fieldRequired": "Sehemu hii inahitajika",
  "passwordMin": "Tumia herufi 8 au zaidi",
  "biometricLogin": "Kuingia kwa alama ya kidole au uso",
  "comingSoon": "Skrini hii itajengwa katika sehemu inayofuata."
}
```

The app follows the phone's language, and shows English when the phone uses another language. A language choice inside the app is added with the settings screen later.

Generate the code.

```bash
flutter gen-l10n
```

It creates `lib/l10n/app_localizations.dart`. Run this again after every change to the `.arb` files.

## 9. The brand design

Create `lib/core/theme.dart`. These are the same colours as the plan and the web dashboard, so the two feel like one product.

```dart
import 'package:flutter/material.dart';

class AppColors {
  static const amber = Color(0xFFFFB400);
  static const amberDark = Color(0xFFE09F00);
  static const amberLight = Color(0xFFFFF3D1);
  static const charcoal = Color(0xFF2B2B2B);
  static const charcoalSoft = Color(0xFF3A3A3A);
  static const canvas = Color(0xFFF5F5F2);
  static const surface = Color(0xFFFFFFFF);
  static const ink = Color(0xFF1F1F1F);
  static const success = Color(0xFF2E9E4F);
  static const warning = Color(0xFFF57C00);
  static const danger = Color(0xFFD32F2F);
}

ThemeData buildTheme() {
  const scheme = ColorScheme(
    brightness: Brightness.light,
    primary: AppColors.amber,
    onPrimary: AppColors.charcoal,
    secondary: AppColors.charcoal,
    onSecondary: Colors.white,
    error: AppColors.danger,
    onError: Colors.white,
    surface: AppColors.surface,
    onSurface: AppColors.ink,
  );

  final fieldBorder = OutlineInputBorder(
    borderRadius: BorderRadius.circular(12),
    borderSide: const BorderSide(color: Color(0xFFD0D0CC)),
  );

  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: AppColors.canvas,
    appBarTheme: const AppBarTheme(
      backgroundColor: AppColors.charcoal,
      foregroundColor: Colors.white,
      elevation: 0,
      centerTitle: false,
    ),
    // Big buttons, easy to press with dusty or gloved hands
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size.fromHeight(54),
        textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size.fromHeight(54),
        textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
        foregroundColor: AppColors.charcoal,
        side: const BorderSide(color: AppColors.charcoal),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      border: fieldBorder,
      enabledBorder: fieldBorder,
      focusedBorder: fieldBorder.copyWith(
        borderSide: const BorderSide(color: AppColors.amber, width: 2),
      ),
    ),
    navigationBarTheme: const NavigationBarThemeData(
      backgroundColor: Colors.white,
      indicatorColor: AppColors.amberLight,
    ),
  );
}
```

As on the web, amber is for the main action on a screen, charcoal is for structure, and green and red are only for status.
