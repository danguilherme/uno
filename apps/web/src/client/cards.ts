import type { CardView, Color } from '../shared/protocol';

export const COLOR_HEX: Record<Color, string> = {
  red: '#E5484D',
  yellow: '#F2B90F',
  green: '#2E9E62',
  blue: '#2B6BD6',
};

const DISC = `<svg class="disc" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12V2a10 10 0 0 1 10 10z" fill="#E5484D"/><path d="M12 12h10a10 10 0 0 1-10 10z" fill="#2B6BD6"/><path d="M12 12v10A10 10 0 0 1 2 12z" fill="#F2B90F"/><path d="M12 12H2A10 10 0 0 1 12 2z" fill="#2E9E62"/></svg>`;
const SKIP = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M6.5 17.5L17.5 6.5"/></svg>`;
const REVERSE = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 9h13l-4-4"/><path d="M19 15H6l4 4"/></svg>`;

export function cardName(card: CardView): string {
  const names: Record<string, string> = {
    draw2: 'Draw Two', reverse: 'Reverse', skip: 'Skip', wild: 'Wild', wild4: 'Wild Draw Four',
  };
  const name = names[card.value] ?? card.value;
  return card.color && card.value !== 'wild' && card.value !== 'wild4' ? `${card.color} ${name}` : name;
}

/** A card face. `width` in px sets every other size. */
export function cardHtml(card: CardView, width: number, extra = ''): string {
  const wild = card.value === 'wild' || card.value === 'wild4';
  const style = `--w:${width}px;${!wild && card.color ? `--c:${COLOR_HEX[card.color]}` : ''}`;
  let inner = '';
  if (wild) inner = DISC + (card.value === 'wild4' ? '<span class="label small over">+4</span>' : '');
  else if (card.value === 'skip') inner = SKIP;
  else if (card.value === 'reverse') inner = REVERSE;
  else {
    const label = card.value === 'draw2' ? '+2' : card.value;
    const small = label.length > 1 ? ' small' : '';
    inner = `<span class="corner">${label}</span><span class="label${small}">${label}</span>`;
  }
  // A played wild shows its chosen colour as a ring.
  const ring = wild && card.color ? ` style="--ring:${COLOR_HEX[card.color]}"` : '';
  const data = `data-value="${card.value}"${card.color ? ` data-color="${card.color}"` : ''}`;
  return `<div class="card${wild ? ' wild' : ''}${ring ? ' chosen' : ''}${extra}" ${data} style="${style}"><div class="face"${ring}>${inner}</div></div>`;
}

export function backHtml(width: number, extra = ''): string {
  return `<div class="card back${extra}" style="--w:${width}px"><div class="face">${DISC}</div></div>`;
}

/** Small fanned card backs: how many cards someone holds, drawn rather than counted. */
export function fanOfBacks(count: number, width: number): string {
  const n = Math.min(count, 20);
  const spread = Math.min(6, 60 / Math.max(n, 1));
  let html = '';
  for (let i = 0; i < n; i++) {
    const rot = (i - (n - 1) / 2) * spread;
    html += `<span class="mini" style="--w:${width}px;transform:rotate(${rot.toFixed(1)}deg)"></span>`;
  }
  return `<span class="minis" aria-label="${count} cards">${html}</span>`;
}

const ORDER: Record<string, number> = { red: 0, yellow: 1, green: 2, blue: 3 };
const VALUE_ORDER = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', 'draw2', 'wild', 'wild4'];

/** Grouped by colour (red, yellow, green, blue, then wilds), each group sorted by value. */
export function sortHand(hand: CardView[]): CardView[] {
  return [...hand].sort((a, b) => {
    const ca = a.color && a.value !== 'wild' && a.value !== 'wild4' ? ORDER[a.color] : 4;
    const cb = b.color && b.value !== 'wild' && b.value !== 'wild4' ? ORDER[b.color] : 4;
    return ca - cb || VALUE_ORDER.indexOf(a.value) - VALUE_ORDER.indexOf(b.value);
  });
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export const DIRECTION_ICON = {
  clockwise: `<svg class="dir" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4.5h-4.5"/></svg>`,
  counterclockwise: `<svg class="dir" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.6"/><path d="M4 4v4.5h4.5"/></svg>`,
};
