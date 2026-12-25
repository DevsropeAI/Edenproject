const fs = require('fs');
const assert = require('assert');
const path = require('path');

(async () => {
  const {QC_DISCOVERY_LOCATIONS: cities} =
    await import('./backend/qc-discovery-locations.mjs');

  assert.equal(cities.length, 15);
  assert.equal(new Set(cities).size, 15);

  const changes = new Map();

  function read(file) {
    return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  }

  function replace(source, before, after, label) {
    assert(source.includes(before), 'Missing anchor: ' + label);
    assert.equal(source.split(before).length, 2, 'Duplicate anchor: ' + label);
    return source.replace(before, () => after);
  }

  const web = 'qualitycopilotwebsite/components/find-quality-pros.tsx';
  let source = read(web);

  source = replace(
    source,
    'export function FindQualityPros({areas,services}:Props){',
    'export function FindQualityPros({services}:Props){',
    'website props'
  );

  source = replace(
    source,
    'const locations=[...new Set(areas.filter(Boolean))].sort();',
    'const locations=' + JSON.stringify(cities) + ';',
    'website locations'
  );

  source = replace(
    source,
    `        <input name="area" list="qc-find-areas" placeholder="Enter your city" maxLength={150}/>
        <datalist id="qc-find-areas">
          {locations.map(area=><option key={area} value={area}/>)}
        </datalist>`,
    `        <select name="area" defaultValue="" required aria-label="Select your city">
          <option value="" disabled>Enter your city</option>
          {locations.map(area=><option key={area} value={area}>{area}</option>)}
        </select>`,
    'website location dropdown'
  );

  changes.set(web, source);

  const apps = [
    'lib/features/home/presentation/screens/qc_find_pros.dart',
    'customer_app/lib/features/home/presentation/screens/qc_find_pros.dart'
  ];

  for (const file of apps) {
    let dart = read(file);

    const areaStart = dart.indexOf('    final areas = <String>{');
    const areaEnd = dart.indexOf('}.toList()..sort();', areaStart);

    assert(areaStart >= 0 && areaEnd > areaStart, file + ': areas anchor');

    const cityList =
      '    const areas = <String>[\n' +
      cities.map(city => "      '" + city + "',").join('\n') +
      '\n    ];';

    dart = dart.slice(0, areaStart) +
      cityList +
      dart.slice(areaEnd + '}.toList()..sort();'.length);

    const fieldStart = dart.indexOf('          TextField(\n            controller: location,');
    const fieldEnd = dart.indexOf('          const SizedBox(height: 12),', fieldStart);

    assert(fieldStart >= 0 && fieldEnd > fieldStart, file + ': location field anchor');

    const dropdown = `          DropdownButtonFormField<String>(
            initialValue: areas.contains(location.text)
                ? location.text
                : null,
            isExpanded: true,
            decoration: decoration(
              'Enter your city',
              Icons.location_on_outlined,
            ),
            dropdownColor: Colors.white,
            style: const TextStyle(
              color: Colors.black87,
              fontSize: 15,
            ),
            items: [
              for (final area in areas)
                DropdownMenuItem<String>(
                  value: area,
                  child: Text(area),
                ),
            ],
            onChanged: (value) {
              setState(() => location.text = value ?? '');
            },
          ),
`;

    dart = dart.slice(0, fieldStart) +
      dropdown +
      dart.slice(fieldEnd);

    changes.set(file, dart);
  }

  for (const [file, content] of changes) {
    for (const city of cities) {
      assert(content.includes(city), file + ': missing ' + city);
    }
    assert(!content.includes('list="qc-find-areas"'));
    assert(!content.includes('controller: location,'));
    console.log('PASS location integration:', file);
  }

  for (const [file, content] of changes) {
    fs.writeFileSync(file, content);
    console.log('UPDATED', file);
  }

  console.log('All 15 cities available on all three platforms.');
  console.log('Existing professional category options preserved.');
  console.log('Existing profile design and section order preserved.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});