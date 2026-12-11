// Worker entry: the room API. Static assets (the client) are served by the assets binding;
// only /api/* reaches this code.
import { ROOM_CODE } from '../shared/protocol';
export { RoomObject } from './room-object';

export interface Env {
  ROOMS: DurableObjectNamespace;
}

// No I or O, so a code read off a TV is not mistaken for 1 or 0.
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return [...bytes].map((b) => LETTERS[b % LETTERS.length]).join('');
}

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as { settings?: unknown };
      for (let attempt = 0; attempt < 8; attempt++) {
        const code = newCode();
        const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
        const res = await stub.fetch('https://room/init', {
          method: 'POST',
          body: JSON.stringify({ code, settings: body.settings ?? {} }),
        });
        if (res.status === 201) return json({ code }, 201);
      }
      return json({ error: 'No free room code, try again.' }, 503);
    }

    const match = url.pathname.match(/^\/api\/rooms\/([A-Za-z]{4})(\/ws)?$/);
    if (match) {
      const code = match[1].toUpperCase();
      if (!ROOM_CODE.test(code)) return json({ error: 'Bad room code.' }, 400);
      const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
      if (match[2]) {
        if (request.headers.get('upgrade') !== 'websocket') return json({ error: 'Expected a WebSocket.' }, 426);
        return stub.fetch(request);
      }
      return stub.fetch('https://room/exists');
    }

    return json({ error: 'Not found.' }, 404);
  },
};
