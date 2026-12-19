// Shared by the portfolio maker and the CV maker.
export const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
export const list = (text: string, by: RegExp) => text.split(by).map((s) => s.trim()).filter(Boolean);

export function add(parent: HTMLElement, tag: string, text = '', className = '') {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  parent.append(el);
  return el;
}

// Adds a link, or plain text if the address isn't a real one.
export function link(parent: HTMLElement, text: string, address: string) {
  const full = /^https?:\/\//i.test(address) ? address : `https://${address}`;
  if (!URL.canParse(full)) return void add(parent, 'span', text);
  const a = add(parent, 'a', text) as HTMLAnchorElement;
  a.href = full;
  a.target = '_blank';
  a.rel = 'noopener';
}

// Copies only the text we expect, so a damaged save can't break the page.
export function pick<T extends object>(base: T, from: any): T {
  const out: any = { ...base };
  for (const k of Object.keys(base)) if (typeof (base as any)[k] === 'string' && typeof from?.[k] === 'string') out[k] = from[k];
  return out;
}

export function read(key: string): any {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; }
}

// Everything people type stays in their own browser.
export function save(key: string, data: object) {
  const note = $('#save-note');
  try {
    localStorage.setItem(key, JSON.stringify(data));
    note.textContent = 'Saved on this device. We never see what you type.';
  } catch {
    note.textContent = 'This browser can’t save your work. Download your PDF before you close the page.';
  }
}

// Saves as PDF through the browser's own print window. The first press lists
// anything missing; a second press downloads it anyway.
export function setUpDownload(missing: () => string[], fileName: () => string) {
  const note = $('#download-note');
  let warned = false;
  $('#download').addEventListener('click', () => {
    const list = missing();
    if (/\[[^\]]+\]/.test($('#sheet').textContent ?? '')) list.push('replace the words in [brackets]');
    if (list.length && !warned) {
      warned = true;
      note.textContent = `Before you download: ${list.join(', ')}. To download it as it is, press the button again.`;
      note.hidden = false;
      return;
    }
    note.hidden = true;
    const title = document.title;
    document.title = fileName();
    window.addEventListener('afterprint', () => { document.title = title; }, { once: true });
    window.print();
  });
  return () => { warned = false; note.hidden = true; }; // call after every change
}
