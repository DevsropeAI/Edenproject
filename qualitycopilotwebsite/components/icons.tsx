const paths: Record<string, React.ReactNode> = {
  heart: <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>,
  person: <><circle cx="12" cy="7" r="4"/><path d="M4 21v-3a8 8 0 0 1 16 0v3Z"/></>,
  house: <path d="m3 11 9-8 9 8M5 10v11h14V10M10 21v-7h4v7" />,
  kitchen: <><rect x="3" y="7" width="18" height="14" rx="2" /><path d="M3 12h18M8 15v3m8-3v3M7 7V4h10v3" /></>,
  bath: <path d="M3 13h18l-2 5H5zM6 18v3m12-3v3M7 13V5a2 2 0 0 1 4 0v2" />,
  sofa: <path d="M5 12V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4M4 18h16v-6a2 2 0 0 0-4 0v2H8v-2a2 2 0 0 0-4 0zm2 0v3m12-3v3" />,
  bed: <path d="M3 20V9m18 11V9M3 17h18M5 12V5h14v7M3 12h18v5H3zm9 0V8" />,
  plant: <path d="M12 17V8M12 12C5 12 3 7 3 3c5 0 9 3 9 9zm0 2c0-6 4-9 9-9 0 5-4 9-9 9zM7 17h10l-2 5H9z" />,
  tools: <path d="m4 20 12-12m-5-3 3-3 7 7-3 3-3-3M4 3l17 17M3 4l2-2 4 4-2 2" />,
  door: <path d="M5 21V3h14v18M9 21V6l8-2v17m-3-8h.1M3 21h18" />,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
  learn: <path d="m2 9 10-5 10 5-10 5zM6 11v6l6 3 6-3v-6m4-2v8" />,
  check: <><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>,
  brief: <><rect x="3" y="7" width="18" height="14" rx="2" /><path d="M8 7V4h8v3M3 13h18" /></>,
  shop: <><path d="M4 8h16l-1 13H5L4 8Z" /><path d="M9 9V6a3 3 0 0 1 6 0v3" /></>,
  photo: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8.5" cy="9" r="1.5" /><path d="m4 17 5-4 3 2 4-5 4 4" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5 5" /></>,
  sliders: <><path d="M3 6h5m4 0h9M3 12h9m4 0h5M3 18h2m4 0h12" /><circle cx="10" cy="6" r="2" /><circle cx="14" cy="12" r="2" /><circle cx="7" cy="18" r="2" /></>,
};

export function Icon({ name }: { name: string }) {
  return <svg className="line-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.grid}</svg>;
}
