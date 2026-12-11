// A player's phone: join, the lobby (host controls), then the hand. Without a table screen
// the phone also shows a compact table above the hand.
import type { CardView, Color, RoomState, Settings } from '../shared/protocol';
import { backHtml, cardHtml, cardName, COLOR_HEX, DIRECTION_ICON, escapeHtml, fanOfBacks, sortHand } from './cards';
import { Connection, keepAwake } from './connection';
import { avatarColor, qrSvg } from './table';

interface Ui {
  selected?: number;
  picking?: CardView;
  callout?: string;
  toast?: string;
}

export function startPlay(root: HTMLElement, code: string) {
  root.className = 'playview';
  const tokenKey = `uno:token:${code}`;
  let token = localStorage.getItem(tokenKey) ?? undefined;
  let name = localStorage.getItem('uno:name') ?? '';
  let state: RoomState | undefined;
  let online = true;
  let joining = false;
  let ui: Ui = {};
  let toastTimer: number | undefined;
  let lastHandKey = '';
  let appliedSavedRules = false;
  let lastHtml = '';

  const toast = (text: string) => {
    ui.toast = text;
    render();
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      ui.toast = undefined;
      render();
    }, 3000);
  };

  const conn = new Connection(
    code,
    'player',
    (message) => {
      if (message.type === 'welcome') {
        token = message.token;
        localStorage.setItem(tokenKey, token);
        joining = false;
      } else if (message.type === 'error') {
        joining = false;
        toast(message.message);
      } else if (message.type === 'state') {
        state = message.state;
        applySavedRules(state);
        const key = JSON.stringify(state.you?.hand ?? []);
        if (key !== lastHandKey) {
          ui.selected = undefined;
          lastHandKey = key;
        }
        render();
      }
    },
    () => {
      if (token) conn.send({ type: 'join', name, token });
    },
    (isOnline) => {
      online = isOnline;
      render();
    },
  );

  const send = conn.send.bind(conn);

  // The host's last house-rule and scoring picks, remembered on this phone.
  function applySavedRules(s: RoomState) {
    const me = s.seats.find((p) => p.id === s.you?.seat);
    if (appliedSavedRules || !me?.host || s.phase !== 'lobby') return;
    appliedSavedRules = true;
    const saved = loadRules();
    const changed = Object.fromEntries(
      Object.entries(saved).filter(([k, v]) => s.settings[k as keyof Settings] !== v),
    );
    if (Object.keys(changed).length) send({ type: 'settings', settings: changed });
  }

  function render() {
    if (!state) return;
    const joined = !!state.you;
    let html: string;
    if (!joined) html = joinForm(state, name, joining);
    else if (state.phase === 'lobby') html = lobby(state);
    else html = game(state, ui);
    if (ui.toast) html += `<div class="toast" role="status">${escapeHtml(ui.toast)}</div>`;
    if (!online) html += '<div class="offline">Reconnecting…</div>';

    // Unchanged screens are left alone, so a field keeps focus and what is typed in it.
    if (html === lastHtml) return;
    lastHtml = html;
    const typed = root.querySelector<HTMLInputElement>('#name')?.value;
    root.innerHTML = html;
    const next = root.querySelector<HTMLInputElement>('#name');
    if (next && typed !== undefined) next.value = typed;
  }

  root.addEventListener('submit', (event) => {
    event.preventDefault();
    const input = root.querySelector<HTMLInputElement>('#name');
    name = (input?.value ?? '').trim();
    if (!name) return;
    localStorage.setItem('uno:name', name);
    joining = true;
    keepAwake();
    send({ type: 'join', name, token });
    render();
  });

  root.addEventListener('change', (event) => {
    const target = event.target as HTMLInputElement;
    const key = target.dataset.setting as keyof Settings | undefined;
    if (key) {
      send({ type: 'settings', settings: { [key]: target.checked } });
      if (key !== 'tableScreen') saveRules({ ...loadRules(), [key]: target.checked });
    }
  });

  root.addEventListener('click', (event) => {
    const el = (event.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (!el || !state) return;
    const action = el.dataset.action!;
    const hand = sortHand(state.you?.hand ?? []);
    switch (action) {
      case 'addBot':
      case 'start':
      case 'draw':
      case 'pass':
      case 'uno':
      case 'nextRound':
      case 'newGame':
        send({ type: action });
        break;
      case 'remove':
        send({ type: 'removeSeat', seat: el.dataset.seat! });
        break;
      case 'card': {
        const index = Number(el.dataset.index);
        if (ui.selected !== index) {
          ui.selected = index;
          break;
        }
        const card = hand[index];
        if (card.value === 'wild' || card.value === 'wild4') ui.picking = card;
        else send({ type: 'play', card });
        break;
      }
      case 'color':
        if (ui.picking) send({ type: 'play', card: ui.picking, chosenColor: el.dataset.color as Color });
        ui.picking = undefined;
        break;
      case 'callout':
        ui.callout = el.dataset.seat;
        break;
      case 'confirmCallout':
        if (ui.callout) send({ type: 'catch', seat: ui.callout });
        ui.callout = undefined;
        break;
      case 'cancel':
        ui.picking = undefined;
        ui.callout = undefined;
        break;
    }
    render();
  });

  // First paint before the socket answers.
  root.innerHTML = '<p class="loading">Connecting…</p>';
}

function joinForm(state: RoomState, name: string, joining: boolean): string {
  if (state.phase !== 'lobby') {
    return `<section class="panel center-panel"><h1>Room ${state.code}</h1>
      <p>This game has already started. You can join when the host starts a new one.</p></section>`;
  }
  return `<form class="panel center-panel">
    <h1>Room ${state.code}</h1>
    <label for="name">Your name</label>
    <input id="name" name="name" maxlength="16" autocomplete="nickname" value="${escapeHtml(name)}" required>
    <button class="btn primary" ${joining ? 'disabled' : ''}>Sit down</button>
  </form>`;
}

function lobby(state: RoomState): string {
  const me = state.seats.find((s) => s.id === state.you!.seat)!;
  const host = state.seats.find((s) => s.host);
  const s = state.settings;
  const seats = state.seats
    .map(
      (p) => `<li><span class="avatar" style="background:${avatarColor(p)}">${escapeHtml(p.name[0])}</span>
      <span class="name">${escapeHtml(p.name)}${p.id === me.id ? ' (you)' : ''}</span>
      <span class="tag">${p.host ? 'host' : p.bot ? 'bot' : ''}</span>
      ${me.host && !p.host ? `<button class="link" data-action="remove" data-seat="${p.id}" aria-label="Remove ${escapeHtml(p.name)}">Remove</button>` : ''}</li>`,
    )
    .join('');
  const toggle = (key: keyof Settings, label: string, hint: string) => `
    <label class="toggle"><input type="checkbox" data-setting="${key}" ${s[key] ? 'checked' : ''} ${me.host ? '' : 'disabled'}>
    <span><strong>${label}</strong><small>${hint}</small></span></label>`;
  const share = s.tableScreen
    ? ''
    : `<section class="panel share"><div class="qr small">${qrSvg(`${location.origin}/play/${state.code}`)}</div>
       <div><p class="eyebrow">Others join with</p><p class="code">${state.code}</p></div></section>`;
  return `
  <header class="bar"><span class="room">${state.code}</span><span>${escapeHtml(me.name)}</span></header>
  ${share}
  <section class="panel"><h2>At the table</h2><ul class="seat-list">${seats}</ul>
    ${me.host ? '<button class="btn" data-action="addBot">Add a bot</button>' : ''}</section>
  <section class="panel settings"><h2>Table</h2>
    ${toggle('tableScreen', 'Table screen', 'A TV or laptop shows the table. Off: every phone shows it.')}
    <h2>House rules</h2>
    ${toggle('stackDrawTwo', 'Stack Draw Twos', 'Answer a Draw Two with a Draw Two; the next player draws them all.')}
    ${toggle('stackDrawFour', 'Stack Draw Fours', 'The same for Wild Draw Fours.')}
    ${toggle('jumpIn', 'Jump in', 'Hold the exact card on top of the pile? Play it out of turn; play continues from you.')}
    <h2>Scoring</h2>
    ${toggle('scoreTo500', 'Play to 500', 'The round winner scores the cards left in other hands; first to 500 wins.')}
  </section>
  ${
    me.host
      ? `<button class="btn primary big" data-action="start" ${state.seats.length < 2 ? 'disabled' : ''}>Start the game</button>`
      : `<p class="hint center">Waiting for ${escapeHtml(host?.name ?? 'the host')} to start</p>`
  }`;
}

function game(state: RoomState, ui: Ui): string {
  const t = state.table!;
  const me = state.seats.find((s) => s.id === state.you!.seat)!;
  const myTurn = state.phase === 'playing' && t.currentSeat === me.id;
  const current = state.seats.find((s) => s.id === t.currentSeat);
  const hand = sortHand(state.you!.hand);

  // Opponents in play order, starting after me.
  const at = state.seats.findIndex((s) => s.id === me.id);
  const others = [...state.seats.slice(at + 1), ...state.seats.slice(0, at)];
  const opponents = others
    .map(
      (p) => `<button class="opp${p.id === t.currentSeat ? ' current' : ''}${p.connected ? '' : ' away'}" data-action="callout" data-seat="${p.id}" aria-label="Call out ${escapeHtml(p.name)}">
      <span class="name">${escapeHtml(p.name)}</span>${fanOfBacks(p.cards, 15)}${p.unoCalled ? '<span class="uno-badge">UNO!</span>' : ''}</button>`,
    )
    .join('');

  const banner = state.phase !== 'playing'
    ? `<div class="banner"><div><strong>Round over</strong><span>${state.notice ? escapeHtml(state.notice.text) : ''}</span></div>${state.settings.tableScreen ? cardHtml(t.top, 60) : ''}</div>`
    : myTurn
    ? `<div class="banner mine"><div><strong>Your turn</strong><span>${state.notice ? escapeHtml(state.notice.text) : ''}</span></div>${state.settings.tableScreen ? cardHtml(t.top, 60) : ''}</div>`
    : `<div class="banner"><div><strong>${escapeHtml(current?.name ?? '')}’s turn</strong><span>${state.notice ? escapeHtml(state.notice.text) : ''}</span></div>${state.settings.tableScreen ? cardHtml(t.top, 60) : ''}</div>`;

  const miniTable = state.settings.tableScreen
    ? ''
    : `<div class="mini-table">${backHtml(60)}<div class="mini-discard">${cardHtml(t.top, 84)}</div>
       <div class="info"><div class="color"><span class="dot" style="background:${COLOR_HEX[t.color]}"></span>${t.color}</div>
       <div class="direction">${DIRECTION_ICON[t.direction]}</div>${t.cardsToDraw > 0 ? `<div class="stacked">+${t.cardsToDraw}</div>` : ''}</div></div>`;

  const n = hand.length;
  const width = 88;
  // Page padding (32) plus room for the outer cards' tilt (40).
  const available = Math.min(window.innerWidth, 520) - 72;
  const step = n > 1 ? Math.min(56, (available - width) / (n - 1)) : 0;
  const spread = Math.min(4, 32 / Math.max(n, 1));
  const mid = (n - 1) / 2;
  const fan = hand
    .map((card, i) => {
      const rot = (i - mid) * spread;
      const dy = Math.abs(i - mid) ** 2 * (spread / 2) - (ui.selected === i ? 30 : 0);
      return `<button class="hand-card${ui.selected === i ? ' selected' : ''}" data-action="card" data-index="${i}" aria-label="${escapeHtml(cardName(card))}"
        style="left:${(i * step).toFixed(1)}px;transform:translateY(${dy.toFixed(1)}px) rotate(${rot.toFixed(1)}deg);z-index:${i}">${cardHtml(card, width)}</button>`;
    })
    .join('');
  const fanWidth = n > 0 ? (n - 1) * step + width : 0;

  const drawLabel = myTurn && t.cardsToDraw > 0 ? `Draw ${t.cardsToDraw}` : 'Draw';
  const canDraw = myTurn && (t.cardsToDraw > 0 || !t.hasDrawn);
  const canPass = myTurn && t.hasDrawn && t.cardsToDraw === 0;

  let overlay = '';
  if (state.phase === 'roundOver' || state.phase === 'gameOver') overlay = result(state, me.host);
  else if (ui.picking) overlay = picker();
  else if (ui.callout) {
    const target = state.seats.find((s) => s.id === ui.callout);
    overlay = `<div class="sheet-backdrop"><div class="sheet">
      <h2>Call out ${escapeHtml(target?.name ?? '')}?</h2>
      <p>For holding one card without saying UNO!. If that’s not true, you draw 2.</p>
      <button class="btn danger big" data-action="confirmCallout">Call out</button>
      <button class="btn ghost" data-action="cancel">Cancel</button></div></div>`;
  }

  return `
  <header class="bar"><span class="room">${state.code}</span><span>${escapeHtml(me.name)}</span></header>
  ${banner}
  <div class="opponents" style="--n:${Math.min(others.length, 4)}">${opponents}</div>
  ${miniTable}
  <div class="actions"><button class="btn outline" data-action="draw" ${canDraw ? '' : 'disabled'}>${drawLabel}</button>
    <button class="btn outline" data-action="pass" ${canPass ? '' : 'disabled'}>Pass</button></div>
  <div class="hand"><div class="fan" style="width:${fanWidth.toFixed(0)}px">${fan}</div></div>
  <button class="uno" data-action="uno">UNO!</button>
  ${overlay}`;
}

function picker(): string {
  const buttons = (['red', 'yellow', 'green', 'blue'] as Color[])
    .map((c) => `<button class="swatch ${c}" data-action="color" data-color="${c}">${c[0].toUpperCase() + c.slice(1)}</button>`)
    .join('');
  return `<div class="sheet-backdrop"><div class="sheet"><h2>Pick the next colour</h2>
    <div class="swatches">${buttons}</div><button class="btn ghost" data-action="cancel">Cancel</button></div></div>`;
}

function result(state: RoomState, isHost: boolean): string {
  const r = state.result!;
  const winner = state.seats.find((s) => s.id === r.winner);
  const me = state.you!.seat;
  const over = state.phase === 'gameOver';
  const title = winner?.id === me ? (over ? 'You win the game!' : 'You win the round!') : `${escapeHtml(winner?.name ?? '')} wins${over ? ' the game' : ''}`;
  const scores = state.settings.scoreTo500
    ? `<ol class="scores">${[...state.seats]
        .sort((a, b) => b.score - a.score)
        .map((s) => `<li><span>${escapeHtml(s.name)}</span><span>${s.score}</span></li>`)
        .join('')}</ol>`
    : '';
  const buttons = isHost
    ? `${over ? '' : '<button class="btn primary big" data-action="nextRound">Next round</button>'}
       <button class="btn ghost" data-action="newGame">${over ? 'New game' : 'Back to the lobby'}</button>`
    : '<p class="hint">Waiting for the host</p>';
  return `<div class="sheet-backdrop"><div class="sheet"><h2>${title}</h2><p>${r.points} points</p>${scores}${buttons}</div></div>`;
}

const RULES_KEY = 'uno:rules';
type Rules = Partial<Omit<Settings, 'tableScreen'>>;

function loadRules(): Rules {
  try {
    const saved = JSON.parse(localStorage.getItem(RULES_KEY) ?? '{}');
    const out: Rules = {};
    for (const k of ['stackDrawTwo', 'stackDrawFour', 'jumpIn', 'scoreTo500'] as const) {
      if (typeof saved[k] === 'boolean') out[k] = saved[k];
    }
    return out;
  } catch {
    return {};
  }
}

function saveRules(rules: Rules) {
  localStorage.setItem(RULES_KEY, JSON.stringify(rules));
}
