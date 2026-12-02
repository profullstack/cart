/**
 * The cart state: a list of lines { id, name, price, qty, image?, url? } kept in
 * localStorage (or any Storage) and synced across tabs. Prices here are for
 * display only; the server re-prices from its own catalog at checkout.
 */
export const MAX_QTY = 99;

function clampQty(q) {
  const n = Math.floor(Number(q));
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), MAX_QTY) : 0;
}

function cleanLine(l) {
  const id = String(l?.id ?? '').slice(0, 128);
  if (!id) return null;
  const price = Number(l.price);
  return {
    id,
    name: String(l.name ?? id).slice(0, 200),
    price: Number.isFinite(price) && price >= 0 ? Math.round(price * 100) / 100 : 0,
    qty: clampQty(l.qty ?? 1),
    ...(l.image ? { image: String(l.image) } : {}),
    ...(l.url ? { url: String(l.url) } : {}),
  };
}

/** Money as a display string: 12.5 -> "$12.50". */
export function formatMoney(amount, currency = 'USD', locale = undefined) {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
  } catch {
    return `${Number(amount).toFixed(2)} ${currency}`;
  }
}

export function createCart({ key = 'pf-cart', storage = globalThis.localStorage, currency = 'USD' } = {}) {
  const listeners = new Set();
  let lines = load();

  function load() {
    try {
      const raw = JSON.parse(storage?.getItem(key) || '[]');
      return Array.isArray(raw) ? raw.map(cleanLine).filter((l) => l && l.qty > 0) : [];
    } catch {
      return [];
    }
  }
  function save() {
    try { storage?.setItem(key, JSON.stringify(lines)); } catch { /* full or blocked */ }
    emit();
  }
  function emit() {
    const snap = cart.snapshot();
    for (const fn of listeners) fn(snap);
  }

  const cart = {
    currency,
    get lines() { return lines.map((l) => ({ ...l })); },
    get count() { return lines.reduce((n, l) => n + l.qty, 0); },
    get subtotal() { return Math.round(lines.reduce((s, l) => s + l.price * l.qty, 0) * 100) / 100; },
    snapshot() { return { lines: cart.lines, count: cart.count, subtotal: cart.subtotal, currency }; },
    add(item, qty = 1) {
      const line = cleanLine({ ...item, qty });
      if (!line || line.qty < 1) return cart;
      const found = lines.find((l) => l.id === line.id);
      if (found) found.qty = clampQty(found.qty + line.qty);
      else lines.push(line);
      save();
      return cart;
    },
    setQty(id, qty) {
      const q = clampQty(qty);
      lines = q === 0 ? lines.filter((l) => l.id !== id) : lines.map((l) => (l.id === id ? { ...l, qty: q } : l));
      save();
      return cart;
    },
    remove(id) { return cart.setQty(id, 0); },
    clear() { lines = []; save(); return cart; },
    /** What to POST to your checkout endpoint: ids and quantities only. */
    toOrder() { return { items: lines.map(({ id, qty }) => ({ id, qty })), currency }; },
    subscribe(fn) { listeners.add(fn); fn(cart.snapshot()); return () => listeners.delete(fn); },
    reload() { lines = load(); emit(); },
  };

  if (typeof globalThis.addEventListener === 'function') {
    globalThis.addEventListener('storage', (e) => { if (e.key === key) cart.reload(); });
  }
  return cart;
}
