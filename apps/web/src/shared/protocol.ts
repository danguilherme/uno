// Messages between the browser and a room. The server is authoritative: clients send
// actions only, and after every change each socket receives the state it may see.

export type Color = 'red' | 'yellow' | 'green' | 'blue';
export type CardValue =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
  | 'draw2' | 'reverse' | 'skip' | 'wild' | 'wild4';

export interface CardView {
  value: CardValue;
  /** Undefined for a wild card in a hand; the chosen colour once played. */
  color?: Color;
}

export interface Settings {
  /** A TV or laptop shows the shared table; otherwise every phone shows it above the hand. */
  tableScreen: boolean;
  /** House rules. */
  stackDrawTwo: boolean;
  stackDrawFour: boolean;
  /** Play a card identical to the top of the discard pile out of turn; play continues from you. */
  jumpIn: boolean;
  /** Keep score across rounds; the first to 500 points wins. */
  scoreTo500: boolean;
}

// House rules are never on unless the host turns them on (their last picks are remembered on their phone).
export const defaultSettings: Settings = {
  tableScreen: true,
  stackDrawTwo: false,
  stackDrawFour: false,
  jumpIn: false,
  scoreTo500: false,
};

export type Phase = 'lobby' | 'playing' | 'roundOver' | 'gameOver';

export interface SeatView {
  id: string;
  name: string;
  bot: boolean;
  host: boolean;
  connected: boolean;
  /** Cards held. Clients draw this many card backs; they never print the number. */
  cards: number;
  /** The player yelled UNO! for the card(s) they hold. */
  unoCalled: boolean;
  score: number;
}

export interface TableView {
  top: CardView;
  /** The colour to match (the chosen colour after a wild). */
  color: Color;
  drawPile: number;
  direction: 'clockwise' | 'counterclockwise';
  currentSeat: string;
  /** Cards the current player draws unless they stack (house rules). */
  cardsToDraw: number;
  /** The current player has drawn this turn and may play or pass. */
  hasDrawn: boolean;
}

export interface RoundResult {
  winner: string;
  points: number;
  /** Set when the game is over (scoring to 500). */
  champion?: string;
}

export interface RoomState {
  code: string;
  phase: Phase;
  settings: Settings;
  seats: SeatView[];
  /** Present for a player socket. */
  you?: { seat: string; hand: CardView[] };
  table?: TableView;
  result?: RoundResult;
  /** The latest thing that happened, for a one-line caption; `seq` grows with every notice. */
  notice?: { seq: number; text: string };
}

export type ClientMessage =
  | { type: 'join'; name: string; token?: string }
  | { type: 'settings'; settings: Partial<Settings> }
  | { type: 'addBot' }
  | { type: 'removeSeat'; seat: string }
  | { type: 'start' }
  | { type: 'play'; card: CardView; chosenColor?: Color }
  | { type: 'draw' }
  | { type: 'pass' }
  | { type: 'uno' }
  | { type: 'catch'; seat: string }
  | { type: 'nextRound' }
  | { type: 'newGame' };

export type ServerMessage =
  | { type: 'welcome'; seat: string; token: string }
  | { type: 'state'; state: RoomState }
  | { type: 'error'; message: string };

export const colors: Color[] = ['red', 'yellow', 'green', 'blue'];
export const ROOM_CODE = /^[A-Z]{4}$/;
