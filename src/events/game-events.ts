import { Card } from '../card';
import type { Game } from '../game';
import { Player } from '../player';
import { Event } from './event';

/**
 * Fired when a player requests cards from the draw pile.
 *
 * `quantity` is writable: the engine draws whatever the listeners leave there.
 *
 * @event
 */
export class BeforeDrawEvent extends Event {
  /**
   * @param {Player} player   The player will draw
   * @param {number} quantity The quantity of cards will be drawn
   * @param {Game} game       The game the event happens in
   */
  constructor(
    public readonly player: Player,
    public quantity: number,
    public readonly game: Game,
  ) {
    super('beforedraw');
  }
}

/**
 * Fired after player's drawn cards are added to his hands.
 *
 * @event
 */
export class DrawEvent extends Event {
  /**
   * @param {Player} player The player that has drawn
   * @param {Card[]} cards The cards that were drawn
   * @param {Game} game The game the event happens in
   */
  constructor(
    public readonly player: Player,
    public readonly cards: Card[],
    public readonly game: Game,
  ) {
    super('draw');
  }
}

/**
 * Fired when a player can pass and requests to pass its turn.
 *
 * @event
 */
export class BeforePassEvent extends Event {
  /**
   * @param {Player} player The player that will pass
   * @param {Game} game The game the event happens in
   */
  constructor(public readonly player: Player, public readonly game: Game) {
    super('beforepass');
  }
}

/**
 * Fired before player discards a card in the discard pile.
 *
 * @event
 */
export class BeforeCardPlayEvent extends Event {
  /**
   * @param {Card} card The card that will be played
   * @param {Player} player The player that will play
   * @param {Game} game The game the event happens in
   */
  constructor(
    public readonly card: Card,
    public readonly player: Player,
    public readonly game: Game,
  ) {
    super('beforecardplay');
  }
}

/**
 * Fired after player's card is thrown in the discard pile.
 *
 * @event
 */
export class CardPlayEvent extends Event {
  /**
   * @param {Card} card The card that was played
   * @param {Player} player The player that played
   * @param {Game} game The game the event happens in
   */
  constructor(
    public readonly card: Card,
    public readonly player: Player,
    public readonly game: Game,
  ) {
    super('cardplay');
  }
}

/**
 * What a played card does to the game. The engine applies it in this order:
 * reverse the direction, give `draw` cards to the next player, skip `skip`
 * players, then end the turn if `endTurn`.
 */
export interface CardEffect {
  /** Cards the next player draws. */
  draw: number;
  /** How many players lose their turn. */
  skip: number;
  /** Whether the direction of play reverses. */
  reverse: boolean;
  /** Whether the turn passes on after the effect; `false` keeps it with the player. */
  endTurn: boolean;
}

/**
 * Fired after `cardplay`, with the effect the played card will have, unless the
 * player's hand is now empty (the game ends instead).
 *
 * The effect fields are writable: the engine applies whatever the listeners leave
 * there. Defaults: DRAW TWO draws 2 and skips 1, WILD DRAW FOUR draws 4 and skips 1,
 * SKIP skips 1, REVERSE reverses (and skips 1 with two players), and every card
 * ends the turn.
 *
 * Canceling it (returning `false`) drops the effect: the card acts like a number card
 * and the turn passes on.
 *
 * @event
 */
export class CardEffectEvent extends Event implements CardEffect {
  draw: number;
  skip: number;
  reverse: boolean;
  endTurn: boolean;

  /**
   * @param {Card} card The card that was played
   * @param {Player} player The player that played
   * @param {CardEffect} effect The card's default effect
   * @param {Game} game The game the event happens in
   */
  constructor(
    public readonly card: Card,
    public readonly player: Player,
    effect: CardEffect,
    public readonly game: Game,
  ) {
    super('cardeffect');
    this.draw = effect.draw;
    this.skip = effect.skip;
    this.reverse = effect.reverse;
    this.endTurn = effect.endTurn;
  }
}

/**
 * Fired when {@link game#currentPlayer | currentPlayer} changes.
 *
 * @event
 */
export class NextPlayerEvent extends Event {
  /**
   * @param {Player} player The new player
   * @param {Game} game The game the event happens in
   */
  constructor(public readonly player: Player, public readonly game: Game) {
    super('nextplayer');
  }
}

/**
 * Fired when a round has been dealt (by the constructor and by every `newGame()`),
 * so house rules can reset their state.
 *
 * @event
 */
export class RoundStartEvent extends Event {
  /**
   * @param {Game} game The game the event happens in
   */
  constructor(public readonly game: Game) {
    super('roundstart', {
      isCancelable: false,
    });
  }
}

/**
 * Fired when `winner` has 0 cards at hand.
 *
 * @event
 */
export class GameEndEvent extends Event {
  /**
   * @param {Player} winner The big winner
   * @param {number} score Player's final score
   * @param {Game} game The game the event happens in
   */
  constructor(
    public readonly winner: Player,
    public readonly score: number,
    public readonly game: Game,
  ) {
    super('end', {
      isCancelable: false,
    });
  }
}
