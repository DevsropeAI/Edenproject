'use client';

import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';

type IdeaCategory = {
  id: string;
  name: string;
  href: string;
  searchText: string;
  content: ReactNode;
};

export function ContractorListSearch({lists}: {
  lists: IdeaCategory[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);

  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const results = lists.filter(item =>
    words.every(word => item.searchText.includes(word))
  );

  function select(item: IdeaCategory) {
    setSearching(false);
    setQuery('');
    router.push(item.href);
  }

  return <section id="list-categories" className="qc-ideas-section"
    aria-label="Ideas for you">

    <div className="qc-ideas-search-wrap"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setSearching(false);
        }
      }}>

      <div className="qc-ideas-search">
        <svg width="20" height="20" viewBox="0 0 24 24"
          fill="none" stroke="currentColor" strokeWidth="1.7"
          aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5"/>
          <path d="m16 16 5 5"/>
        </svg>

        <input
          type="search"
          placeholder="Search for ideas"
          aria-label="Search for ideas"
          aria-expanded={searching}
          value={query}
          onFocus={() => setSearching(true)}
          onChange={event => {
            setQuery(event.target.value);
            setSearching(true);
          }}
          onKeyDown={event => {
            if(event.key === 'Escape') setSearching(false);
            if(event.key === 'Enter' && results.length) {
              event.preventDefault();
              select(results[0]);
            }
          }}
        />

        {query && <button type="button" aria-label="Clear search"
          onClick={() => {setQuery('');setSearching(true);}}>×</button>}
      </div>

      {searching && <div className="qc-ideas-suggestions">
        {results.length ? results.map(item =>
          <button type="button" key={item.id}
            onClick={() => select(item)}>
            <svg width="17" height="17" viewBox="0 0 24 24"
              fill="none" stroke="currentColor" strokeWidth="1.6"
              aria-hidden="true">
              <circle cx="10" cy="10" r="6"/>
              <path d="m15 15 5 5"/>
            </svg>
            <span>{item.name}</span>
            <span aria-hidden="true">›</span>
          </button>
        ) : <p role="status">No matching ideas</p>}
      </div>}
    </div>



    {lists.slice(0, 1).map(item =>
      <div key={item.id}>{item.content}</div>
    )}
  </section>;
}
