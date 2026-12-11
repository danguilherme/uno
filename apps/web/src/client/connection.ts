import type { ClientMessage, ServerMessage } from '../shared/protocol';

/**
 * A room socket that reconnects on its own: phones lock and wake, Wi-Fi drops.
 * `onOpen` runs after every (re)connection, so the caller can rejoin its seat.
 */
export class Connection {
  private ws: WebSocket | undefined;
  private retry = 0;
  private timer: number | undefined;
  private closed = false;

  constructor(
    private code: string,
    private role: 'table' | 'player',
    private onMessage: (message: ServerMessage) => void,
    private onOpen: () => void,
    private onStatus: (online: boolean) => void,
  ) {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && !this.isOpen()) this.connect();
    });
    window.addEventListener('online', () => !this.isOpen() && this.connect());
    this.connect();
  }

  send(message: ClientMessage) {
    if (this.isOpen()) this.ws!.send(JSON.stringify(message));
  }

  close() {
    this.closed = true;
    this.ws?.close();
  }

  private isOpen() {
    return this.ws?.readyState === WebSocket.OPEN || this.ws?.readyState === WebSocket.CONNECTING;
  }

  private connect() {
    if (this.closed) return;
    clearTimeout(this.timer);
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${scheme}://${location.host}/api/rooms/${this.code}/ws?role=${this.role}`);
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      this.onStatus(true);
      this.onOpen();
    };
    ws.onmessage = (event) => this.onMessage(JSON.parse(event.data));
    ws.onclose = async () => {
      if (this.ws !== ws) return;
      this.onStatus(false);
      // A deploy or a long idle ends the room; stop retrying then.
      if (navigator.onLine && !(await roomExists(this.code).catch(() => true))) {
        location.href = `/?gone=${this.code}`;
        return;
      }
      const delay = Math.min(10000, 500 * 2 ** this.retry++);
      this.timer = window.setTimeout(() => this.connect(), delay);
    };
  }
}

/** Keeps the screen on while the page is visible (TV and phones). */
export function keepAwake() {
  const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<unknown> } };
  if (!nav.wakeLock) return;
  const request = () => nav.wakeLock!.request('screen').catch(() => {});
  request();
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && request());
}

export async function roomExists(code: string): Promise<boolean> {
  const res = await fetch(`/api/rooms/${code}`);
  return res.ok;
}
