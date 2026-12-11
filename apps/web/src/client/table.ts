// The shared table on a TV or laptop: the lobby with the join code, then the table itself.
import qrcode from 'qrcode-generator';
import type { RoomState, SeatView } from '../shared/protocol';
import { backHtml, cardHtml, COLOR_HEX, DIRECTION_ICON, escapeHtml, fanOfBacks } from './cards';
import { Connection, keepAwake } from './connection';

export function startTable(root: HTMLElement, code: string) {
  root.className = 'tableview';
  keepAwake();
  let online = true;
  let state: RoomState | undefined;

  const render = () => {
    if (!state) return;
    root.innerHTML = (state.phase === 'lobby' ? lobby(state) : table(state)) + (online ? '' : offlineBadge());
  };

  new Connection(
    code,
    'table',
    (message) => {
      if (message.type === 'state') {
        state = message.state;
        render();
      }
    },
    () => {},
    (isOnline) => {
      online = isOnline;
      render();
    },
  );
}

export function qrSvg(text: string): string {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true }).replace('<svg ', '<svg role="img" aria-label="QR code to join" ');
}

function joinUrl(code: string) {
  return `${location.origin}/play/${code}`;
}

function lobby(state: RoomState): string {
  const s = state.settings;
  const rules = [
    s.stackDrawTwo ? 'Draw Twos stack' : '',
    s.stackDrawFour ? 'Draw Fours stack' : '',
    s.jumpIn ? 'Jump in' : '',
    s.scoreTo500 ? 'First to 500 points' : 'Single rounds',
  ].filter(Boolean);
  const host = state.seats.find((p) => p.host);
  const seats = state.seats
    .map(
      (p) => `<li class="lobby-seat"><span class="avatar" style="background:${avatarColor(p)}">${escapeHtml(p.name[0])}</span>
        <span class="name">${escapeHtml(p.name)}</span><span class="tag">${p.host ? 'host' : p.bot ? 'bot' : ''}</span></li>`,
    )
    .join('');
  return `
  <section class="lobby">
    <div class="join-card">
      <p class="eyebrow">Scan to sit at the table</p>
      <div class="qr">${qrSvg(joinUrl(state.code))}</div>
      <p>or open <strong>${escapeHtml(location.host)}</strong> and type</p>
      <p class="code">${state.code}</p>
    </div>
    <div class="seats">
      <p class="eyebrow">At the table</p>
      <ul>${seats}</ul>
      <div class="waiting">${state.seats.length < 2 ? 'Waiting for players…' : 'Waiting for more players…'}</div>
      <p class="rules">${rules.join(' · ')}${host ? ` · ${escapeHtml(host.name)} starts the game from their phone` : ''}</p>
    </div>
  </section>`;
}

const PALETTE = ['#2B6BD6', '#C2410C', '#7C3AED', '#0E7490', '#475569', '#BE185D', '#15803D', '#A16207', '#4338CA', '#9F1239'];
export function avatarColor(seat: SeatView) {
  const n = Number(seat.id.slice(1)) || 0;
  return PALETTE[n % PALETTE.length];
}

function table(state: RoomState): string {
  const t = state.table!;
  const n = state.seats.length;
  // Seats sit around the oval in play order, clockwise from the bottom.
  const seats = state.seats
    .map((p, i) => {
      const angle = Math.PI / 2 + (i * 2 * Math.PI) / n;
      const x = 50 + 41 * Math.cos(angle);
      const y = 50 + 40 * Math.sin(angle);
      const current = p.id === t.currentSeat && state.phase === 'playing';
      return `<div class="seat${current ? ' current' : ''}${p.connected ? '' : ' away'}" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%">
        <div class="seat-head"><span class="avatar" style="background:${avatarColor(p)}">${escapeHtml(p.name[0])}</span>
        <span class="name">${escapeHtml(p.name)}</span>${p.unoCalled ? '<span class="uno-badge">UNO!</span>' : ''}</div>
        ${fanOfBacks(p.cards, 26)}
        ${p.connected ? '' : '<span class="away-tag">away</span>'}
      </div>`;
    })
    .join('');

  const rotation = state.notice ? ((state.notice.seq * 37) % 24) - 12 : 4;
  const center = `
    <div class="center">
      <div class="pile" aria-label="Draw pile">${backHtml(112, ' p3')}${backHtml(112, ' p2')}${backHtml(112, ' p1')}</div>
      <div class="discard" style="transform:rotate(${rotation}deg)">${cardHtml(t.top, 150)}</div>
      <div class="info">
        <div class="color"><span class="dot" style="background:${COLOR_HEX[t.color]}"></span>${capitalize(t.color)}</div>
        <div class="direction">${DIRECTION_ICON[t.direction]}${t.direction === 'clockwise' ? 'Clockwise' : 'Counter-clockwise'}</div>
        ${t.cardsToDraw > 0 ? `<div class="stacked">+${t.cardsToDraw} stacked</div>` : ''}
      </div>
    </div>`;

  return `<div class="felt"></div>${center}${seats}
    <p class="notice">${state.notice ? escapeHtml(state.notice.text) : ''}</p>
    ${state.phase === 'roundOver' || state.phase === 'gameOver' ? result(state) : ''}`;
}

function result(state: RoomState): string {
  const r = state.result!;
  const winner = state.seats.find((s) => s.id === r.winner);
  const host = state.seats.find((s) => s.host);
  const scores = state.settings.scoreTo500
    ? `<ol class="scores">${[...state.seats]
        .sort((a, b) => b.score - a.score)
        .map((s) => `<li><span>${escapeHtml(s.name)}</span><span>${s.score}</span></li>`)
        .join('')}</ol>`
    : '';
  const title = state.phase === 'gameOver' ? `${escapeHtml(winner?.name ?? '')} wins the game!` : `${escapeHtml(winner?.name ?? '')} wins the round`;
  return `<div class="result"><div class="result-card">
    <h2>${title}</h2>
    <p>${r.points} points from the cards left in everyone’s hands</p>
    ${scores}
    <p class="hint">${host ? `${escapeHtml(host.name)} starts the next one from their phone` : ''}</p>
  </div></div>`;
}

function offlineBadge() {
  return '<div class="offline">Reconnecting…</div>';
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
