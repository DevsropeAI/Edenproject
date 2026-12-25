const fs = require('fs');
const assert = require('assert');
const staged = new Map();

function read(path) {
  return staged.get(path) ?? fs.readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

function stage(path, text) {
  staged.set(path, text);
}

function replace(path, before, after) {
  const text = read(path);
  assert(text.includes(before), 'Missing anchor: ' + path + '\n' + before);
  stage(path, text.replace(before, after));
}

const website = 'qualitycopilotwebsite/components/';
const collections = website + 'contractor-collections.tsx';
const search = website + 'contractor-list-search.tsx';

replace(
  collections,
  "import { ContractorListSearch } from './contractor-list-search';",
  "import { ContractorListSearch } from './contractor-list-search';\nimport './qc-ideas-v5.css';"
);

replace(
  collections,
  '<h3 id={`list-${category.id}`}>{category.name}</h3>',
  '<h3 id={`list-${category.id}`}><Link href={href}>{category.name}</Link></h3>'
);

replace(
  collections,
  '<Link href={href}>View all <span aria-hidden="true">›</span><span className="cp-list-sr-only"> {category.name}</span></Link>',
  ''
);

replace(
  collections,
  'return [{ id: category.id, name: category.name, searchText:',
  'return [{ id: category.id, name: category.name, href, searchText:'
);

stage(search, `'use client';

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

  const words = query.toLowerCase().trim().split(/\\s+/).filter(Boolean);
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

    <h2 className="qc-ideas-heading">Ideas for you</h2>

    {lists.map(item =>
      <div key={item.id}>{item.content}</div>
    )}
  </section>;
}
`);

stage(website + 'qc-ideas-v5.css', `
.qc-ideas-section {
  padding: 20px 0;
  color: #222;
}

.qc-ideas-search-wrap {
  position: relative;
  margin-bottom: 24px;
}

.qc-ideas-search {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding: 0 15px;
  border: 1px solid #dedede;
  border-radius: 24px;
  background: #f5f5f5;
}

.qc-ideas-search input {
  flex: 1;
  width: 100%;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  font: inherit;
  font-size: 15px;
}

.qc-ideas-search:focus-within {
  outline: 2px solid #777;
  outline-offset: 2px;
}

.qc-ideas-search button {
  border: 0;
  background: transparent;
  font-size: 22px;
  cursor: pointer;
}

.qc-ideas-suggestions {
  position: absolute;
  top: calc(100% + 5px);
  left: 0;
  right: 0;
  max-height: 280px;
  overflow: auto;
  z-index: 20;
  border: 1px solid #ddd;
  border-radius: 8px;
  background: #fff;
  box-shadow: 0 5px 16px #00000012;
}

.qc-ideas-suggestions button {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 14px;
  border: 0;
  border-bottom: 1px solid #eee;
  background: #fff;
  color: #222;
  text-align: left;
  font: inherit;
  cursor: pointer;
}

.qc-ideas-suggestions button:hover,
.qc-ideas-suggestions button:focus-visible {
  background: #f4f4f4;
}

.qc-ideas-suggestions button span:first-of-type {
  flex: 1;
}

.qc-ideas-suggestions p {
  padding: 16px;
}

.qc-ideas-section .qc-ideas-heading {
  font-size: 20px;
  font-weight: 600;
  line-height: 1.3;
  margin: 0 0 18px;
}

.qc-ideas-section .cp-list-preview {
  padding: 0 0 22px;
  border: 0;
}

.qc-ideas-section .cp-section-heading {
  margin: 0 0 10px;
}

.qc-ideas-section .cp-list-preview h3,
.qc-ideas-section .cp-list-preview h3 a {
  font-size: 16px;
  font-weight: 600;
  color: #222;
  text-decoration: none;
}

.qc-ideas-section .cp-list-preview-tiles {
  display: grid;
  grid-template-columns: repeat(4,minmax(0,1fr));
  gap: 6px;
}

.qc-ideas-section .cp-list-preview-tiles a {
  display: grid;
  position: relative;
  place-items: center;
  aspect-ratio: 0.65;
  height: auto;
  min-height: 0;
  border-radius: 4px;
  overflow: hidden;
  background: #eee;
}

.qc-ideas-section .cp-list-preview-tiles img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

@media(min-width:768px) {
  .qc-ideas-section .cp-list-preview-tiles {
    gap: 12px;
  }

  .qc-ideas-section .cp-list-preview-tiles a {
    aspect-ratio: 0.85;
  }
}
`);

const native =
  'lib/features/home/presentation/screens/contractor_public_profile.dart';

replace(native, "hintText: 'Search collections',",
  "hintText: 'Search for ideas',");

replace(native, "Text('No matching collections')",
  "Text('No matching ideas')");

for (const [path, content] of staged) {
  fs.writeFileSync(path, content);
  console.log('UPDATED:', path);
}

console.log('QC074 website ideas and native search labels complete.');