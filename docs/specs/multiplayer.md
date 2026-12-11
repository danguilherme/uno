# Multiplayer web app

The app at `apps/web` lets a group play one game: a shared **table screen** (TV, laptop) and one **phone** per player, or phones only.

## Rooms

- `POST /api/rooms` creates a room and returns a 4-letter code (letters without I and O). `GET /api/rooms/:code` answers 404 when the room doesn't exist.
- Each room is one Durable Object (`RoomObject`), named by its code. It keeps everything in memory and its WebSockets open (no hibernation). A deploy, or Cloudflare evicting an idle object, ends the room; phones and the table then go back to the start page with "Room XXXX has ended".
- Nothing about players is stored beyond the room's lifetime.

## Screens

- `/` start page: create a room with a table screen, create one for phones only, or join by code.
- `/table/:code` the table screen. In the lobby it shows the join QR code, the code, who sat down and the chosen rules. During a round it shows only the table: the draw pile, the discard pile, the colour to match, the direction, any stacked draw, and every seat with its cards drawn face down (never a number). The round result (and scores when playing to 500) shows only at the end of a round.
- `/play/:code` a phone. It asks for a name, then shows the lobby (the host edits settings, adds or removes bots and starts), then the hand. Without a table screen, the phone also shows a compact table and, in the lobby, the code to share.

The phone never helps the player: cards that can be played are not highlighted, and nobody is told that someone forgot to yell UNO!. The hand is grouped by colour (red, yellow, green, blue, then wilds) and sorted by value. Tap a card to lift it, tap it again to play it; a wild asks for the colour. Tapping an opponent offers to call them out for not yelling UNO!; a wrong call costs the caller 2 cards.

## Seats

- The first player to sit down is the host. Only the host changes settings, adds or removes seats, starts a round and starts a new game.
- Joining returns a seat token, kept in the phone's `localStorage` per room. A phone that sleeps, reloads or loses its connection reconnects and sends the token to take its seat back. New players can only sit down in the lobby.
- Up to 10 seats; names are unique per room.

## Settings

| Setting | Default | Meaning |
|---|---|---|
| Table screen | on when created from "Show the table on this screen" | Off: every phone shows the table above its hand |
| Stack Draw Twos | off | House rule: a Draw Two may answer a Draw Two; the first player who doesn't draws them all |
| Stack Draw Fours | off | House rule: the same for Wild Draw Fours (they never mix with Draw Twos) |
| Jump in | off | House rule: a player holding the exact card on top of the pile (same colour and number) plays it out of turn; play continues from them |
| Play to 500 | off | The round winner scores the cards left in other hands; the first to 500 wins the game |

House rules are never on by default. The host's last choices of house rules and scoring are saved in their phone's `localStorage` and applied when they host the next room.

## Bots

Bots run on the server. On their turn, after a short pause, they play the first legal card (same colour first, highest value first; then same value; then Wild; then Wild Draw Four), choose the colour they hold most of, stack when they can, and draw (then play or pass) otherwise. They always yell UNO!. They also jump in when the rule is on and they hold the exact card, and they catch a player who holds one card without having yelled UNO! after 3 to 5.5 seconds.

## Protocol

WebSocket at `/api/rooms/:code/ws?role=table|player`, JSON messages. Types are in `apps/web/src/shared/protocol.ts`.

- Client → server, actions only: `join {name, token?}`, `settings {settings}`, `addBot`, `removeSeat {seat}`, `start`, `play {card, chosenColor?}`, `draw`, `pass`, `uno`, `catch {seat}`, `nextRound`, `newGame`. A `play` from a player whose turn it isn't is a jump-in.
- Server → client: `welcome {seat, token}` after joining, `error {message}` for a refused action, and `state` after every change. The server is authoritative and validates every action with the engine.
- Each socket receives only what it may see: the table gets the public state (seats with card counts, the table); a player also gets their own hand. `notice` carries the latest event as one line of text ("Bia played Red Draw Two: Leo draws 2").
