// Small helpers that fetch your writing and connect pieces of it together.
import { getCollection, type CollectionEntry } from 'astro:content';

export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const key = (s: string) => s.toLowerCase().replace(/\s*\(.*?\)/g, '').trim();

export async function getWords() {
  const words = await getCollection('dictionary');
  return words.sort((a, b) => a.data.title.localeCompare(b.data.title, 'en', { sensitivity: 'base' }));
}

// Turns word names into links. A word with no page yet is shown without a link.
export async function linkWords(names: string[]) {
  const words = await getWords();
  return names.map((name) => {
    // "CAC" also finds "Customer acquisition cost (CAC)".
    const found = words.find((w) => key(w.data.title) === key(name) || w.data.title.endsWith(`(${name})`));
    return { name, url: found && `/dictionary/${found.id}` };
  });
}

export const roleId = (entry: { id: string }) => entry.id.split('/')[0];
export const lessonSlug = (entry: { id: string }) => entry.id.split('/')[1].replace(/^\d+-/, '');
export const lessonUrl = (entry: { id: string }) => `/roles/${roleId(entry)}/${lessonSlug(entry)}`;

export async function getRoles() {
  return (await getCollection('roles')).sort((a, b) => a.data.order - b.data.order);
}

export async function getLessons(role: string) {
  const lessons = await getCollection('lessons', (l) => roleId(l) === role);
  return lessons.sort((a, b) => a.data.lesson - b.data.lesson);
}

// Libraries work the same way as roles: a folder with a home page and numbered lessons.
export const libraryUrl = (id: string) => `/libraries/${id}/`;
export const libraryLessonUrl = (entry: { id: string }) => libraryUrl(roleId(entry)) + lessonSlug(entry);
export async function getLibraryLessons(library: string) {
  const lessons = await getCollection('libraryLessons', (l) => roleId(l) === library);
  return lessons.sort((a, b) => a.data.lesson - b.data.lesson);
}

export async function getGuides() {
  return (await getCollection('guides')).sort((a, b) => +b.data.date - +a.data.date || a.id.localeCompare(b.id));
}
export const guideUrl = (g: CollectionEntry<'guides'>) => g.data.link ?? `/guides/${g.id}`;

// "Step 1: Understand AI" becomes "step-1-understand-ai", so links can jump to it.
export const spotName = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Turns [name](address) into a link that opens in a new tab.
export const newTabLinks = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/\[([^\]]+)\]\((https:[^)"]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1<span class="hidden-label"> (opens in a new tab)</span></a>');

// Puts practice sections in a green box, lets wide tables scroll on phones, and
// keeps each line of a quoted example (lines that start with >) on its own line.
// With stack, each table cell remembers its column name so phones can show one card per row.
export function dressUp(html = '', stack = false) {
  if (stack) html = html.replace(/<table>([\s\S]*?)<\/table>/g, (t) => {
    const names = [...t.split('</thead>')[0].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').replace(/"/g, '&quot;'));
    return t.replace('<table>', '<table class="cards-on-phone">').replace(/<tr>([\s\S]*?)<\/tr>/g, (row) => { let i = 0; return row.replace(/<td([^>]*)>/g, (m, a) => `<td${a} data-label="${names[i++] ?? ''}">`); });
  });
  return html
    .replace(/<blockquote>[\s\S]*?<\/blockquote>/g, (quote) =>
      quote.replace(/<p>[\s\S]*?<\/p>/g, (p) => p.replace(/(?:<br\s*\/?>)?\n/g, '<br>\n')))
    .replace(/<input type="checkbox"[^>]*>/g, '<span aria-hidden="true">☐</span>')
    .replace(/<table( class="cards-on-phone")?>/g, (m) => '<div class="table-scroll' + (m.length > 7 ? ' stacked' : '') + '" tabindex="0" role="region" aria-label="Table">' + m)
    .replace(/<\/table>/g, '</table></div>')
    .split(/(?=<h2)/)
    .map((part) => (/^<h2[^>]*>(Practise for free|Practice task|Your task|Your first step|Try it now)<\/h2>/.test(part) ? `<section class="practice">${part}</section>` : part))
    .join('');
}
