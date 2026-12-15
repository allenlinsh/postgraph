import { element } from './element.js';
import { graphLabel } from './label.js';

export function previews(document, index, lookup, signal) {
  const card = element('div', 'pg-preview');
  card.id = 'postgraph-preview';
  card.setAttribute('role', 'tooltip');
  card.hidden = true;
  document.body.append(card);
  let active, closeTimer, openTimer, prior;
  function close() {
    clearTimeout(openTimer);
    clearTimeout(closeTimer);
    if (active) {
      if (prior == null) active.removeAttribute('aria-describedby');
      else active.setAttribute('aria-describedby', prior);
    }
    active = undefined;
    card.hidden = true;
    card.replaceChildren();
  }
  function position() {
    if (!active) return;
    const r = active.getBoundingClientRect(), margin = 8;
    card.style.left = Math.max(margin, Math.min(r.left, document.documentElement.clientWidth - card.offsetWidth - margin)) + 'px';
    const top = r.bottom + margin;
    card.style.top = Math.max(margin, top + card.offsetHeight <= innerHeight ? top : r.top - card.offsetHeight - margin) + 'px';
  }
  const sizeObserver = new ResizeObserver(position);
  sizeObserver.observe(card);
  function open(link) {
    close();
    if (!['http:', 'https:', 'mailto:', 'tel:'].includes(link.protocol)) return;
    const node = index.nodes[lookup(link.href)];
    const title = graphLabel(node ?? { url: link.href });
    const place = node?.page ? new URL(index.site).hostname : link.hostname || link.pathname;
    const { description, image = node?.image, video } = node?.preview ?? {};
    if (title.replace(/\/$/, '') !== place) card.append(element('small', '', place));
    card.append(element('strong', '', title));
    if (description) card.append(element('p', '', description));
    if (video && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const clip = element('video');
      clip.muted = clip.loop = clip.playsInline = clip.autoplay = true;
      if (image) clip.poster = image;
      clip.onerror = () => clip.remove();
      clip.src = video;
      card.append(clip);
    } else if (image) {
      const img = element('img');
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      img.onerror = () => img.remove();
      img.src = image;
      card.append(img);
    }
    active = link;
    prior = link.getAttribute('aria-describedby');
    link.setAttribute('aria-describedby', [prior, card.id].filter(Boolean).join(' '));
    card.hidden = false;
    position();
  }
  const anchor = target => target.closest?.('a[href]');
  document.addEventListener('pointerover', event => {
    if (event.pointerType === 'touch') return;
    if (card.contains(event.target)) { clearTimeout(closeTimer); return; }
    const link = anchor(event.target);
    if (!link || link.contains(event.relatedTarget)) return;
    clearTimeout(openTimer); clearTimeout(closeTimer);
    openTimer = setTimeout(() => open(link), 140);
  }, { signal });
  document.addEventListener('pointerout', event => {
    const from = anchor(event.target) || (card.contains(event.target) && card);
    if (!from || from.contains(event.relatedTarget) || card.contains(event.relatedTarget)) return;
    clearTimeout(openTimer);
    closeTimer = setTimeout(close, 100);
  }, { signal });
  document.addEventListener('focusin', event => {
    const link = anchor(event.target);
    if (link?.matches(':focus-visible')) open(link);
  }, { signal });
  document.addEventListener('focusout', close, { signal });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') close(); }, { signal });
  window.addEventListener('resize', close, { signal });
  document.addEventListener('scroll', event => { if (event.target !== card) close(); }, { capture: true, signal });
  // A press-and-hold previews a link on touch. An ordinary tap still navigates.
  let pressed, suppress, origin;
  document.addEventListener('pointerdown', event => {
    close(); pressed = undefined; suppress = undefined;
    if (event.pointerType !== 'touch') return;
    pressed = anchor(event.target);
    origin = [event.clientX, event.clientY];
    if (pressed) openTimer = setTimeout(() => { open(pressed); suppress = pressed; }, 450);
  }, { signal });
  document.addEventListener('pointermove', event => {
    if (pressed && Math.hypot(event.clientX - origin[0], event.clientY - origin[1]) > 8) {
      clearTimeout(openTimer); pressed = undefined;
    }
  }, { signal });
  for (const type of ['pointercancel', 'pointerup']) document.addEventListener(type, () => { clearTimeout(openTimer); pressed = undefined; }, { signal });
  document.addEventListener('contextmenu', event => { if (pressed && anchor(event.target) === pressed) event.preventDefault(); }, { signal });
  document.addEventListener('click', event => {
    if (suppress && anchor(event.target) === suppress) { event.preventDefault(); suppress = undefined; }
  }, { capture: true, signal });
  signal.addEventListener('abort', () => { sizeObserver.disconnect(); close(); card.remove(); }, { once: true });
}
