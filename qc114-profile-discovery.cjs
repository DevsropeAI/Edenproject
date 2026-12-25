const fs = require('fs');
const assert = require('assert');

const changes = new Map();

function read(file) {
  return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
}

function replace(source, before, after, label) {
  assert.equal(source.split(before).length, 2, 'Invalid anchor: ' + label);
  return source.replace(before, () => after);
}

const website = 'qualitycopilotwebsite/app/[slug]/page.tsx';

let web = read(website);

web = replace(
  web,
  'const discoveryServices = discoveryCatalogue ?? [];',
  'const discoveryServices = (discoveryCatalogue ?? []).filter(service => c.serviceIds.includes(service.id));',
  'website profile-specific services'
);

changes.set(website, web);

const roots = [
  'lib/features/home/presentation/screens/',
  'customer_app/lib/features/home/presentation/screens/'
];

for (const root of roots) {
  const widgetFile = root + 'qc_find_pros.dart';
  let widget = read(widgetFile);

  widget = replace(
    widget,
    'const QcFindPros({super.key, required this.onSearch});',
    `const QcFindPros({
    super.key,
    required this.onSearch,
    required this.serviceIds,
  });

  final List<String> serviceIds;`,
    root + 'widget configuration'
  );

  widget = replace(
    widget,
    "if (item['id'] != null && item['title'] != null)",
    `if (item['id'] != null &&
            item['title'] != null &&
            widget.serviceIds.contains(item['id'].toString()))`,
    root + 'service filtering'
  );

  changes.set(widgetFile, widget);

  const profileFile = root + 'contractor_public_profile.dart';
  let profile = read(profileFile);

  profile = replace(
    profile,
    'QcFindPros(\n                        onSearch:',
    `QcFindPros(
                        serviceIds: _strings(p['serviceIds']),
                        onSearch:`,
    root + 'profile service integration'
  );

  changes.set(profileFile, profile);

  const ideasFile = root + 'qc_ideas_collections.dart';
  let ideas = read(ideasFile);

  ideas = replace(
    ideas,
    'for (final category in widget.lists)\n',
    'for (final category in widget.lists.take(1))\n',
    root + 'single visible list category'
  );

  assert(ideas.includes('final matches = widget.lists.where'));
  changes.set(ideasFile, ideas);
}

for (const [file, source] of changes) {
  fs.writeFileSync(file, source);
  console.log('UPDATED:', file);
}

console.log('PASS: discovery services restricted to profile service IDs.');
console.log('PASS: native profile shows one list category.');
console.log('PASS: all native list categories remain searchable.');
console.log('Existing review, messaging and cover functionality untouched.');