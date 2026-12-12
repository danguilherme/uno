import { Card, Color, Game, NoActionFinish, Value } from '../../src/uno-engine';

describe('House Rule: No action finish', function () {
  let game: Game;

  beforeEach(function () {
    game = new Game(['Ana', 'Bia'], [NoActionFinish]);
    game.currentPlayer = game.getPlayer('Ana');
    game.discardedCard = new Card(Value.FIVE, Color.RED);
  });

  it('refuses an action card as the last card', function () {
    const skip = new Card(Value.SKIP, Color.RED);
    game.currentPlayer.hand = [skip];

    expect(() => game.play(skip)).toThrow();
    expect(game.isOver).toBe(false);
  });

  it('refuses a wild card as the last card', function () {
    const wild = new Card(Value.WILD);
    wild.color = Color.RED;
    game.currentPlayer.hand = [wild];

    expect(() => game.play(wild)).toThrow();
  });

  it('lets a number card finish', function () {
    const ana = game.currentPlayer;
    const nine = new Card(Value.NINE, Color.RED);
    ana.hand = [nine];

    game.play(nine);

    expect(game.winner).toBe(ana);
  });

  it('lets action cards be played before the last one', function () {
    const skip = new Card(Value.SKIP, Color.RED);
    game.currentPlayer.hand = [skip, new Card(Value.ONE, Color.RED)];

    expect(() => game.play(skip)).not.toThrow();
  });
});
