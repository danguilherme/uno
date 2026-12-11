import { shuffle } from 'shuffle';

import { Card, Color, colors, Value } from './card';

function createUnoDeck() {
  /*
    108 cards

    76x numbers (0-9, all colors)
    8x draw two (2x each color)
    8x reverse (2x each color)
    8x skip (2x each color)
    4x wild
    4x wild draw four
  */

  const deck: Card[] = [];

  const createCards = (qty: number, value: Value, color?: Color) => {
    const cards = [];

    for (let i = 0; i < qty; i++) cards.push(new Card(value, color));

    return cards;
  };

  // for each color...
  colors.forEach((color) => {
    // CREATE NUMBERS
    deck.push.apply(deck, createCards(1, Value.ZERO, color));
    for (let n = Value.ONE; n <= Value.NINE; n++) {
      deck.push.apply(deck, createCards(2, n, color));
    }

    deck.push.apply(deck, createCards(2, Value.DRAW_TWO, color));
    deck.push.apply(deck, createCards(2, Value.SKIP, color));
    deck.push.apply(deck, createCards(2, Value.REVERSE, color));
  });

  deck.push.apply(deck, createCards(4, Value.WILD));
  deck.push.apply(deck, createCards(4, Value.WILD_DRAW_FOUR));

  return deck;
}

export class Deck {
  private shuffle = shuffle({ deck: createUnoDeck() });

  get cards() {
    return this.shuffle.cards;
  }

  get length() {
    return this.shuffle.length;
  }

  constructor() {}

  /**
   * Takes `num` cards (1 by default) from the top of the pile, or as many
   * as are left when there are fewer.
   */
  draw(num?: number): Card[] {
    num = Math.min(num === undefined ? 1 : num, this.length);
    if (num <= 0) return [];
    const drawn = this.shuffle.draw(num);
    return Array.isArray(drawn) ? drawn : [drawn];
  }

  /**
   * Puts the given cards into the pile and shuffles it.
   */
  add(cards: Card[]) {
    this.shuffle.putOnBottomOfDeck(cards);
    this.shuffle.shuffle();
  }
}
