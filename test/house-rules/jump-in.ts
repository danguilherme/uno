import {
  Card,
  Color,
  CumulativeDrawTwo,
  Game,
  JumpIn,
  Value,
} from '../../src/uno-engine';

describe('House Rule: Jump in', function () {
  let game: Game;

  beforeEach(function () {
    game = new Game(['Ana', 'Bia', 'Caio', 'Duda'], [JumpIn, CumulativeDrawTwo]);
    game.currentPlayer = game.getPlayer('Ana');
    game.discardedCard = new Card(Value.SEVEN, Color.RED);
  });

  it('lets a player play an identical card out of turn and continues from them', function () {
    const caio = game.getPlayer('Caio');
    const seven = new Card(Value.SEVEN, Color.RED);
    caio.hand = [seven, new Card(Value.ONE, Color.BLUE)];

    game.rule(JumpIn).jumpIn(caio, seven);

    expect(game.discardedCard).toBe(seven);
    expect(caio.hand).toHaveLength(1);
    expect(game.currentPlayer.name).toBe('Duda');
  });

  it('refuses a card that is not identical', function () {
    const caio = game.getPlayer('Caio');
    const blueSeven = new Card(Value.SEVEN, Color.BLUE);
    caio.hand = [blueSeven, new Card(Value.ONE, Color.BLUE)];
    expect(() => game.rule(JumpIn).jumpIn(caio, blueSeven)).toThrow();
    expect(game.currentPlayer.name).toBe('Ana');
  });

  it('adds a jumped-in DRAW TWO to the stack', function () {
    const ana = game.getPlayer('Ana');
    const first = new Card(Value.DRAW_TWO, Color.RED);
    ana.hand = [first, new Card(Value.ONE, Color.RED)];
    game.play(first);

    const duda = game.getPlayer('Duda');
    const second = new Card(Value.DRAW_TWO, Color.RED);
    duda.hand = [second, new Card(Value.ONE, Color.RED)];
    game.rule(JumpIn).jumpIn(duda, second);

    expect(game.rule(CumulativeDrawTwo).cardsToDraw).toBe(4);
    expect(game.currentPlayer.name).toBe('Ana');
  });

  it('gives a refused jump-in turn back with its draw already spent', function () {
    const refusing = new Game(
      ['Ana', 'Bia', 'Caio'],
      [
        JumpIn,
        {
          setup(g: Game) {
            g.on('beforecardplay', ({ player }: { player: { name: string } }) => {
              if (player.name === 'Caio') throw new Error('Caio may not play');
            });
          },
        },
      ],
    );
    const ana = refusing.getPlayer('Ana');
    const caio = refusing.getPlayer('Caio');
    refusing.currentPlayer = ana;
    refusing.discardedCard = new Card(Value.SEVEN, Color.RED);
    refusing.draw();
    const seven = new Card(Value.SEVEN, Color.RED);
    caio.hand = [seven, new Card(Value.ONE, Color.BLUE)];

    expect(() => refusing.rule(JumpIn).jumpIn(caio, seven)).toThrow('Caio may not play');

    expect(refusing.currentPlayer).toBe(ana);
    expect(refusing.hasDrawn).toBe(true);
    expect(() => refusing.draw()).toThrow();
  });

  it('is not allowed without the house rule', function () {
    const plain = new Game(['Ana', 'Bia']);
    expect(plain.rule(JumpIn)).toBeUndefined();
  });
});
