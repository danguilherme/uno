import { Card } from '../card';
import { CardEffectEvent } from '../events/game-events';
import { Game } from '../game';
import { HouseRule } from './house-rule';

export interface PlayIdenticalCardsApi {
  /**
   * The current player plays all `cards` at once. They must be identical: same value and
   * color, or the same wild value with one chosen color. Their effects add up: two SKIPs
   * skip two players, two DRAW TWOs make the next player draw 4, two REVERSEs cancel out.
   */
  play(cards: Card[]): void;
}

interface Totals {
  left: number;
  draw: number;
  skip: number;
  reverse: boolean;
}

/**
 * House rule: a player may play several identical cards in one turn
 * (`game.rule(PlayIdenticalCards).play(cards)`), and their effects add up.
 *
 * @example
 * const game = new Game(['Ana', 'Bia', 'Caio'], [PlayIdenticalCards]);
 * game.rule(PlayIdenticalCards).play([redSkip, otherRedSkip]);
 */
const PlayIdenticalCards: HouseRule<PlayIdenticalCardsApi> = {
  setup(game: Game) {
    let set: Totals | undefined;

    game.on('cardeffect', (event: CardEffectEvent) => {
      if (!set) return;
      set.left--;
      set.draw += event.draw;
      set.skip += event.skip;
      set.reverse = set.reverse !== event.reverse;
      if (set.left > 0) {
        event.draw = 0;
        event.skip = 0;
        event.reverse = false;
        event.endTurn = false;
      } else {
        event.draw = set.draw;
        event.skip = set.skip;
        event.reverse = set.reverse;
      }
    });

    return {
      play(cards: Card[]) {
        if (!cards || !cards.length) throw new Error('No cards to play');
        if (cards.length === 1) return game.play(cards[0]);

        const [first] = cards;
        if (
          !cards.every(
            (c) =>
              c.value === first.value &&
              c.color === first.color &&
              (c.color !== undefined || !c.isWildCard()),
          )
        )
          throw new Error('Only identical cards can be played together');

        // every card must be a different card from the hand
        const player = game.currentPlayer;
        const hand = player.hand.slice();
        for (const card of cards) {
          let i = hand.indexOf(card);
          if (i === -1)
            i = hand.findIndex(
              (c) =>
                c.value === card.value &&
                (c.color === card.color || (c.isWildCard() && c.color === undefined)),
            );
          if (i === -1)
            throw new Error(`${player} does not have ${cards.length} ${first} at hand`);
          hand.splice(i, 1);
        }

        set = { left: cards.length, draw: 0, skip: 0, reverse: false };
        try {
          cards.forEach((card) => game.play(card));
        } finally {
          set = undefined;
        }
      },
    };
  },
};

export default PlayIdenticalCards;
