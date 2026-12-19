// Runs the CV maker. Everything people type stays in their own browser.
// The CV is plain on purpose (one column, normal headings, no photo, tables or
// icons), so the software companies use to read CVs can read it.
import { $, add, link, list, pick, read, save, setUpDownload } from './maker';

const KEY = 'bayzicks_cv_v1';
const MAIN = {
  name: '', location: '', phone: '', email: '', linkedin: '', portfolio: '',
  summary: '[Job title from the ad] who can help with [2 or 3 tasks from the ad]. I have [your experience, or the practice work you have done]. Looking for a remote [job title] role.',
  skills: '', tools: '', certs: '',
};
const JOB = { title: '', company: '', dates: '', did: '' };
const PROJECT = { title: '', desc: '', link: '' };
const SCHOOL = { title: '', school: '', year: '' };

const rows = <T extends object>(blank: T, from: any, count: number) => Array.from({ length: count }, (_, i) => pick(blank, from?.[i]));
const build = (from?: any) => ({
  main: pick(MAIN, from?.main),
  job: rows(JOB, from?.job, 4),
  project: rows(PROJECT, from?.project, 3),
  school: rows(SCHOOL, from?.school, 2),
});

const saved = read(KEY);
let data = build(saved);
// First visit: bring the name and contact details over from the portfolio maker.
if (!saved) {
  const { name, location, phone, email, linkedin } = data.main;
  Object.assign(data.main, pick({ name, location, phone, email, linkedin }, read('bayzicks_portfolio_v2')?.person));
}

const form = $<HTMLFormElement>('#maker');
const sheet = $('#sheet');
const has = (o: object) => Object.values(o).some((v) => v.trim());
const join = (parts: string[], by: string) => parts.map((s) => s.trim()).filter(Boolean).join(by);

function draw() {
  const m = data.main;
  sheet.replaceChildren();
  const section = (title: string) => { const s = add(sheet, 'section'); add(s, 'h3', title); return s; };

  add(sheet, 'p', m.name.trim() || 'Your name', 'cv-name');
  const contact = join([m.location, m.phone, m.email], ' | ');
  if (contact) add(sheet, 'p', contact);
  for (const [label, address] of [['LinkedIn', m.linkedin], ['Portfolio', m.portfolio]]) {
    if (address.trim()) link(add(sheet, 'p', `${label}: `), address.trim().replace(/^https?:\/\/(www\.)?/i, ''), address.trim());
  }

  if (m.summary.trim()) add(section('Summary'), 'p', m.summary.trim());
  if (m.skills.trim() || m.tools.trim()) {
    const s = section('Skills');
    if (m.skills.trim()) add(s, 'p', list(m.skills, /[,\n]/).join(', '));
    if (m.tools.trim()) add(s, 'p', `Tools: ${list(m.tools, /[,\n]/).join(', ')}`);
  }
  const jobs = data.job.filter(has);
  if (jobs.length) {
    const s = section('Experience');
    for (const j of jobs) {
      const box = add(s, 'div', '', 'cv-item');
      add(box, 'h4', join([j.title, j.company], ', '));
      if (j.dates.trim()) add(box, 'p', j.dates);
      const did = list(j.did, /\n/).map((t) => t.replace(/^[-•*]\s*/, ''));
      if (did.length) { const ul = add(box, 'ul'); did.forEach((t) => add(ul, 'li', t)); }
    }
  }
  const projects = data.project.filter(has);
  if (projects.length) {
    const s = section('Projects');
    for (const p of projects) {
      const box = add(s, 'div', '', 'cv-item');
      if (p.title.trim()) add(box, 'h4', p.title);
      if (p.desc.trim()) add(box, 'p', p.desc.trim());
      if (p.link.trim()) link(add(box, 'p'), p.link.trim().replace(/^https?:\/\/(www\.)?/i, ''), p.link.trim());
    }
  }
  const schools = data.school.filter(has);
  if (schools.length) {
    const s = section('Education');
    for (const e of schools) {
      const box = add(s, 'div', '', 'cv-item');
      add(box, 'h4', e.title.trim() || e.school);
      const rest = join([e.title.trim() ? e.school : '', e.year], ', ');
      if (rest) add(box, 'p', rest);
    }
  }
  if (m.certs.trim()) {
    const ul = add(section('Certifications'), 'ul');
    list(m.certs, /\n/).forEach((t) => add(ul, 'li', t));
  }
}

// Field names look like "main.name" or "job.0.title".
function place(name: string): [Record<string, string>, string] {
  const [group, a, b] = name.split('.');
  return b ? [(data as any)[group][Number(a)], b] : [(data as any)[group], a];
}
const inputs = form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[name]');
function fill() {
  for (const input of inputs) { const [where, field] = place(input.name); input.value = where[field]; }
  draw();
}
const clearWarning = setUpDownload(
  () => {
    const m = data.main;
    const missing: string[] = [];
    if (!m.name.trim()) missing.push('add your name');
    if (!m.email.trim()) missing.push('add your email');
    if (!m.skills.trim()) missing.push('add your skills');
    if (!data.job.some(has) && !data.project.some(has)) missing.push('add some experience or a project');
    return missing;
  },
  () => `${data.main.name.trim() || 'My'} - CV`,
);
function changed() { clearWarning(); draw(); save(KEY, data); }

form.addEventListener('submit', (e) => e.preventDefault());
form.addEventListener('input', (e) => {
  const input = e.target as HTMLInputElement;
  const [where, field] = place(input.name);
  where[field] = input.value;
  changed();
});
$('#reset').addEventListener('click', () => {
  if (!confirm('Clear your CV and start again? Your name and contact details will stay.')) return;
  const { name, location, phone, email, linkedin, portfolio } = data.main;
  data = build({ main: { name, location, phone, email, linkedin, portfolio } });
  fill();
  changed();
});

fill();
