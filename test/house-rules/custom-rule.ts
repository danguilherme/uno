import {
  BeforeCardPlayEvent,
  Card,
  CardEffectEvent,
  Color,
  Game,
  HouseRule,
  Value,
} from '../../src/uno-engine';

/** A third-party rule: a 0 skips the next player. */
const ZeroSkips: HouseRule = {
  setup(game) {
    game.on('cardeffect', (event: CardEffectEvent) => {
      if (event.card.is(Value.ZERO)) event.skip = 1;
    });
  },
};

/** A third-party rule with state and an API: counts the cards played. */
const PlayCounter: HouseRule<{ readonly played: number }> = {
  setup(game) {
    let played = 0;
    game.on('roundstart', () => {
      played = 0;
    });
    game.on('cardplay', () => {
      played++;
    });
    return {
      get played() {
        return played;
      },
    };
  },
};

/** A third-party rule that refuses a play. */
const NoBlue: HouseRule = {
  setup(game) {
    game.on('beforecardplay', ({ card }: BeforeCardPlayEvent) => {
      if (card.color === Color.BLUE) throw new Error('No blue cards');
    });
  },
};

describe('Custom house rules', function () {
  function setUp(game: Game) {
    game.currentPlayer = game.getPlayer('Ana');
    game.discardedCard = new Card(Value.FIVE, Color.RED);
    return game;
  }

  it('changes a card effect without touching the engine', function () {
    const game = setUp(new Game(['Ana', 'Bia', 'Caio'], [ZeroSkips]));
    const zero = new Card(Value.ZERO, Color.RED);
    game.currentPlayer.hand = [zero, new Card(Value.ONE, Color.RED)];

    game.play(zero);

    expect(game.currentPlayer.name).toBe('Caio');
  });

  it('exposes its API through game.rule()', function () {
    const game = setUp(new Game(['Ana', 'Bia'], [PlayCounter]));
    const one = new Card(Value.ONE, Color.RED);
    game.currentPlayer.hand = [one, new Card(Value.TWO, Color.RED)];

    game.play(one);

    expect(game.rule(PlayCounter).played).toBe(1);
    game.newGame();
    expect(game.rule(PlayCounter).played).toBe(0);
  });

  it('keeps one state per game', function () {
    const first = setUp(new Game(['Ana', 'Bia'], [PlayCounter]));
    const second = new Game(['Ana', 'Bia'], [PlayCounter]);
    const one = new Card(Value.ONE, Color.RED);
    first.currentPlayer.hand = [one, new Card(Value.TWO, Color.RED)];

    first.play(one);

    expect(first.rule(PlayCounter).played).toBe(1);
    expect(second.rule(PlayCounter).played).toBe(0);
  });

  it('refuses a play by throwing', function () {
    const game = setUp(new Game(['Ana', 'Bia'], [NoBlue]));
    const blueFive = new Card(Value.FIVE, Color.BLUE);
    game.currentPlayer.hand = [blueFive, new Card(Value.TWO, Color.RED)];

    expect(() => game.play(blueFive)).toThrow('No blue cards');
  });

  it('returns undefined for a rule the game does not have', function () {
    const game = new Game(['Ana', 'Bia'], [ZeroSkips]);
    expect(game.rule(PlayCounter)).toBeUndefined();
  });

  it('refuses the same rule twice', function () {
    expect(() => new Game(['Ana', 'Bia'], [PlayCounter, PlayCounter])).toThrow();
  });

  it('accepts a 2.0.3-style rule object', function () {
    const calls: Game[] = [];
    const game = new Game(['Ana', 'Bia'], [{ setup: (g: Game) => calls.push(g) }]);
    expect(calls).toEqual([game]);
  });
});
