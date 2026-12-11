import { Card, Color, Value } from '../../src/card';
import { Game } from '../../src/game';
import CumulativeDrawTwo from '../../src/house-rules/cumulative-draw-two';
import JumpIn from '../../src/house-rules/jump-in';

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

    game.jumpIn(caio, seven);

    expect(game.discardedCard).toBe(seven);
    expect(caio.hand).toHaveLength(1);
    expect(game.currentPlayer.name).toBe('Duda');
  });

  it('refuses a card that is not identical', function () {
    const caio = game.getPlayer('Caio');
    const blueSeven = new Card(Value.SEVEN, Color.BLUE);
    caio.hand = [blueSeven, new Card(Value.ONE, Color.BLUE)];
    expect(() => game.jumpIn(caio, blueSeven)).toThrow();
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
    game.jumpIn(duda, second);

    expect(game.cardsToDraw).toBe(4);
    expect(game.currentPlayer.name).toBe('Ana');
  });

  it('is not allowed without the house rule', function () {
    const plain = new Game(['Ana', 'Bia']);
    const top = plain.discardedCard;
    const same = new Card(top.value, top.color);
    const other = plain.players.find((p) => p !== plain.currentPlayer);
    other.hand = [same, new Card(Value.ONE, Color.RED)];
    expect(() => plain.jumpIn(other, same)).toThrow();
  });
});
