# @profullstack/cart

A shopping cart for any page. A persistent cart store (localStorage, synced across tabs),
`<cart-button>` and `<cart-drawer>` web components styled by
[@profullstack/css](https://www.npmjs.com/package/@profullstack/css) (so any `data-look`,
including the shop looks `storefront`, `boutique` and `market`, styles it), and a server
helper that prices the cart from **your** catalog and opens a
[CoinPay](https://coinpayportal.com) hosted checkout. No Stripe, no card form.

```sh
npm i @profullstack/cart
```

## Page

```html
<link rel="stylesheet" href="https://unpkg.com/@profullstack/css/css/profullstack.css">
<link rel="stylesheet" href="https://unpkg.com/@profullstack/css/css/looks.css">
<html data-look="storefront">

<cart-button></cart-button>
<article class="card">
  <h3>Black tee</h3> <span data-price>$25.00</span>
  <button data-cart-add data-id="tee-black" data-name="Black tee" data-price="25">Add to cart</button>
</article>
<cart-drawer checkout="/api/checkout" email></cart-drawer>
<script type="module" src="https://unpkg.com/@profullstack/cart/src/index.js"></script>
```

`data-price` on the button is for display. Checkout posts `{ items: [{ id, qty }], email }`
to the `checkout` endpoint and follows the `url` it returns. From JavaScript: `cart.add()`,
`setQty()`, `remove()`, `clear()`, `subscribe()`, `toOrder()`; events `cart:checkout`.

## Server

```js
import { CoinPayClient } from '@profullstack/coinpay';
import { createCheckout } from '@profullstack/cart/server';

const coinpay = new CoinPayClient({ apiKey: process.env.COINPAY_API_KEY });
const catalog = { 'tee-black': { name: 'Black tee', price: 25 } };

app.post('/api/checkout', async (req, res) => {
  const out = await createCheckout(req.body, {
    catalog, coinpay, property: 'shop.example.com',
    successUrl: 'https://shop.example.com/thanks?session={CHECKOUT_SESSION_ID}',
    cancelUrl: 'https://shop.example.com/',
  });
  res.status(out.error ? 400 : 200).json(out);
});
```

Prices and quantity limits come from the catalog; unknown ids, bad quantities and empty
carts are refused. Fulfil on CoinPay's `payment.completed` webhook (the session metadata
carries the cart lines).

MIT
