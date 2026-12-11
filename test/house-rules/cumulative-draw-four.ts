import { Card, Color, CumulativeDrawFour, Game, Value } from '../../src/uno-engine';

describe('House Rule: Cumulative draw four', function () {
  let game: Game;

  beforeEach(function () {
    game = new Game(['Player 1', 'Player 2', 'Player 3'], [CumulativeDrawFour]);
  });

  function drawFour() {
    const card = new Card(Value.WILD_DRAW_FOUR);
    card.color = Color.RED;
    return card;
  }

  it('stacks WILD DRAW FOUR values', function () {
    const first = game.currentPlayer;
    first.hand = [drawFour(), new Card(Value.ONE, Color.RED)];
    game.play(first.hand[0]);

    const second = game.currentPlayer;
    expect(second).not.toBe(first);
    expect(game.rule(CumulativeDrawFour).cardsToDraw).toBe(4);
    second.hand = [drawFour(), new Card(Value.ONE, Color.RED)];
    game.play(second.hand[0]);

    const third = game.currentPlayer;
    third.hand = [new Card(Value.ONE, Color.BLUE)];
    expect(game.rule(CumulativeDrawFour).cardsToDraw).toBe(8);
    expect(() => game.pass()).toThrow();
    expect(() => game.play(third.hand[0])).toThrow();

    game.draw();
    expect(third.hand).toHaveLength(9);
    expect(game.rule(CumulativeDrawFour).cardsToDraw).toBe(0);
    expect(game.currentPlayer).not.toBe(third);
  });

  it('leaves DRAW TWO alone', function () {
    const first = game.currentPlayer;
    const drawTwo = new Card(Value.DRAW_TWO, game.discardedCard.color);
    first.hand = [drawTwo, new Card(Value.ONE, Color.RED)];
    const next = game.nextPlayer;
    const before = next.hand.length;

    game.play(drawTwo);

    expect(next.hand).toHaveLength(before + 2);
    expect(game.rule(CumulativeDrawFour).cardsToDraw).toBe(0);
  });
});
