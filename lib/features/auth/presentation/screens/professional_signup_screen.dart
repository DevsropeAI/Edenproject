import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/network/api_client.dart';

const _green = Color(0xFF173E30);
const _pale = Color(0xFFF1F6F2);
const _ink = Color(0xFF18352A);
const _muted = Color(0xFF5E7167);

ThemeData _professionalTheme() => ThemeData(
  useMaterial3: true,
  colorScheme: ColorScheme.fromSeed(seedColor: _green),
  scaffoldBackgroundColor: Colors.white,
);

class ProfessionalWelcomeScreen extends StatelessWidget {
  const ProfessionalWelcomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Theme(
      data: _professionalTheme(),
      child: Scaffold(
        backgroundColor: _pale,
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 520),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Container(
                      padding: const EdgeInsets.fromLTRB(24, 38, 24, 30),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(28),
                        gradient: const LinearGradient(
                          colors: [_green, Color(0xFF2C634A)],
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                        ),
                      ),
                      child: const Column(
                        children: [
                          Icon(
                            Icons.home_work_outlined,
                            color: Colors.white,
                            size: 76,
                          ),
                          SizedBox(height: 18),
                          Text(
                            'Quality Copilot',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              color: Colors.white,
                              fontSize: 30,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          SizedBox(height: 8),
                          Text(
                            'PROFESSIONAL SERVICES',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              color: Color(0xFFD0E7D5),
                              fontSize: 12,
                              letterSpacing: 2,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          SizedBox(height: 30),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                            children: [
                              Icon(
                                Icons.handyman_outlined,
                                size: 34,
                                color: Color(0xFFD0E7D5),
                              ),
                              Icon(
                                Icons.format_paint_outlined,
                                size: 34,
                                color: Color(0xFFD0E7D5),
                              ),
                              Icon(
                                Icons.construction,
                                size: 34,
                                color: Color(0xFFD0E7D5),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 30),
                    const Text(
                      'Build your business with us.',
                      style: TextStyle(
                        color: _ink,
                        fontSize: 32,
                        height: 1.12,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 12),
                    const Text(
                      'Join our network of service professionals. '
                      'Our team will review your application and contact '
                      'you about the next steps.',
                      style: TextStyle(
                        color: _muted,
                        fontSize: 16,
                        height: 1.5,
                      ),
                    ),
                    const SizedBox(height: 28),
                    FilledButton(
                      key: const ValueKey('professional-signup'),
                      style: FilledButton.styleFrom(
                        backgroundColor: _green,
                        foregroundColor: Colors.white,
                        minimumSize: const Size.fromHeight(56),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                      ),
                      onPressed: () => context.push('/register/contractor'),
                      child: const Text(
                        'Sign up as a professional',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    OutlinedButton(
                      key: const ValueKey('professional-login'),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: _green,
                        minimumSize: const Size.fromHeight(54),
                        side: const BorderSide(color: _green),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                      ),
                      onPressed: () => context.push('/login'),
                      child: const Text(
                        'Log in',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                    const Text(
                      'Already registered? Use your existing login.',
                      textAlign: TextAlign.center,
                      style: TextStyle(color: _muted),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

const _serviceIcons = {
  'electrical': Icons.electrical_services_outlined,
  'hvac': Icons.air,
  'tools': Icons.handyman_outlined,
  'landscaping': Icons.yard_outlined,
  'cleaning': Icons.cleaning_services_outlined,
  'pool': Icons.pool,
  'appliance': Icons.kitchen_outlined,
  'plumbing': Icons.plumbing_outlined,
  'contractor': Icons.construction,
  'carpet': Icons.texture,
  'garage': Icons.garage_outlined,
  'chimney': Icons.fireplace_outlined,
  'pest': Icons.pest_control_outlined,
  'windows': Icons.window_outlined,
  'washing': Icons.water_drop_outlined,
  'snow': Icons.ac_unit,
  'painting': Icons.format_paint_outlined,
  'shop': Icons.storefront_outlined,
};

class _ProfessionalService {
  const _ProfessionalService(this.id, this.title, this.category, this.icon);

  final String id;
  final String title;
  final String category;
  final IconData icon;
}

final _professionalServices =
    FutureProvider.autoDispose<List<_ProfessionalService>>((ref) async {
      final response = await ref.watch(apiClientProvider).get('/services');
      final data = response.data;

      if (data is! List) {
        throw const FormatException('Service catalog unavailable');
      }

      final services = <_ProfessionalService>[];

      for (final row in data) {
        if (row is! Map) continue;

        final id = row['id']?.toString() ?? '';
        final title = row['title']?.toString() ?? '';

        if (id.isEmpty || title.isEmpty) continue;

        services.add(
          _ProfessionalService(
            id,
            title,
            (row['categoryName'] ?? row['service_category'] ?? '').toString(),
            _serviceIcons[row['iconKey']] ?? Icons.home_repair_service_outlined,
          ),
        );
      }

      services.sort(
        (a, b) => a.title.toLowerCase().compareTo(b.title.toLowerCase()),
      );

      return services;
    });

class ProfessionalSignupScreen extends ConsumerStatefulWidget {
  const ProfessionalSignupScreen({super.key});

  @override
  ConsumerState<ProfessionalSignupScreen> createState() =>
      _ProfessionalSignupScreenState();
}

class _ProfessionalSignupScreenState
    extends ConsumerState<ProfessionalSignupScreen> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();

  final Set<String> _selected = {};

  String? _error;

  bool _busy = false;
  bool _submitted = false;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _phone.dispose();
    super.dispose();
  }

  Future<void> _submit(List<_ProfessionalService> catalog) async {
    if (_busy || !(_form.currentState?.validate() ?? false)) return;

    final available = catalog.map((service) => service.id).toSet();

    if (_selected.isEmpty || !_selected.every(available.contains)) {
      setState(() {
        _error = 'Select at least one currently available service.';
      });
      return;
    }

    setState(() {
      _busy = true;
      _error = null;
    });

    try {
      final response = await ref
          .read(apiClientProvider)
          .post(
            '/subcontractor-applications',
            data: {
              'name': _name.text.trim(),
              'email': _email.text.trim(),
              'phone': _phone.text.trim().isEmpty ? null : _phone.text.trim(),
              'serviceIds': _selected.toList(),
            },
          );

      if (response.data is! Map || response.data['received'] != true) {
        throw const FormatException('Application not confirmed');
      }

      if (mounted) {
        setState(() => _submitted = true);
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _error =
              'Could not submit your application. '
              'Check your connection and selected services, then try again.';
        });
      }
    } finally {
      if (mounted) {
        setState(() => _busy = false);
      }
    }
  }

  String? _validatePhone(String? value) {
    final text = value?.trim() ?? '';

    if (text.isEmpty) return null;

    final digits = text.replaceAll(RegExp(r'\D'), '');

    if (!RegExp(r'^[+\d().\s-]+$').hasMatch(text) ||
        digits.length < 7 ||
        digits.length > 15) {
      return 'Enter a valid phone number or leave it blank.';
    }

    return null;
  }

  InputDecoration _decoration(String label, IconData icon) {
    return InputDecoration(
      labelText: label,
      prefixIcon: Icon(icon),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
    );
  }

  Widget _servicePicker(List<_ProfessionalService> services) => ListTile(
    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
    tileColor: _pale,
    leading: const Icon(Icons.home_repair_service_outlined, color: _green),
    title: const Text('Select services'),
    subtitle: Text('${_selected.length} selected'),
    trailing: const Icon(Icons.chevron_right),
    onTap: _busy ? null : () => _openServicePicker(services),
  );

  Future<void> _openServicePicker(List<_ProfessionalService> services) {
    var query = '';
    return Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        fullscreenDialog: true,
        builder: (_) => StatefulBuilder(
          builder: (context, refresh) {
            final visible = services
                .where(
                  (service) => '${service.title} ${service.category}'
                      .toLowerCase()
                      .contains(query),
                )
                .toList();
            return Theme(
              data: _professionalTheme(),
              child: Scaffold(
                appBar: AppBar(
                  leading: const CloseButton(),
                  title: const Text('Select services'),
                ),
                body: SafeArea(
                  child: Column(
                    children: [
                      Padding(
                        padding: const EdgeInsets.fromLTRB(16, 8, 16, 10),
                        child: TextField(
                          onChanged: (value) =>
                              refresh(() => query = value.trim().toLowerCase()),
                          decoration: _decoration(
                            'Search professional services',
                            Icons.search,
                          ),
                        ),
                      ),
                      Text('${_selected.length} selected · Up to 50'),
                      Expanded(
                        child: visible.isEmpty
                            ? const Center(child: Text('No matching services'))
                            : ListView.separated(
                                itemCount: visible.length,
                                separatorBuilder: (_, _) =>
                                    const Divider(height: 1, indent: 56),
                                itemBuilder: (_, index) {
                                  final service = visible[index];
                                  final selected = _selected.contains(
                                    service.id,
                                  );
                                  return CheckboxListTile(
                                    key: ValueKey('service-${service.id}'),
                                    secondary: Icon(
                                      service.icon,
                                      color: _green,
                                    ),
                                    title: Text(service.title),
                                    value: selected,
                                    onChanged:
                                        !selected && _selected.length >= 50
                                        ? null
                                        : (checked) {
                                            setState(() {
                                              if (checked == true) {
                                                _selected.add(service.id);
                                              } else {
                                                _selected.remove(service.id);
                                              }
                                            });
                                            refresh(() {});
                                          },
                                  );
                                },
                              ),
                      ),
                    ],
                  ),
                ),
              ),
            );
          },
        ),
      ),
    );
  }

  Widget _success() {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(30),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Icon(Icons.check_circle_outline, color: _green, size: 82),
          const SizedBox(height: 24),
          const Text(
            'Application received',
            textAlign: TextAlign.center,
            style: TextStyle(
              color: _ink,
              fontSize: 29,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 12),
          const Text(
            'Thank you for applying. Our team will review your selected '
            'services and contact you to complete your profile.',
            textAlign: TextAlign.center,
            style: TextStyle(height: 1.5, color: _muted),
          ),
          const SizedBox(height: 26),
          FilledButton(
            onPressed: () => context.go('/welcome'),
            child: const Text('Back to welcome'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final catalog = ref.watch(_professionalServices);

    return Theme(
      data: _professionalTheme(),
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Quality Copilot'),
          leading: IconButton(
            icon: const Icon(Icons.arrow_back),
            onPressed: _busy ? null : () => context.go('/welcome'),
          ),
        ),
        body: SafeArea(
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 600),
              child: _submitted
                  ? _success()
                  : SingleChildScrollView(
                      padding: const EdgeInsets.fromLTRB(24, 20, 24, 32),
                      child: Form(
                        key: _form,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            const Text(
                              'Join our professional network',
                              style: TextStyle(
                                color: _ink,
                                fontSize: 29,
                                fontWeight: FontWeight.w800,
                                height: 1.15,
                              ),
                            ),
                            const SizedBox(height: 12),
                            const Text(
                              'Share your contact details and the services '
                              'you provide. We will contact you.',
                              style: TextStyle(
                                color: _muted,
                                height: 1.45,
                                fontSize: 15,
                              ),
                            ),
                            const SizedBox(height: 26),
                            TextFormField(
                              key: const ValueKey('application-name'),
                              controller: _name,
                              enabled: !_busy,
                              maxLength: 100,
                              textCapitalization: TextCapitalization.words,
                              decoration: _decoration(
                                'Full name *',
                                Icons.person_outline,
                              ),
                              validator: (value) =>
                                  (value?.trim().isEmpty ?? true)
                                  ? 'Enter your name.'
                                  : null,
                            ),
                            const SizedBox(height: 10),
                            TextFormField(
                              key: const ValueKey('application-email'),
                              controller: _email,
                              enabled: !_busy,
                              maxLength: 254,
                              keyboardType: TextInputType.emailAddress,
                              decoration: _decoration(
                                'Email address *',
                                Icons.email_outlined,
                              ),
                              validator: (value) =>
                                  RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$')
                                      .hasMatch(value?.trim() ?? '')
                                  ? null
                                  : 'Enter a valid email address.',
                            ),
                            const SizedBox(height: 10),
                            TextFormField(
                              key: const ValueKey('application-phone'),
                              controller: _phone,
                              enabled: !_busy,
                              maxLength: 35,
                              keyboardType: TextInputType.phone,
                              decoration: _decoration(
                                'Phone number (optional)',
                                Icons.phone_outlined,
                              ),
                              validator: _validatePhone,
                            ),
                            const SizedBox(height: 16),
                            const Text(
                              'Professional services *',
                              style: TextStyle(
                                color: _ink,
                                fontSize: 17,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            const SizedBox(height: 6),
                            const Text(
                              'Select all services that apply.',
                              style: TextStyle(color: _muted),
                            ),
                            const SizedBox(height: 10),
                            catalog.when(
                              loading: () => const Padding(
                                padding: EdgeInsets.all(20),
                                child: Center(
                                  child: CircularProgressIndicator(),
                                ),
                              ),
                              error: (_, _) => Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Text('Could not load services.'),
                                  TextButton(
                                    onPressed: _busy
                                        ? null
                                        : () => ref.invalidate(
                                            _professionalServices,
                                          ),
                                    child: const Text('Reload services'),
                                  ),
                                ],
                              ),
                              data: _servicePicker,
                            ),
                            if (_error != null)
                              Padding(
                                padding: const EdgeInsets.only(top: 14),
                                child: Text(
                                  _error!,
                                  style: const TextStyle(
                                    color: Color(0xFFB42318),
                                  ),
                                ),
                              ),
                            const SizedBox(height: 24),
                            FilledButton(
                              key: const ValueKey(
                                'submit-professional-application',
                              ),
                              style: FilledButton.styleFrom(
                                backgroundColor: _green,
                                foregroundColor: Colors.white,
                                minimumSize: const Size.fromHeight(54),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(12),
                                ),
                              ),
                              onPressed:
                                  _busy ||
                                      catalog.asData == null ||
                                      catalog.asData!.value.isEmpty
                                  ? null
                                  : () => _submit(catalog.asData!.value),
                              child: _busy
                                  ? const SizedBox.square(
                                      dimension: 22,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2,
                                        color: Colors.white,
                                      ),
                                    )
                                  : const Text(
                                      'Submit application',
                                      style: TextStyle(
                                        fontSize: 16,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                            ),
                            const SizedBox(height: 14),
                            const Text(
                              'Our team will review your application. '
                              'Submitting does not create a login account.',
                              textAlign: TextAlign.center,
                              style: TextStyle(color: _muted, fontSize: 12),
                            ),
                          ],
                        ),
                      ),
                    ),
            ),
          ),
        ),
      ),
    );
  }
}
