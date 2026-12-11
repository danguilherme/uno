import { Game } from '../game';

/**
 * House rule: a player holding a card identical to the top of the discard pile (same
 * color and value, not wild) may play it at any time, even out of turn, with
 * {@link Game.jumpIn}. Play then continues from that player.
 *
 * @example
 * new Game(['Ana', 'Bia', 'Caio'], [JumpIn]);
 */
export default {
  setup(game: Game) {
    game.enableJumpIn();
  },
};
