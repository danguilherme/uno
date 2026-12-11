import { Value } from '../card';
import { Game } from '../game';

/**
 * House rule: a player facing a WILD DRAW FOUR may play another WILD DRAW FOUR on it.
 * The cards stack up, and the first player who cannot (or will not) stack
 * draws them all and loses the turn. A DRAW TWO cannot be stacked on a
 * WILD DRAW FOUR, nor the other way around.
 *
 * @example
 * new Game(['Ana', 'Bia'], [CumulativeDrawFour]);
 */
export default {
  setup(game: Game) {
    game.enableStacking(Value.WILD_DRAW_FOUR);
  },
};
