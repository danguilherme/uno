import type { Game } from '../game';

/**
 * A house rule: a plugin that changes how a {@link Game} plays.
 *
 * `setup` runs once per game, when the game is created. It listens to the game's
 * events (and changes their writable fields, or vetoes them) and may return an API
 * that the game exposes through {@link Game.rule}. Keep the rule's state inside
 * `setup`, so every game gets its own.
 *
 * @example
 * const NoSevens: HouseRule = {
 *   setup(game) {
 *     game.on('beforecardplay', ({ card }) => {
 *       if (card.is(Value.SEVEN)) throw new Error('No sevens here');
 *     });
 *   },
 * };
 *
 * new Game(['Ana', 'Bia'], [NoSevens]);
 */
export interface HouseRule<Api = void> {
  setup(game: Game): Api;
}
