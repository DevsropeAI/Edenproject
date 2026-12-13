class AppConfig {
  static const String appName = 'Quality Copilot';
  static const _configuredUrl = String.fromEnvironment('EDEN_API_URL');

  static String get apiBaseUrl => _configuredUrl.isNotEmpty
  // ? 'http://172.16.1.2:3001/api'
  //     : 'http://localhost:3001/api';
      ? _configuredUrl
      : 'https://backend.qualitycopilot.ca/api';
}
