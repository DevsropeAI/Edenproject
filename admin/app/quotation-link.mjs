export function quotationLink(item) {
  const section = item.bookingType === 'long_term' ? 'LongTermJobs' : 'OneTimeJobs';
  return '/?' + new URLSearchParams({section,search:'#'+item.bookingId}) + '#request-' + item.bookingId;
}
