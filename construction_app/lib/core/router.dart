import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../features/auth/auth_controller.dart';
import '../features/auth/join_screen.dart';
import '../features/auth/login_screen.dart';
import '../features/auth/splash_screen.dart';
import '../features/auth/unlock_screen.dart';
import '../features/home/home_shell.dart';
import '../features/projects/project_detail_screen.dart';
import '../features/reports/report_form_screen.dart';
import '../features/reports/daily_report_form_screen.dart';
import '../features/reports/incident_form_screen.dart';
import '../features/attendance/attendance_screen.dart';
import '../features/inspections/inspections_screen.dart';
import '../features/inspections/inspection_perform_screen.dart';
import '../features/stores/stores_screen.dart';
import '../features/notifications/notification_settings_screen.dart';
import '../features/sync/pending_screen.dart';
import '../features/review/review_queue_screen.dart';
import '../features/review/report_review_screen.dart';
import '../features/documents/documents_screen.dart';
import '../features/documents/document_detail_screen.dart';
import '../features/compliance/compliance_screen.dart';
import '../features/hse/hse_field_screen.dart';

final routerProvider = Provider<GoRouter>((ref) {
  // Listenable that the router watches when the session changes.
  final refresh = ValueNotifier<int>(0);
  ref.listen(authControllerProvider, (_, _) => refresh.value++);
  ref.onDispose(refresh.dispose);

  return GoRouter(
    initialLocation: '/splash',
    refreshListenable: refresh,
    redirect: (context, state) {
      final status = ref.read(authControllerProvider).status;
      final loc = state.matchedLocation;
      const publicRoutes = {'/login', '/join'};

      if (status == AuthStatus.loading) return loc == '/splash' ? null : '/splash';
      if (status == AuthStatus.locked) return loc == '/unlock' ? null : '/unlock';
      if (status == AuthStatus.signedOut) {
        return publicRoutes.contains(loc) ? null : '/login';
      }
      if (loc == '/splash' || loc == '/unlock' || publicRoutes.contains(loc)) {
        return '/';
      }
      return null;
    },
    routes: [
      GoRoute(path: '/splash', builder: (_, _) => const SplashScreen()),
      GoRoute(path: '/login', builder: (_, _) => const LoginScreen()),
      GoRoute(
        path: '/join',
        builder: (_, state) =>
            JoinScreen(initialCode: state.uri.queryParameters['code'] ?? ''),
      ),
      GoRoute(path: '/unlock', builder: (_, _) => const UnlockScreen()),
      GoRoute(path: '/', builder: (_, _) => const HomeShell()),
      GoRoute(
        path: '/project/:id',
        builder: (_, state) =>
            ProjectDetailScreen(id: state.pathParameters['id']!),
      ),
      GoRoute(path: '/attendance', builder: (_, _) => const AttendanceScreen()),
      GoRoute(path: '/inspections', builder: (_, _) => const InspectionsScreen()),
      GoRoute(path: '/stores', builder: (_, _) => const StoresScreen()),
      GoRoute(path: '/compliance', builder: (_, _) => const ComplianceScreen()),
      GoRoute(path: '/hse-field', builder: (_, _) => const HseFieldScreen()),
      GoRoute(path: '/pending', builder: (_, _) => const PendingScreen()),
      GoRoute(path: '/review', builder: (_, _) => const ReviewQueueScreen()),
      GoRoute(
        path: '/documents/:projectId',
        builder: (_, state) =>
            DocumentsScreen(projectId: state.pathParameters['projectId']!),
      ),
      GoRoute(
        path: '/document',
        builder: (_, state) {
          final extra = state.extra as Map<String, dynamic>?;
          if (extra == null) {
            return Scaffold(
              appBar: AppBar(),
              body: const Center(child: Text('Open a document from the list')),
            );
          }
          return DocumentDetailScreen(
            projectId: extra['projectId'] as String,
            document: extra['document'] as Map<String, dynamic>,
          );
        },
      ),
      GoRoute(
        path: '/review/:id',
        builder: (_, state) => ReportReviewScreen(id: state.pathParameters['id']!),
      ),
      GoRoute(
        path: '/notification-settings',
        builder: (_, _) => const NotificationSettingsScreen(),
      ),
      GoRoute(
        path: '/inspection',
        builder: (_, state) => InspectionPerformScreen(
          inspection: (state.extra as Map<String, dynamic>?) ?? const {},
        ),
      ),
      GoRoute(
        path: '/incident/:projectId',
        builder: (_, state) => IncidentFormScreen(
          projectId: state.pathParameters['projectId']!,
        ),
      ),
      GoRoute(
        path: '/daily-report/:projectId',
        builder: (_, state) => DailyReportFormScreen(
          projectId: state.pathParameters['projectId']!,
        ),
      ),
      GoRoute(
        path: '/report/:taskId',
        builder: (_, state) => ReportFormScreen(
          taskId: state.pathParameters['taskId']!,
          projectId: state.uri.queryParameters['projectId'] ?? '',
          taskTitle: state.uri.queryParameters['title'] ?? '',
        ),
      ),
    ],
  );
});
