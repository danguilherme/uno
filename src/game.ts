import { Card, Value } from './card';
import { Deck } from './deck';
import {
  BeforeCardPlayEvent,
  BeforeDrawEvent,
  BeforePassEvent,
  CancelableEventEmitter,
  CardPlayEvent,
  DrawEvent,
  GameEndEvent,
  NextPlayerEvent,
} from './events';
import { GameDirection } from './game-directions';
import { Player } from './player';

const CARDS_PER_PLAYER = 7;

/**
 * Uno game.
 *
 * @fires `beforedraw`
 * @fires `draw`
 * @fires `beforepass`
 * @fires `beforecardplay`
 * @fires `cardplay`
 * @fires `nextplayer`
 * @fires `end`
 */
export class Game extends CancelableEventEmitter {
  private drawPile: Deck;
  private direction: GameDirection;
  private _currentPlayer: Player;
  private _players: Player[] = [];
  private _discardPile: Card[] = [];

  // control vars
  /**
   * The player have draw in his turn?
   */
  private drawn = false;
  /**
   * Who yelled uno?
   *
   * key: player name
   * value: true/false
   */
  private yellers: { [key: string]: boolean } = {};
  /**
   * Draw cards that stack (see the CumulativeDrawTwo and CumulativeDrawFour house rules).
   */
  private stackable: Value[] = [];
  /**
   * Cards the current player must draw unless they stack another card of `stackValue`.
   */
  private _cardsToDraw = 0;
  private stackValue: Value | undefined;
  /** See the JumpIn house rule. */
  private jumpInAllowed = false;
  private _winner: Player | undefined;

  constructor(playerNames: string[], houseRules: { setup: Function }[] = []) {
    super();

    this._players = this.fixPlayers(playerNames);
    houseRules.forEach((rule) => rule.setup(this));
    this.newGame();
  }

  newGame() {
    this.drawPile = new Deck();
    this.direction = GameDirection.CLOCKWISE;
    this._discardPile = [];
    this.yellers = {};
    this.drawn = false;
    this._cardsToDraw = 0;
    this.stackValue = undefined;
    this._winner = undefined;

    this._players.forEach(
      (p) => (p.hand = this.drawPile.draw(CARDS_PER_PLAYER)),
    );

    // do not start with special cards (REVERSE, DRAW, etc)
    let first: Card;
    do {
      first = this.drawPile.draw()[0];
      this._discardPile.push(first);
    } while (first.isSpecialCard());

    // select starting player
    this._currentPlayer = this._players[
      getRandomInt(0, this._players.length - 1)
    ];
  }

  getPlayer(name: string) {
    const player: Player = this._players[this.getPlayerIndex(name)];
    if (!player) return undefined;
    return player;
  }

  get currentPlayer(): Player {
    return this._currentPlayer;
  }

  set currentPlayer(player: Player) {
    player = this.getPlayer(player.name);
    if (!player) throw new Error('The given player does not exist');

    this._currentPlayer = player;
  }

  get nextPlayer() {
    return this.getNextPlayer();
  }

  get discardedCard() {
    return this._discardPile[this._discardPile.length - 1];
  }

  set discardedCard(card: Card) {
    if (!card) return;
    if (card.color === undefined || card.color === null)
      throw new Error('Discarded cards cannot have theirs colors as null');

    this._discardPile.push(card);
  }

  /**
   * Cards in the discard pile, the top card last.
   */
  get discardPile(): readonly Card[] {
    return this._discardPile.slice();
  }

  /**
   * Cards the current player must draw because of stacked draw cards
   * (only with a cumulative house rule; 0 otherwise).
   */
  get cardsToDraw() {
    return this._cardsToDraw;
  }

  /**
   * Whether the current player has already drawn in this turn.
   */
  get hasDrawn() {
    return this.drawn;
  }

  /**
   * Whether the given player has yelled UNO! and still holds the card(s) it was yelled for.
   */
  hasYelledUno(player: Player | string) {
    const name = typeof player === 'string' ? player : player.name;
    return !!this.yellers[name];
  }

  /**
   * The player who emptied their hand, once the game is over.
   */
  get winner() {
    return this._winner;
  }

  get isOver() {
    return this._winner !== undefined;
  }

  /**
   * Lets a player play a card identical to the top of the discard pile out of turn.
   *
   * @internal used by the JumpIn house rule.
   */
  enableJumpIn() {
    this.jumpInAllowed = true;
  }

  /**
   * `player` plays `card` out of turn because it is identical (same value and color) to the
   * top of the discard pile. Play continues from `player`, skipping everyone in between.
   * Only with the JumpIn house rule; wild cards cannot jump in.
   *
   * @fires `beforecardplay`
   * @fires `cardplay`
   * @fires `nextplayer`
   * @fires `end`
   */
  jumpIn(player: Player, card: Card) {
    this.assertNotOver();
    if (!this.jumpInAllowed) throw new Error('Jumping in is not allowed in this game');
    player = this.getPlayer(player.name);
    if (!player) throw new Error('The given player does not exist');
    const top = this.discardedCard;
    if (!card || card.isWildCard() || card.value !== top.value || card.color !== top.color)
      throw new Error(`Only a card identical to ${top} can jump in`);
    if (!player.hasCard(card)) throw new Error(`${player} does not have card ${card} at hand`);

    this._currentPlayer = player;
    this.drawn = false;
    this.play(card);
  }

  /**
   * Lets cards of `value` (DRAW TWO or WILD DRAW FOUR) stack on each other.
   *
   * @internal used by the cumulative house rules.
   */
  enableStacking(value: Value.DRAW_TWO | Value.WILD_DRAW_FOUR) {
    if (!this.stackable.includes(value)) this.stackable.push(value);
  }

  get players() {
    return this._players;
  }

  get deck() {
    return this.drawPile;
  }

  get playingDirection() {
    return this.direction;
  }

  set playingDirection(dir: GameDirection) {
    if (
      dir !== GameDirection.CLOCKWISE &&
      dir != GameDirection.COUNTER_CLOCKWISE
    )
      throw new Error('Invalid direction');

    if (dir !== this.direction) this.reverseGame();
  }

  /**
   * @fires `beforedraw`
   * @fires `draw`
   */
  public draw(player?: Player, qty?: number, { silent } = { silent: false }) {
    this.assertNotOver();
    player = player || this._currentPlayer;
    const isCurrent = player.name === this._currentPlayer.name;
    const paysStack = isCurrent && this._cardsToDraw > 0;

    if (isCurrent && this.drawn && !paysStack)
      throw new Error(`${player} has already drawn in this turn`);

    qty = paysStack ? this._cardsToDraw : qty || 1;

    if (!silent && !this.dispatchEvent(new BeforeDrawEvent(player, qty)))
      return;

    const drawnCards = this.privateDraw(player, qty);
    if (paysStack) {
      this._cardsToDraw = 0;
      this.stackValue = undefined;
    }
    if (isCurrent) this.drawn = true;

    if (!silent && !this.dispatchEvent(new DrawEvent(player, drawnCards)))
      return;

    // drawing the stacked cards ends the turn
    if (paysStack) this.goToNextPlayer();
  }

  /**
   * @fires `beforepass`
   * @fires `nextplayer`
   */
  pass() {
    this.assertNotOver();
    if (this._cardsToDraw > 0)
      throw new Error(
        `${this._currentPlayer} must draw ${this._cardsToDraw} cards before passing`,
      );
    if (!this.drawn)
      throw new Error(
        `${this._currentPlayer} must draw at least one card before passing`,
      );

    if (!this.dispatchEvent(new BeforePassEvent(this._currentPlayer))) return;
    this.goToNextPlayer();
  }

  /**
   * @fires `beforecardplay`
   * @fires `cardplay`
   * @fires `nextplayer`
   * @fires `end`
   */
  play(card: Card, { silent } = { silent: false }) {
    this.assertNotOver();
    const currentPlayer = this._currentPlayer;
    if (!card) return;
    // check if player has the card at hand...
    if (!currentPlayer.hasCard(card))
      throw new Error(`${currentPlayer} does not have card ${card} at hand`);

    if (
      !silent &&
      !this.dispatchEvent(new BeforeCardPlayEvent(card, this._currentPlayer))
    )
      return;

    if (card.color == undefined)
      throw new Error('Card must have its color set before playing');
    if (this._cardsToDraw > 0 && !card.is(this.stackValue))
      throw new Error(
        `${currentPlayer} must draw ${this._cardsToDraw} cards or stack a ${Value[this.stackValue]}`,
      );
    // check if the played card matches the card from the discard pile...
    if (!card.matches(this.discardedCard))
      throw new Error(
        `${this.discardedCard}, from discard pile, does not match ${card}`,
      );

    const played = currentPlayer.removeCard(card);
    this._discardPile.push(played);

    if (
      !silent &&
      !this.dispatchEvent(new CardPlayEvent(card, this._currentPlayer))
    )
      return;

    if (currentPlayer.hand.length == 0) {
      const score = this.calculateScore();
      // game is over, we have a winner!
      this._winner = currentPlayer;
      this.dispatchEvent(new GameEndEvent(this._currentPlayer, score));
      return;
    }

    switch (played.value) {
      case Value.WILD_DRAW_FOUR:
      case Value.DRAW_TWO: {
        const amount = played.value === Value.DRAW_TWO ? 2 : 4;
        if (this.stackable.includes(played.value)) {
          // the next player either stacks another card of this value or draws them all
          this._cardsToDraw += amount;
          this.stackValue = played.value;
          break;
        }
        this.privateDraw(this.getNextPlayer(), amount);
        this.goToNextPlayer(true);
        break;
      }
      case Value.SKIP:
        this.goToNextPlayer(true);
        break;
      case Value.REVERSE:
        this.reverseGame();
        if (this._players.length == 2)
          // Reverse works like Skip
          this.goToNextPlayer(true);
        break;
    }

    this.goToNextPlayer();
  }

  /**
   * Yell UNO!
   *
   * @param yellingPlayer
   * Who is yelling UNO!
   * If no player is given, {@link Game.currentPlayer} is used for this value.
   *
   * @returns
   * The players that need to draw because they did not yell Uno while having 1 card.
   */
  uno(yellingPlayer?: Player) {
    this.assertNotOver();
    yellingPlayer = yellingPlayer || this._currentPlayer;

    // the users that will draw;
    let drawingPlayers;

    // if player is the one who has 1 card, just mark as yelled
    // (he may yell UNO! before throwing his card, so he may have
    // 2 cards at hand when yelling uno)
    if (yellingPlayer.hand.length <= 2 && !this.yellers[yellingPlayer.name]) {
      this.yellers[yellingPlayer.name] = true;
      return [];
    } else {
      // else if the user has already yelled or if he has more than 2 cards...

      // is there anyone with 1 card at hand that did not yell uno?
      drawingPlayers = this._players.filter(
        (p) => p.hand.length == 1 && !this.yellers[p.name],
      );

      // if there isn't anyone...
      if (drawingPlayers.length == 0) {
        // the player was lying, so he will draw
        drawingPlayers = [yellingPlayer];
      }
    }

    drawingPlayers.forEach((p) => this.privateDraw(p, 2));

    // return who drawn
    return drawingPlayers;
  }

  /**
   * `accuser` says `accused` has one card and did not yell UNO!
   *
   * If that is true, `accused` draws 2 cards; otherwise the accusation is false
   * and `accuser` draws 2 cards.
   *
   * @returns the player who drew.
   */
  catchUno(accuser: Player, accused: Player) {
    this.assertNotOver();
    accuser = this.getPlayer(accuser.name);
    accused = this.getPlayer(accused.name);
    if (!accuser || !accused) throw new Error('The given player does not exist');
    if (accuser === accused) throw new Error('A player cannot catch themselves');

    const caught = accused.hand.length === 1 && !this.yellers[accused.name];
    const drawing = caught ? accused : accuser;
    this.privateDraw(drawing, 2);
    return drawing;
  }

  fixPlayers(playerNames: string[]) {
    if (
      !playerNames ||
      !playerNames.length ||
      playerNames.length < 2 ||
      playerNames.length > 10
    )
      throw new Error('There must be 2 to 10 players in the game');
    else if (findDuplicates(playerNames).length)
      throw new Error('Player names must be different');

    return playerNames.map((player) => {
      return new Player(player);
    });
  }

  getNextPlayer() {
    let idx = this.getPlayerIndex(this._currentPlayer);

    if (++idx == this._players.length) idx = 0;

    return this._players[idx];
  }

  getPlayerIndex(playerName: string | Player) {
    if (typeof playerName !== 'string') playerName = playerName.name;

    return this._players.map((p) => p.name).indexOf(playerName);
  }

  /**
   * Set current player to the next in the line,
   * with no validations, reseting all per-turn controllers
   * (`draw`, ...)
   *
   * @fires `nextplayer`
   */
  goToNextPlayer(silent?: boolean) {
    this.drawn = false;

    this._currentPlayer = this.getNextPlayer();
    if (!silent) this.dispatchEvent(new NextPlayerEvent(this._currentPlayer));
  }

  reverseGame() {
    this._players.reverse();
    this.direction =
      this.direction == GameDirection.CLOCKWISE
        ? GameDirection.COUNTER_CLOCKWISE
        : GameDirection.CLOCKWISE;
  }

  /**
   * Add the given amount of cards to the given player's hand
   * from the draw pile.
   *
   * @param player the player to deliver the cards
   * @param amount the amount that must be drawn
   * @returns the drawn cards
   */
  private privateDraw(player: Player, amount: number): Card[] {
    if (!player) throw new Error('Player is mandatory');

    // console.log(`draw ${amount} to ${player}`);

    if (this.drawPile.length < amount) this.reshuffleDiscardPile();

    const cards = this.drawPile.draw(Math.min(amount, this.drawPile.length));

    player.hand = player.hand.concat(cards);
    // a player holding more cards must yell UNO! again
    this.yellers[player.name] = false;
    return cards;
  }

  /**
   * Moves every card of the discard pile but the top one back into the
   * draw pile, shuffled. Wild cards lose the color they were played as.
   */
  private reshuffleDiscardPile() {
    const top = this._discardPile.pop();
    const cards = this._discardPile;
    cards.forEach((c) => {
      if (c.isWildCard()) c.color = undefined;
    });
    this.drawPile.add(cards);
    this._discardPile = top ? [top] : [];
  }

  private assertNotOver() {
    if (this.isOver) throw new Error(`The game is over: ${this._winner} won`);
  }

  calculateScore() {
    return this._players
      .map((player) => player.hand)
      .reduce((amount, cards) => {
        amount += cards.reduce((s: number, c: Card) => (s += c.score), 0);
        return amount;
      }, 0);
  }
}

/**
 * Returns a random integer between min (inclusive) and max (inclusive)
 * Using Math.round() will give you a non-uniform distribution!
 */
function getRandomInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// https://stackoverflow.com/a/24968449/1574059
function findDuplicates(array: string[]) {
  type SingleWord = { count: number; name: string };
  type WordCount = { [key: string]: number };

  // expects an string array
  const uniq: WordCount = array
    .map((name, idx) => {
      return { count: 1, name: name };
    })
    .reduce((a: WordCount, b: SingleWord) => {
      a[b.name] = (a[b.name] || 0) + b.count;
      return a;
    }, {});

  const duplicates = Object.keys(uniq).filter((a) => uniq[a] > 1);

  return duplicates;
}
