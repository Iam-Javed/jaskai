// The side menu. On phones it slides over the page and follows the finger; on wide screens it is always there.
import { $, opt, save, fit } from './app.js';
const side = $('side'), scrim = $('scrim'), wide = matchMedia('(min-width:701px) and (min-height:481px)'), W = () => side.offsetWidth; let open = false, watch = null;
const set = v => {
  open = v; document.body.dataset.side = v ? 'open' : ''; $('menu').setAttribute('aria-expanded', v); side.inert = !wide.matches && !v; side.style.transform = scrim.style.opacity = ''; side.classList.remove('drag'); scrim.classList.remove('drag');
  if (v && !wide.matches && window.CloseWatcher) { watch?.destroy(); try { watch = new CloseWatcher(); watch.onclose = () => { watch = null; if (open) set(false); }; } catch { watch = null; } } else if (!v) { watch?.destroy(); watch = null; } // the phone's back button closes it
};
export const openMenu = () => { document.activeElement?.blur?.(); set(true); }, closeMenu = () => { if (open) { set(false); if (side.contains(document.activeElement)) $('menu').focus(); } };
// On a wide screen the menu folds away, and stays that way until it is opened again.
const fold = v => { opt.fold = v; document.body.toggleAttribute('data-fold', v); save(); fit(); setTimeout(() => dispatchEvent(new Event('resize')), 450); }; $('fold').onclick = () => { if (!wide.matches) return closeMenu(); fold(true); $('menu').focus({ preventScroll: true }); }; document.body.toggleAttribute('data-fold', !!opt.fold);
fit(); $('menu').onclick = () => wide.matches ? fold(false) : openMenu(); scrim.onclick = closeMenu; $('openSet').addEventListener('click', closeMenu); wide.addEventListener('change', () => set(false)); set(false);
addEventListener('keydown', e => { if (e.key === 'Escape' && open && !document.querySelector('dialog[open]')) closeMenu(); });
// Swipe right on the page to open, left to close.
let x0 = null, y0 = 0, t0 = 0, at = 0, going = false;
addEventListener('touchstart', e => {
  x0 = null; if (wide.matches || e.touches.length > 1 || document.querySelector('dialog[open]') || (!open && e.target.closest('textarea,input,select,pre,.comp'))) return;
  x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = e.timeStamp; going = false;
}, { passive: true });
addEventListener('touchmove', e => {
  if (x0 == null) return; const dx = e.touches[0].clientX - x0, dy = Math.abs(e.touches[0].clientY - y0);
  if (!going) { if (dy > 10 && dy > Math.abs(dx)) { x0 = null; return; } if ((open ? -dx : dx) < 12) return; going = true; side.classList.add('drag'); scrim.classList.add('drag'); }
  if (e.cancelable) e.preventDefault(); at = Math.min(0, Math.max(-W(), (open ? 0 : -W()) + dx)); side.style.transform = `translate3d(${at}px,0,0)`; scrim.style.opacity = 1 + at / W();
}, { passive: false });
const end = e => { if (x0 == null) return; const dx = (e.changedTouches[0]?.clientX ?? x0) - x0, fast = Math.abs(dx) / Math.max(1, e.timeStamp - t0) > .4; x0 = null; if (!going) return; going = false; side.classList.remove('drag'); scrim.classList.remove('drag'); void side.offsetWidth; const v = fast ? dx > 0 : at > -W() / 2; set(v); };
addEventListener('touchend', end); addEventListener('touchcancel', end);
