import { Value } from '../card';
import { CardEffectEvent } from '../events/game-events';
import { Game } from '../game';
import { Player } from '../player';
import { HouseRule } from './house-rule';

export interface SevenOApi {
  /**
   * The player who played a 7 and must choose whom to swap hands with, if any.
   * Nothing else can happen until they do.
   */
  readonly pendingSwap: Player | undefined;
  /**
   * The player who played a 7 swaps hands with `target`; then the turn passes on.
   */
  swapHands(target: Player): void;
}

/**
 * House rule: playing a 7 swaps hands with a player of your choice
 * (`game.rule(SevenO).swapHands(target)`), and playing a 0 passes every hand one
 * seat along in the direction of play.
 *
 * @example
 * const game = new Game(['Ana', 'Bia', 'Caio'], [SevenO]);
 * // after Ana plays a 7:
 * game.rule(SevenO).swapHands(game.getPlayer('Caio'));
 */
const SevenO: HouseRule<SevenOApi> = {
  setup(game: Game) {
    let pending: Player | undefined;

    const refuseWhilePending = () => {
      if (pending)
        throw new Error(`${pending} must choose whom to swap hands with first`);
    };

    game.on('roundstart', () => {
      pending = undefined;
    });
    game.on('beforecardplay', refuseWhilePending);
    game.on('beforedraw', refuseWhilePending);
    game.on('beforepass', refuseWhilePending);

    game.on('cardeffect', (event: CardEffectEvent) => {
      if (event.card.is(Value.SEVEN)) {
        pending = event.player;
        event.endTurn = false;
      } else if (event.card.is(Value.ZERO)) {
        const players = game.players;
        const hands = players.map((p) => p.hand);
        // players are kept in the order of play: the next one is at index + 1
        players.forEach((p, i) => {
          players[(i + 1) % players.length].hand = hands[i];
        });
      }
    });

    return {
      get pendingSwap() {
        return pending;
      },
      swapHands(target: Player) {
        if (!pending) throw new Error('No one has to swap hands now');
        target = target && game.getPlayer(target.name);
        if (!target) throw new Error('The given player does not exist');
        if (target === pending)
          throw new Error(`${pending} must swap hands with another player`);

        [pending.hand, target.hand] = [target.hand, pending.hand];
        pending = undefined;
        game.goToNextPlayer();
      },
    };
  },
};

export default SevenO;
