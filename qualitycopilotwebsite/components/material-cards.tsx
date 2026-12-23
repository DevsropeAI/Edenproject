import Link from 'next/link';
import { materialImage, materialPrice, type Material } from '@/lib/materials';
import { Icon } from './icons';

export function MaterialCards({ materials }: { materials: Material[] }) {
  return <div className="material-grid">
    {materials.map(material => {
      const image = materialImage(material);
      const url = `/shop/${material.id}`;
      return <article className="material-card" key={material.id}>
        <Link href={url} className="material-card-tile" aria-label={`View ${material.name}`}>
          <div className="material-card-image">
            {image ? <img src={image} alt="" loading="lazy" decoding="async" /> : <Icon name="shop" />}
          </div>
          <span className="material-card-cta">View material <span aria-hidden="true">↗</span></span>
        </Link>
        <div className="material-card-body">
          <Link className="material-card-brand" href={`/${encodeURIComponent(material.slug)}`} aria-label={`Visit ${material.supplier} profile`}>{material.brand}</Link>
          <h3><Link href={url}>{material.name}</Link></h3>
          <Link className="material-card-brand" href={`/${encodeURIComponent(material.slug)}`}>Visit site ↗</Link>
          <p>{material.priceCents>0 ? <><strong>{materialPrice(material.priceCents)}</strong> <span className="material-brand">CAD / {material.unit}</span></> : <strong>Price pending</strong>}</p>
        </div>
      </article>;
    })}
  </div>;
}
