import 'contractor_task_dates.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'contractor_workspace.dart';

Color contractorStatusColor(dynamic value) {
  final raw = value is String ? value.replaceFirst('#', '') : 'D6B34B';
  return Color(0xFF000000 | (int.tryParse(raw, radix: 16) ?? 0xD6B34B));
}

class ContractorDashboard extends ConsumerStatefulWidget {
  const ContractorDashboard({super.key, required this.onOpen});
  final ValueChanged<String> onOpen;
  @override
  ConsumerState<ContractorDashboard> createState() =>
      _ContractorDashboardState();
}

class _ContractorDashboardState extends ConsumerState<ContractorDashboard> {
  String _search = '';
  @override
  Widget build(BuildContext context) => ref
      .watch(contractorWorkspaceProvider)
      .when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (_, _) => Center(
          child: TextButton(
            onPressed: () => ref.invalidate(contractorWorkspaceProvider),
            child: const Text('Could not load workspace. Retry'),
          ),
        ),
        data: (records) {
          final filtered = records
              .where(
                (r) => '${r['title']} ${r['customerName']}'
                    .toLowerCase()
                    .contains(_search.toLowerCase()),
              )
              .toList();
          final projects = filtered
                  .where((r) => r['stage'] == 'project')
                  .toList(),
              leads = filtered.where((r) => r['stage'] == 'lead').toList();
          final estimates = filtered
              .where((r) => r['quotation'] is Map)
              .toList();
          final tasks = [
            for (final r in filtered)
              for (final t in (r['tasks'] as List? ?? []))
                if (!['completed', 'cancelled'].contains(t['status']) &&
                    contractorAssignedDay(Map<String, dynamic>.from(t)) != null)
                  {'record': r, 'task': t},
          ];
          tasks.sort(
            (a, b) =>
                contractorAssignedDay(
                  Map<String, dynamic>.from(a['task'] as Map),
                )!.compareTo(
                  contractorAssignedDay(
                    Map<String, dynamic>.from(b['task'] as Map),
                  )!,
                ),
          );
          Widget recordsCard(
            String title,
            List<Map<String, dynamic>> items,
            IconData icon,
          ) => _DashboardCard(
            title: '$title (${items.length})',
            onOpen: () => widget.onOpen(title),
            child: items.isEmpty
                ? Padding(
                    padding: const EdgeInsets.all(16),
                    child: Text(
                      'No ${title.toLowerCase()} assigned yet.',
                      style: const TextStyle(fontSize: 12, color: Colors.grey),
                    ),
                  )
                : Column(
                    children: [
                      for (final r in items.take(3))
                        InkWell(
                          onTap: () => Navigator.push(
                            context,
                            MaterialPageRoute<void>(
                              builder: (_) =>
                                  ContractorWorkDetail(recordId: '${r['id']}'),
                            ),
                          ),
                          child: Container(
                            margin: const EdgeInsets.only(bottom: 9),
                            padding: const EdgeInsets.all(13),
                            decoration: BoxDecoration(
                              color: const Color(0xFFF7F7F4),
                              border: Border(
                                left: BorderSide(
                                  color: contractorStatusColor(
                                    r['statusColor'],
                                  ),
                                  width: 4,
                                ),
                              ),
                            ),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        '${r['title']}',
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w700,
                                          fontSize: 14,
                                        ),
                                      ),
                                      const SizedBox(height: 7),
                                      Text(
                                        '${r['customerName']}',
                                        style: const TextStyle(
                                          fontSize: 12,
                                          color: Color(0xFF73776E),
                                        ),
                                      ),
                                      const SizedBox(height: 5),
                                      Text(
                                        '${r['workflowStatus'] ?? (r['stage'] == 'project' ? 'Open' : 'New')}',
                                        style: const TextStyle(
                                          fontSize: 11,
                                          color: Color(0xFF888B83),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                const Icon(
                                  Icons.chevron_right,
                                  size: 18,
                                  color: Colors.grey,
                                ),
                              ],
                            ),
                          ),
                        ),
                    ],
                  ),
          );
          final work = Column(
            children: [
              recordsCard('Projects', projects, Icons.construction),
              recordsCard('Leads', leads, Icons.contact_page),
              recordsCard('Estimates', estimates, Icons.calculate),
            ],
          );
          final tools = Column(
            children: [
              _DashboardCard(
                title: 'Your workspace',
                child: GridView.count(
                  crossAxisCount: 3,
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  childAspectRatio: 1,
                  children: [
                    for (final entry in <(String, IconData)>[
                      ('Projects', Icons.construction),
                      ('Leads', Icons.contact_page),
                      ('Estimates', Icons.calculate),
                      ('Tasks', Icons.format_list_bulleted),
                      ('Schedule', Icons.segment),
                      ('Profile', Icons.account_circle),
                    ])
                      InkWell(
                        onTap: () => widget.onOpen(entry.$1),
                        borderRadius: BorderRadius.circular(9),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Container(
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(
                                color: const Color(0xFFF7F7F4),
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Icon(
                                entry.$2,
                                color: const Color(0xFF30332D),
                                size: 25,
                              ),
                            ),
                            const SizedBox(height: 8),
                            Text(
                              entry.$1,
                              style: const TextStyle(fontSize: 11),
                            ),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
              _DashboardCard(
                title: 'Upcoming tasks (${tasks.length})',
                onOpen: () => widget.onOpen('Tasks'),
                child: tasks.isEmpty
                    ? const Padding(
                        padding: EdgeInsets.all(20),
                        child: Text(
                          'Nothing starting or due at this time.',
                          style: TextStyle(fontSize: 12, color: Colors.grey),
                        ),
                      )
                    : Column(
                        children: [
                          for (final item in tasks.take(4))
                            ListTile(
                              dense: true,
                              contentPadding: EdgeInsets.zero,
                              leading: const Icon(
                                Icons.radio_button_unchecked,
                                size: 22,
                              ),
                              title: Text(
                                '${(item['task'] as Map)['title']}',
                                style: const TextStyle(fontSize: 13),
                              ),
                              subtitle: Text(
                                '${(item['record'] as Map)['title']}\nAssigned: ${contractorAssignedDateLabel(Map<String, dynamic>.from(item['task'] as Map))}',
                                style: const TextStyle(fontSize: 11),
                              ),
                              onTap: () => Navigator.push(
                                context,
                                MaterialPageRoute<void>(
                                  builder: (_) => ContractorWorkDetail(
                                    recordId:
                                        '${(item['record'] as Map)['id']}',
                                  ),
                                ),
                              ),
                            ),
                        ],
                      ),
              ),
            ],
          );
          return RefreshIndicator(
            onRefresh: () async {
              ref.invalidate(contractorWorkspaceProvider);
              try {
                await ref.read(contractorWorkspaceProvider.future);
              } catch (_) {}
            },
            child: SingleChildScrollView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.all(16),
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 1180),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      TextField(
                        decoration: InputDecoration(
                          hintText: 'Search your workspace',
                          prefixIcon: const Icon(Icons.search),
                          filled: true,
                          fillColor: const Color(0xFFF7F7F4),
                          isDense: true,
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(24),
                            borderSide: const BorderSide(
                              color: Color(0xFFE5E7E1),
                            ),
                          ),
                        ),
                        onChanged: (s) => setState(() => _search = s),
                      ),
                      const Padding(
                        padding: EdgeInsets.symmetric(vertical: 16),
                        child: Text(
                          'Assigned to you · Managed by admin',
                          style: TextStyle(
                            fontSize: 11,
                            color: Color(0xFF8B8F85),
                          ),
                        ),
                      ),
                      LayoutBuilder(
                        builder: (context, c) => c.maxWidth >= 850
                            ? Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Expanded(flex: 3, child: work),
                                  const SizedBox(width: 20),
                                  Expanded(flex: 2, child: tools),
                                ],
                              )
                            : Column(
                                children: [
                                  tools.children.first,
                                  work,
                                  ...tools.children.skip(1),
                                ],
                              ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          );
        },
      );
}

class _DashboardCard extends StatelessWidget {
  const _DashboardCard({required this.title, required this.child, this.onOpen});
  final String title;
  final Widget child;
  final VoidCallback? onOpen;
  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    margin: const EdgeInsets.only(bottom: 16),
    padding: const EdgeInsets.all(15),
    decoration: BoxDecoration(
      color: Colors.white,
      border: Border.all(color: const Color(0xFFDFE2D9)),
      borderRadius: BorderRadius.circular(10),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        InkWell(
          onTap: onOpen,
          child: Row(
            children: [
              Expanded(
                child: Text(
                  title,
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              if (onOpen != null) const Icon(Icons.chevron_right, size: 19),
            ],
          ),
        ),
        const SizedBox(height: 16),
        Material(color: Colors.transparent, child: child),
      ],
    ),
  );
}
