import 'contractor_time_clock.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../marketplace.dart';
import 'contractor_workspace.dart';
import 'notification_inbox.dart';
import '../../../auth/providers/auth_provider.dart';
import '../../../auth/domain/auth_state.dart';
import 'contractor_dashboard.dart';
import 'contractor_public_profile.dart';
import 'contractor_shop_screen.dart';
import 'contractor_resources_screen.dart';
import 'team_member_profile.dart';

const _ink = Color(0xFF292C29);
const _muted = Color(0xFFA4A395);
const _line = Color(0xFFDADCD3);

/// Contractor workspace styled after the supplied mobile reference.
class ContractorHomeScreen extends ConsumerStatefulWidget {
  const ContractorHomeScreen({super.key});

  @override
  ConsumerState<ContractorHomeScreen> createState() =>
      _ContractorHomeScreenState();
}

class _ContractorHomeScreenState extends ConsumerState<ContractorHomeScreen> {
  bool _signingOut = false;
  Future<void> _signOut() async {
    if (_signingOut) return;
    setState(() => _signingOut = true);
    try {
      await ref.read(authProvider.notifier).logout();
      if (mounted) context.go('/login');
    } catch (_) {
      if (mounted)
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Could not sign out. Please try again.'),
          ),
        );
    } finally {
      if (mounted) setState(() => _signingOut = false);
    }
  }

  int _tab = 0;
  String? _section;
  static const _tabs = ['Home', 'Projects', 'Workspace', 'Leads', 'More'];
  static const _tabIcons = [
    Icons.villa,
    Icons.construction,
    Icons.apps,
    Icons.contact_page,
    Icons.more_horiz,
  ];
  static const _items = <(String, IconData)>[
    ('Profile', Icons.account_circle),
    ('Shop', Icons.shopping_bag_outlined),
    ('Leads', Icons.contact_page),
    ('3D Floor Plans', Icons.school),
    ('Schedule', Icons.segment),
    ('Tasks', Icons.format_list_bulleted),
    ('Estimates', Icons.calculate),
    ('Invoices', Icons.receipt_long),
    ('Time & Expenses', Icons.account_balance_wallet),
    ('Time Clock', Icons.timer),
    ('Mood Boards', Icons.space_dashboard),
    ('Online Payments', Icons.payments),
    ('Clients', Icons.group),
    ('Help', Icons.info),
    ('Library', Icons.local_library_outlined),
    ('Training', Icons.school_outlined),
    ('Sign out', Icons.logout),
  ];

  void _select(int tab) => setState(() {
    _tab = tab;
    _section = null;
  });

  @override
  Widget build(BuildContext context) {
    final theme = ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      fontFamily: 'NunitoSans',
      scaffoldBackgroundColor: Colors.white,
      colorScheme: ColorScheme.fromSeed(seedColor: _muted)
          .copyWith(primary: _ink, surface: Colors.white, onSurface: _ink),
      dividerColor: _line,
    );
    return Theme(
      data: theme,
      child: Scaffold(
        backgroundColor: Colors.white,
        appBar: AppBar(
          backgroundColor: Colors.white,
          surfaceTintColor: Colors.transparent,
          foregroundColor: _ink,
          toolbarHeight: 58,
          automaticallyImplyLeading: false,
          leading: _section == null
              ? null
              : BackButton(onPressed: () => setState(() => _section = null)),
          titleSpacing: 16,
          title: Text(
            _section ?? _tabs[_tab],
            style: const TextStyle(
              fontSize: 20,
              fontWeight: FontWeight.w800,
              letterSpacing: 0,
            ),
          ),
          actions: [
            if (_tab == 1 ||
                _tab == 3 ||
                ['Tasks', 'Schedule', 'Estimates'].contains(_section))
              Consumer(
                builder: (context, ref, _) => IconButton(
                  tooltip: 'Refresh work',
                  onPressed: () => ref.invalidate(contractorWorkspaceProvider),
                  icon: const Icon(Icons.refresh),
                ),
              ),
            const NotificationInboxBell(),
            const SizedBox(width: 4),
            IconButton(
              tooltip: 'Messages',
              onPressed: () => setState(() => _section = 'Messages'),
              icon: const Icon(Icons.mail, color: Color(0xFF7C8077), size: 26),
            ),
            const SizedBox(width: 8),
          ],
          bottom: const PreferredSize(
            preferredSize: Size.fromHeight(1),
            child: Divider(height: 1, thickness: 1, color: Color(0xFFF0F0ED)),
          ),
        ),
        body: _body(),
        bottomNavigationBar: DecoratedBox(
          decoration: const BoxDecoration(
            color: Colors.white,
            border: Border(top: BorderSide(color: Color(0xFFF1F1EE))),
          ),
          child: SafeArea(
            top: false,
            child: SizedBox(
              height: 76,
              child: Row(
                children: [
                  for (var i = 0; i < _tabs.length; i++)
                    Expanded(
                      child: Semantics(
                        selected: i == _tab,
                        button: true,
                        child: InkWell(
                          onTap: () => _select(i),
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Icon(
                                _tabIcons[i],
                                size: 29,
                                color: i == _tab ? _ink : _muted,
                              ),
                              const SizedBox(height: 6),
                              Text(
                                _tabs[i],
                                style: TextStyle(
                                  fontSize: 11,
                                  color: i == _tab
                                      ? _ink
                                      : const Color(0xFF888A83),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  void _openWorkspace(String section) {
    if (section == 'Projects') {
      _select(1);
    } else if (section == 'Leads') {
      _select(3);
    } else {
      setState(() => _section = section);
    }
  }

  Widget _body() {
    if (_section == null && (_tab == 0 || _tab == 2))
      return ContractorDashboard(onOpen: _openWorkspace);
    if (_section == 'Profile') {
      final teamMember = ref
          .watch(authProvider)
          .maybeWhen(
            authenticated: (user) => user.role == 'team_member',
            orElse: () => false,
          );

      return teamMember
          ? const TeamMemberProfile(embedded: true)
          : const ContractorPublicProfile();
    }
    if (_section == 'Schedule') return const ContractorSchedule();
    if (_section == 'Time Clock')
      return const ContractorTimeClock(embedded: true);
    if (['Tasks', 'Schedule', 'Estimates'].contains(_section)) {
      return ContractorWorkList(section: _section!);
    }
    if (_section == 'Messages') return const _ContractorMessages();
    if (_section != null)
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Text(
            'No admin-shared content is available in $_section yet.',
            textAlign: TextAlign.center,
            style: const TextStyle(color: Color(0xFF7B8277), fontSize: 13),
          ),
        ),
      );
    if (_tab == 3) return const ContractorWorkList(section: 'Leads');
    if (_tab == 1) return const ContractorWorkList(section: 'Projects');
    if (_tab != 4) return const SizedBox.expand();
    return LayoutBuilder(
      builder: (context, constraints) {
        // The reference has twelve evenly spaced rows; smaller screens scroll.
        final rowHeight = ((constraints.maxHeight - 16) / _items.length).clamp(
          51.0,
          68.0,
        );
        return ListView.builder(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
          itemCount: _items.length,
          itemBuilder: (context, index) {
            final (label, icon) = _items[index];
            return SizedBox(
              height: rowHeight,
              child: DecoratedBox(
                decoration: const BoxDecoration(
                  border: Border(bottom: BorderSide(color: _line)),
                ),
                child: InkWell(
                  onTap: () {
                    if (label == 'Shop') {
                      Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => const ContractorShopScreen(),
                        ),
                      );
                      return;
                    }
                    if (label == 'Library' || label == 'Training') {
                      Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => ContractorResourcesScreen(
                            training: label == 'Training',
                          ),
                        ),
                      );
                      return;
                    }
                    if (label == 'Sign out') {
                      _signOut();
                      return;
                    }
                    if (label == 'Leads') {
                      _select(3);
                      return;
                    }
                    if (label == 'Help') {
                      context.push('/settings/support');
                      return;
                    }
                    setState(() => _section = label);
                  },
                  child: Row(
                    children: [
                      Icon(icon, size: 17, color: _ink),
                      const SizedBox(width: 9),
                      Expanded(
                        child: Text(
                          label,
                          style: const TextStyle(
                            color: _ink,
                            fontSize: 15,
                            fontWeight: FontWeight.w600,
                            letterSpacing: -0.15,
                          ),
                        ),
                      ),
                      const Icon(Icons.chevron_right, size: 23, color: _ink),
                    ],
                  ),
                ),
              ),
            );
          },
        );
      },
    );
  }
}

class _ContractorMessages extends ConsumerWidget {
  const _ContractorMessages();
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final jobs = ref
        .watch(bookingsProvider)
        .where((job) => !job.declined && job.status != JobStatus.searching)
        .toList();
    if (jobs.isEmpty) return const Center(child: Text('No conversations yet.'));
    return ListView.builder(
      itemCount: jobs.length,
      itemBuilder: (context, index) => ListTile(
        leading: const Icon(Icons.chat_bubble_outline),
        title: Text('${jobs[index].service.label} #${jobs[index].id}'),
        trailing: const Icon(Icons.chevron_right),
        onTap: () => context.push('/chat/${jobs[index].id}'),
      ),
    );
  }
}
