import { Card, Color, Value } from '../src/card';
import { Game } from '../src/game';
import { CumulativeDrawTwo, Player } from '../src/uno-engine';

describe('Game state', function () {
  let game: Game;

  beforeEach(function () {
    game = new Game(['Ana', 'Bia', 'Caio']);
  });

  it('exports Player and the house rules', function () {
    expect(new Player('Ana').name).toBe('Ana');
    expect(typeof CumulativeDrawTwo.setup).toBe('function');
  });

  it('keeps every card in play: 108 between draw pile, discard pile and hands', function () {
    const total = () =>
      game.deck.length +
      game.discardPile.length +
      game.players.reduce((n, p) => n + p.hand.length, 0);
    expect(total()).toBe(108);

    for (let i = 0; i < 60; i++) {
      game.draw();
      game.pass();
    }
    expect(total()).toBe(108);
  });

  it('reshuffles the discard pile, minus its top card, when the draw pile runs out', function () {
    const wild = new Card(Value.WILD);
    wild.color = Color.GREEN;
    game.discardedCard = wild;
    game.discardedCard = new Card(Value.ONE, Color.GREEN);
    const top = game.discardedCard;
    const discarded = game.discardPile.length;
    const drawPile = game.deck.length;

    game.deck.draw(drawPile);
    game.draw();

    expect(game.discardPile).toEqual([top]);
    expect(game.deck).toHaveLength(discarded - 1 - 1);
    expect(wild.color).toBeUndefined();
  });

  it('tells whether the current player has drawn', function () {
    expect(game.hasDrawn).toBe(false);
    game.draw();
    expect(game.hasDrawn).toBe(true);
    expect(() => game.draw()).toThrow();
    game.pass();
    expect(game.hasDrawn).toBe(false);
  });

  it('plays a wild card from the hand once its color is chosen', function () {
    const wild = new Card(Value.WILD);
    const curr = game.currentPlayer;
    curr.hand = [wild, new Card(Value.ONE, Color.RED)];
    wild.color = Color.BLUE;
    game.play(wild);
    expect(game.discardedCard).toBe(wild);
    expect(curr.hand).toHaveLength(1);
  });

  it('ends the game when a player empties their hand', function () {
    const curr = game.currentPlayer;
    const card = new Card(Value.FIVE, game.discardedCard.color);
    curr.hand = [card];
    game.play(card);
    expect(game.isOver).toBe(true);
    expect(game.winner).toBe(curr);
    expect(() => game.draw()).toThrow();
  });

  describe('#catchUno()', function () {
    it('makes a player with 1 card who did not yell UNO! draw 2', function () {
      const [ana, bia] = game.players;
      ana.hand = [new Card(Value.ONE, Color.RED)];
      expect(game.catchUno(bia, ana)).toBe(ana);
      expect(ana.hand).toHaveLength(3);
    });

    it('makes the accuser draw 2 when the accused had yelled UNO!', function () {
      game.currentPlayer = game.players[0];
      const [ana, bia] = game.players;
      const one = new Card(Value.ONE, game.discardedCard.color);
      ana.hand = [one, new Card(Value.TWO, game.discardedCard.color)];
      game.uno(ana);
      game.play(one);
      expect(game.hasYelledUno(ana)).toBe(true);

      const before = bia.hand.length;
      expect(game.catchUno(bia, ana)).toBe(bia);
      expect(bia.hand).toHaveLength(before + 2);
    });

    it('makes the accuser draw 2 when the accused has more cards', function () {
      const [ana, bia] = game.players;
      const before = bia.hand.length;
      expect(game.catchUno(bia, ana)).toBe(bia);
      expect(bia.hand).toHaveLength(before + 2);
    });
  });
});
