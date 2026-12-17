import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/api_client.dart';
import '../../../auth/providers/auth_provider.dart';
import '../../../auth/domain/auth_state.dart';

final teamMemberProfileProvider =
    FutureProvider.autoDispose<Map<String, dynamic>>((ref) async {
      final accountId = ref
          .watch(authProvider)
          .maybeWhen(authenticated: (user) => user.id, orElse: () => null);

      if (accountId == null) {
        throw StateError('Sign in to view your profile.');
      }

      final response = await ref.watch(apiClientProvider).get('/team-profile');

      return Map<String, dynamic>.from(response.data as Map);
    });

class TeamMemberProfile extends ConsumerWidget {
  const TeamMemberProfile({super.key, this.embedded = false});

  final bool embedded;

  static const accent = Color(0xFFD6B34B);

  Widget _detail(
    BuildContext context,
    IconData icon,
    String label,
    String value,
  ) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 42,
            height: 42,
            decoration: BoxDecoration(
              color: accent.withValues(alpha: .12),
              borderRadius: BorderRadius.circular(12),
            ),
            child: Icon(icon, color: accent, size: 21),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label, style: Theme.of(context).textTheme.bodySmall),
                const SizedBox(height: 5),
                Text(
                  value.isEmpty ? 'Not specified' : value,
                  style: Theme.of(context).textTheme.titleSmall
                      ?.copyWith(fontWeight: FontWeight.w600),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profile = ref.watch(teamMemberProfileProvider);

    final body = profile.when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (error, stack) => Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.error_outline, size: 42),
              const SizedBox(height: 12),
              const Text('Could not load your team profile.'),
              const SizedBox(height: 12),
              OutlinedButton(
                onPressed: () => ref.invalidate(teamMemberProfileProvider),
                child: const Text('Retry'),
              ),
            ],
          ),
        ),
      ),
      data: (member) {
        final name = '${member['name'] ?? 'Team member'}';
        final title = '${member['jobTitle'] ?? ''}';
        final email = '${member['email'] ?? ''}';
        final department = '${member['department'] ?? ''}';

        final initials = name
            .trim()
            .split(RegExp(r'\s+'))
            .where((part) => part.isNotEmpty)
            .take(2)
            .map((part) => part.substring(0, 1).toUpperCase())
            .join();

        return RefreshIndicator(
          onRefresh: () async {
            ref.invalidate(teamMemberProfileProvider);
            await ref.read(teamMemberProfileProvider.future);
          },
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(18),
            children: [
              Container(
                padding: const EdgeInsets.all(26),
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    colors: [Color(0xFF26382F), Color(0xFF17241E)],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                  borderRadius: BorderRadius.circular(22),
                ),
                child: Column(
                  children: [
                    CircleAvatar(
                      radius: 38,
                      backgroundColor: accent,
                      child: Text(
                        initials.isEmpty ? 'TM' : initials,
                        style: const TextStyle(
                          fontSize: 26,
                          fontWeight: FontWeight.bold,
                          color: Color(0xFF17241E),
                        ),
                      ),
                    ),
                    const SizedBox(height: 18),
                    Text(
                      name,
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 24,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    const SizedBox(height: 5),
                    Text(
                      title,
                      style: const TextStyle(color: accent, fontSize: 15),
                    ),
                    const SizedBox(height: 16),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 8,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: .10),
                        borderRadius: BorderRadius.circular(30),
                      ),
                      child: const Text(
                        'INTERNAL TEAM MEMBER',
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          letterSpacing: 1.1,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 24),
              Text(
                'Account information',
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const SizedBox(height: 8),
              Card(
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 18,
                    vertical: 6,
                  ),
                  child: Column(
                    children: [
                      _detail(context, Icons.person_outline, 'Full name', name),
                      const Divider(height: 1),
                      _detail(
                        context,
                        Icons.email_outlined,
                        'Work email',
                        email,
                      ),
                      const Divider(height: 1),
                      _detail(context, Icons.work_outline, 'Job title', title),
                      const Divider(height: 1),
                      _detail(
                        context,
                        Icons.groups_outlined,
                        'Department',
                        department,
                      ),
                      const Divider(height: 1),
                      _detail(
                        context,
                        Icons.verified_user_outlined,
                        'Account type',
                        'Team member',
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 16),
              const Text(
                'Your administrator manages your team membership. '
                'You can access assigned projects, tasks and schedules '
                'from your existing workspace.',
                textAlign: TextAlign.center,
              ),
            ],
          ),
        );
      },
    );

    if (embedded) return body;

    return Scaffold(
      appBar: AppBar(title: const Text('My profile')),
      body: body,
    );
  }
}
