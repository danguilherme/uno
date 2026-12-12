import { Card, Color, Game, SevenO, Value } from '../../src/uno-engine';

describe('House Rule: Seven-O', function () {
  let game: Game;

  beforeEach(function () {
    game = new Game(['Ana', 'Bia', 'Caio'], [SevenO]);
    game.currentPlayer = game.getPlayer('Ana');
    game.discardedCard = new Card(Value.FIVE, Color.RED);
  });

  it('swaps hands with the chosen player after a 7', function () {
    const ana = game.getPlayer('Ana');
    const caio = game.getPlayer('Caio');
    const seven = new Card(Value.SEVEN, Color.RED);
    const anaRest = [new Card(Value.ONE, Color.RED)];
    const caioHand = [
      new Card(Value.TWO, Color.BLUE),
      new Card(Value.THREE, Color.BLUE),
    ];
    ana.hand = [seven, ...anaRest];
    caio.hand = caioHand.slice();

    game.play(seven);

    expect(game.rule(SevenO).pendingSwap).toBe(ana);
    expect(game.currentPlayer).toBe(ana);

    game.rule(SevenO).swapHands(caio);

    expect(ana.hand).toEqual(caioHand);
    expect(caio.hand).toEqual(anaRest);
    expect(game.rule(SevenO).pendingSwap).toBeUndefined();
    expect(game.currentPlayer.name).toBe('Bia');
  });

  it('refuses anything else until the swap is chosen', function () {
    const ana = game.getPlayer('Ana');
    const seven = new Card(Value.SEVEN, Color.RED);
    const one = new Card(Value.ONE, Color.RED);
    ana.hand = [seven, one];
    game.play(seven);

    expect(() => game.play(one)).toThrow();
    expect(() => game.draw()).toThrow();
    expect(() => game.pass()).toThrow();
    expect(() => game.rule(SevenO).swapHands(ana)).toThrow();
  });

  it('refuses a swap when no 7 was played', function () {
    expect(() =>
      game.rule(SevenO).swapHands(game.getPlayer('Bia')),
    ).toThrow();
  });

  it('passes every hand along after a 0', function () {
    const [ana, bia, caio] = ['Ana', 'Bia', 'Caio'].map((n) =>
      game.getPlayer(n),
    );
    const zero = new Card(Value.ZERO, Color.RED);
    ana.hand = [zero, new Card(Value.ONE, Color.RED)];
    const anaRest = [ana.hand[1]];
    const biaHand = bia.hand;
    const caioHand = caio.hand;
    // Ana plays first, so Bia is next
    expect(game.nextPlayer).toBe(bia);

    game.play(zero);

    expect(bia.hand).toEqual(anaRest);
    expect(caio.hand).toBe(biaHand);
    expect(ana.hand).toBe(caioHand);
    expect(game.currentPlayer).toBe(bia);
  });
});
