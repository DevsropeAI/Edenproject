import Link from 'next/link';
import { materialImage, materialPrice, type Material } from '@/lib/materials';
import { Icon } from './icons';

export function MaterialCards({ materials }: { materials: Material[] }) {
  return <div className="material-grid">
    {materials.map(material => {
      const image = materialImage(material);
      const url = `/shop/${material.id}`;
      return <article className="material-card" key={material.id}>
        <Link href={url} className="material-card-image" aria-label={material.name}>
          {image ? <img src={image} alt="" loading="lazy" /> : <Icon name="shop" />}
        </Link>
        <div className="material-card-body">
          <p className="material-brand">{material.brand}</p>
          <h3><Link href={url}>{material.name}</Link></h3>
          <p>{material.priceCents>0 ? <><strong>{materialPrice(material.priceCents)}</strong> <span className="material-brand">CAD / {material.unit}</span></> : <strong>Price pending</strong>}</p>
          <div className="material-card-actions">
            <Link href={url} className="btn dark">Order</Link>
            <Link href={`/${encodeURIComponent(material.slug)}`}>Visit profile</Link>
          </div>
        </div>
      </article>;
    })}
  </div>;
}
