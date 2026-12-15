// Storage for generated lead magnets, leads, orders and applications.
// Uses the D1 database when it is bound; otherwise an in-memory store so the site still runs
// in local development (data is lost on restart and is not shared between Worker instances).

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS magnets (
     id TEXT PRIMARY KEY, domain TEXT NOT NULL, url TEXT NOT NULL,
     brand TEXT NOT NULL, magnet TEXT NOT NULL, full TEXT,
     mode TEXT NOT NULL, email TEXT, name TEXT, company TEXT, ip_hash TEXT,
     created_at INTEGER NOT NULL, email_at INTEGER, sent_at INTEGER, delivered_at INTEGER, writing_at INTEGER)`,
  `CREATE INDEX IF NOT EXISTS magnets_domain ON magnets (domain, created_at)`,
  `CREATE INDEX IF NOT EXISTS magnets_ip ON magnets (ip_hash, created_at)`,
  `CREATE TABLE IF NOT EXISTS orders (
     id TEXT PRIMARY KEY, magnet_id TEXT, email TEXT, items TEXT NOT NULL, amount INTEGER NOT NULL,
     status TEXT NOT NULL, created_at INTEGER NOT NULL, paid_at INTEGER)`,
  `CREATE INDEX IF NOT EXISTS orders_magnet ON orders (magnet_id)`,
  `CREATE TABLE IF NOT EXISTS applications (
     id TEXT PRIMARY KEY, magnet_id TEXT, email TEXT, answers TEXT NOT NULL, result TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS events (
     id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, magnet_id TEXT, data TEXT, created_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS events_name ON events (name, created_at)`,
];

// Columns added after the first version. A database created earlier gets them here; on a new
// one the statement fails with "duplicate column", which is expected and ignored.
const ADDED_COLUMNS = [
  `ALTER TABLE magnets ADD COLUMN name TEXT`,
  `ALTER TABLE magnets ADD COLUMN company TEXT`,
  `ALTER TABLE magnets ADD COLUMN writing_at INTEGER`,
];

const mem = { magnets: new Map(), orders: new Map(), applications: new Map(), events: [] };
let ready;

const parseRow = (r) => r && { ...r, brand: JSON.parse(r.brand), magnet: JSON.parse(r.magnet), full: r.full ? JSON.parse(r.full) : null };

export function newId(prefix) {
  const bytes = crypto.getRandomValues(new Uint8Array(15));
  let s = "";
  for (const b of bytes) s += "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36];
  return `${prefix}_${s}`;
}

export function store(env) {
  const db = env.DB;
  if (!db) return memoryStore();

  const init = () =>
    (ready ||= (async () => {
      await db.batch(SCHEMA.map((q) => db.prepare(q)));
      for (const q of ADDED_COLUMNS) await db.prepare(q).run().catch(() => {});
    })().catch((e) => { ready = null; throw e; }));
  const run = async (sql, ...args) => { await init(); return db.prepare(sql).bind(...args).run(); };
  const first = async (sql, ...args) => { await init(); return db.prepare(sql).bind(...args).first(); };
  const all = async (sql, ...args) => { await init(); return (await db.prepare(sql).bind(...args).all()).results; };

  return {
    persistent: true,
    async saveMagnet(m) {
      await run(
        `INSERT INTO magnets (id, domain, url, brand, magnet, mode, ip_hash, created_at) VALUES (?,?,?,?,?,?,?,?)`,
        m.id, m.domain, m.url, JSON.stringify(m.brand), JSON.stringify(m.magnet), m.mode, m.ip_hash, m.created_at,
      );
    },
    getMagnet: async (id) => parseRow(await first(`SELECT * FROM magnets WHERE id = ?`, id)),
    latestForDomain: async (domain, since) =>
      parseRow(await first(`SELECT * FROM magnets WHERE domain = ? AND created_at > ? AND mode = 'ai' ORDER BY created_at DESC LIMIT 1`, domain, since)),
    countSince: async (since, ipHash) =>
      (ipHash
        ? await first(`SELECT COUNT(*) AS n FROM magnets WHERE created_at > ? AND ip_hash = ?`, since, ipHash)
        : await first(`SELECT COUNT(*) AS n FROM magnets WHERE created_at > ?`, since)).n,
    setLead: (id, { email, name, company }, at) =>
      run(`UPDATE magnets SET email = ?, name = ?, company = ?, email_at = ? WHERE id = ?`, email, name, company, at, id),
    // True for one caller at a time: the row is only taken if nobody holds it, or their claim is from before `stale`.
    claimWriting: async (id, at, stale) =>
      (await run(`UPDATE magnets SET writing_at = ? WHERE id = ? AND full IS NULL AND (writing_at IS NULL OR writing_at < ?)`, at, id, stale)).meta.changes === 1,
    releaseWriting: (id) => run(`UPDATE magnets SET writing_at = NULL WHERE id = ?`, id),
    setFull: (id, full) => run(`UPDATE magnets SET full = ? WHERE id = ?`, JSON.stringify(full), id),
    setSent: (id, at) => run(`UPDATE magnets SET sent_at = ? WHERE id = ?`, at, id),
    saveOrder: (o) =>
      run(`INSERT INTO orders (id, magnet_id, email, items, amount, status, created_at) VALUES (?,?,?,?,?,?,?)`,
        o.id, o.magnet_id, o.email, JSON.stringify(o.items), o.amount, o.status, o.created_at),
    markPaid: (id, email, at) => run(`UPDATE orders SET status = 'paid', paid_at = ?, email = COALESCE(?, email) WHERE id = ?`, at, email, id),
    getOrder: async (id) => {
      const o = await first(`SELECT * FROM orders WHERE id = ?`, id);
      return o && { ...o, items: JSON.parse(o.items) };
    },
    paidItems: async (magnetId) =>
      (await all(`SELECT items FROM orders WHERE magnet_id = ? AND status = 'paid'`, magnetId)).flatMap((r) => JSON.parse(r.items)),
    saveApplication: (a) =>
      run(`INSERT INTO applications (id, magnet_id, email, answers, result, created_at) VALUES (?,?,?,?,?,?)`,
        a.id, a.magnet_id, a.email, JSON.stringify(a.answers), a.result, a.created_at),
    logEvent: (name, magnetId, data) =>
      run(`INSERT INTO events (name, magnet_id, data, created_at) VALUES (?,?,?,?)`, name, magnetId || null, data ? JSON.stringify(data) : null, Date.now()),
  };
}

function memoryStore() {
  const copy = (v) => (v ? structuredClone(v) : null);
  return {
    persistent: false,
    async saveMagnet(m) { mem.magnets.set(m.id, { full: null, email: null, ...m }); },
    async getMagnet(id) { return copy(mem.magnets.get(id)); },
    async latestForDomain(domain, since) {
      return copy([...mem.magnets.values()].filter((m) => m.domain === domain && m.created_at > since && m.mode === "ai").sort((a, b) => b.created_at - a.created_at)[0]);
    },
    async countSince(since, ipHash) {
      return [...mem.magnets.values()].filter((m) => m.created_at > since && (!ipHash || m.ip_hash === ipHash)).length;
    },
    async setLead(id, { email, name, company }, at) { const m = mem.magnets.get(id); if (m) Object.assign(m, { email, name, company, email_at: at }); },
    async claimWriting(id, at, stale) {
      const m = mem.magnets.get(id);
      if (!m || m.full || (m.writing_at && m.writing_at >= stale)) return false;
      m.writing_at = at;
      return true;
    },
    async releaseWriting(id) { const m = mem.magnets.get(id); if (m) m.writing_at = null; },
    async setFull(id, full) { const m = mem.magnets.get(id); if (m) m.full = full; },
    async setSent(id, at) { const m = mem.magnets.get(id); if (m) m.sent_at = at; },
    async saveOrder(o) { mem.orders.set(o.id, { ...o }); },
    async markPaid(id, email, at) { const o = mem.orders.get(id); if (o) Object.assign(o, { status: "paid", paid_at: at, email: email || o.email }); },
    async getOrder(id) { return copy(mem.orders.get(id)); },
    async paidItems(magnetId) { return [...mem.orders.values()].filter((o) => o.magnet_id === magnetId && o.status === "paid").flatMap((o) => o.items); },
    async saveApplication(a) { mem.applications.set(a.id, { ...a }); },
    async logEvent(name, magnetId, data) { mem.events.push({ name, magnetId, data, at: Date.now() }); },
  };
}
