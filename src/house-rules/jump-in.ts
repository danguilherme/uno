import { Card } from '../card';
import { Game } from '../game';
import { Player } from '../player';
import { HouseRule } from './house-rule';

export interface JumpInApi {
  /**
   * `player` plays `card` out of turn because it is identical (same value and color,
   * not wild) to the top of the discard pile. Play continues from `player`, skipping
   * everyone in between.
   */
  jumpIn(player: Player, card: Card): void;
}

/**
 * House rule: a player holding a card identical to the top of the discard pile (same
 * color and value, not wild) may play it at any time, even out of turn.
 *
 * @example
 * const game = new Game(['Ana', 'Bia', 'Caio'], [JumpIn]);
 * game.rule(JumpIn).jumpIn(game.getPlayer('Caio'), card);
 */
const JumpIn: HouseRule<JumpInApi> = {
  setup(game: Game) {
    return {
      jumpIn(player: Player, card: Card) {
        if (game.isOver) throw new Error(`The game is over: ${game.winner} won`);
        player = player && game.getPlayer(player.name);
        if (!player) throw new Error('The given player does not exist');
        const top = game.discardedCard;
        if (
          !card ||
          card.isWildCard() ||
          card.value !== top.value ||
          card.color !== top.color
        )
          throw new Error(`Only a card identical to ${top} can jump in`);
        if (!player.hasCard(card))
          throw new Error(`${player} does not have card ${card} at hand`);

        const previous = game.currentPlayer;
        const previousHasDrawn = game.hasDrawn;
        game.currentPlayer = player;
        try {
          game.play(card);
        } catch (error) {
          // another rule refused the play: the turn goes back to whom it was, as it was
          if (game.currentPlayer === player) {
            game.currentPlayer = previous;
            game.hasDrawn = previousHasDrawn;
          }
          throw error;
        }
      },
    };
  },
};

export default JumpIn;
