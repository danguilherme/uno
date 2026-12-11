import { Card, Color, ForcePlay, Game, Value } from '../../src/uno-engine';

describe('House Rule: Force play', function () {
  let game: Game;

  beforeEach(function () {
    game = new Game(['Ana', 'Bia'], [ForcePlay]);
    game.currentPlayer = game.getPlayer('Ana');
    game.discardedCard = new Card(Value.FIVE, Color.RED);
    game.currentPlayer.hand = [
      new Card(Value.ONE, Color.BLUE),
      new Card(Value.TWO, Color.RED),
    ];
  });

  it('makes the player play a playable card they drew', function () {
    const ana = game.currentPlayer;
    const drawnCard = new Card(Value.NINE, Color.RED);
    game.deck.cards.push(drawnCard);

    game.draw();

    expect(() => game.pass()).toThrow();
    expect(() => game.play(ana.hand[1])).toThrow();
    expect(game.currentPlayer).toBe(ana);

    game.play(drawnCard);
    expect(game.discardedCard).toBe(drawnCard);
    expect(game.currentPlayer).not.toBe(ana);
  });

  it('lets the player pass when the drawn card cannot be played', function () {
    const ana = game.currentPlayer;
    game.deck.cards.push(new Card(Value.NINE, Color.GREEN));

    game.draw();
    game.pass();

    expect(game.currentPlayer).not.toBe(ana);
  });
});
