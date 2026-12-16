class AppConfig {
  // The Android emulator reaches your computer at 10.0.2.2
  static const apiUrl = String.fromEnvironment(
    'API_URL',
    defaultValue: 'http://10.0.2.2:4000',
  );

  static String get graphqlUrl => '$apiUrl/graphql';
}
