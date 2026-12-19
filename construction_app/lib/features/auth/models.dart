class AppUser {
  const AppUser({
    required this.id,
    required this.companyId,
    required this.firstName,
    required this.lastName,
    required this.role,
  });

  final String id;
  final String companyId;
  final String firstName;
  final String lastName;
  final String role;

  String get fullName => [firstName, lastName].where((s) => s.isNotEmpty).join(' ');

  factory AppUser.fromJson(Map<String, dynamic> json) => AppUser(
        id: json['id'] as String,
        companyId: json['companyId'] as String,
        firstName: (json['firstName'] ?? '') as String,
        lastName: (json['lastName'] ?? '') as String,
        role: (json['role'] ?? '') as String,
      );
}

class AuthSession {
  const AuthSession({required this.token, required this.refreshToken, required this.user});
  final String token;
  final String refreshToken;
  final AppUser user;
}
