// Writing the full lead magnet and emailing it: the queue, its retries, and a visitor who opens
// the page while it is being written. Runs the real Worker with the in-memory store; the visitor's
// website, Claude and Brevo are faked.

import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { store } from "../src/store.js";

const SITE = "https://lead-machine.test";
const FULL = { intro: "Written by Claude.", sections: [{ heading: "First step", body: "Do this.", items: [] }], next_step: { heading: "Next", body: "Call us." } };
let n = 0;

/** Fakes the outside services. Set `claude` or `brevo` to a status code to make that one fail, or `hold` to a promise Claude waits for. */
function outside(t, set = {}) {
  const calls = { claude: 0, emails: [] };
  t.mock.method(console, "error", () => {});
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = String(input?.url || input);
    if (url.startsWith("https://api.anthropic.com/")) {
      calls.claude++;
      await set.hold;
      if (set.claude) return Response.json({ type: "error", error: { type: "invalid_request_error", message: "no" } }, { status: set.claude });
      return Response.json({ id: "msg_1", type: "message", role: "assistant", model: "test", stop_reason: "end_turn", usage: {}, content: [{ type: "text", text: JSON.stringify(FULL) }] });
    }
    if (url === "https://api.brevo.com/v3/smtp/email") {
      if (set.brevo) return new Response("{}", { status: set.brevo });
      calls.emails.push(JSON.parse(init.body));
      return new Response("{}", { status: 201 });
    }
    if (url.startsWith("https://api.brevo.com/")) return new Response("{}", { status: 201 });
    if (url.startsWith("https://example.com/")) return new Response("<title>Example</title><p>We fix roofs.</p>", { headers: { "content-type": "text/html" } });
    throw new Error(`unexpected request to ${url}`);
  });
  return { calls, set };
}

/** Worker settings with a queue that only records what was sent to it. */
function setup() {
  const sent = [];
  const env = { ANTHROPIC_API_KEY: "test", BREVO_API_KEY: "test", BREVO_SENDER_EMAIL: "hello@example.com", WRITE_QUEUE: { send: async (m) => { sent.push(m); } } };
  return { env, sent, db: store(env) };
}

async function preview(db) {
  const id = `lm_writingtest${++n}`;
  const magnet = { format: "guide", formatLabel: "Guide", title: "The Roof Guide", subtitle: "For owners.", bullets: [], chapters: [{ title: "Outline chapter", summary: "Sum." }], cta: "" };
  await db.saveMagnet({ id, domain: "example.com", url: "https://example.com/", brand: { name: "Example", services: [], pains: [] }, magnet, mode: "ai", ip_hash: "x", created_at: Date.now() });
  return id;
}

/** Leaves an email. Returns the response once everything it left running in the background is done. */
async function leaveEmail(env, id) {
  const background = [];
  const body = JSON.stringify({ id, name: "Pat Lee", company: "Example", email: "pat@example.com" });
  const res = await worker.fetch(new Request(`${SITE}/api/lead`, { method: "POST", body }), env, { waitUntil: (p) => background.push(p) });
  await Promise.allSettled(background);
  return res;
}

/** Hands one queued message to the Worker, as Cloudflare does. Returns "done" or "retry". */
async function deliver(env, body, attempts = 1) {
  let outcome = "done"; // a handler that returns normally acknowledges its messages
  const message = { id: "m", body, attempts, ack() { outcome = "done"; }, retry() { outcome = "retry"; } };
  await worker.queue({ queue: "lead-machine-write", messages: [message] }, env, {});
  return outcome;
}

/** Starts `first`, and runs `second` while `first` is waiting for Claude. Returns both results. */
async function during({ calls, set }, first, second) {
  let release;
  set.hold = new Promise((r) => { release = r; });
  const before = calls.claude;
  const running = first();
  while (calls.claude === before) await new Promise((r) => setTimeout(r, 1));
  const during = await second();
  release();
  return [await running, during];
}

const openPage = async (env, id) => (await worker.fetch(new Request(`${SITE}/api/magnet?id=${id}&full=1`), env, {})).json();

test("leaving an email queues the writing instead of doing it in the background", async (t) => {
  const { calls } = outside(t);
  const { env, sent, db } = setup();
  const id = await preview(db);
  assert.equal((await leaveEmail(env, id)).status, 200);
  assert.deepEqual(sent, [{ id, origin: SITE }]);
  assert.equal(calls.claude, 0);
});

test("the queue writes the full version and emails it, once", async (t) => {
  const { calls } = outside(t);
  const { env, sent, db } = setup();
  const id = await preview(db);
  await leaveEmail(env, id);

  assert.equal(await deliver(env, sent[0]), "done");
  assert.equal((await db.getMagnet(id)).full.intro, "Written by Claude.");
  assert.equal(calls.emails.length, 1);
  assert.equal(calls.emails[0].to[0].email, "pat@example.com");
  assert.ok(calls.emails[0].htmlContent.includes(`${SITE}/m/?id=${id}`));

  // Queues can deliver the same message twice.
  assert.equal(await deliver(env, sent[0]), "done");
  assert.equal(calls.claude, 1);
  assert.equal(calls.emails.length, 1);
});

test("when Claude fails the queue tries again, and settles for the outline in the end", async (t) => {
  const { calls, set } = outside(t, { claude: 400 });
  const { env, sent, db } = setup();
  const recovers = await preview(db), never = await preview(db);
  await leaveEmail(env, recovers);
  await leaveEmail(env, never);

  assert.equal(await deliver(env, sent[0], 1), "retry");
  assert.equal((await db.getMagnet(recovers)).full, null);
  assert.equal(calls.emails.length, 0);
  set.claude = 0;
  assert.equal(await deliver(env, sent[0], 2), "done");
  assert.equal((await db.getMagnet(recovers)).full.intro, "Written by Claude.");

  set.claude = 400;
  assert.equal(await deliver(env, sent[1], 1), "retry");
  assert.equal(await deliver(env, sent[1], 2), "retry");
  assert.equal(await deliver(env, sent[1], 3), "done");
  assert.equal((await db.getMagnet(never)).full.sections[0].heading, "Outline chapter");
  assert.equal(calls.emails.length, 2);
});

test("a failed email is sent again without writing again", async (t) => {
  const { calls, set } = outside(t, { brevo: 500 });
  const { env, sent, db } = setup();
  const id = await preview(db);
  await leaveEmail(env, id);
  assert.equal(await deliver(env, sent[0], 1), "retry");
  assert.equal((await db.getMagnet(id)).sent_at ?? null, null);
  set.brevo = 0;
  assert.equal(await deliver(env, sent[0], 2), "done");
  assert.equal(calls.claude, 1);
  assert.equal(calls.emails.length, 1);
});

test("a page opened while the queue is writing waits instead of writing it twice", async (t) => {
  const services = outside(t), { calls } = services;
  const { env, sent, db } = setup();
  const id = await preview(db);
  await leaveEmail(env, id);
  const [outcome, page] = await during(services, () => deliver(env, sent[0]), () => openPage(env, id));
  assert.equal(outcome, "done");
  assert.equal(page.writing, true);
  assert.equal(page.full, undefined);
  assert.equal(calls.claude, 1);
  assert.equal((await openPage(env, id)).full.intro, "Written by Claude.");
});

test("a page opened before the queue starts writes it, and the queue then sends the email", async (t) => {
  const services = outside(t), { calls } = services;
  const { env, sent, db } = setup();
  const id = await preview(db);
  await leaveEmail(env, id);
  const [page, outcome] = await during(services, () => openPage(env, id), () => deliver(env, sent[0], 1));
  assert.equal(page.full.intro, "Written by Claude.");
  assert.equal(outcome, "retry");
  assert.equal(calls.emails.length, 0);
  assert.equal(await deliver(env, sent[0], 2), "done");
  assert.equal(calls.claude, 1);
  assert.equal(calls.emails.length, 1);
});

test("a write that was cut off is picked up again after a few minutes", async (t) => {
  outside(t);
  const { env, sent, db } = setup();
  const id = await preview(db);
  await leaveEmail(env, id);
  const minute = 60_000, now = Date.now();
  assert.equal(await db.claimWriting(id, now - minute, 0), true); // a run that started a minute ago
  assert.equal(await deliver(env, sent[0], 2), "retry");
  await db.releaseWriting(id);
  assert.equal(await db.claimWriting(id, now - 5 * minute, 0), true); // one that never finished
  assert.equal(await deliver(env, sent[0], 3), "done");
  assert.equal((await db.getMagnet(id)).full.intro, "Written by Claude.");
});

test("without a working queue the lead magnet is still written and emailed", async (t) => {
  const { calls } = outside(t);
  for (const WRITE_QUEUE of [undefined, { send: async () => { throw new Error("queue is down"); } }]) {
    const { env, db } = setup();
    const id = await preview(db);
    assert.equal((await leaveEmail({ ...env, WRITE_QUEUE }, id)).status, 200);
    assert.equal((await db.getMagnet(id)).full.intro, "Written by Claude.");
  }
  assert.equal(calls.emails.length, 2);
});
