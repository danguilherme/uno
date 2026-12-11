import { Card, Value } from './card';

export class Player {
  name: string;
  hand: Card[] = [];

  constructor(name: string) {
    name = !!name ? name.trim() : name;
    if (!name) throw new Error('Player must have a name');

    this.name = name;
  }

  getCardByValue(value: Value) {
    if (!value) return undefined;

    return this.hand.find((c) => c.value === value);
  }

  hasCard(card: Card) {
    return this.findCardIndex(card) !== -1;
  }

  /**
   * Removes the given card from the hand: the same instance if the hand holds it,
   * else a card with the same value and color (any wild card of the same value).
   *
   * @returns the removed card.
   */
  removeCard(card: Card): Card | undefined {
    const i = this.findCardIndex(card);
    if (i === -1) return undefined;
    return this.hand.splice(i, 1)[0];
  }

  private findCardIndex(card: Card) {
    if (!card) return -1;
    const same = this.hand.indexOf(card);
    if (same !== -1) return same;
    return this.hand.findIndex(
      (c) =>
        c.value === card.value &&
        (c.color === card.color || (c.isWildCard() && c.color === undefined)),
    );
  }

  valueOf() {
    return this.name;
  }

  toString() {
    return this.name;
  }
}
