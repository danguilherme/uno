import {
  Card,
  Color,
  CumulativeDrawTwo,
  Game,
  PlayIdenticalCards,
  Value,
} from '../../src/uno-engine';

describe('House Rule: Play identical cards', function () {
  let game: Game;

  beforeEach(function () {
    game = new Game(['Ana', 'Bia', 'Caio', 'Duda'], [PlayIdenticalCards]);
    game.currentPlayer = game.getPlayer('Ana');
    game.discardedCard = new Card(Value.FIVE, Color.RED);
  });

  it('plays identical cards in one turn', function () {
    const ana = game.currentPlayer;
    const nines = [new Card(Value.NINE, Color.RED), new Card(Value.NINE, Color.RED)];
    ana.hand = [...nines, new Card(Value.ONE, Color.BLUE)];

    game.rule(PlayIdenticalCards).play(nines);

    expect(ana.hand).toHaveLength(1);
    expect(game.discardPile.slice(-2)).toEqual(nines);
    expect(game.currentPlayer.name).toBe('Bia');
  });

  it('adds up SKIPs', function () {
    const skips = [new Card(Value.SKIP, Color.RED), new Card(Value.SKIP, Color.RED)];
    game.currentPlayer.hand = [...skips, new Card(Value.ONE, Color.BLUE)];

    game.rule(PlayIdenticalCards).play(skips);

    expect(game.currentPlayer.name).toBe('Duda');
  });

  it('cancels out two REVERSEs', function () {
    const reverses = [
      new Card(Value.REVERSE, Color.RED),
      new Card(Value.REVERSE, Color.RED),
    ];
    const direction = game.playingDirection;
    game.currentPlayer.hand = [...reverses, new Card(Value.ONE, Color.BLUE)];

    game.rule(PlayIdenticalCards).play(reverses);

    expect(game.playingDirection).toBe(direction);
    expect(game.currentPlayer.name).toBe('Bia');
  });

  it('adds up DRAW TWOs', function () {
    const bia = game.getPlayer('Bia');
    const before = bia.hand.length;
    const twos = [
      new Card(Value.DRAW_TWO, Color.RED),
      new Card(Value.DRAW_TWO, Color.RED),
    ];
    game.currentPlayer.hand = [...twos, new Card(Value.ONE, Color.BLUE)];

    game.rule(PlayIdenticalCards).play(twos);

    expect(bia.hand).toHaveLength(before + 4);
  });

  it('refuses cards that are not identical', function () {
    const ana = game.currentPlayer;
    const cards = [new Card(Value.NINE, Color.RED), new Card(Value.NINE, Color.BLUE)];
    ana.hand = [...cards, new Card(Value.ONE, Color.BLUE)];

    expect(() => game.rule(PlayIdenticalCards).play(cards)).toThrow();
    expect(ana.hand).toHaveLength(3);
  });

  it('refuses more copies than the hand holds', function () {
    const nine = new Card(Value.NINE, Color.RED);
    game.currentPlayer.hand = [nine, new Card(Value.ONE, Color.BLUE)];

    expect(() => game.rule(PlayIdenticalCards).play([nine, nine])).toThrow();
  });

  it('adds two DRAW TWOs to the stack under CumulativeDrawTwo', function () {
    const stacked = new Game(
      ['Ana', 'Bia', 'Caio'],
      [CumulativeDrawTwo, PlayIdenticalCards],
    );
    stacked.currentPlayer = stacked.getPlayer('Ana');
    stacked.discardedCard = new Card(Value.FIVE, Color.RED);
    const twos = [
      new Card(Value.DRAW_TWO, Color.RED),
      new Card(Value.DRAW_TWO, Color.RED),
    ];
    stacked.currentPlayer.hand = [...twos, new Card(Value.ONE, Color.BLUE)];

    stacked.rule(PlayIdenticalCards).play(twos);

    expect(stacked.rule(CumulativeDrawTwo).cardsToDraw).toBe(4);
    expect(stacked.currentPlayer.name).toBe('Bia');
  });
});
