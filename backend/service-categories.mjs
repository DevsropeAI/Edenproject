const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };

export async function categoryAdmin({ path, method, read, run, enabled }) {
  const match = /^\/api\/admin\/service-categories(?:\/(\d+))?$/.exec(path);
  if (!match) return undefined;
  if (!enabled) fail(503, 'Service categories are awaiting database migration 005.');
  if (method === 'GET') return run('SELECT id, name FROM service_categories ORDER BY name');
  if (method !== 'POST') fail(405, 'Use GET or POST.');
  const { name } = await read();
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
    fail(400, 'Enter a category name between 2 and 80 characters.');
  }
  try {
    if (match[1]) {
      const result = await run('UPDATE service_categories SET name=? WHERE id=?', name.trim(), Number(match[1]));
      if (!result.affectedRows) fail(404, 'Category unavailable.');
      return { saved: true };
    }
    const result = await run('INSERT INTO service_categories (name) VALUES (?)', name.trim());
    return { saved: true, id: result.insertId };
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') fail(409, 'A category with this name already exists.');
    throw error;
  }
}

export async function validateCategory(value, run) {
  if (value === null) return;
  if (!Number.isSafeInteger(value) || value < 1) fail(400, 'Choose a valid category.');
  const [category] = await run('SELECT id FROM service_categories WHERE id=?', value);
  if (!category) fail(400, 'The selected category is unavailable.');
}
