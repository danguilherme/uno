import {
  Card,
  Color,
  CumulativeDraw,
  Game,
  stacking,
  Value,
} from '../../src/uno-engine';

function wildDrawFour(color: Color) {
  const card = new Card(Value.WILD_DRAW_FOUR);
  card.color = color;
  return card;
}

describe('House Rule: stacking', function () {
  describe('CumulativeDraw', function () {
    let game: Game;

    beforeEach(function () {
      game = new Game(['Ana', 'Bia', 'Caio'], [CumulativeDraw]);
      game.currentPlayer = game.getPlayer('Ana');
      game.discardedCard = new Card(Value.FIVE, Color.RED);
    });

    it('mixes DRAW TWO and WILD DRAW FOUR', function () {
      const drawTwo = new Card(Value.DRAW_TWO, Color.RED);
      game.currentPlayer.hand = [drawTwo, new Card(Value.ONE, Color.RED)];
      game.play(drawTwo);

      const four = wildDrawFour(Color.RED);
      game.currentPlayer.hand = [four, new Card(Value.ONE, Color.RED)];
      game.play(four);

      const secondTwo = new Card(Value.DRAW_TWO, Color.RED);
      game.currentPlayer.hand = [secondTwo, new Card(Value.ONE, Color.RED)];
      game.play(secondTwo);

      expect(game.rule(CumulativeDraw).cardsToDraw).toBe(8);
      const payer = game.currentPlayer;
      const before = payer.hand.length;
      game.draw();
      expect(payer.hand).toHaveLength(before + 8);
      expect(game.currentPlayer).not.toBe(payer);
    });

    it('still checks the colour', function () {
      const four = wildDrawFour(Color.BLUE);
      game.currentPlayer.hand = [four, new Card(Value.ONE, Color.RED)];
      game.play(four);

      const redTwo = new Card(Value.DRAW_TWO, Color.RED);
      game.currentPlayer.hand = [redTwo, new Card(Value.ONE, Color.RED)];
      expect(() => game.play(redTwo)).toThrow();
    });

    it('resets the stack on a new round', function () {
      const drawTwo = new Card(Value.DRAW_TWO, Color.RED);
      game.currentPlayer.hand = [drawTwo, new Card(Value.ONE, Color.RED)];
      game.play(drawTwo);
      expect(game.rule(CumulativeDraw).cardsToDraw).toBe(2);

      game.newGame();
      expect(game.rule(CumulativeDraw).cardsToDraw).toBe(0);
    });
  });

  describe('reverseBounces', function () {
    const Bouncing = stacking({
      values: [Value.DRAW_TWO],
      reverseBounces: true,
    });

    it('sends the stack back with a REVERSE', function () {
      const game = new Game(['Ana', 'Bia', 'Caio'], [Bouncing]);
      game.currentPlayer = game.getPlayer('Ana');
      game.discardedCard = new Card(Value.FIVE, Color.RED);
      const ana = game.getPlayer('Ana');
      const drawTwo = new Card(Value.DRAW_TWO, Color.RED);
      ana.hand = [drawTwo, new Card(Value.ONE, Color.RED)];
      game.play(drawTwo);

      const bia = game.currentPlayer;
      expect(bia.name).toBe('Bia');
      const reverse = new Card(Value.REVERSE, Color.RED);
      bia.hand = [reverse, new Card(Value.ONE, Color.RED)];
      game.play(reverse);

      expect(game.currentPlayer).toBe(ana);
      expect(game.rule(Bouncing).cardsToDraw).toBe(2);
      const before = ana.hand.length;
      game.draw();
      expect(ana.hand).toHaveLength(before + 2);
    });

    it('bounces between two players', function () {
      const game = new Game(['Ana', 'Bia'], [Bouncing]);
      game.currentPlayer = game.getPlayer('Ana');
      game.discardedCard = new Card(Value.FIVE, Color.RED);
      const drawTwo = new Card(Value.DRAW_TWO, Color.RED);
      game.getPlayer('Ana').hand = [drawTwo, new Card(Value.ONE, Color.RED)];
      game.play(drawTwo);

      const reverse = new Card(Value.REVERSE, Color.RED);
      game.getPlayer('Bia').hand = [reverse, new Card(Value.ONE, Color.RED)];
      game.play(reverse);

      expect(game.currentPlayer.name).toBe('Ana');
      expect(game.rule(Bouncing).cardsToDraw).toBe(2);
    });

    it('is off by default', function () {
      const game = new Game(['Ana', 'Bia', 'Caio'], [CumulativeDraw]);
      game.currentPlayer = game.getPlayer('Ana');
      game.discardedCard = new Card(Value.FIVE, Color.RED);
      const drawTwo = new Card(Value.DRAW_TWO, Color.RED);
      game.currentPlayer.hand = [drawTwo, new Card(Value.ONE, Color.RED)];
      game.play(drawTwo);

      const reverse = new Card(Value.REVERSE, Color.RED);
      game.currentPlayer.hand = [reverse, new Card(Value.ONE, Color.RED)];
      expect(() => game.play(reverse)).toThrow();
    });
  });
});
