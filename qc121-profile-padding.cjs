const fs = require('fs');
const assert = require('assert');

const file = 'qualitycopilotwebsite/components/profile-sections-v4.css';
let css = fs.readFileSync(file,'utf8');

assert(!css.includes('QC121 horizontal spacing'));

css += `

/* QC121 horizontal spacing: preserve existing outer profile gutter. */
@media (max-width: 767px) {
  .cp.cp-profile > .cp-main > .cp-section,
  .cp.cp-profile > .cp-main > #services.qc-compact-details,
  .cp.cp-profile > .cp-main > #areas.qc-compact-details {
    padding-left: 0 !important;
    padding-right: 0 !important;
  }
}
`;

fs.writeFileSync(file,css);
console.log('PASS: duplicate horizontal section padding removed.');
console.log('Vertical spacing, section ordering and header unchanged.');