import {
  Card,
  Color,
  CumulativeDrawTwo,
  DrawUntilPlayable,
  Game,
  HouseRule,
  Value,
} from '../../src/uno-engine';

/** Puts `cards` on top of the draw pile, the first one drawn first. */
function stackDeck(game: Game, cards: Card[]) {
  game.deck.cards.push(...cards.slice().reverse());
}

function setUp(rules: HouseRule<unknown>[]) {
  const game = new Game(['Ana', 'Bia', 'Caio'], rules);
  game.currentPlayer = game.getPlayer('Ana');
  game.discardedCard = new Card(Value.FIVE, Color.RED);
  return game;
}

describe('House Rule: Draw until playable', function () {
  it('keeps drawing until a playable card comes', function () {
    const game = setUp([DrawUntilPlayable]);
    const ana = game.currentPlayer;
    const playable = new Card(Value.NINE, Color.RED);
    stackDeck(game, [
      new Card(Value.ONE, Color.BLUE),
      new Card(Value.TWO, Color.GREEN),
      playable,
      new Card(Value.THREE, Color.RED),
    ]);
    const before = ana.hand.length;

    game.draw();

    expect(ana.hand).toHaveLength(before + 3);
    expect(ana.hand[ana.hand.length - 1]).toBe(playable);
    expect(game.currentPlayer).toBe(ana);
  });

  it('draws a single card when the first one is playable', function () {
    const game = setUp([DrawUntilPlayable]);
    const ana = game.currentPlayer;
    stackDeck(game, [new Card(Value.FIVE, Color.BLUE)]);
    const before = ana.hand.length;

    game.draw();

    expect(ana.hand).toHaveLength(before + 1);
  });

  it('leaves draws for other players alone', function () {
    const game = setUp([DrawUntilPlayable]);
    const bia = game.getPlayer('Bia');
    stackDeck(game, [
      new Card(Value.ONE, Color.BLUE),
      new Card(Value.TWO, Color.BLUE),
    ]);
    const before = bia.hand.length;

    game.draw(bia, 1);

    expect(bia.hand).toHaveLength(before + 1);
  });

  describe.each([
    ['stacking first', [CumulativeDrawTwo, DrawUntilPlayable]],
    ['stacking last', [DrawUntilPlayable, CumulativeDrawTwo]],
  ])('with CumulativeDrawTwo (%s)', function (_, rules) {
    it('draws the stack as is', function () {
      const game = setUp(rules);
      const drawTwo = new Card(Value.DRAW_TWO, Color.RED);
      game.currentPlayer.hand = [drawTwo, new Card(Value.ONE, Color.RED)];
      game.play(drawTwo);

      const bia = game.currentPlayer;
      stackDeck(game, [
        new Card(Value.ONE, Color.BLUE),
        new Card(Value.TWO, Color.BLUE),
        new Card(Value.THREE, Color.BLUE),
        new Card(Value.FOUR, Color.RED),
      ]);
      const before = bia.hand.length;

      game.draw();

      expect(bia.hand).toHaveLength(before + 2);
      expect(game.currentPlayer).not.toBe(bia);
    });
  });
});
