import Link from 'next/link';
import { MaterialCards } from '@/components/material-cards';
import { MaterialBrowser } from '@/components/material-browser';
import { getMaterials } from '@/lib/materials';
import { matches, param } from '@/lib/discovery';

export const metadata = { title: 'Shop materials' };

export default async function Shop({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const [query, category, brand, supplier] = ['q', 'category', 'brand', 'supplier'].map(key => param(params[key]));
  const materials = await getMaterials(supplier);
  const categories = [...new Set(materials?.map(item => item.category))].sort();
  const brands = [...new Set(materials?.map(item => item.brand))].sort();
  const results = materials?.filter(item =>
    (!category || item.category === category) && (!brand || item.brand === brand) &&
    matches(query, item.name, item.description, item.brand, item.category, item.supplier)
  ) ?? [];
  return <div className="material-shop">
    <header className="materials-heading">
      <h1>{supplier && materials?.[0] ? `${materials[0].supplier} materials` : 'Shop materials'}</h1>
      {supplier && <Link href="/shop">All suppliers</Link>}
    </header>
    {!brand&&!category&&!query&&!!materials?.length&&<MaterialBrowser materials={materials} supplier={supplier}/>}
    {(brand||category||query)&&<Link href={'/shop'+(supplier?'?supplier='+encodeURIComponent(supplier):'')}>← Browse brands</Link>}
    {(brand||category||query)&&<form action="/shop" role="search" className="materials-search">
      {supplier && <input type="hidden" name="supplier" value={supplier} />}
      <input type="search" name="q" aria-label="Search materials" placeholder="Search materials or brands" defaultValue={query} maxLength={150}/>
      <select name="category" aria-label="Category" defaultValue={category}><option value="">All categories</option>{categories.map(value => <option key={value}>{value}</option>)}</select>
      <select name="brand" aria-label="Brand" defaultValue={brand}><option value="">All brands</option>{brands.map(value => <option key={value}>{value}</option>)}</select>
      <button className="btn dark">Search</button>
    </form>}
    {!results.length && <p className="discovery-empty">{!materials ? 'The materials catalogue could not load.' : materials.length ? 'No materials match your filters.' : 'No materials are published here yet.'}</p>}
    {!!results.length && !!(brand||category||query) && <MaterialCards materials={results}/>}
  </div>;
}
