/**
 * @profullstack/cart in the browser.
 *
 *   <button data-cart-add data-id="tee-black" data-name="Black tee" data-price="25">Add to cart</button>
 *   <cart-button></cart-button>
 *   <cart-drawer checkout="/api/checkout"></cart-drawer>
 *   <script type="module">import '@profullstack/cart';</script>
 *
 * Markup and classes come from @profullstack/css (dialog, .icon-button with
 * data-count, .media rows, .field-group, .alert), so any data-look styles it.
 */
import { createCart, formatMoney } from './store.js';

export { createCart, formatMoney } from './store.js';

/** The page's shared cart (one per storage key). */
export const cart = globalThis.document ? createCart() : null;

const HTMLElementBase = globalThis.HTMLElement ?? class {};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Wire every [data-cart-add] button under root (data-id, data-name, data-price, data-image, data-qty). */
export function bindAddButtons(root = globalThis.document, c = cart) {
  if (!root || !c) return;
  root.addEventListener('click', (e) => {
    const btn = e.target.closest?.('[data-cart-add]');
    if (!btn) return;
    e.preventDefault();
    const d = btn.dataset;
    c.add({ id: d.id, name: d.name, price: d.price, image: d.image, url: d.url }, Number(d.qty) || 1);
    btn.setAttribute('aria-live', 'polite');
    const label = btn.textContent;
    btn.textContent = 'Added';
    setTimeout(() => { btn.textContent = label; }, 1200);
    document.querySelector('cart-drawer')?.open?.();
  });
}

/** <cart-button>: an icon button with the item count; opens the drawer. */
export class CartButton extends HTMLElementBase {
  connectedCallback() {
    if (this.dataset.ready) return;
    this.dataset.ready = '1';
    this.innerHTML = `<button type="button" class="icon-button" aria-label="Cart"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h9.2a1 1 0 0 0 1-.8L21 8H6"/><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/></svg></button>`;
    const b = this.querySelector('button');
    b.addEventListener('click', () => document.querySelector('cart-drawer')?.open?.());
    cart?.subscribe(({ count }) => {
      if (count) b.dataset.count = String(count); else delete b.dataset.count;
      b.setAttribute('aria-label', `Cart, ${count} item${count === 1 ? '' : 's'}`);
    });
  }
}

/**
 * <cart-drawer checkout="/api/checkout" [email]>: a modal dialog with the lines,
 * quantity steppers, subtotal and a checkout button. Checkout POSTs
 * { items: [{id, qty}], email } to the endpoint and follows the returned { url }.
 */
export class CartDrawer extends HTMLElementBase {
  connectedCallback() {
    if (this.dataset.ready) return;
    this.dataset.ready = '1';
    this.innerHTML = `
      <dialog closedby="any" aria-labelledby="cart-title" class="cart-drawer">
        <form method="dialog" class="stack">
          <div class="cluster" data-justify="between"><h2 id="cart-title">Your cart</h2><button value="close" data-variant="ghost" aria-label="Close">✕</button></div>
          <ul class="stack" role="list" data-lines></ul>
          <p data-empty>Your cart is empty.</p>
          <div class="cluster" data-justify="between"><strong>Subtotal</strong><strong data-subtotal data-price></strong></div>
          ${this.hasAttribute('email') ? '<label for="cart-email">Email for the receipt</label><input id="cart-email" type="email" autocomplete="email" required>' : ''}
          <button type="button" data-checkout>Checkout</button>
          <p class="alert" role="status" hidden></p>
        </form>
      </dialog>`;
    this.dialog = this.querySelector('dialog');
    const list = this.querySelector('[data-lines]');
    const empty = this.querySelector('[data-empty]');
    const sub = this.querySelector('[data-subtotal]');
    const go = this.querySelector('[data-checkout]');
    const msg = this.querySelector('[role="status"]');
    cart?.subscribe(({ lines, subtotal, currency }) => {
      list.innerHTML = lines.map((l) => `
        <li class="media">
          ${l.image ? `<img class="thumb" src="${esc(l.image)}" alt="" width="56" height="56">` : ''}
          <div class="stack" data-space="sm"><strong>${esc(l.name)}</strong><span data-price>${esc(formatMoney(l.price, currency))}</span></div>
          <div class="field-group" aria-label="Quantity of ${esc(l.name)}">
            <button type="button" data-variant="secondary" data-dec="${esc(l.id)}" aria-label="One fewer">−</button>
            <span aria-live="polite">${l.qty}</span>
            <button type="button" data-variant="secondary" data-inc="${esc(l.id)}" aria-label="One more">+</button>
          </div>
        </li>`).join('');
      empty.hidden = lines.length > 0;
      sub.textContent = formatMoney(subtotal, currency);
      go.disabled = lines.length === 0;
    });
    list.addEventListener('click', (e) => {
      const inc = e.target.closest('[data-inc]');
      const dec = e.target.closest('[data-dec]');
      const id = inc?.dataset.inc || dec?.dataset.dec;
      if (!id) return;
      const line = cart.lines.find((l) => l.id === id);
      if (line) cart.setQty(id, line.qty + (inc ? 1 : -1));
    });
    go.addEventListener('click', async () => {
      const endpoint = this.getAttribute('checkout');
      const emailEl = this.querySelector('#cart-email');
      if (emailEl && !emailEl.checkValidity()) return emailEl.reportValidity();
      if (!endpoint) { msg.hidden = false; msg.dataset.tone = 'warning'; msg.textContent = 'Checkout is not set up on this page yet.'; return; }
      go.disabled = true;
      msg.hidden = false; msg.dataset.tone = 'warning'; msg.textContent = 'Opening checkout…';
      try {
        const res = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...cart.toOrder(), email: emailEl?.value || undefined }) });
        const body = await res.json().catch(() => ({}));
        if (!res.ok || !body.url) throw new Error(body.error || `checkout answered ${res.status}`);
        this.dispatchEvent(new CustomEvent('cart:checkout', { bubbles: true, detail: body }));
        location.href = body.url;
      } catch (err) {
        msg.dataset.tone = 'danger'; msg.textContent = `Could not start checkout: ${err.message}`;
        go.disabled = false;
      }
    });
  }
  open() { this.dialog?.showModal(); }
  close() { this.dialog?.close(); }
}

export function defineCart() {
  if (!globalThis.customElements) return;
  if (!customElements.get('cart-button')) customElements.define('cart-button', CartButton);
  if (!customElements.get('cart-drawer')) customElements.define('cart-drawer', CartDrawer);
  bindAddButtons();
}

defineCart();
