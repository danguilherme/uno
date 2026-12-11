# UNO

Uno game implemented in JavaScript.

See it in action: https://uno.caseiro.dev, a multiplayer Uno where a TV shows the table and everyone plays from their phone.

[![npm package](https://img.shields.io/npm/v/uno-engine.svg?label=uno-engine)](https://www.npmjs.com/package/uno-engine)
[![License](https://img.shields.io/github/license/danguilherme/uno.svg)](LICENSE)
[![semantic-release](https://img.shields.io/badge/%20%20%F0%9F%93%A6%F0%9F%9A%80-semantic--release-e10079.svg)](https://github.com/semantic-release/semantic-release)


## Installation
```bash
$ npm install uno-engine
```

## Usage

### Import
**JavaScript**
```js
const { Game } = require('uno-engine');
```

**TypeScript**
```ts
import { Game } from 'uno-engine';
```

### New Game
```ts
const players = ['Player 1', 'Player 2', 'etc.']; // maximum 10 players with unique names
const customRules = [CumulativeDrawTwo];          // optional house rules, see below
const game = new Game(players, customRules);      // initialize the game
```
After starting a new game, the first card will be randomly chosen, hands of 7 dealt, and a player will be randomly chosen to go first.

### Player Properties
```ts
const player = game.currentPlayer;          // player whose turn it is
const hand = player.hand;                   // array of `Card` objects
const p = game.getPlayer("Player 1");       // get player by name
const card = player.getCardByValue(value);  // get the exact card in the player's hand
```

### Card Properties
```ts
import { Color, Value } from 'uno-engine';

const card = game.discardedCard;  // current card in-play
const cardColor = card.color;     // get the index of the card color: 0 to 3
                                  // (WILD and WILD DRAW FOUR will not have this property set)
Color[cardColor];                 // get the name of the color: RED, BLUE, GREEN, or YELLOW

// Card value
const cardValue = card.value; // get the index of the card value: 0 to 14
Value[cardValue];             // get the name of the card:
                              // 0-9, SKIP, REVERSE, DRAW_TWO, WILD, or WILD_DRAW_TWO

// Get card from value/color strings
const value = Value.SIX;
const color = Color.BLUE;
const card = new Card(value, color);

// Set WILD or WD4 color
const [color, value] = ['GREEN', 'WILD'];   // get args from player input
const card = player.getCardByValue(value);  // get exact WILD/WD4 in player's hand
card.color = Color[color];                  // set color of WILD/WD4 in hand

// Get Card from args function
const getCard = ([color, value], player) => {
  let card = new Card(Value[value], Color[color]);
  if (value === 'WILD' || value === 'WILD_DRAW_FOUR') {
    card = player.getCardByValue(Value[value]);
    card.color = Color[color];
  }
  return card;
};
```

### Game Loop
```ts
try {
  game.play(card); // play a card from the hand of the current player
} catch (e) {
  // throws error if player tries to play a card they don't have
  // throws error if player tries to play a card that can't be played (doesn't match discardedCard)
  // throws error if card doesn't have a color property (wild, wd4)
  // see `Card Properties` for setting wild and wd4 color
}

game.draw(); // draw a card for the current player (once per turn; throws on a second draw)

try {
  game.pass(); // current player pass after drawing
} catch (e) {
  // throws error if player hasn't drawn yet
}

// Yelling UNO!
game.uno();           // game.currentPlayer is yelling UNO!
game.uno("Player 1"); // Other than current player yells UNO
                      // - If the yelling player is the current player,
                      //   and they have 2 or less cards, he is just marked as "yelled"
                      // - If the yelling player has more than 2 cards,
                      //   the game searches for someone with 1 card that did not yell "UNO!",
                      //   and make him draw 2 cards. If there's no one,
                      //   the yelling player draws instead.
```

// Catching someone who forgot to yell UNO!
game.catchUno(accuser, accused); // `accused` draws 2 if they hold 1 card and did not yell UNO!,
                                 // otherwise `accuser` draws 2. Returns the player who drew.
```

### Game State
```ts
game.discardedCard;        // top of the discard pile
game.discardPile;          // the whole discard pile, top card last
game.deck.length;          // cards left in the draw pile
game.playingDirection;     // GameDirection.CLOCKWISE or GameDirection.COUNTER_CLOCKWISE
game.hasDrawn;             // whether the current player has drawn this turn
game.rule(Rule);           // the API a house rule exposes (see House Rules)
game.hasYelledUno(player); // whether `player` yelled UNO! for the cards they hold
game.isOver;               // a player emptied their hand
game.winner;               // that player
```

When the draw pile runs out, the discard pile (minus its top card) is shuffled back into it, and wild cards in it lose their chosen color.

### House Rules

House rules are plugins: pass them to the `Game` constructor. A rule that offers actions or state exposes them through `game.rule(Rule)` (`undefined` when the game doesn't play with that rule).

```ts
import { CumulativeDrawTwo, Game, JumpIn } from 'uno-engine';

const game = new Game(['Ana', 'Bia', 'Caio'], [CumulativeDrawTwo, JumpIn]);

game.rule(JumpIn)?.jumpIn(game.getPlayer('Caio'), card);
game.rule(CumulativeDrawTwo)?.cardsToDraw; // cards the current player owes
```

Bundled rules:

- `CumulativeDrawTwo`: a player facing a DRAW TWO may answer with another DRAW TWO; the first player who doesn't draws them all (`game.draw()`) and loses the turn. Exposes `cardsToDraw`.
- `CumulativeDrawFour`: the same for WILD DRAW FOUR. A DRAW TWO can't answer a WILD DRAW FOUR.
- `CumulativeDraw`: DRAW TWO and WILD DRAW FOUR stack on each other, in any mix (the colour must still match).
- `stacking({ values, reverseBounces })`: the factory behind the three above. With `reverseBounces: true`, a REVERSE played on the stack sends it back to the player it now points at. Use only one stacking rule per game.
- `JumpIn`: a player holding a card identical to the top of the discard pile (same color and value, not wild) may play it out of turn with `game.rule(JumpIn).jumpIn(player, card)`. Play continues from them.
- `DrawUntilPlayable`: a player who draws keeps drawing until they get a playable card.
- `ForcePlay`: if a card the player drew can be played, they must play it: no passing, no other card.
- `NoActionFinish`: a player can't go out on an action or wild card.
- `SevenO`: a 7 swaps hands with a chosen player (`game.rule(SevenO).swapHands(target)`; nothing else can happen until then, see `pendingSwap`), and a 0 passes every hand one seat along in the direction of play.
- `PlayIdenticalCards`: a player may play several identical cards at once with `game.rule(PlayIdenticalCards).play(cards)`; their effects add up.

#### Writing a house rule

A house rule is an object with a `setup(game)` method. `setup` runs once per game: it listens to the game's events and keeps the rule's state in its closure, so every game gets its own. What it returns is the rule's API, reachable with `game.rule(Rule)`. To refuse an action, throw from a `before*` listener (or return `false` to stop it silently). To change what happens, change the event's writable fields.

```ts
import { CardEffectEvent, Game, HouseRule, Value } from 'uno-engine';

// "A 0 skips the next player, and nobody may play a 0 twice in a row."
const ZeroSkips: HouseRule<{ readonly zeros: number }> = {
  setup(game) {
    let zeros = 0;

    game.on('roundstart', () => {
      zeros = 0;
    });

    game.on('beforecardplay', ({ card }) => {
      if (card.is(Value.ZERO) && game.discardedCard.is(Value.ZERO))
        throw new Error('No 0 on a 0');
    });

    game.on('cardeffect', (event: CardEffectEvent) => {
      if (!event.card.is(Value.ZERO)) return;
      zeros++;
      event.skip = 1;
    });

    return {
      get zeros() {
        return zeros;
      },
    };
  },
};

const game = new Game(['Ana', 'Bia', 'Caio'], [ZeroSkips]);
game.rule(ZeroSkips)?.zeros;
```

A configurable rule is a factory that returns a rule, like `stacking(options)`. Create it once and pass the same object to the game and to `game.rule()`.

### Game Events

- [Game Events](https://github.com/danguilherme/uno/blob/main/src/events/game-events.ts)

Every event carries `game`. Return `false` from a listener of a cancelable event to cancel it; throw to refuse it with a message.

```ts
game.on('beforedraw', (event) => {
  // Fired when a player requests cards from the draw pile.
  // { player, quantity, game }: `quantity` is writable, the engine draws what is left there.
});

game.on('draw', ({ player, cards, game }) => {
  // Fired after player's drawn cards are added to his hands.
});

game.on('beforepass', ({ player, game }) => {
  // Fired when a player can pass and requests to pass its turn.
});

game.on('beforecardplay', ({ card, player, game }) => {
  // Fired before player discards a card in the discard pile.
});

game.on('cardplay', ({ card, player, game }) => {
  // Fired after player's card is thrown in the discard pile.
});

game.on('cardeffect', (event) => {
  // Fired after `cardplay` (unless the hand is now empty), with what the card does.
  // { card, player, game, draw, skip, reverse, endTurn }: the last four are writable.
  // Defaults: DRAW TWO { draw: 2, skip: 1 }, WILD DRAW FOUR { draw: 4, skip: 1 }, SKIP { skip: 1 },
  // REVERSE { reverse: true } (plus skip: 1 with two players); every card { endTurn: true }.
  // The engine reverses, gives `draw` cards to the next player, skips `skip` players,
  // then ends the turn if `endTurn`. Returning false drops the effect (the turn still ends).
});

game.on('nextplayer', ({ player, game }) => {
  // Fired when `game.currentPlayer` changes.
});

game.on('roundstart', ({ game }) => {
  // Fired when a round has been dealt (at creation and on every `game.newGame()`).
  // House rules reset their state here.
});

game.on('end', ({ winner, score, game }) => {
  // emitted when any player has 0 cards left
  // ----------
  // the winner gets score based on the cards the other players have remaining at the end:
  // - number cards are worth their own value
  // - WILD and WD4 are worth 50
  // - DRAW TWO, SKIP, and REVERSE are worth 20
});
```

## Game Rules

Check all the [official game rules](https://github.com/danguilherme/uno/blob/main/RULES.md).
