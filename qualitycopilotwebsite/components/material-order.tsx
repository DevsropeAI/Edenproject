'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { submitMaterialOrder } from '@/app/shop/[id]/actions';

const cad = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' });

export function MaterialOrder({ material, orderId, priceCents, supplier }: {
  material: string; orderId: string; priceCents: number; supplier: string;
}) {
  const [pending, start] = useTransition();
  const [quantity, setQuantity] = useState('1');
  const [result, setResult] = useState<{ id?: string; error?: string }>({});
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    start(async () => { setResult(await submitMaterialOrder(material, orderId, priceCents, form)); });
  }
  if (result.id) return <section className="material-order" role="status">
    <h2>Order request sent</h2>
    <p>{supplier} will contact you to confirm availability, fulfilment, and payment.</p>
    <p>Order reference <strong>{result.id}</strong></p>
  </section>;
  return <form className="material-order" onSubmit={submit}>
    <h2>Request an order</h2>
    <p>{supplier} will confirm availability and payment with you.</p>
    <label>Quantity<input name="quantity" type="number" value={quantity} onChange={event => setQuantity(event.target.value)} min="1" max="999" required /></label>
    <label>Name<input name="name" autoComplete="name" maxLength={120} required /></label>
    <label>Email<input name="email" type="email" autoComplete="email" maxLength={200} required /></label>
    <label>Phone<input name="phone" type="tel" autoComplete="tel" maxLength={35} required /></label>
    <label>Pickup or delivery details<input name="destination" maxLength={240} placeholder="Pickup or delivery address" required /></label>
    <label>Notes (optional)<textarea name="notes" rows={2} maxLength={1000}/></label>
    <label className="material-order-trap" aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off"/></label>
    <p>Items subtotal <strong>{cad.format((Number(quantity) || 0) * priceCents / 100)} CAD</strong></p>
    {result.error && <p role="alert">{result.error}</p>}
    <button className="btn dark" type="submit" disabled={pending}>{pending ? 'Sending…' : 'Send order request'}</button>
  </form>;
}
