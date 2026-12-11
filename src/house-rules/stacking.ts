import { Value } from '../card';
import {
  BeforeCardPlayEvent,
  BeforeDrawEvent,
  CardEffectEvent,
  DrawEvent,
} from '../events/game-events';
import { Game } from '../game';
import { HouseRule } from './house-rule';

export interface StackingOptions {
  /**
   * The draw cards that stack on each other (any of them on any of them; the colour
   * must still match as usual).
   */
  values: (Value.DRAW_TWO | Value.WILD_DRAW_FOUR)[];
  /**
   * While cards are owed, a REVERSE may be played on the stack: play reverses and the
   * stack passes, whole, to the player it now points at.
   *
   * @default false
   */
  reverseBounces?: boolean;
}

export interface StackingApi {
  /**
   * Cards the current player must draw unless they stack another card on them.
   */
  readonly cardsToDraw: number;
}

/**
 * House rule factory: draw cards stack. A player facing one may answer with another
 * stacking card instead of drawing; the first player who doesn't draws the whole stack
 * (`game.draw()`) and loses the turn. While cards are owed, other plays and passing are
 * refused.
 *
 * {@link CumulativeDrawTwo}, {@link CumulativeDrawFour} and {@link CumulativeDraw} are
 * presets of it. Use only one stacking rule per game.
 *
 * @example
 * const Stacking = stacking({ values: [Value.DRAW_TWO], reverseBounces: true });
 * const game = new Game(['Ana', 'Bia', 'Caio'], [Stacking]);
 * game.rule(Stacking).cardsToDraw;
 */
export function stacking(options: StackingOptions): HouseRule<StackingApi> {
  const { values, reverseBounces = false } = options;

  return {
    setup(game: Game) {
      let cardsToDraw = 0;
      let paying = false;

      const stacks = (value: Value) =>
        (values as Value[]).includes(value) ||
        (reverseBounces && value === Value.REVERSE);

      game.on('roundstart', () => {
        cardsToDraw = 0;
        paying = false;
      });

      game.on('beforecardplay', ({ card, player }: BeforeCardPlayEvent) => {
        if (cardsToDraw > 0 && !stacks(card.value))
          throw new Error(
            `${player} must draw ${cardsToDraw} cards or stack another card`,
          );
      });

      game.on('cardeffect', (event: CardEffectEvent) => {
        const { card } = event;
        if ((values as Value[]).includes(card.value)) {
          cardsToDraw += event.draw;
          event.draw = 0;
          event.skip = 0;
        } else if (cardsToDraw > 0 && card.is(Value.REVERSE)) {
          // bounce: the stack goes to whoever is next once play reverses
          event.skip = 0;
        }
      });

      game.on('beforepass', ({ player }: { player: unknown }) => {
        if (cardsToDraw > 0)
          throw new Error(`${player} must draw ${cardsToDraw} cards before passing`);
      });

      game.on('beforedraw', (event: BeforeDrawEvent) => {
        paying = cardsToDraw > 0 && event.player === game.currentPlayer;
        if (paying) event.quantity = cardsToDraw;
      });

      game.on('draw', ({ player }: DrawEvent) => {
        if (!paying || player !== game.currentPlayer) return;
        paying = false;
        cardsToDraw = 0;
        // drawing the stack ends the turn
        game.goToNextPlayer();
      });

      return {
        get cardsToDraw() {
          return cardsToDraw;
        },
      };
    },
  };
}

/**
 * House rule: a player facing a DRAW TWO may play another DRAW TWO on it.
 * The cards stack up, and the first player who cannot (or will not) stack
 * draws them all and loses the turn.
 *
 * @example
 * const game = new Game(['Ana', 'Bia'], [CumulativeDrawTwo]);
 * game.rule(CumulativeDrawTwo).cardsToDraw;
 */
export const CumulativeDrawTwo = stacking({ values: [Value.DRAW_TWO] });

/**
 * House rule: like {@link CumulativeDrawTwo}, for WILD DRAW FOUR. A DRAW TWO cannot be
 * stacked on a WILD DRAW FOUR, nor the other way around.
 */
export const CumulativeDrawFour = stacking({ values: [Value.WILD_DRAW_FOUR] });

/**
 * House rule: DRAW TWO and WILD DRAW FOUR stack on each other, in any mix. A DRAW TWO
 * goes on a WILD DRAW FOUR only in the colour that was chosen.
 */
export const CumulativeDraw = stacking({
  values: [Value.DRAW_TWO, Value.WILD_DRAW_FOUR],
});
