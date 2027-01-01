/* Pequeñas utilidades de UI: elementos, hojas modales, toasts y dados. */
import { icon } from './icons.js';

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.setAttribute('style', v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const ico = (name, cls = '') => icon(name, cls);

export function toast(text, kind = '', ms = 2600) {
  let host = document.querySelector('.toast-host');
  if (!host) {
    host = h('div', { class: 'toast-host' });
    document.getElementById('app').appendChild(host);
  }
  const t = h('div', { class: `toast ${kind}` }, text);
  host.appendChild(t);
  setTimeout(() => {
    t.style.transition = 'opacity .25s, transform .25s';
    t.style.opacity = '0';
    t.style.transform = 'translateY(-8px)';
    setTimeout(() => t.remove(), 260);
  }, ms);
}

/** Cierra la hoja/modal de arriba (si la hay). */
export function closeTop() {
  const all = [...document.querySelectorAll('#scene-root > .sheet-scrim, #scene-root > .scene')];
  const top = all[all.length - 1];
  if (top) top.remove();
  return !!top;
}

export const hasOverlay = () => !!document.querySelector('#scene-root > .sheet-scrim, #scene-root > .scene');

/** Hoja inferior modal. Devuelve { el, close }. */
export function sheet(title, body, { onClose } = {}) {
  const close = () => {
    host.remove();
    onClose?.();
  };
  const content = h('div', { class: 'sheet' });
  if (title) {
    const closeBtn = h('button', { class: 'btn icon', 'aria-label': 'Cerrar', style: 'margin-left:auto;flex:none;background:#edf2f7;font-size:18px;line-height:1' }, '×');
    closeBtn.onclick = close;
    content.append(h('div', { class: 'dlg-head' }, h('div', { class: 'dlg-title' }, title), closeBtn));
  }
  for (const c of [].concat(body)) if (c) content.append(c);
  const host = h('div', { class: 'sheet-scrim', onclick: (e) => e.target === host && close() }, content);
  (document.getElementById('scene-root') ?? document.getElementById('app')).appendChild(host);
  return { el: content, close };
}

/** Diálogo centrado con tarjeta. */
export function dialog(body, { onClose } = {}) {
  const close = () => {
    host.remove();
    onClose?.();
  };
  const card = h('div', { class: 'card' });
  for (const c of [].concat(body)) if (c) card.append(c);
  const host = h('div', { class: 'scene', onclick: (e) => e.target === host && close() }, card);
  document.getElementById('scene-root').appendChild(host);
  return { el: card, close };
}

export function dieFace(v) {
  const dots = {
    1: [[32, 32]],
    2: [[20, 20], [44, 44]],
    3: [[20, 20], [32, 32], [44, 44]],
    4: [[20, 20], [44, 20], [20, 44], [44, 44]],
    5: [[20, 20], [44, 20], [32, 32], [20, 44], [44, 44]],
    6: [[20, 18], [44, 18], [20, 32], [44, 32], [20, 46], [44, 46]],
  };
  const pts = (dots[v] || dots[1]).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#fff"/>`).join('');
  return `<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">${pts}</svg>`;
}

export function colorOf(colors, id) {
  return colors.find((c) => c.id === id) ?? colors[0];
}
