import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MaterialOrder } from '@/components/material-order';
import { getMaterial, materialImage, materialPrice } from '@/lib/materials';

export default async function MaterialPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const material = await getMaterial(id);
  if (!material) notFound();
  const image = materialImage(material);
  return <div className="material-shop">
    <Link className="discovery-back" href="/shop">← Shop materials</Link>
    <div className="material-detail">
      <section>
        {image && <img className="material-detail-photo" src={image} alt={material.name}/>}
        <p className="material-brand">{material.brand} · {material.category}</p>
        <h1>{material.name}</h1>
        <p>{material.priceCents>0 ? <><strong>{materialPrice(material.priceCents)} CAD</strong> per {material.unit}</> : <strong>Price pending</strong>}</p>
        {material.description && <p>{material.description}</p>}
        <Link className="btn outline" href={`/${encodeURIComponent(material.slug)}`}>Visit profile · {material.supplier}</Link>
      </section>
      {material.priceCents>0 && <MaterialOrder material={id} orderId={randomUUID()} priceCents={material.priceCents} supplier={material.supplier} />}
    </div>
  </div>;
}
