// Pocket Tanks — live duel relay.
//
// One Durable Object per room id. It stores exactly one JSON document:
// the latest board snapshot plus a revision number. Clients poll it and
// publish with an optimistic-concurrency `prev` check, so a stale write
// can never clobber a newer board.
//
// No accounts, no database, no sockets, no cron. The room deletes itself
// 24h after the last write.

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff'
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });

const ROOM_ID = /^[A-Z0-9]{4,16}$/;
const MAX_CODE = 24000;
const ROOM_TTL = 24 * 60 * 60 * 1000;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      if (url.pathname === '/api/health') return json({ ok: true, t: Date.now() });

      const m = /^\/api\/room\/([A-Za-z0-9]+)$/.exec(url.pathname);
      if (!m || !ROOM_ID.test(m[1].toUpperCase())) return json({ error: 'not_found' }, 404);

      const id = env.ROOMS.idFromName(m[1].toUpperCase());
      return env.ROOMS.get(id).fetch(request);
    }

    return env.ASSETS.fetch(request);
  }
};

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.doc = undefined;
  }

  async load() {
    if (this.doc !== undefined) return this.doc;
    this.doc = (await this.ctx.storage.get('doc')) || null;
    return this.doc;
  }

  async fetch(request) {
    const method = request.method.toUpperCase();

    if (method === 'GET' || method === 'HEAD') {
      const doc = await this.load();
      if (!doc) return json({ v: 0 }, 404);
      return json(doc);
    }

    if (method === 'PUT' || method === 'POST') {
      let body;
      try {
        body = await request.json();
      } catch (_) {
        return json({ error: 'bad_json' }, 400);
      }
      if (!body || typeof body.code !== 'string' || body.code.length > MAX_CODE) {
        return json({ error: 'bad_body' }, 400);
      }

      const doc = await this.load();
      const cur = doc ? doc.v : 0;
      const prev = Number.isFinite(body.prev) ? body.prev : -1;

      // Optimistic concurrency: the writer must have seen the current board.
      if (prev !== cur) return json({ error: 'conflict', v: cur }, 409);

      // A "join" packet only announces presence. It must never carry a board,
      // or a late joiner would roll the field back to an older snapshot.
      const joinOnly = !!body.join && !!doc;

      const next = {
        v: cur + 1,
        code: joinOnly ? doc.code : body.code,
        st: joinOnly ? doc.st : (body.st || null),
        sr: joinOnly ? doc.sr : (body.sr || null),
        by: joinOnly ? doc.by : (body.by === 'enemy' ? 'enemy' : 'player'),
        at: joinOnly ? doc.at : Date.now(),
        // Transient flags: "fire" tells the rival to play the shot,
        // "join" tells the host somebody opened the link.
        fire: joinOnly ? doc.fire : (body.fire || null),
        over: joinOnly ? (doc.over || 0) : (body.over ? 1 : 0),
        join: body.join ? 1 : 0
      };

      this.doc = next;
      await this.ctx.storage.put('doc', next);
      await this.ctx.storage.setAlarm(Date.now() + ROOM_TTL);
      return json({ v: next.v });
    }

    if (method === 'DELETE') {
      this.doc = null;
      await this.ctx.storage.deleteAll();
      return json({ ok: true });
    }

    return json({ error: 'method_not_allowed' }, 405);
  }

  async alarm() {
    this.doc = null;
    await this.ctx.storage.deleteAll();
  }
}
