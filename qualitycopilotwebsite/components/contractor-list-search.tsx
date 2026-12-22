'use client';

import { useState, type ReactNode } from 'react';

type ListPreview = { id: string; searchText: string; content: ReactNode };

export function ContractorListSearch({ lists }: { lists: ListPreview[] }) {
  const [query, setQuery] = useState('');
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const results = lists.filter(list => terms.every(term => list.searchText.includes(term)));

  return <section id="list-categories" aria-label="List categories">
    <label className="cp-list-search">
      <span className="cp-list-sr-only">Search list categories</span>
      <input type="search" placeholder="Search list categories" value={query} onChange={event => setQuery(event.target.value)} />
    </label>
    <p className={results.length ? 'cp-list-sr-only' : 'cp-list-empty'} role="status">
      {terms.length > 0 && (results.length ? `${results.length} ${results.length === 1 ? 'category' : 'categories'} found` : 'No list categories found.')}
    </p>
    {results.map(list => <div key={list.id}>{list.content}</div>)}
  </section>;
}
