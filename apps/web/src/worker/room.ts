// One room: seats, settings and the running game. Pure logic with no Cloudflare APIs, so it can be
// tested directly; the Durable Object in `room-object.ts` only connects sockets to it.
import {
  Card,
  Color as EngineColor,
  CumulativeDrawFour,
  CumulativeDrawTwo,
  Game,
  GameDirection,
  JumpIn,
  Player,
  Value,
} from 'uno-engine';
import {
  type CardValue,
  type CardView,
  type ClientMessage,
  type Color,
  colors,
  defaultSettings,
  type Phase,
  type RoomState,
  type ServerMessage,
  type Settings,
} from '../shared/protocol';

export interface Client {
  role: 'table' | 'player';
  /** The seat this socket plays, once it has joined. */
  seat?: string;
  send(message: ServerMessage): void;
}

interface Seat {
  id: string;
  name: string;
  bot: boolean;
  token: string;
  score: number;
}

export interface RoomOptions {
  /** Runs `fn` after `ms` milliseconds (bots think, then act). */
  schedule?: (fn: () => void, ms: number) => void;
  random?: () => number;
  token?: () => string;
}

const MAX_SEATS = 10;
const MAX_NAME = 16;
const WINNING_SCORE = 500;
const BOT_NAMES = ['Max', 'Pip', 'Juno', 'Rex', 'Lola', 'Bo', 'Nina', 'Ziggy', 'Otto', 'Kiki'];

const toEngineColor: Record<Color, EngineColor> = {
  red: EngineColor.RED,
  yellow: EngineColor.YELLOW,
  green: EngineColor.GREEN,
  blue: EngineColor.BLUE,
};
const fromEngineColor: Record<number, Color> = {
  [EngineColor.RED]: 'red',
  [EngineColor.YELLOW]: 'yellow',
  [EngineColor.GREEN]: 'green',
  [EngineColor.BLUE]: 'blue',
};
const toEngineValue: Record<CardValue, Value> = {
  '0': Value.ZERO, '1': Value.ONE, '2': Value.TWO, '3': Value.THREE, '4': Value.FOUR,
  '5': Value.FIVE, '6': Value.SIX, '7': Value.SEVEN, '8': Value.EIGHT, '9': Value.NINE,
  draw2: Value.DRAW_TWO, reverse: Value.REVERSE, skip: Value.SKIP, wild: Value.WILD, wild4: Value.WILD_DRAW_FOUR,
};
const fromEngineValue = Object.fromEntries(
  Object.entries(toEngineValue).map(([k, v]) => [v, k]),
) as Record<number, CardValue>;

export function cardView(card: Card): CardView {
  const view: CardView = { value: fromEngineValue[card.value] };
  if (card.color !== undefined) view.color = fromEngineColor[card.color];
  return view;
}

export function describeCard(card: CardView): string {
  const names: Partial<Record<CardValue, string>> = {
    draw2: 'Draw Two', reverse: 'Reverse', skip: 'Skip', wild: 'Wild', wild4: 'Wild Draw Four',
  };
  const name = names[card.value] ?? card.value;
  if (card.value === 'wild' || card.value === 'wild4') return name;
  return `${card.color ? capitalize(card.color) + ' ' : ''}${name}`;
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

class RoomError extends Error {}

export class Room {
  readonly code: string;
  settings: Settings;
  private phase: Phase = 'lobby';
  private seats: Seat[] = [];
  private hostId: string | undefined;
  private clients = new Set<Client>();
  private game: Game | undefined;
  private result: RoomState['result'];
  private notice: RoomState['notice'];
  private noticeSeq = 0;
  private nextSeat = 1;
  /** Grows with every change; a bot acts only if nothing changed while it was thinking. */
  private version = 0;
  private pendingCatches = new Set<string>();
  private schedule: (fn: () => void, ms: number) => void;
  private random: () => number;
  private newToken: () => string;

  constructor(code: string, settings: Partial<Settings> = {}, options: RoomOptions = {}) {
    this.code = code;
    this.settings = { ...defaultSettings, ...settings };
    this.schedule = options.schedule ?? ((fn, ms) => void setTimeout(fn, ms));
    this.random = options.random ?? Math.random;
    this.newToken = options.token ?? (() => crypto.randomUUID());
  }

  get currentPhase() {
    return this.phase;
  }

  connect(client: Client) {
    this.clients.add(client);
    client.send({ type: 'state', state: this.stateFor(client) });
  }

  disconnect(client: Client) {
    this.clients.delete(client);
    if (client.seat) this.broadcast();
  }

  handle(client: Client, message: ClientMessage) {
    try {
      this.apply(client, message);
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      client.send({ type: 'error', message: this.withNames(text) });
      return;
    }
    this.changed();
  }

  private apply(client: Client, message: ClientMessage) {
    switch (message.type) {
      case 'join':
        return this.join(client, message.name, message.token);
      case 'settings':
        this.requireHost(client, 'lobby');
        return this.updateSettings(message.settings);
      case 'addBot':
        this.requireHost(client, 'lobby');
        return this.addBot();
      case 'removeSeat':
        this.requireHost(client, 'lobby');
        return this.removeSeat(message.seat);
      case 'start':
        this.requireHost(client, 'lobby');
        if (this.seats.length < 2) throw new RoomError('Two players are needed to start.');
        return this.newRound();
      case 'nextRound':
        this.requireHost(client, 'roundOver');
        return this.newRound();
      case 'newGame':
        this.requireHost(client);
        if (this.phase !== 'roundOver' && this.phase !== 'gameOver')
          throw new RoomError('Finish the round first.');
        return this.backToLobby();
      case 'play': {
        const player = this.requirePlayer(client);
        if (this.game!.currentPlayer.name !== player.name) return this.jumpIn(player, message.card);
        return this.play(player, message.card, message.chosenColor);
      }
      case 'draw':
        return this.draw(this.requireTurn(client));
      case 'pass':
        return this.pass(this.requireTurn(client));
      case 'uno':
        return this.yell(this.requirePlayer(client));
      case 'catch':
        return this.catchUno(this.requirePlayer(client), message.seat);
      default:
        throw new RoomError('Unknown action.');
    }
  }

  // --- lobby -------------------------------------------------------------------------------

  private join(client: Client, rawName: string, token?: string) {
    if (client.role !== 'player') throw new RoomError('The table screen cannot take a seat.');
    const reclaimed = token ? this.seats.find((s) => !s.bot && s.token === token) : undefined;
    if (reclaimed) {
      client.seat = reclaimed.id;
      client.send({ type: 'welcome', seat: reclaimed.id, token: reclaimed.token });
      return;
    }
    if (this.phase !== 'lobby')
      throw new RoomError('This game has already started. Join when the host starts a new one.');
    const name = String(rawName ?? '').trim().slice(0, MAX_NAME);
    if (!name) throw new RoomError('Type your name to sit down.');
    if (this.seats.some((s) => s.name.toLowerCase() === name.toLowerCase()))
      throw new RoomError(`Someone called ${name} is already at the table.`);
    if (this.seats.length >= MAX_SEATS) throw new RoomError('The table is full.');

    const seat: Seat = { id: `s${this.nextSeat++}`, name, bot: false, token: this.newToken(), score: 0 };
    this.seats.push(seat);
    this.hostId ??= seat.id;
    client.seat = seat.id;
    client.send({ type: 'welcome', seat: seat.id, token: seat.token });
    this.say(`${name} sat down`);
  }

  private updateSettings(update: Partial<Settings>) {
    const next = { ...this.settings };
    for (const key of Object.keys(defaultSettings) as (keyof Settings)[]) {
      if (typeof update[key] === 'boolean') next[key] = update[key] as boolean;
    }
    this.settings = next;
  }

  private addBot() {
    if (this.seats.length >= MAX_SEATS) throw new RoomError('The table is full.');
    const taken = new Set(this.seats.map((s) => s.name.toLowerCase()));
    const name = BOT_NAMES.find((n) => !taken.has(n.toLowerCase())) ?? `Bot ${this.nextSeat}`;
    this.seats.push({ id: `s${this.nextSeat++}`, name, bot: true, token: '', score: 0 });
    this.say(`${name} (bot) sat down`);
  }

  private removeSeat(id: string) {
    if (id === this.hostId) throw new RoomError('The host cannot leave the table.');
    const seat = this.seats.find((s) => s.id === id);
    if (!seat) return;
    this.seats = this.seats.filter((s) => s.id !== id);
    for (const client of this.clients) {
      if (client.seat === id) {
        client.seat = undefined;
        client.send({ type: 'error', message: 'The host removed you from the table.' });
      }
    }
    this.say(`${seat.name} left`);
  }

  private backToLobby() {
    this.game = undefined;
    this.result = undefined;
    this.seats.forEach((s) => (s.score = 0));
    this.phase = 'lobby';
  }

  // --- game --------------------------------------------------------------------------------

  private newRound() {
    const rules = [];
    if (this.settings.stackDrawTwo) rules.push(CumulativeDrawTwo);
    if (this.settings.stackDrawFour) rules.push(CumulativeDrawFour);
    if (this.settings.jumpIn) rules.push(JumpIn);
    this.game = new Game(
      this.seats.map((s) => s.id),
      rules,
    );
    this.result = undefined;
    this.pendingCatches.clear();
    this.phase = 'playing';
    this.say(`${this.seatName(this.game.currentPlayer.name)} starts`);
  }

  private play(player: Player, view: CardView, chosenColor?: Color) {
    const game = this.game!;
    const value = toEngineValue[view?.value];
    if (value === undefined) throw new RoomError('Unknown card.');
    const card = player.hand.find((c) =>
      c.isWildCard() ? c.value === value : c.value === value && c.color === toEngineColor[view.color!],
    );
    if (!card) throw new RoomError('That card is not in your hand.');

    const top = game.discardedCard;
    if (game.cardsToDraw > 0 && card.value !== top.value)
      throw new RoomError(`Draw ${game.cardsToDraw} or stack another ${describeCard(cardView(top))}.`);
    if (!card.isWildCard() && !card.matches(top))
      throw new RoomError(`That doesn’t go on ${describeCard(cardView(top))}.`);

    if (card.isWildCard()) {
      if (!chosenColor || !colors.includes(chosenColor)) throw new RoomError('Pick a colour.');
      card.color = toEngineColor[chosenColor];
    }
    const victim = this.seatName(game.nextPlayer.name);
    try {
      game.play(card);
    } catch (error) {
      if (card.isWildCard()) card.color = undefined as unknown as EngineColor; // back to an unplayed wild
      throw error;
    }

    const name = this.seatName(player.name);
    const played = cardView(card);
    const text =
      card.isWildCard() ? `${name} played ${describeCard(played)}: ${capitalize(played.color!)}` : `${name} played ${describeCard(played)}`;
    const draws = card.value === Value.DRAW_TWO ? 2 : card.value === Value.WILD_DRAW_FOUR ? 4 : 0;
    if (game.cardsToDraw > 0) this.say(`${text} (+${game.cardsToDraw})`);
    else if (draws && !game.isOver) this.say(`${text}: ${victim} draws ${draws}`);
    else this.say(text);

    if (game.isOver) this.endRound(player.name);
  }

  private jumpIn(player: Player, view: CardView) {
    const game = this.game!;
    if (!this.settings.jumpIn) throw new RoomError('Wait for your turn.');
    const top = game.discardedCard;
    const card = player.hand.find(
      (c) => !c.isWildCard() && c.value === toEngineValue[view?.value] && c.color === toEngineColor[view.color!],
    );
    if (!card || top.isWildCard() || card.value !== top.value || card.color !== top.color)
      throw new RoomError('Wait for your turn. Only the exact same card can jump in.');
    game.jumpIn(player, card);
    const name = this.seatName(player.name);
    this.say(`${name} jumped in with ${describeCard(cardView(card))}`);
    if (game.isOver) this.endRound(player.name);
  }

  private draw(player: Player) {
    const game = this.game!;
    const owed = game.cardsToDraw;
    game.draw();
    const name = this.seatName(player.name);
    this.say(owed > 0 ? `${name} drew ${owed}` : `${name} drew a card`);
  }

  private pass(player: Player) {
    this.game!.pass();
    this.say(`${this.seatName(player.name)} passed`);
  }

  private yell(player: Player) {
    const drew = this.game!.uno(player);
    const name = this.seatName(player.name);
    if (drew.length === 0) this.say(`${name}: UNO!`);
    else if (drew.some((p) => p.name === player.name)) this.say(`${name} yelled UNO! for nothing and draws 2`);
    else this.say(`${name} caught ${drew.map((p) => this.seatName(p.name)).join(' and ')}: +2`);
  }

  private catchUno(accuser: Player, accusedId: string) {
    const game = this.game!;
    const accused = game.getPlayer(accusedId);
    if (!accused) throw new RoomError('No such player.');
    const drew = game.catchUno(accuser, accused);
    const a = this.seatName(accuser.name);
    const b = this.seatName(accused.name);
    this.say(drew === accused ? `${a} caught ${b} without UNO!: ${b} draws 2` : `${a} called out ${b} wrongly and draws 2`);
  }

  private endRound(winnerId: string) {
    const game = this.game!;
    const points = game.calculateScore();
    const winner = this.seats.find((s) => s.id === winnerId)!;
    this.result = { winner: winner.id, points };
    if (this.settings.scoreTo500) {
      winner.score += points;
      if (winner.score >= WINNING_SCORE) {
        this.result.champion = winner.id;
        this.phase = 'gameOver';
        this.say(`${winner.name} wins the game with ${winner.score} points`);
        return;
      }
    }
    this.phase = 'roundOver';
    this.say(`${winner.name} wins the round`);
  }

  // --- bots --------------------------------------------------------------------------------

  private scheduleBots() {
    const game = this.game;
    if (this.phase !== 'playing' || !game) return;

    const current = this.seats.find((s) => s.id === game.currentPlayer.name);
    if (current?.bot) {
      const version = this.version;
      this.schedule(() => {
        if (this.version !== version || this.phase !== 'playing') return;
        this.botTurn();
        this.changed();
      }, 900 + Math.floor(this.random() * 700));
    }

    // Bots jump in when they hold the exact card on top of the pile.
    if (this.settings.jumpIn) {
      const top = game.discardedCard;
      for (const seat of this.seats) {
        if (!seat.bot || seat.id === game.currentPlayer.name || top.isWildCard()) continue;
        const player = game.getPlayer(seat.id)!;
        if (!player.hand.some((c) => c.value === top.value && c.color === top.color)) continue;
        const version = this.version;
        this.schedule(() => {
          if (this.version !== version || this.phase !== 'playing' || this.game !== game) return;
          const card = player.hand.find((c) => c.value === top.value && c.color === top.color);
          if (!card || game.discardedCard !== top) return;
          if (player.hand.length === 2) this.yell(player);
          this.jumpIn(player, cardView(card));
          this.changed();
        }, 1200 + Math.floor(this.random() * 1500));
        break;
      }
    }

    // Bots pay attention: a player left with one card and no UNO! gets caught after a moment.
    const bots = this.seats.filter((s) => s.bot);
    if (bots.length === 0) return;
    for (const player of game.players) {
      if (player.hand.length !== 1 || game.hasYelledUno(player) || this.pendingCatches.has(player.name)) continue;
      this.pendingCatches.add(player.name);
      this.schedule(() => {
        this.pendingCatches.delete(player.name);
        if (this.phase !== 'playing' || this.game !== game) return;
        if (player.hand.length !== 1 || game.hasYelledUno(player)) return;
        const bot = bots.find((b) => b.id !== player.name && this.seats.includes(b));
        if (!bot) return;
        this.catchUno(game.getPlayer(bot.id)!, player.name);
        this.changed();
      }, 3000 + Math.floor(this.random() * 2500));
    }
  }

  private botTurn() {
    const game = this.game!;
    const player = game.currentPlayer;
    const top = game.discardedCard;

    let card: Card | undefined;
    if (game.cardsToDraw > 0) {
      card = player.hand.find((c) => c.value === top.value);
    } else {
      card = this.pickCard(player.hand, top);
    }

    if (!card) {
      if (game.cardsToDraw > 0 || !game.hasDrawn) this.draw(player);
      else this.pass(player);
      return;
    }

    if (player.hand.length === 2) this.yell(player);
    const chosen = card.isWildCard() ? this.favouriteColor(player.hand.filter((c) => c !== card)) : undefined;
    this.play(player, { value: fromEngineValue[card.value], color: card.color && fromEngineColor[card.color] }, chosen);
  }

  /** The first legal card: same colour (highest first), then same value, then wild, then wild draw four. */
  private pickCard(hand: Card[], top: Card) {
    const sameColor = hand
      .filter((c) => !c.isWildCard() && c.color === top.color)
      .sort((a, b) => b.value - a.value);
    return (
      sameColor[0] ??
      hand.find((c) => !c.isWildCard() && c.value === top.value) ??
      hand.find((c) => c.value === Value.WILD) ??
      hand.find((c) => c.value === Value.WILD_DRAW_FOUR)
    );
  }

  private favouriteColor(hand: Card[]): Color {
    const counts = new Map<Color, number>();
    for (const c of hand) {
      if (c.color === undefined) continue;
      const color = fromEngineColor[c.color];
      counts.set(color, (counts.get(color) ?? 0) + 1);
    }
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    return best ? best[0] : colors[Math.floor(this.random() * colors.length)];
  }

  // --- state -------------------------------------------------------------------------------

  private changed() {
    this.version++;
    this.broadcast();
    this.scheduleBots();
  }

  private broadcast() {
    for (const client of this.clients) client.send({ type: 'state', state: this.stateFor(client) });
  }

  stateFor(client: Client): RoomState {
    const game = this.game;
    const connected = new Set([...this.clients].map((c) => c.seat).filter(Boolean));
    const state: RoomState = {
      code: this.code,
      phase: this.phase,
      settings: this.settings,
      seats: this.seats.map((s) => {
        const player = game?.getPlayer(s.id);
        return {
          id: s.id,
          name: s.name,
          bot: s.bot,
          host: s.id === this.hostId,
          connected: s.bot || connected.has(s.id),
          cards: player ? player.hand.length : 0,
          unoCalled: !!player && game!.hasYelledUno(player) && player.hand.length > 0 && player.hand.length <= 2,
          score: s.score,
        };
      }),
      result: this.result,
      notice: this.notice,
    };
    if (game) {
      const top = game.discardedCard;
      state.table = {
        top: cardView(top),
        color: fromEngineColor[top.color!],
        drawPile: game.deck.length,
        direction: game.playingDirection === GameDirection.CLOCKWISE ? 'clockwise' : 'counterclockwise',
        currentSeat: game.currentPlayer.name,
        cardsToDraw: game.cardsToDraw,
        hasDrawn: game.hasDrawn,
      };
    }
    if (client.seat && this.seats.some((s) => s.id === client.seat)) {
      const hand = game?.getPlayer(client.seat)?.hand ?? [];
      state.you = { seat: client.seat, hand: hand.map(cardView) };
    }
    return state;
  }

  // --- helpers -----------------------------------------------------------------------------

  private requireHost(client: Client, phase?: Phase) {
    if (!client.seat || client.seat !== this.hostId) throw new RoomError('Only the host can do that.');
    if (phase && this.phase !== phase) throw new RoomError('Not now.');
  }

  private requirePlayer(client: Client): Player {
    if (this.phase !== 'playing' || !this.game) throw new RoomError('The game is not running.');
    const player = client.seat ? this.game.getPlayer(client.seat) : undefined;
    if (!player) throw new RoomError('You are not playing in this round.');
    return player;
  }

  private requireTurn(client: Client): Player {
    const player = this.requirePlayer(client);
    if (this.game!.currentPlayer.name !== player.name) throw new RoomError('Wait for your turn.');
    return player;
  }

  private seatName(id: string) {
    return this.seats.find((s) => s.id === id)?.name ?? id;
  }

  /** Engine errors name players by seat id; show their names instead. */
  private withNames(text: string) {
    return text.replace(/\bs\d+\b/g, (id) => this.seatName(id));
  }

  private say(text: string) {
    this.notice = { seq: ++this.noticeSeq, text };
  }
}
