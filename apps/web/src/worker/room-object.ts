// One Durable Object per room code. It keeps the Room in memory and its sockets open
// (no hibernation), so a deploy or an eviction ends a running game.
import { DurableObject } from 'cloudflare:workers';
import type { ClientMessage, ServerMessage, Settings } from '../shared/protocol';
import { type Client, Room } from './room';

const MAX_MESSAGE = 4096;

export class RoomObject extends DurableObject {
  private room: Room | undefined;

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/init') {
      if (this.room) return new Response('taken', { status: 409 });
      const { code, settings } = (await request.json()) as { code: string; settings: Partial<Settings> };
      this.room = new Room(code, sanitize(settings));
      return new Response('created', { status: 201 });
    }

    if (url.pathname === '/exists') {
      return Response.json({ exists: !!this.room, phase: this.room?.currentPhase }, { status: this.room ? 200 : 404 });
    }

    if (!this.room) return new Response('No such room', { status: 404 });
    const room = this.room;

    const pair = new WebSocketPair();
    const [browser, server] = Object.values(pair);
    server.accept();

    const client: Client = {
      role: url.searchParams.get('role') === 'table' ? 'table' : 'player',
      send(message: ServerMessage) {
        try {
          server.send(JSON.stringify(message));
        } catch {
          // the socket is closing; its close event removes it
        }
      },
    };
    room.connect(client);

    server.addEventListener('message', (event) => {
      if (typeof event.data !== 'string' || event.data.length > MAX_MESSAGE) return;
      let message: ClientMessage;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      if (message && typeof message === 'object' && typeof message.type === 'string') room.handle(client, message);
    });
    const close = () => room.disconnect(client);
    server.addEventListener('close', close);
    server.addEventListener('error', close);

    return new Response(null, { status: 101, webSocket: browser });
  }
}

function sanitize(settings: Partial<Settings> | undefined): Partial<Settings> {
  const out: Partial<Settings> = {};
  if (!settings || typeof settings !== 'object') return out;
  for (const key of ['tableScreen', 'stackDrawTwo', 'stackDrawFour', 'jumpIn', 'scoreTo500'] as const) {
    if (typeof settings[key] === 'boolean') out[key] = settings[key];
  }
  return out;
}
