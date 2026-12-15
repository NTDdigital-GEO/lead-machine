// What a visitor is charged at checkout, from the request down to the amounts sent to Stripe.
// Runs the real Worker with the in-memory store; only the call to Stripe is faked.

import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { buildOrder } from "../src/catalog.js";
import { store } from "../src/store.js";

const ENV = { STRIPE_SECRET_KEY: "test-key" }; // no DB binding: the in-memory store is used
let n = 0;

/** A lead magnet whose owner has one order with these items. */
async function leadWithOrder(items, { paid = true } = {}) {
  const db = store(ENV);
  const id = `lm_checkouttest${++n}`;
  await db.saveMagnet({ id, domain: "example.com", url: "https://example.com/", brand: {}, magnet: {}, mode: "ai", ip_hash: "x", created_at: Date.now() });
  await db.saveOrder({ id: `ord_${n}`, magnet_id: id, email: null, items, amount: 0, status: "pending", created_at: Date.now() });
  if (paid) await db.markPaid(`ord_${n}`, null, Date.now());
  return id;
}

/** Posts to /api/checkout. Returns the response and the lines Stripe was asked to charge. */
async function checkout(t, body) {
  let sent = null;
  const fake = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(String(url), "https://api.stripe.com/v1/checkout/sessions");
    sent = init.body;
    return Response.json({ url: "https://checkout.stripe.com/c/test" });
  });
  const request = new Request("https://lead-machine.test/api/checkout", { method: "POST", body: JSON.stringify(body) });
  const res = await worker.fetch(request, ENV, { waitUntil() {} });
  fake.mock.restore();
  const items = sent?.get("metadata[items]") ?? null;
  const total = sent ? [...sent].filter(([k]) => k.endsWith("[unit_amount]")).reduce((sum, [, v]) => sum + Number(v), 0) : 0;
  return { status: res.status, data: await res.json(), items, total };
}

test("a piece bought earlier is not charged again with the piece that needs it", async (t) => {
  const page = await checkout(t, { lead: await leadWithOrder(["B1"]), items: ["B2"] });
  assert.equal(page.status, 200);
  assert.equal(page.items, "B2");
  assert.equal(page.total, 39900);

  const emails = await checkout(t, { lead: await leadWithOrder(["C1"]), items: ["C2"] });
  assert.equal(emails.items, "C2");
  assert.equal(emails.total, 29900);
});

test("a needed piece is still charged when it has not been paid for", async (t) => {
  const visitor = await checkout(t, { items: ["B2"] }); // no lead: nothing is known about them
  assert.equal(visitor.items, "B1,B2");
  assert.equal(visitor.total, 69800);

  const abandoned = await checkout(t, { lead: await leadWithOrder(["B1"], { paid: false }), items: ["B2"] });
  assert.equal(abandoned.items, "B1,B2");

  const someoneElse = await checkout(t, { lead: await leadWithOrder(["C1"]), items: ["B2"] });
  assert.equal(someoneElse.items, "B1,B2");
});

test("an order with only purchased services never reaches Stripe", async (t) => {
  const r = await checkout(t, { lead: await leadWithOrder(["B1"]), items: ["B1"] });
  assert.equal(r.status, 400);
  assert.equal(r.data.error.code, "empty");
  assert.equal(r.items, null);
});

test("orders leave out what was already purchased", () => {
  const codes = (items, purchased) => buildOrder(items, { purchased }).lines.map((l) => l.code);
  assert.deepEqual(codes(["A", "B1", "C1"], ["B1"]), ["A", "C1"]);
  assert.deepEqual(codes(["B2", "C2"], ["B1", "C1"]), ["B2", "C2"]);
  // Either package covers all five pieces, and a second package is not sold on top of it.
  for (const bundle of ["LAUNCH", "PRO"]) {
    assert.deepEqual(codes(["A", "B2", "C2"], [bundle]), []);
    assert.deepEqual(codes(["LAUNCH"], [bundle]), []);
    assert.deepEqual(codes(["PRO"], [bundle]), []);
  }
  // Owning single pieces does not stop someone from buying a package.
  assert.deepEqual(codes(["LAUNCH"], ["B1"]), ["LAUNCH"]);
});
