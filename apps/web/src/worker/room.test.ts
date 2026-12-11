import { expect, test } from '@rstest/core';
import type { CardView, RoomState, ServerMessage } from '../shared/protocol';
import { type Client, Room } from './room';

// Happy path: a host and two bots play a whole round. Enough to catch an engine or
// dependency change that breaks the game loop.
test('a human and two bots play a round to the end', () => {
  const queue: (() => void)[] = [];
  const room = new Room('ABCD', {}, { schedule: (fn) => queue.push(fn) });

  let state: RoomState | undefined;
  const errors: string[] = [];
  const human: Client = {
    role: 'player',
    send(message: ServerMessage) {
      if (message.type === 'state') state = message.state;
      if (message.type === 'error') errors.push(message.message);
    },
  };
  const tv: Client = { role: 'table', send() {} };

  room.connect(tv);
  room.connect(human);
  room.handle(human, { type: 'join', name: 'Gui' });
  room.handle(human, { type: 'addBot' });
  room.handle(human, { type: 'addBot' });
  room.handle(human, { type: 'start' });
  expect(state?.phase).toBe('playing');
  expect(state?.seats).toHaveLength(3);

  for (let step = 0; step < 5000 && state?.phase === 'playing'; step++) {
    const table = state.table!;
    if (table.currentSeat === state.you!.seat) {
      const hand = state.you!.hand;
      const fits = (c: CardView) =>
        table.cardsToDraw > 0
          ? c.value === table.top.value
          : c.value === 'wild' || c.value === 'wild4' || c.color === table.color || c.value === table.top.value;
      const card = hand.find(fits);
      if (card) {
        if (hand.length === 2) room.handle(human, { type: 'uno' });
        room.handle(human, { type: 'play', card, chosenColor: 'red' });
      } else if (table.cardsToDraw > 0 || !table.hasDrawn) {
        room.handle(human, { type: 'draw' });
      } else {
        room.handle(human, { type: 'pass' });
      }
    } else {
      const next = queue.shift();
      if (!next) throw new Error('A bot should be about to move');
      next();
    }
  }

  expect(errors).toEqual([]);
  expect(state?.phase).toBe('roundOver');
  expect(state?.result?.winner).toBeTruthy();
});

test('table sockets never see a hand; players see only their own', () => {
  const room = new Room('ABCD', {}, { schedule: () => {} });
  const states: Record<string, RoomState> = {};
  const client = (name: string, role: Client['role']): Client => ({
    role,
    send(m) {
      if (m.type === 'state') states[name] = m.state;
    },
  });
  const tv = client('tv', 'table');
  const ana = client('ana', 'player');
  const bia = client('bia', 'player');
  [tv, ana, bia].forEach((c) => room.connect(c));
  room.handle(ana, { type: 'join', name: 'Ana' });
  room.handle(bia, { type: 'join', name: 'Bia' });
  room.handle(ana, { type: 'start' });

  expect(states.tv.you).toBeUndefined();
  expect(states.ana.you?.hand).toHaveLength(7);
  expect(states.bia.you?.seat).not.toBe(states.ana.you?.seat);
  expect(states.tv.seats.map((s) => s.cards)).toEqual([7, 7]);
});

test('a phone that reconnects with its token gets its seat back', () => {
  const room = new Room('ABCD', {}, { schedule: () => {}, token: () => 'secret' });
  let welcome: ServerMessage | undefined;
  const first: Client = { role: 'player', send: (m) => m.type === 'welcome' && (welcome = m) };
  room.connect(first);
  room.handle(first, { type: 'join', name: 'Ana' });
  room.disconnect(first);

  const again: Client = { role: 'player', send() {} };
  room.connect(again);
  room.handle(again, { type: 'join', name: '', token: 'secret' });
  expect(again.seat).toBe(first.seat);
  expect(welcome).toEqual({ type: 'welcome', seat: first.seat, token: 'secret' });
});
