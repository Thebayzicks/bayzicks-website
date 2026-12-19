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
    const found = words.find((w) => key(w.data.title) === key(name));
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

export async function getGuides() {
  return (await getCollection('guides')).sort((a, b) => +b.data.date - +a.data.date || a.id.localeCompare(b.id));
}
export const guideUrl = (g: CollectionEntry<'guides'>) => g.data.link ?? `/guides/${g.id}`;

// Puts practice sections in a green box, lets wide tables scroll on phones, and
// keeps each line of a quoted example (lines that start with >) on its own line.
export function dressUp(html = '') {
  return html
    .replace(/<blockquote>[\s\S]*?<\/blockquote>/g, (quote) =>
      quote.replace(/<p>[\s\S]*?<\/p>/g, (p) => p.replace(/(?:<br\s*\/?>)?\n/g, '<br>\n')))
    .replace(/<table>/g, '<div class="table-scroll" tabindex="0" role="region" aria-label="Table"><table>')
    .replace(/<\/table>/g, '</table></div>')
    .split(/(?=<h2)/)
    .map((part) => (/^<h2[^>]*>(Practise for free|Practice task|Your task)<\/h2>/.test(part) ? `<section class="practice">${part}</section>` : part))
    .join('');
}
