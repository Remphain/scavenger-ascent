// Lightbox — one overlay, every image source.
// Usage: add class="zoomable" to any <img>.
// Optional: data-full="URL" for a larger version than the thumbnail.
// Optional: wrap several imgs in <div data-gallery> for prev/next.

/* Base64 or data URL -> blob URL. Call ONCE, use the returned URL everywhere. */
export function base64ToBlobUrl(b64: string, mime = 'image/png'): string {
  const raw = b64.startsWith('data:') ? b64.split(',')[1] : b64;
  const bin = atob(raw);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: mime }));
}

/* Blob -> blob URL. */
export function blobToUrl(blob: Blob): string {
  return URL.createObjectURL(blob);
}

/* Track blob URLs so you revoke them when the image leaves the page. */
const blobUrls = new Set<string>();

export function makeBlobUrl(blobOrB64: Blob | string, mime?: string): string {
  const url =
    typeof blobOrB64 === 'string'
      ? base64ToBlobUrl(blobOrB64, mime || 'image/png')
      : URL.createObjectURL(blobOrB64);
  blobUrls.add(url);
  return url;
}

export function revokeBlobUrl(url: string): void {
  if (blobUrls.delete(url)) {
    URL.revokeObjectURL(url);
  }
}

export function initLightbox(): () => void {
  if (typeof document === 'undefined') return () => {};

  const existing = document.getElementById('lightbox');
  if (existing) {
    existing.remove();
  }

  const box = document.createElement('div');
  box.id = 'lightbox';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Image viewer');
  box.innerHTML = `
    <button class="lb-close" aria-label="Close">\u00d7</button>
    <button class="lb-prev" aria-label="Previous">\u2039</button>
    <img class="lb-img" alt="">
    <button class="lb-next" aria-label="Next">\u203a</button>
    <div class="lb-count"></div>
  `;
  document.body.appendChild(box);

  const imgEl   = box.querySelector('.lb-img') as HTMLImageElement | null;
  const closeEl = box.querySelector('.lb-close') as HTMLButtonElement | null;
  const prevEl  = box.querySelector('.lb-prev') as HTMLButtonElement | null;
  const nextEl  = box.querySelector('.lb-next') as HTMLButtonElement | null;
  const countEl = box.querySelector('.lb-count') as HTMLDivElement | null;

  if (!imgEl || !closeEl || !prevEl || !nextEl || !countEl) return () => {};

  let group: Array<{ src: string; full: string | null; alt: string }> = [];
  let index = 0;
  let lastFocus: HTMLElement | null = null;

  function show(list: Array<{ src: string; full: string | null; alt: string }>, start = 0) {
    group = list;
    index = start;
    lastFocus = document.activeElement as HTMLElement | null;
    render();
    box.hidden = false;
    closeEl?.focus();
  }

  function render() {
    const item = group[index];
    if (!item) return hide();
    imgEl!.src = item.full || item.src;
    imgEl!.alt = item.alt || '';
    const multi = group.length > 1;
    prevEl!.hidden = nextEl!.hidden = countEl!.hidden = !multi;
    if (multi) countEl!.textContent = `${index + 1} / ${group.length}`;
  }

  function next() { if (group.length > 1) { index = (index + 1) % group.length; render(); } }
  function prev() { if (group.length > 1) { index = (index - 1 + group.length) % group.length; render(); } }
  function hide() {
    box.hidden = true;
    imgEl?.removeAttribute('src');
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }

  const onCloseClick = () => hide();
  const onPrevClick = () => prev();
  const onNextClick = () => next();
  const onBoxClick = (e: MouseEvent) => { if (e.target === box || e.target === imgEl) hide(); };
  const onKeydown = (e: KeyboardEvent) => {
    if (box.hidden) return;
    if (e.key === 'Escape') hide();
    else if (e.key === 'ArrowRight') next();
    else if (e.key === 'ArrowLeft') prev();
  };

  const onDocClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    const t = target?.closest('img.zoomable');
    if (!t) return;
    const scope = t.closest('[data-gallery]');
    const imgs = scope ? Array.from(scope.querySelectorAll('img.zoomable')) : [t];
    const list = imgs.map((im) => {
      const img = im as HTMLImageElement;
      return {
        src: img.currentSrc || img.src,
        full: img.dataset.full || null,
        alt: img.alt,
      };
    });
    show(list, imgs.indexOf(t));
  };

  closeEl.addEventListener('click', onCloseClick);
  prevEl.addEventListener('click', onPrevClick);
  nextEl.addEventListener('click', onNextClick);
  box.addEventListener('click', onBoxClick);
  document.addEventListener('keydown', onKeydown);
  document.addEventListener('click', onDocClick);

  return () => {
    closeEl.removeEventListener('click', onCloseClick);
    prevEl.removeEventListener('click', onPrevClick);
    nextEl.removeEventListener('click', onNextClick);
    box.removeEventListener('click', onBoxClick);
    document.removeEventListener('keydown', onKeydown);
    document.removeEventListener('click', onDocClick);
    box.remove();
  };
}
