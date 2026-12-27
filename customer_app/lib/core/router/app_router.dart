import '../../features/home/presentation/screens/customer_discovery.dart';
import '../../features/home/presentation/screens/customer_shop.dart';
import '../../features/home/presentation/screens/customer_project_feed.dart';
import '../../features/home/presentation/screens/customer_pros.dart';
import '../../features/home/presentation/screens/contractor_public_profile.dart';
import '../../features/home/presentation/screens/published_projects.dart';
import '../../features/home/presentation/screens/contractor_workspace.dart';
import '../../features/home/presentation/screens/contractor_business_screen.dart';
import '../../features/home/presentation/screens/notification_inbox.dart';
import '../../features/home/marketplace.dart';
import '../../features/home/presentation/screens/service_question_wizard.dart';
import '../../features/home/presentation/screens/customer_inspiration_home.dart';
import '../../features/home/presentation/screens/explore_services_screen.dart';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../features/auth/providers/auth_provider.dart';
import '../../features/auth/domain/auth_state.dart';

import '../../features/home/presentation/screens/account_extras_screen.dart';

import '../../features/home/presentation/screens/integration_demo_screen.dart';

import '../../features/home/presentation/screens/profile_tools.dart';

import '../../features/home/presentation/screens/demo_settings_screen.dart';

import '../../features/auth/presentation/screens/account_form_screen.dart';

import '../../features/auth/presentation/screens/onboarding_screen.dart';
import '../../features/auth/presentation/screens/login_screen.dart';
import '../../features/auth/presentation/screens/customer_register_screen.dart';
import '../../features/home/presentation/screens/customer_home_screen.dart';
import '../../features/home/presentation/screens/contractor_home_screen.dart';

import '../../features/home/presentation/screens/marketplace_screens.dart';

final appRouterProvider = Provider<GoRouter>((ref) {
  final refresh = ValueNotifier(0);
  String? returnTo;
  ref.listen(authProvider, (_, _) => refresh.value++);
  final router = GoRouter(
    refreshListenable: refresh,
    redirect: (context, state) {
      final path = state.uri.path;

      final authPage = [
        '/login',
        '/onboarding',
        '/reset-password',
        '/register/customer',
      ].contains(path);
      final browse =
          [
            '/',
            '/customer-home',
            '/ideas',
            '/stories',
            '/shop',
            '/training',
            '/projects',
            '/service-search',
            '/pros',
            '/pros/results',
            '/explore-services',
          ].contains(path) ||
          path.startsWith('/home-post/') ||
          path.startsWith('/ideas/') ||
          path.startsWith('/projects/') ||
          path.startsWith('/shop/') ||
          path.startsWith('/feed-project/') ||
          path.startsWith('/pros/profile/');
      final role = ref
          .read(authProvider)
          .maybeWhen(authenticated: (user) => user.role, orElse: () => null);
      if (path == '/') return '/customer-home';
      if (path == '/contractor-home' ||
          path.startsWith('/contractor-') ||
          path.startsWith('/job-details/') ||
          path == '/verification')
        return '/customer-home';
      if (role == null) {
        if (browse || authPage) return null;
        returnTo = state.uri.toString();
        return '/login?from=' + Uri.encodeComponent(returnTo!);
      }
      if (role != 'customer' && !browse && !authPage) return '/customer-home';
      if (authPage) {
        final destination =
            returnTo ?? state.uri.queryParameters['from'] ?? '/customer-home';
        returnTo = null;
        return destination.startsWith('/') &&
                !destination.startsWith('//') &&
                !destination.startsWith('/login') &&
                !destination.startsWith('/register')
            ? destination
            : '/customer-home';
      }
      return null;
    },
    initialLocation: '/customer-home',
    routes: [
      GoRoute(
        path: '/feed-project/:id',
        builder: (_, state) => CustomerFeaturedProject(
          postId: int.tryParse(state.pathParameters['id']!) ?? 0,
          photoId: state.uri.queryParameters['photo'],
        ),
      ),
      GoRoute(path: '/shop', builder: (_, _) => const CustomerShop()),
      GoRoute(
        path: '/shop/:id',
        builder: (_, state) =>
            CustomerMaterialDetails(id: state.pathParameters['id']!),
      ),
      GoRoute(path: '/training', builder: (_, _) => const CustomerTraining()),
      GoRoute(
        path: '/projects',
        builder: (_, _) => const PublishedProjectsScreen(),
      ),
      GoRoute(
        path: '/projects/:slug',
        builder: (_, state) =>
            PublishedProjectsScreen(slug: state.pathParameters['slug']),
      ),
      GoRoute(path: '/', redirect: (_, _) => '/customer-home'),
      GoRoute(path: '/ideas', builder: (_, _) => const ProjectIdeasScreen()),
      GoRoute(
        path: '/ideas/:category',
        builder: (_, state) =>
            ProjectIdeasScreen(categorySlug: state.pathParameters['category']),
      ),
      GoRoute(
        path: '/stories',
        builder: (_, _) => const CustomerDiscovery(section: 'Stories'),
      ),
      GoRoute(
        path: '/contractor-business',
        builder: (context, state) => const ContractorBusinessScreen(),
      ),
      GoRoute(
        path: '/contractor-work/:id',
        builder: (context, state) =>
            ContractorWorkDetail(recordId: state.pathParameters['id']!),
      ),
      GoRoute(
        path: '/notifications',
        builder: (context, state) => const NotificationInboxScreen(),
      ),
      GoRoute(
        path: '/quotations/:id',
        builder: (context, state) => QuotationDetailScreen(
          id: int.tryParse(state.pathParameters['id'] ?? '') ?? 0,
        ),
      ),
      GoRoute(
        path: '/account/:section',
        builder: (context, state) {
          final section = AccountSection.values
              .where((value) => value.name == state.pathParameters['section'])
              .firstOrNull;
          return section == null
              ? const ProfileScreen()
              : AccountExtrasScreen(section: section);
        },
      ),
      GoRoute(
        path: '/integration-demo',
        builder: (context, state) => const IntegrationDemoScreen(),
      ),
      GoRoute(
        path: '/reset-password',
        builder: (context, state) =>
            const AccountFormScreen(mode: AuthMode.reset),
      ),
      GoRoute(
        path: '/onboarding',
        builder: (context, state) => const OnboardingScreen(),
      ),
      GoRoute(path: '/login', builder: (context, state) => const LoginScreen()),
      GoRoute(
        path: '/register/customer',
        builder: (context, state) => const CustomerRegisterScreen(),
      ),
      GoRoute(
        path: '/register/contractor',
        redirect: (context, state) => '/login',
      ),
      GoRoute(
        path: '/request-service/:service',
        builder: (context, state) => DirectServiceRequestScreen(
          service: state.extra is Service
              ? state.extra as Service
              : Service.fromId(state.pathParameters['service']!),
        ),
      ),
      GoRoute(
        path: '/service-search',
        builder: (context, state) => const ServiceSearchScreen(),
      ),
      GoRoute(
        path: '/pros',
        builder: (context, state) => const ProsServicesScreen(),
      ),
      GoRoute(
        path: '/pros/results',
        builder: (context, state) => ProsResultsScreen(
          key: ValueKey(state.uri),
          initialService: state.uri.queryParameters['service'] ?? '',
          initialArea: state.uri.queryParameters['area'] ?? '',
        ),
      ),
      GoRoute(
        path: '/pros/profile/:slug',
        builder: (context, state) =>
            PublishedContractorProfile(slug: state.pathParameters['slug']!),
      ),
      GoRoute(
        path: '/saved-ideas',
        builder: (context, state) => const SavedHomeScreen(),
      ),
      GoRoute(
        path: '/home-post/:id',
        builder: (context, state) => HomePostScreen(
          id: int.tryParse(state.pathParameters['id'] ?? '') ?? 0,
        ),
      ),
      GoRoute(
        path: '/explore-services',
        builder: (context, state) => const ExploreServicesScreen(),
      ),
      GoRoute(
        path: '/customer-overview',
        builder: (context, state) => const CustomerHomeScreen(),
      ),
      GoRoute(
        path: '/customer-home',
        builder: (context, state) => const CustomerDiscovery(),
      ),
      GoRoute(
        path: '/contractor-home',
        builder: (context, state) => const ContractorHomeScreen(),
      ),
      GoRoute(
        path: '/properties',
        builder: (context, state) =>
            PropertiesScreen(service: state.extra as Service?),
      ),
      GoRoute(
        path: '/booking/:id',
        builder: (context, state) => BookingScreen(
          propertyId: int.tryParse(state.pathParameters['id']!),
          service: state.extra as Service?,
        ),
      ),
      GoRoute(
        path: '/bookings',
        builder: (context, state) => const BookingListScreen(),
      ),
      GoRoute(
        path: '/bookings/:id',
        builder: (context, state) =>
            BookingDetailsScreen(id: int.tryParse(state.pathParameters['id']!)),
      ),
      GoRoute(
        path: '/job-details/:id',
        builder: (context, state) => BookingDetailsScreen(
          id: int.tryParse(state.pathParameters['id']!),
          contractor: true,
        ),
      ),
      GoRoute(
        path: '/chat/:id',
        builder: (context, state) => ChatScreen(
          id: int.tryParse(state.pathParameters['id']!),
          contractor: ref
              .read(authProvider)
              .maybeWhen(
                authenticated: (user) => user.role == 'contractor',
                orElse: () => false,
              ),
        ),
      ),
      GoRoute(
        path: '/settings/:section',
        builder: (context, state) {
          final section = SettingsSection.values
              .where(
                (section) => section.name == state.pathParameters['section'],
              )
              .firstOrNull;
          return section == null
              ? const ProfileScreen()
              : DemoSettingsScreen(section: section);
        },
      ),
      GoRoute(
        path: '/profile/edit',
        builder: (context, state) => const EditProfileScreen(),
      ),
      GoRoute(
        path: '/verification',
        builder: (context, state) => const VerificationScreen(),
      ),
      GoRoute(
        path: '/profile',
        builder: (context, state) => ProfileScreen(
          contractor: ref
              .read(authProvider)
              .maybeWhen(
                authenticated: (user) => user.role == 'contractor',
                orElse: () => false,
              ),
        ),
      ),
    ],
  );
  ref.onDispose(() {
    router.dispose();
    refresh.dispose();
  });
  return router;
});
