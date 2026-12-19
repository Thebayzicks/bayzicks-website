// Runs the portfolio maker. Everything people type stays in their own browser.
import roles from '../data/portfolio.json';
import { $, add, link, list, pick, read, save as saveTo, setUpDownload } from './maker';

type RoleId = keyof typeof roles;
type Sample = { title: string; desc: string; result: string; link: string };
type Person = Record<'name' | 'location' | 'email' | 'linkedin' | 'phone' | 'photo' | 'accent', string>;
type Work = Record<'headline' | 'about' | 'skills' | 'tools' | 'quote' | 'quoteBy' | 'certs', string> & { projects: Sample[] };
type Saved = { role: RoleId; person: Person; work: Partial<Record<RoleId, Work>> };

const KEY = 'bayzicks_portfolio_v2';
const OLD_KEY = 'bayzicks_portfolio_v1'; // the maker on the old site
const SLOTS = 5;
const PERSON: Person = { name: '', location: '', email: '', linkedin: '', phone: '', photo: '', accent: '#0b6b4f' };
const isRole = (v: unknown): v is RoleId => typeof v === 'string' && Object.hasOwn(roles, v);

function starter(role: RoleId): Work {
  const r = roles[role];
  return {
    headline: r.headline, about: r.about, skills: r.skills, tools: r.tools, quote: '', quoteBy: '', certs: '',
    projects: Array.from({ length: SLOTS }, (_, i) => ({ title: r.samples[i]?.[0] ?? '', desc: r.samples[i]?.[1] ?? '', result: '', link: '' })),
  };
}

function readWork(role: RoleId, from: any): Work {
  const base = starter(role);
  const blank = { title: '', desc: '', result: '', link: '' };
  const projects = Array.isArray(from?.projects) ? Array.from({ length: SLOTS }, (_, i) => pick(blank, from.projects[i])) : base.projects;
  return { ...pick(base, from), projects };
}
function readPerson(from: any): Person {
  const p = pick(PERSON, from);
  if (!p.photo.startsWith('data:image/')) p.photo = '';
  if (!/^#[0-9a-f]{6}$/i.test(p.accent)) p.accent = PERSON.accent;
  return p;
}
function load(): Saved | undefined {
  const saved = read(KEY);
  if (isRole(saved?.role)) {
    const work: Saved['work'] = {};
    for (const id of Object.keys(roles) as RoleId[]) if (saved.work?.[id]) work[id] = readWork(id, saved.work[id]);
    return { role: saved.role, person: readPerson(saved.person), work };
  }
  const old = read(OLD_KEY);
  if (isRole(old?.role)) return { role: old.role, person: readPerson(old), work: { [old.role]: readWork(old.role, old) } };
}

const data: Saved = load() ?? { role: 'va', person: { ...PERSON }, work: {} };
const asked = new URLSearchParams(location.search).get('role');
if (isRole(asked)) data.role = asked;
const work = () => (data.work[data.role] ??= starter(data.role));

const form = $<HTMLFormElement>('#maker');
const sheet = $('#sheet');

// ---- The portfolio itself ----
function draw() {
  const p = data.person;
  const w = work();
  sheet.replaceChildren();
  sheet.style.setProperty('--accent', p.accent);
  const section = (title: string) => { const s = add(sheet, 'section'); add(s, 'h3', title); return s; };
  const bullets = (title: string, items: string[]) => {
    if (!items.length) return;
    const ul = add(section(title), 'ul');
    items.forEach((i) => add(ul, 'li', i));
  };

  const head = add(sheet, 'header');
  if (p.photo) { const img = add(head, 'img') as HTMLImageElement; img.src = p.photo; img.alt = ''; }
  const intro = add(head, 'div');
  add(intro, 'p', p.name.trim() || 'Your name', 'sheet-name');
  if (w.headline.trim()) add(intro, 'p', w.headline, 'sheet-job');
  if (p.location.trim()) add(intro, 'p', p.location);

  if (w.about.trim()) add(section('About'), 'p', w.about.trim());
  const samples = w.projects.filter((s) => s.title.trim() || s.desc.trim());
  if (samples.length) {
    const s = section('Work samples');
    for (const item of samples) {
      const box = add(s, 'div', '', 'sheet-sample');
      if (item.title.trim()) add(box, 'h4', item.title);
      if (item.desc.trim()) add(box, 'p', item.desc);
      if (item.result.trim()) add(box, 'p', `Result: ${item.result.trim().replace(/^result:\s*/i, '')}`, 'sheet-result');
      if (item.link.trim()) link(box, 'See the work', item.link.trim());
    }
  }
  if (w.skills.trim()) add(section('Skills'), 'p', list(w.skills, /[,\n]/).join(' · '));
  if (w.tools.trim()) add(section('Tools'), 'p', list(w.tools, /[,\n]/).join(' · '));
  if (w.quote.trim()) {
    const s = section('What people say');
    add(s, 'blockquote', `“${w.quote.trim()}”`);
    if (w.quoteBy.trim()) add(s, 'p', w.quoteBy);
  }
  bullets('Certificates', list(w.certs, /\n/));
  if (p.email.trim() || p.linkedin.trim() || p.phone.trim()) {
    const s = section('Contact');
    if (p.email.trim()) { const a = add(add(s, 'p', 'Email: '), 'a', p.email.trim()) as HTMLAnchorElement; a.href = `mailto:${p.email.trim()}`; }
    if (p.linkedin.trim()) link(add(s, 'p', 'LinkedIn: '), p.linkedin.trim().replace(/^https?:\/\/(www\.)?/i, ''), p.linkedin.trim());
    if (p.phone.trim()) add(s, 'p', `WhatsApp: ${p.phone}`);
  }
}

// ---- The form ----
function place(input: HTMLInputElement | HTMLTextAreaElement): [Record<string, any>, string] {
  const [group, a, b] = input.name.split('.');
  if (group === 'person') return [data.person, a];
  return b ? [work().projects[Number(a)], b] : [work(), a];
}
const inputs = () => form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[name^="person."], [name^="work."]');
function fill() {
  for (const input of inputs()) {
    const [where, field] = place(input);
    if (input.type === 'radio') (input as HTMLInputElement).checked = input.value === where[field];
    else input.value = where[field];
  }
  for (const r of form.querySelectorAll<HTMLInputElement>('[name=role]')) r.checked = r.value === data.role;
  const lessons = (roles[data.role] as { lessons?: string }).lessons;
  $('#lessons-hint').hidden = !lessons;
  if (lessons) $<HTMLAnchorElement>('#lessons-hint a').href = lessons;
  $('#remove-photo').hidden = !data.person.photo;
  draw();
}
const clearWarning = setUpDownload(
  () => [!data.person.name.trim() && 'add your name', !data.person.email.trim() && 'add your email'].filter((m) => m !== false),
  () => `${data.person.name.trim() || 'My'} - Portfolio`,
);
function changed() { clearWarning(); draw(); saveTo(KEY, data); }

form.addEventListener('submit', (e) => e.preventDefault());
form.addEventListener('input', (e) => {
  const input = e.target as HTMLInputElement;
  if (input.name === 'role') { data.role = input.value as RoleId; fill(); return changed(); }
  if (!/^(person|work)\./.test(input.name)) return;
  const [where, field] = place(input);
  where[field] = input.value;
  changed();
});

$<HTMLInputElement>('#photo').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  const photoNote = $('#photo-note');
  photoNote.hidden = true;
  if (!file) return;
  try {
    const image = await createImageBitmap(file);
    const side = Math.min(image.width, image.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 320;
    canvas.getContext('2d')!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 320, 320);
    data.person.photo = canvas.toDataURL('image/jpeg', 0.85);
    $('#remove-photo').hidden = false;
    changed();
  } catch { photoNote.hidden = false; }
  input.value = '';
});
$('#remove-photo').addEventListener('click', () => { data.person.photo = ''; $('#remove-photo').hidden = true; changed(); });

$('#reset').addEventListener('click', () => {
  if (!confirm(`Clear your ${roles[data.role].name} portfolio and start it again? Your name and contact details will stay.`)) return;
  data.work[data.role] = starter(data.role);
  fill();
  changed();
});

fill();
