export function quotationLink(item) {
  const section = 'Quotations';
  return '/?' + new URLSearchParams({section,search:'#'+item.bookingId}) + '#quotation-' + item.bookingId;
}
