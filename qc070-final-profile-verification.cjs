const fs=require('fs');
const assert=require('node:assert/strict');

const file='lib/features/home/presentation/screens/contractor_public_profile.dart';

let s=fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');

// Remove the obsolete rating widget only if it has no callers.

assert.equal(
 [...s.matchAll(/\b_ratingStars\b/g)].length,
 1,
 'Unexpected rating widget references'
);

const start=s.indexOf('  Widget _ratingStars(num rating) => Row(');
assert.ok(start>=0);

const end=s.indexOf('\n  );',start);
assert.ok(end>start);

const oldWidget=s.slice(start,end+5);

assert.ok(oldWidget.length<2500);
assert.ok(!oldWidget.includes('\n  Widget '));

s=s.slice(0,start)+s.slice(end+5);

// Remove the obsolete average calculation.

assert.equal(
 [...s.matchAll(/\baverageRating\b/g)].length,
 1
);

const ratingStart=s.indexOf("    final qcRatings = _records(p['reviews'])");

const ratingEnd=s.indexOf(
 ': qcRatings.reduce((a, b) => a + b) / qcRatings.length;',
 ratingStart
);

assert.ok(ratingStart>=0 && ratingEnd>ratingStart);

const ending=': qcRatings.reduce((a, b) => a + b) / qcRatings.length;';

const oldCalculation=s.slice(
 ratingStart,
 ratingEnd+ending.length
);

assert.ok(oldCalculation.length<1000);

assert.equal(
 [...s.matchAll(/\bqcRatings\b/g)].length,
 [...oldCalculation.matchAll(/\bqcRatings\b/g)].length
);

s=s.slice(0,ratingStart)+s.slice(ratingEnd+ending.length);

// Ensure the replacement review interface remains intact.

assert.ok(s.includes('QcProfileReviews('));
assert.ok(s.includes("'reviews': 'Reviews'"));
assert.ok(s.includes('isOwner: widget.isOwner'));

fs.writeFileSync(file,s,'utf8');

console.log('Removed obsolete rating widget and calculation.');