/**
 * @profullstack/cart/server: turn a posted cart into a CoinPay hosted checkout.
 *
 *   import { priceOrder, createCheckout } from '@profullstack/cart/server';
 *   const catalog = { 'tee-black': { name: 'Black tee', price: 25 } };
 *   app.post('/api/checkout', async (req, res) => {
 *     const out = await createCheckout(req.body, { catalog, coinpay, property: 'shop.example.com', successUrl, cancelUrl });
 *     res.status(out.error ? 400 : 200).json(out);
 *   });
 *
 * Prices ALWAYS come from your catalog, never from the browser.
 */

/** Price {items:[{id,qty}]} against a catalog { id: { name, price, maxQty? } }. */
export function priceOrder(order, catalog) {
  const items = Array.isArray(order?.items) ? order.items : [];
  if (!items.length) return { error: 'The cart is empty.' };
  if (items.length > 100) return { error: 'Too many lines.' };
  const lines = [];
  for (const it of items) {
    const p = catalog[String(it?.id)];
    if (!p) return { error: `Unknown item: ${String(it?.id).slice(0, 64)}` };
    const qty = Math.floor(Number(it.qty));
    if (!Number.isFinite(qty) || qty < 1 || qty > (p.maxQty ?? 99)) return { error: `Bad quantity for ${p.name}.` };
    lines.push({ id: String(it.id), name: p.name, price: p.price, qty, total: Math.round(p.price * qty * 100) / 100 });
  }
  const amount = Math.round(lines.reduce((s, l) => s + l.total, 0) * 100) / 100;
  if (!(amount > 0)) return { error: 'Nothing to pay for.' };
  return { lines, amount };
}

/**
 * Price the order and open a CoinPay checkout session. `coinpay` is a
 * CoinPayClient from @profullstack/coinpay (or anything with createCheckoutSession).
 * Returns { url, id, amount, lines } or { error }.
 */
export async function createCheckout(order, { catalog, coinpay, property, successUrl, cancelUrl, accountId, email, currency = 'USD' }) {
  const priced = priceOrder(order, catalog);
  if (priced.error) return priced;
  const customerEmail = String(email || order?.email || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(customerEmail)) return { error: 'An email is needed for the receipt.' };
  const description = priced.lines.map((l) => `${l.qty} × ${l.name}`).join(', ').slice(0, 250);
  const session = await coinpay.createCheckoutSession({
    amount: priced.amount,
    currency,
    description,
    customerEmail,
    accountId: accountId || customerEmail,
    property,
    metadata: { cart: priced.lines.map(({ id, qty }) => ({ id, qty })) },
    successUrl,
    cancelUrl,
  });
  if (!session?.url) return { error: 'Checkout could not be created.' };
  return { url: session.url, id: session.id, amount: priced.amount, lines: priced.lines };
}
