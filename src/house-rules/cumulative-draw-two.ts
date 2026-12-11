import { Value } from '../card';
import { Game } from '../game';

/**
 * House rule: a player facing a DRAW TWO may play another DRAW TWO on it.
 * The cards stack up, and the first player who cannot (or will not) stack
 * draws them all and loses the turn.
 *
 * @example
 * new Game(['Ana', 'Bia'], [CumulativeDrawTwo]);
 */
export default {
  setup(game: Game) {
    game.enableStacking(Value.DRAW_TWO);
  },
};
