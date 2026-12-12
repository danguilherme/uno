import { BeforeDrawEvent } from '../events/game-events';
import { Game } from '../game';
import { HouseRule } from './house-rule';

/**
 * House rule: a player who draws on their turn keeps drawing until they get a card
 * they can play (or the draw pile runs out).
 *
 * It only changes a plain one-card draw, so a stack owed under a stacking rule is
 * drawn as is.
 *
 * @example
 * new Game(['Ana', 'Bia'], [DrawUntilPlayable]);
 */
const DrawUntilPlayable: HouseRule = {
  setup(game: Game) {
    game.on('beforedraw', (event: BeforeDrawEvent) => {
      if (event.player !== game.currentPlayer || event.quantity !== 1) return;

      // the deck draws from the end of its array
      const pile = game.deck.cards;
      const top = game.discardedCard;
      let quantity = 0;
      for (let i = pile.length - 1; i >= 0; i--) {
        quantity++;
        if (pile[i].matches(top)) break;
      }
      event.quantity = Math.max(1, quantity);
    });
  },
};

export default DrawUntilPlayable;
