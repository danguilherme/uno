import { Card } from '../card';
import { BeforeCardPlayEvent, DrawEvent } from '../events/game-events';
import { Game } from '../game';
import { Player } from '../player';
import { HouseRule } from './house-rule';

/**
 * House rule: no passing with a playable card. If a card the player drew this turn can
 * be played, they must play it: passing and playing any other card are refused.
 *
 * @example
 * new Game(['Ana', 'Bia'], [ForcePlay]);
 */
const ForcePlay: HouseRule = {
  setup(game: Game) {
    let drawer: Player | undefined;
    let drawn: Card[] = [];

    const reset = () => {
      drawer = undefined;
      drawn = [];
    };

    const playable = () =>
      drawer === game.currentPlayer
        ? drawn.filter(
          (card) => drawer.hand.includes(card) && card.matches(game.discardedCard),
        )
        : [];

    game.on('roundstart', reset);
    game.on('nextplayer', reset);

    game.on('draw', ({ player, cards }: DrawEvent) => {
      if (player !== game.currentPlayer) return;
      if (drawer !== player) reset();
      drawer = player;
      drawn = drawn.concat(cards);
    });

    game.on('beforepass', ({ player }: { player: Player }) => {
      const cards = playable();
      if (cards.length)
        throw new Error(`${player} must play ${cards[0]} instead of passing`);
    });

    game.on('beforecardplay', ({ card, player }: BeforeCardPlayEvent) => {
      const cards = playable();
      if (
        cards.length &&
        !cards.some(
          (c) => c === card || (c.value === card.value && c.color === card.color),
        )
      )
        throw new Error(`${player} must play the card they drew`);
    });
  },
};

export default ForcePlay;
