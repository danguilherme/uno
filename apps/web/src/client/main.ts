import './styles.css';
import { ROOM_CODE } from '../shared/protocol';
import { roomExists } from './connection';
import { escapeHtml } from './cards';
import { startPlay } from './play';
import { startTable } from './table';

const root = document.createElement('main');
document.body.append(root);

const [, view, rawCode] = location.pathname.split('/');
const code = (rawCode ?? '').toUpperCase();

if ((view === 'table' || view === 'play') && ROOM_CODE.test(code)) {
  roomExists(code).then((exists) => {
    if (!exists) return home(`Room ${code} doesn’t exist any more. Start a new one.`);
    if (view === 'table') startTable(root, code);
    else startPlay(root, code);
  });
} else {
  const gone = new URLSearchParams(location.search).get('gone');
  home(gone && ROOM_CODE.test(gone) ? `Room ${gone} has ended. Start a new one.` : undefined);
}

function home(message?: string) {
  if (location.pathname !== '/') history.replaceState(null, '', '/');
  root.className = 'home';
  root.innerHTML = `
    <h1 class="title">Uno</h1>
    ${message ? `<p class="message">${escapeHtml(message)}</p>` : ''}
    <section class="panel">
      <h2>New game</h2>
      <button class="btn primary" data-create="table">Show the table on this screen</button>
      <p class="hint">For a TV or laptop everyone can see. Phones join by scanning the code.</p>
      <button class="btn" data-create="phones">Play with phones only</button>
      <p class="hint">No shared screen: each phone shows the table above its hand.</p>
    </section>
    <form class="panel join">
      <h2>Join a game</h2>
      <label for="code">Room code</label>
      <div class="row">
        <input id="code" name="code" autocomplete="off" autocapitalize="characters" maxlength="4" placeholder="KXQB" required>
        <button class="btn primary">Join</button>
      </div>
    </form>`;

  root.querySelectorAll<HTMLButtonElement>('[data-create]').forEach((button) =>
    button.addEventListener('click', async () => {
      const tableScreen = button.dataset.create === 'table';
      button.disabled = true;
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ settings: { tableScreen } }),
      });
      if (!res.ok) {
        button.disabled = false;
        return alert('Could not create a room. Try again.');
      }
      const { code } = (await res.json()) as { code: string };
      location.href = tableScreen ? `/table/${code}` : `/play/${code}`;
    }),
  );

  root.querySelector('form')!.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = (root.querySelector<HTMLInputElement>('#code')!.value || '').trim().toUpperCase();
    if (ROOM_CODE.test(value)) location.href = `/play/${value}`;
  });
}
