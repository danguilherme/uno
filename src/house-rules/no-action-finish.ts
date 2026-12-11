import { BeforeCardPlayEvent } from '../events/game-events';
import { Game } from '../game';
import { HouseRule } from './house-rule';

/**
 * House rule: a player cannot go out on an action card (DRAW TWO, SKIP, REVERSE, WILD
 * or WILD DRAW FOUR): their last card must be a number.
 *
 * @example
 * new Game(['Ana', 'Bia'], [NoActionFinish]);
 */
const NoActionFinish: HouseRule = {
  setup(game: Game) {
    game.on('beforecardplay', ({ card, player }: BeforeCardPlayEvent) => {
      if (player.hand.length === 1 && card.isSpecialCard())
        throw new Error(`${player} cannot go out on ${card}`);
    });
  },
};

export default NoActionFinish;
