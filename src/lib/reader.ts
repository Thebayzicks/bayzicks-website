// Shows a PDF on the page, so people can read it without downloading anything.
// It uses PDF.js, the same free reader that Firefox uses.
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.min.mjs';
import type { PDFPageProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = workerUrl;

export async function showPdf(file: Blob, holder: HTMLElement) {
  const pdf = await getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = await Promise.all(Array.from({ length: pdf.numPages }, (_, i) => pdf.getPage(i + 1)));
  const drawn = new Map<Element, PDFPageProxy>();

  const boxes = pages.map((page, i) => {
    const size = page.getViewport({ scale: 1 });
    const box = document.createElement('div');
    box.className = 'pdf-page';
    box.style.aspectRatio = `${size.width} / ${size.height}`;
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', `Page ${i + 1} of ${pages.length}`);
    drawn.set(box, page);
    return box;
  });
  holder.replaceChildren(...boxes);

  // Draws a page when it is near the screen and clears it when it is far away,
  // so a small phone never holds all the pages in memory.
  const watcher = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting }) => {
    if (isIntersecting) draw(target as HTMLElement, drawn.get(target)!).catch(console.error);
    else target.querySelector('canvas')?.remove();
  }), { rootMargin: '1200px 0px' });

  async function draw(box: HTMLElement, page: PDFPageProxy) {
    if (box.querySelector('canvas')) return;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    box.prepend(canvas);
    const sharpness = Math.min(1600, Math.max(1200, box.clientWidth * devicePixelRatio));
    const viewport = page.getViewport({ scale: sharpness / page.getViewport({ scale: 1 }).width });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvas, viewport }).promise;
  }

  // Draw page 1 before saying the kit is ready. The rest follow as people scroll.
  await draw(boxes[0], pages[0]);
  boxes.forEach((box) => watcher.observe(box));
  await Promise.all(pages.map((page, i) => addTextAndLinks(page, boxes[i])));

  async function addTextAndLinks(page: PDFPageProxy, box: HTMLElement) {
    // The words, for people who use a screen reader.
    const text = document.createElement('p');
    text.className = 'hidden-label';
    text.textContent = (await page.getTextContent()).items.map((item) => ('str' in item ? item.str : '')).join(' ');
    box.append(text);
    const { width, height } = page.getViewport({ scale: 1 });
    for (const note of await page.getAnnotations()) {
      if (note.subtype !== 'Link' || !(note.url || note.dest)) continue;
      const link = document.createElement('a');
      const [left, bottom, right, top] = note.rect;
      link.style.cssText = `left:${(left / width) * 100}%;top:${(1 - top / height) * 100}%;width:${((right - left) / width) * 100}%;height:${((top - bottom) / height) * 100}%`;
      if (note.url) {
        link.href = note.url;
        link.target = '_blank';
        link.rel = 'noopener';
        link.setAttribute('aria-label', note.url);
      } else {
        const dest = typeof note.dest === 'string' ? await pdf.getDestination(note.dest) : note.dest;
        if (!dest) continue;
        const number = typeof dest[0] === 'number' ? dest[0] : await pdf.getPageIndex(dest[0]);
        link.href = '#';
        link.setAttribute('aria-label', `Go to page ${number + 1}`);
        link.addEventListener('click', (e) => { e.preventDefault(); boxes[number].scrollIntoView({ behavior: 'smooth' }); });
      }
      box.append(link);
    }
  }
}
