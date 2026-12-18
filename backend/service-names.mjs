export const serviceTitle = value => value.normalize('NFKC').trim().replace(/\s+/gu, ' ');
export const serviceNameKey = value => serviceTitle(value).toLowerCase();

export function duplicateServices(rows) {
  const builtin = row => Number(['snow', 'lawn', 'cleaning'].includes(row.id));
  const ordered = [...rows].sort((a,b) => builtin(b)-builtin(a)
    || Number(b.active)-Number(a.active)
    || Number(Boolean(b.image_url))-Number(Boolean(a.image_url))
    || a.id.localeCompare(b.id));
  const names = new Set();
  return ordered.filter(row => {
    const key = serviceNameKey(row.title);
    if (names.has(key)) return true;
    names.add(key);
    return false;
  });
}
