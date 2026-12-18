import { reached } from './track';

/** For the ways to reach Alex (Ways.tsx), on every page: copies the number or the address, and helps browsers whose popover is older or missing. Without React, because the reading pages have none. */
export function reach() {
  const card = () => document.getElementById('reach-card') as (HTMLElement & { hidePopover?: () => void }) | null, shown = () => { try { return !!card()?.matches(':popover-open'); } catch { return false; } };
  if (navigator.clipboard) document.documentElement.classList.add('can-copy');
  const said = document.createElement('p'); said.className = 'sr'; said.setAttribute('role', 'status'); document.body.append(said);
  let back = 0;
  addEventListener('click', (e) => {
    const t = e.target as Element | null, copy = t?.closest?.<HTMLElement>('.copy');
    if (copy) return void navigator.clipboard.writeText(copy.dataset.text!).then(() => {
      document.querySelectorAll('.copy[data-done]').forEach((c) => c.removeAttribute('data-done'));
      copy.dataset.done = ''; said.textContent = 'Copied'; reached(`copy:${copy.dataset.copy}`);
      clearTimeout(back); back = window.setTimeout(() => { copy.removeAttribute('data-done'); said.textContent = ''; }, 2500);
    }, () => {});
    // A computer opens WhatsApp Web right away, without the page in between that asks how.
    const wa = t?.closest?.<HTMLAnchorElement>('a[href^="https://wa.me/"]'); if (wa && matchMedia('(hover:hover) and (pointer:fine)').matches) wa.href = wa.href.replace(/^https:\/\/wa\.me\/(\d+)\?/, 'https://web.whatsapp.com/send?phone=$1&');
    // Older browsers have no popover: there the button leads to the ways beside the form.
    if (t?.closest?.('.quickly') && !card()?.hidePopover) return document.querySelector('.reach')?.scrollIntoView({ block: 'center' });
    if (shown() && t?.closest?.('a[href*="#start"]')) card()!.hidePopover!();
    // The browsers inside Instagram and Facebook have no tabs, and a link that asks for a new one may do nothing there. So it opens in place, and Back leads here again.
    if (/Instagram|FBA[NV]/.test(navigator.userAgent)) t?.closest?.('a[target=_blank]')?.removeAttribute('target');
  }, true);
  // Safari before 18.3 leaves the card open when a finger taps beside it.
  addEventListener('pointerdown', (e) => { const t = e.target as Element | null; if (shown() && !t?.closest?.('#reach-card,.quickly')) card()!.hidePopover!(); }, true);
}
