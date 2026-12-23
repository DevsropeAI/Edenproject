'use client';

import { useState, type ReactNode } from 'react';
import './collection-navigation.css';

type ListPreview = { id: string; name: string; searchText: string; content: ReactNode };

export function ContractorListSearch({ lists }: { lists: ListPreview[] }) {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(lists[0]?.id);
  const [searching, setSearching] = useState(false);
  const selected = lists.find(list => list.id === selectedId) ?? lists[0];
  function select(id: string) {
    setSelectedId(id);
    setQuery('');
    setSearching(false);
  }
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const results = lists.filter(list => terms.every(term => list.searchText.includes(term)));

  return <section id="list-categories" aria-label="List categories">
    <label className="cp-list-search">
      <span className="cp-list-sr-only">Search list categories</span>
      <input type="search" placeholder="Search collections" value={query} onFocus={() => setSearching(true)} onChange={event => {setQuery(event.target.value);setSearching(true);}} onKeyDown={event => {if(event.key==='Escape')setSearching(false);if(event.key==='Enter'&&results.length)select(results[0].id);}} />
    </label>
    <p className={results.length ? 'cp-list-sr-only' : 'cp-list-empty'} role="status">
      {terms.length > 0 && (results.length ? `${results.length} ${results.length === 1 ? 'category' : 'categories'} found` : 'No list categories found.')}
    </p>
    {searching && <div className="cp-collection-dropdown">
      <button type="button" className="cp-collection-close" onClick={()=>setSearching(false)}>Close ×</button>
      {results.map(list => <button type="button" key={list.id} onClick={()=>select(list.id)}>{list.name}<span>›</span></button>)}
      {!results.length && <p>No matching collections.</p>}
    </div>}
    <div className="cp-collection-tabs" aria-label="Collections">
      {lists.map(list => <button type="button" key={list.id} aria-pressed={selected?.id===list.id} onClick={()=>select(list.id)}>{list.name}</button>)}
    </div>
    {selected && <div key={selected.id}>{selected.content}</div>}
  </section>;
}
