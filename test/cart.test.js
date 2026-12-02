import assert from 'node:assert/strict';
import test from 'node:test';
import { createCart, formatMoney } from '../src/store.js';
import { priceOrder, createCheckout } from '../src/server.js';

function mem() { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; }

test('add merges lines, counts and totals, persists', () => {
  const storage = mem();
  const c = createCart({ storage });
  c.add({ id: 'a', name: 'A', price: '2.5' }, 2).add({ id: 'a', price: 2.5 }).add({ id: 'b', name: 'B', price: 10 });
  assert.equal(c.count, 4);
  assert.equal(c.subtotal, 17.5);
  assert.equal(createCart({ storage }).count, 4);
});

test('setQty clamps and removes at zero; bad lines are ignored', () => {
  const c = createCart({ storage: mem() });
  c.add({ id: 'a', price: 1 }).setQty('a', 500);
  assert.equal(c.lines[0].qty, 99);
  c.setQty('a', 0);
  assert.equal(c.count, 0);
  c.add({ name: 'no id', price: 1 });
  assert.equal(c.lines.length, 0);
});

test('toOrder sends ids and quantities only', () => {
  const c = createCart({ storage: mem() });
  c.add({ id: 'a', price: 999, name: 'A' }, 3);
  assert.deepEqual(c.toOrder(), { items: [{ id: 'a', qty: 3 }], currency: 'USD' });
});

test('subscribe fires now and on change', () => {
  const c = createCart({ storage: mem() });
  const seen = [];
  c.subscribe((s) => seen.push(s.count));
  c.add({ id: 'x', price: 1 });
  assert.deepEqual(seen, [0, 1]);
});

test('priceOrder uses catalog prices and rejects junk', () => {
  const catalog = { a: { name: 'A', price: 5 }, b: { name: 'B', price: 1.25, maxQty: 2 } };
  assert.deepEqual(priceOrder({ items: [{ id: 'a', qty: 2 }, { id: 'b', qty: 2 }] }, catalog).amount, 12.5);
  assert.match(priceOrder({ items: [{ id: 'z', qty: 1 }] }, catalog).error, /Unknown/);
  assert.match(priceOrder({ items: [{ id: 'b', qty: 3 }] }, catalog).error, /quantity/);
  assert.match(priceOrder({ items: [] }, catalog).error, /empty/);
});

test('createCheckout opens a CoinPay session for the catalog total', async () => {
  let args;
  const coinpay = { createCheckoutSession: async (a) => { args = a; return { id: 'cs_1', url: 'https://pay.test/cs_1' }; } };
  const out = await createCheckout({ items: [{ id: 'a', qty: 3 }], email: 'b@c.co' }, { catalog: { a: { name: 'A', price: 4 } }, coinpay, property: 'shop.test' });
  assert.equal(out.url, 'https://pay.test/cs_1');
  assert.equal(args.amount, 12);
  assert.equal(args.customerEmail, 'b@c.co');
  assert.match((await createCheckout({ items: [{ id: 'a', qty: 1 }] }, { catalog: { a: { name: 'A', price: 4 } }, coinpay })).error, /email/);
});

test('formatMoney', () => { assert.equal(formatMoney(12.5, 'USD', 'en-US'), '$12.50'); });
