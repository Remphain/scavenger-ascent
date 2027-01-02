/**
 * evo-fold: tap-to-open collapsible sections + auto-wrapping phone-fit layout.
 * Ported directly from HTML 27 (index__27__2005075d.html).
 *
 * Behaviour:
 * - Tall cards inside <main> fold closed by default so every tab stays calm and scannable.
 * - Remembers each card's open/closed state per tab + title in localStorage (`evo_fold_state`).
 * - Short nested cards inside an already-open card stay open (`nested && h < 220`).
 * - Auto-wraps overflowing horizontal flex rows (`data-evo-wrap="1"`) on narrow screens.
 * - Adds floating `#evo-bar` (`⇕`) button at bottom-right to open or close all sections at once.
 * - Add `data-evo-skip` on any element that must stay permanently open.
 */

const FOLD_STATE_KEY = 'evo_fold_state';
const CARD_SELECTOR = 'section,div[class*="rounded"],div[class*="border"][class*="bg-"]';

type FoldStateMap = Record<string, 0 | 1>;

interface EvoCardElement extends HTMLElement {
  __evo?: 1;
  __key?: string;
  __title?: HTMLElement;
}

function readState(): FoldStateMap {
  try {
    const raw = localStorage.getItem(FOLD_STATE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as FoldStateMap) : {};
  } catch {
    return {};
  }
}

function saveState(state: FoldStateMap): void {
  try {
    localStorage.setItem(FOLD_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

function cleanText(el: Element | null): string {
  return (el?.textContent || '').replace(/\s+/g, ' ').trim();
}

function findTitle(card: HTMLElement): HTMLElement | null {
  const heading = card.querySelector<HTMLElement>('h1,h2,h3,h4');
  if (heading && cleanText(heading).length > 0 && cleanText(heading).length < 90) {
    return heading;
  }
  const candidates = card.querySelectorAll<HTMLElement>(
    '[class*="font-bold"],[class*="font-semibold"],[class*="font-serif"]'
  );
  const limit = Math.min(candidates.length, 6);
  for (let i = 0; i < limit; i++) {
    const el = candidates[i];
    const t = cleanText(el);
    if (t.length > 2 && t.length < 70 && !el.closest('button')) {
      return el;
    }
  }
  return null;
}

function activeTabKey(): string {
  const active = document.querySelector('[aria-current="page"],[aria-selected="true"]');
  return active ? cleanText(active).slice(0, 24) : '';
}

function isFlexRow(el: HTMLElement): boolean {
  const cs = getComputedStyle(el);
  return cs.display.includes('flex') && cs.flexDirection.startsWith('row') && el.children.length > 1;
}

function markSiblings(card: HTMLElement, title: HTMLElement): number {
  let host: HTMLElement = card;
  let guard = 0;
  while (
    host.children.length === 1 &&
    guard++ < 4 &&
    host.firstElementChild instanceof HTMLElement &&
    host.firstElementChild.tagName !== 'BUTTON'
  ) {
    host = host.firstElementChild;
  }

  let node: HTMLElement | null = title;
  let count = 0;
  while (node && node !== host && node.parentElement) {
    const parent: HTMLElement = node.parentElement;
    if (!isFlexRow(parent)) {
      let sibling = node.nextElementSibling;
      while (sibling) {
        if (!sibling.hasAttribute('data-evo-x')) {
          sibling.setAttribute('data-evo-x', '1');
        }
        count += 1;
        sibling = sibling.nextElementSibling;
      }
    }
    if (parent === host) break;
    node = parent;
  }
  return count;
}

function fitFlexRows(main: HTMLElement): void {
  const rows = main.querySelectorAll<HTMLElement>('.flex');
  const limit = Math.min(rows.length, 900);
  for (let i = 0; i < limit; i++) {
    const el = rows[i];
    if (el.hasAttribute('data-evo-wrap')) continue;
    if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 3) {
      const cs = getComputedStyle(el);
      if (
        cs.flexDirection === 'row' &&
        cs.overflowX === 'visible' &&
        !el.closest('.overflow-x-auto,.overflow-x-scroll,[data-evo-scroll]')
      ) {
        el.setAttribute('data-evo-wrap', '1');
      }
    }
  }
}

function updateToggleBarVisibility(): void {
  const bar = document.getElementById('evo-bar');
  if (!bar) return;
  const count = document.querySelectorAll('[data-evo-card]').length;
  bar.style.display = count > 2 ? 'block' : 'none';
}

export function installEvoFold(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }
  const win = window as Window & { __evoFold?: number };
  if (win.__evoFold) {
    return () => {};
  }
  win.__evoFold = 1;

  const state: FoldStateMap = readState();
  let busy = false;
  let scrollTimer: number | undefined;
  let rescanTimer: number | undefined;

  const setupCard = (card: EvoCardElement) => {
    if (card.__evo) return;
    if (card.closest('[role="dialog"],header,nav,[data-evo-skip]')) return;
    const cs = getComputedStyle(card);
    if (cs.position === 'fixed' || cs.display === 'none') return;
    const h = card.offsetHeight;
    if (h < 130) return;

    const title = findTitle(card);
    if (!title || title.closest('[data-evo-x]')) return;

    const cnt = markSiblings(card, title);
    if (cnt < 1) return;

    // Ensure hidden content is substantial enough to be worth folding
    const owned: HTMLElement[] = [];
    card.querySelectorAll<HTMLElement>('[data-evo-x]').forEach((el) => {
      const nearestCard = el.parentElement?.closest('[data-evo-card]');
      if (!nearestCard || !card.contains(nearestCard)) {
        owned.push(el);
      }
    });
    const hiddenHeight = owned.reduce((sum, el) => sum + el.offsetHeight, 0);
    if (hiddenHeight < 70) {
      owned.forEach((el) => el.removeAttribute('data-evo-x'));
      return;
    }

    card.__evo = 1;
    card.__key = `${card.closest('main') ? activeTabKey() : ''}|${cleanText(title).slice(0, 50)}`;
    card.__title = title;

    title.setAttribute('data-evo-h', '1');
    if (getComputedStyle(title).display === 'inline') {
      title.style.display = 'block';
    }
    card.setAttribute('data-evo-card', '1');

    const nested = Boolean(card.parentElement?.closest('[data-evo-card]'));
    const closed: 0 | 1 =
      card.__key in state ? state[card.__key] : nested && h < 220 ? 0 : 1;
    card.setAttribute('data-evo-c', closed ? '1' : '0');
  };

  const scan = () => {
    busy = false;
    const main = document.querySelector<HTMLElement>('main');
    if (!main) {
      updateToggleBarVisibility();
      return;
    }
    const list = main.querySelectorAll<EvoCardElement>(CARD_SELECTOR);
    let processed = 0;
    for (let i = 0; i < list.length && processed < 600; i++) {
      const card = list[i];
      if (!card.__evo) {
        try {
          setupCard(card);
        } catch {
          // Ignore unexpected DOM errors during scan
        }
        processed += 1;
      } else if (
        card.getAttribute('data-evo-c') === '1' &&
        card.__title &&
        card.contains(card.__title)
      ) {
        markSiblings(card, card.__title);
      }
    }
    fitFlexRows(main);
    updateToggleBarVisibility();
  };

  const schedule = () => {
    if (busy) return;
    busy = true;
    const ric = (window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    }).requestIdleCallback;
    if (typeof ric === 'function') {
      ric(scan, { timeout: 400 });
    } else {
      window.setTimeout(scan, 120);
    }
  };

  const setAll = (closed: boolean) => {
    const cards = document.querySelectorAll<EvoCardElement>('[data-evo-card]');
    cards.forEach((card) => {
      card.setAttribute('data-evo-c', closed ? '1' : '0');
      if (card.__key) {
        state[card.__key] = closed ? 1 : 0;
      }
    });
    saveState(state);
    window.clearTimeout(rescanTimer);
    rescanTimer = window.setTimeout(scan, 60);
  };

  const onClick = (ev: MouseEvent) => {
    const target = ev.target instanceof Element ? ev.target : null;
    if (!target) return;
    const head = target.closest<HTMLElement>('[data-evo-h]');
    if (!head) return;
    const interactive = target.closest(
      'button,a,input,select,textarea,label,[role="button"],[role="tab"]'
    );
    if (interactive && head.contains(interactive)) return;
    const card = head.closest<EvoCardElement>('[data-evo-card]');
    if (!card || card.__title !== head) return;

    const currentlyClosed = card.getAttribute('data-evo-c') === '1';
    const nextClosed: 0 | 1 = currentlyClosed ? 0 : 1;
    card.setAttribute('data-evo-c', nextClosed ? '1' : '0');
    if (card.__key) {
      state[card.__key] = nextClosed;
      saveState(state);
    }
    window.clearTimeout(rescanTimer);
    rescanTimer = window.setTimeout(scan, 60);
  };

  const ensureToggleBar = () => {
    if (document.getElementById('evo-bar') || !document.body) return;
    const btn = document.createElement('button');
    btn.id = 'evo-bar';
    btn.type = 'button';
    btn.setAttribute('data-evo-nowrap', '1');
    btn.setAttribute('aria-label', 'Open or close all sections');
    btn.title = 'Open or close all sections';
    btn.textContent = '\u21D5';
    btn.addEventListener('click', () => {
      const cards = document.querySelectorAll<EvoCardElement>('[data-evo-card]');
      if (!cards.length) return;
      let anyOpen = false;
      cards.forEach((c) => {
        if (c.getAttribute('data-evo-c') === '0') anyOpen = true;
      });
      setAll(anyOpen);
    });
    document.body.appendChild(btn);
  };

  const onScroll = () => {
    const bar = document.getElementById('evo-bar');
    if (!bar) return;
    bar.style.opacity = '0';
    window.clearTimeout(scrollTimer);
    scrollTimer = window.setTimeout(() => {
      bar.style.opacity = '';
    }, 700);
  };

  const observer = new MutationObserver(schedule);
  observer.observe(document.documentElement, { childList: true, subtree: true });

  document.addEventListener('click', onClick, true);
  window.addEventListener('scroll', onScroll, true);
  window.addEventListener('resize', schedule);

  ensureToggleBar();
  const intervalId = window.setInterval(() => {
    ensureToggleBar();
    updateToggleBarVisibility();
  }, 2500);
  schedule();

  return () => {
    observer.disconnect();
    document.removeEventListener('click', onClick, true);
    window.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('resize', schedule);
    window.clearInterval(intervalId);
    window.clearTimeout(scrollTimer);
    window.clearTimeout(rescanTimer);
    const bar = document.getElementById('evo-bar');
    if (bar) bar.remove();
    delete win.__evoFold;
  };
}
