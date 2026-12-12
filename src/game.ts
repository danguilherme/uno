import { Card, Value } from './card';
import { Deck } from './deck';
import {
  BeforeCardPlayEvent,
  BeforeDrawEvent,
  BeforePassEvent,
  CancelableEventEmitter,
  CardEffect,
  CardEffectEvent,
  CardPlayEvent,
  DrawEvent,
  GameEndEvent,
  NextPlayerEvent,
  RoundStartEvent,
} from './events';
import { GameDirection } from './game-directions';
import { HouseRule } from './house-rules/house-rule';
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
 * @fires `cardeffect`
 * @fires `nextplayer`
 * @fires `roundstart`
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
  private _winner: Player | undefined;
  /**
   * The house rules of this game, each with the API its `setup` returned.
   */
  private rules = new Map<HouseRule<unknown>, unknown>();

  /**
   * @param playerNames 2 to 10 different names
   * @param houseRules the house rules to play with: each one's `setup` runs once, in order
   */
  constructor(playerNames: string[], houseRules: HouseRule<unknown>[] = []) {
    super();

    this._players = this.fixPlayers(playerNames);
    houseRules.forEach((rule) => {
      if (this.rules.has(rule))
        throw new Error('The same house rule cannot be given twice');
      this.rules.set(rule, undefined);
    });
    houseRules.forEach((rule) => this.rules.set(rule, rule.setup(this)));
    this.newGame();
  }

  /**
   * The API a house rule exposed (what its `setup` returned), or `undefined`
   * when this game does not play with it.
   *
   * @example
   * game.rule(JumpIn)?.jumpIn(player, card);
   */
  rule<Api>(rule: HouseRule<Api>): Api | undefined {
    return this.rules.get(rule) as Api | undefined;
  }

  newGame() {
    this.drawPile = new Deck();
    this.direction = GameDirection.CLOCKWISE;
    this._discardPile = [];
    this.yellers = {};
    this.drawn = false;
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

    this.dispatchEvent(new RoundStartEvent(this));
  }

  getPlayer(name: string) {
    const player: Player = this._players[this.getPlayerIndex(name)];
    if (!player) return undefined;
    return player;
  }

  get currentPlayer(): Player {
    return this._currentPlayer;
  }

  /**
   * Makes `player` the current player, starting a fresh turn (they may draw again).
   * Fires no event.
   */
  set currentPlayer(player: Player) {
    player = this.getPlayer(player.name);
    if (!player) throw new Error('The given player does not exist');

    this._currentPlayer = player;
    this.drawn = false;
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
   * Whether the current player has already drawn in this turn.
   */
  get hasDrawn() {
    return this.drawn;
  }

  /**
   * For house rules that move the turn around: restores whether the current player
   * has drawn in this turn (setting {@link Game.currentPlayer} resets it).
   */
  set hasDrawn(drawn: boolean) {
    this.drawn = drawn;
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
   * `player` (the current player by default) draws `qty` cards (1 by default).
   * `beforedraw` listeners may change how many.
   *
   * @fires `beforedraw`
   * @fires `draw`
   */
  public draw(player?: Player, qty?: number, { silent } = { silent: false }) {
    this.assertNotOver();
    player = player || this._currentPlayer;
    const isCurrent = player.name === this._currentPlayer.name;

    if (isCurrent && this.drawn)
      throw new Error(`${player} has already drawn in this turn`);

    qty = qty || 1;

    if (!silent) {
      const event = new BeforeDrawEvent(player, qty, this);
      if (!this.dispatchEvent(event)) return;
      qty = event.quantity;
    }

    const drawnCards = this.privateDraw(player, qty);
    if (isCurrent) this.drawn = true;

    if (!silent) this.dispatchEvent(new DrawEvent(player, drawnCards, this));
  }

  /**
   * @fires `beforepass`
   * @fires `nextplayer`
   */
  pass() {
    this.assertNotOver();
    if (!this.drawn)
      throw new Error(
        `${this._currentPlayer} must draw at least one card before passing`,
      );

    if (!this.dispatchEvent(new BeforePassEvent(this._currentPlayer, this))) return;
    this.goToNextPlayer();
  }

  /**
   * The current player plays `card`. Its effect (see `cardeffect`) is applied,
   * and the turn passes on.
   *
   * @fires `beforecardplay`
   * @fires `cardplay`
   * @fires `cardeffect`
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
      !this.dispatchEvent(new BeforeCardPlayEvent(card, this._currentPlayer, this))
    )
      return;

    if (card.color == undefined)
      throw new Error('Card must have its color set before playing');
    // check if the played card matches the card from the discard pile...
    if (!card.matches(this.discardedCard))
      throw new Error(
        `${this.discardedCard}, from discard pile, does not match ${card}`,
      );

    const played = currentPlayer.removeCard(card);
    this._discardPile.push(played);

    if (
      !silent &&
      !this.dispatchEvent(new CardPlayEvent(card, this._currentPlayer, this))
    )
      return;

    if (currentPlayer.hand.length == 0) {
      const score = this.calculateScore();
      // game is over, we have a winner!
      this._winner = currentPlayer;
      this.dispatchEvent(new GameEndEvent(this._currentPlayer, score, this));
      return;
    }

    const effect = new CardEffectEvent(
      played,
      currentPlayer,
      this.defaultEffect(played),
      this,
    );
    if (silent || this.dispatchEvent(effect)) {
      if (effect.reverse) this.reverseGame();
      if (effect.draw > 0) this.privateDraw(this.getNextPlayer(), effect.draw);
      for (let i = 0; i < effect.skip; i++) this.goToNextPlayer(true);
      if (!effect.endTurn) return;
    }

    this.goToNextPlayer();
  }

  /**
   * What `card` does by the official rules.
   */
  private defaultEffect(card: Card): CardEffect {
    const effect: CardEffect = { draw: 0, skip: 0, reverse: false, endTurn: true };
    switch (card.value) {
      case Value.DRAW_TWO:
        effect.draw = 2;
        effect.skip = 1;
        break;
      case Value.WILD_DRAW_FOUR:
        effect.draw = 4;
        effect.skip = 1;
        break;
      case Value.SKIP:
        effect.skip = 1;
        break;
      case Value.REVERSE:
        effect.reverse = true;
        // with two players, Reverse works like Skip
        if (this._players.length == 2) effect.skip = 1;
        break;
    }
    return effect;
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
    if (!silent) this.dispatchEvent(new NextPlayerEvent(this._currentPlayer, this));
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
