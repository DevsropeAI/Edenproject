const fs = require('fs');
const assert = require('assert');

const files = [
  'lib/features/home/presentation/screens/qc_profile_reviews.dart',
  'customer_app/lib/features/home/presentation/screens/qc_profile_reviews.dart'
];

const changes = new Map();

for (const file of files) {
  let source = fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');

  const before = `index < _rating ? Icons.star : Icons.star_border,
                          color: const Color(0xFFF5B82E),
                          size: 28,`;

  const after = `Icons.star_rounded,
                          color: index < _rating
                              ? const Color(0xFFFFBF24)
                              : const Color(0xFFD5D5D5),
                          size: 38,`;

  assert.equal(source.split(before).length,2,file + ': rating picker anchor');
  source = source.replace(before,()=>after);
  changes.set(file,source);
}

const cssFile = 'qualitycopilotwebsite/components/profile-engagement.module.css';
let css = fs.readFileSync(cssFile,'utf8');

assert(!css.includes('QC119 rating picker'));

css += `
/* QC119 rating picker: only the write-review stars */
.rating .stars {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 4px;
}
.rating .stars > button {
  appearance: none;
  background: transparent !important;
  border: 0 !important;
  box-shadow: none !important;
  border-radius: 0;
  padding: 0;
  width: 44px;
  min-width: 0;
  max-width: 44px;
  height: 48px;
  flex: 1 1 44px;
  font-size: 40px;
  line-height: 1;
  color: #d5d5d5 !important;
  cursor: pointer;
}
.rating .stars > button.selected {
  color: #ffbf24 !important;
}
.rating .stars > button:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}
`;

changes.set(cssFile,css);

for (const [file,source] of changes) {
  fs.writeFileSync(file,source);
  console.log('UPDATED:',file);
}

console.log('Only write-review rating picker changed.');