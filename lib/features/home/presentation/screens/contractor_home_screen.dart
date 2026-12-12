import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../marketplace.dart';
import 'contractor_jobs_browser.dart';
import 'contractor_public_profile.dart';
import 'demo_settings_screen.dart';
import 'marketplace_screens.dart' show bookingDateLabel;

const _ink = Color(0xFF292C29);
const _muted = Color(0xFFA4A395);
const _line = Color(0xFFDADCD3);

/// Contractor workspace styled after the supplied mobile reference.
class ContractorHomeScreen extends StatefulWidget {
  const ContractorHomeScreen({super.key});

  @override
  State<ContractorHomeScreen> createState() => _ContractorHomeScreenState();
}

class _ContractorHomeScreenState extends State<ContractorHomeScreen> {
  int _tab = 4;
  String? _section;
  static const _tabs = ['Home', 'Projects', 'Create', 'Leads', 'More'];
  static const _tabIcons = [
    Icons.villa,
    Icons.construction,
    Icons.add_circle,
    Icons.contact_page,
    Icons.more_horiz,
  ];
  static const _items = <(String, IconData)>[
    ('Profile', Icons.account_circle),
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
            IconButton(
              tooltip: 'Notifications',
              onPressed: () => context.push('/notifications'),
              icon: const Icon(
                Icons.notifications,
                color: Color(0xFF7C8077),
                size: 27,
              ),
            ),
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

  Widget _body() {
    if (_section == 'Profile') return const ContractorPublicProfile();
    if (_section == 'Messages') return const _ContractorMessages();
    if (_section != null) return const SizedBox.expand();
    if (_tab == 3) return const _ContractorLeads();
    if (_tab == 1) return const _ContractorProjects();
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

class _ContractorLeads extends ConsumerWidget {
  const _ContractorLeads();
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final available = ref.watch(demoSettingsProvider).available;
    final jobs = ref
        .watch(bookingsProvider)
        .where((job) => !job.declined)
        .toList();
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: ContractorJobsBrowser(
        jobs: jobs,
        available: available,
        onAvailabilityChanged: (value) =>
            ref.read(demoSettingsProvider.notifier).update(available: value),
        onRefresh: () => ref.read(bookingsProvider.notifier).refresh(),
        onOpen: (job) => context.push('/job-details/${job.id}'),
      ),
    );
  }
}

class _ContractorProjects extends ConsumerWidget {
  const _ContractorProjects();
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final jobs = ref
        .watch(bookingsProvider)
        .where(
          (job) =>
              !job.declined &&
              job.status != JobStatus.searching &&
              job.status != JobStatus.cancelled,
        )
        .toList();
    if (jobs.isEmpty) return const Center(child: Text('No projects yet.'));
    return ListView.separated(
      itemCount: jobs.length,
      separatorBuilder: (_, _) => const Divider(height: 1),
      itemBuilder: (context, index) {
        final job = jobs[index];
        return ListTile(
          title: Text(job.service.label),
          subtitle: Text('${bookingDateLabel(job)} · ${job.status.label}'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => context.push('/job-details/${job.id}'),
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
