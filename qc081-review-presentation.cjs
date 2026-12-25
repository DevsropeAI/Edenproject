const fs = require('fs');
const assert = require('assert');
const changes = new Map();

const read = p => changes.get(p) ??
  fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

const stage = (p,s) => changes.set(p,s);

const root = 'lib/features/home/presentation/screens/';
const customer = 'customer_app/' + root;

for (const prefix of [root, customer]) {
  const path = prefix + 'qc_profile_reviews.dart';
  let s = read(path);

  assert(s.includes('class QcProfileReviews'));
  assert(s.includes('businessReply'));

  s = s.replaceAll('0xFFB38B39', '0xFFF5B82E');
  s = s.replaceAll('0xffb38b39', '0xfff5b82e');
  s = s.replaceAll('0xFFECEFED', '0xFFD88943');
  s = s.replaceAll('0xffecefed', '0xffd88943');
  s = s.replaceAll('radius: 21,', 'radius: 20,');
  s = s.replaceAll('Response from $businessName',
    'Comment from $businessName:');

  const boundary = s.indexOf('class _ReviewDialog');
  assert(boundary > 0, 'Review dialog boundary missing');

  let presentation = s.slice(0,boundary);
  const dialog = s.slice(boundary);

  presentation = presentation.replaceAll(
    'fontSize: 15,', 'fontSize: 16,'
  );

  presentation = presentation.replaceAll(
    'fontSize: 14,', 'fontSize: 16,'
  );

  presentation = presentation.replaceAll(
    'height: 1.5,', 'height: 1.45,'
  );

  presentation = presentation.replaceAll(
    'height: 42,', 'height: 46,'
  );

  presentation = presentation.replaceAll(
    'Color(0xFFF5F5F5)', 'Colors.white'
  );

  presentation = presentation.replaceAll(
    'Color(0xfff5f5f5)', 'Colors.white'
  );

  // Contractors may read reviews but cannot submit them.
  // Backend authorization will follow website login integration.
  if (prefix === root) {
    presentation = presentation.replace(
      /if \(!isOwner && slug.isNotEmpty\)/,
      'if (_allowReviewSubmission && !isOwner && slug.isNotEmpty)'
    );

    assert(presentation.includes('_allowReviewSubmission &&'),
      'Contractor review permission anchor missing');

    presentation = presentation.replace(
      'class QcProfileReviews extends StatelessWidget {',
      'class QcProfileReviews extends StatelessWidget {\n  static const bool _allowReviewSubmission = false;'
    );
  }

  stage(path,presentation + dialog);
}

const css = 'qualitycopilotwebsite/components/qc-ideas-v5.css';

stage(css, read(css) + `

/* QC081: reference-aligned Ideas previews. */
.qc-ideas-section .qc-ideas-search {
  background: #fff;
  border: 1px solid #ccc;
  border-radius: 16px;
  min-height: 44px;
}

.qc-ideas-section .cp-list-preview-tiles {
  gap: 2px;
  border-radius: 16px;
  overflow: hidden;
}

.qc-ideas-section .cp-list-preview-tiles a {
  aspect-ratio: 0.56;
  border-radius: 0;
}

.qc-ideas-section .cp-list-preview h3 {
  font-size: 16px;
  line-height: 1.4;
  margin-bottom: 12px;
}

.qc-ideas-section .qc-ideas-heading {
  font-size: 12px;
  font-weight: 400;
  color: #666;
  margin-bottom: 5px;
}

@media(min-width:768px) {
  .qc-ideas-section .cp-list-preview-tiles a {
    aspect-ratio: 0.85;
  }
}
`);

const reviewCss =
  'qualitycopilotwebsite/components/profile-sections-v4.css';

stage(reviewCss, read(reviewCss) + `

/* QC081: review cards and business replies. */
.cp-profile #reviews .cp-section-heading {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 16px;
}

.cp-profile #reviews .cp-section-heading h2 {
  font-size: 16px;
  font-weight: 600;
}

.cp-profile #reviews .cp-section-heading button {
  width: 100%;
  min-height: 46px;
  background: #f7f7f7;
  border: 1px solid #777;
  border-radius: 3px;
  color: #222;
  font-size: 16px;
  font-weight: 500;
}

.cp-profile #reviews .cp-review {
  padding: 20px 0;
  border-bottom: 1px solid #e5e5e5;
  background: #fff;
  font-size: 16px;
  line-height: 1.45;
}

.cp-profile #reviews .cp-review header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: nowrap;
  gap: 10px;
}

.cp-profile #reviews .qc-review-author {
  min-width: 0;
  flex: 1;
  gap: 10px;
}

.cp-profile #reviews .qc-review-avatar {
  flex: 0 0 40px;
  width: 40px;
  height: 40px;
  background: #d88943;
  color: #fff;
  font-size: 16px;
  font-weight: 600;
}

.cp-profile #reviews .qc-review-author h3 {
  font-size: 16px;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.cp-profile #reviews .cp-review-stars {
  color: #f5b82e;
  font-size: 17px;
  white-space: nowrap;
  flex-shrink: 0;
}

.cp-profile #reviews .qc-review-date {
  color: #777;
  font-size: 12px;
}

.cp-profile #reviews .cp-review-reply {
  background: #fff;
  border: 0;
  border-radius: 0;
  padding: 0 0 0 50px;
  margin-top: 20px;
  font-size: 16px;
  line-height: 1.45;
}

.cp-profile #reviews .cp-review-reply strong {
  display: block;
  margin-bottom: 8px;
  font-size: 16px;
  font-weight: 600;
}

.cp-profile #reviews .cp-link {
  color: #222;
  font-weight: 600;
  font-size: 14px;
}
`);

for (const [path,content] of changes) {
  fs.writeFileSync(path,content);
  console.log('UPDATED:',path);
}

console.log('QC081 review and Ideas presentation updated.');