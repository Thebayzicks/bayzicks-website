// The list the search page looks through. Built from your writing.
import { getCollection } from 'astro:content';
import { getGuides, getRoles, getWords, guideUrl, lessonUrl, libraryLessonUrl, libraryUrl, roleId } from '../lib/content';
export async function GET() {
  const roles = await getRoles();
  const libraries = await getCollection('libraries');
  const items = [
    ...(await getWords()).map((w) => ({ kind: 'Dictionary', title: w.data.title, text: w.data.oneLine, more: `${w.data.note ?? ''} ${w.data.tags.join(' ')}`, url: `/dictionary/${w.id}` })),
    ...roles.map((r) => ({ kind: 'Role', title: r.data.title, text: r.data.summary, more: r.data.group, url: `/roles/${roleId(r)}/` })),
    ...(await getCollection('lessons')).map((l) => {
      const role = roles.find((r) => roleId(r) === roleId(l))!.data.title;
      return { kind: `${role} lesson`, title: l.data.title, text: `Lesson ${l.data.lesson} in the ${role} path.`, more: l.data.words.join(' '), url: lessonUrl(l) };
    }),
    ...libraries.map((l) => ({ kind: 'Library', title: l.data.title, text: l.data.summary, more: '', url: libraryUrl(roleId(l)) })),
    ...(await getCollection('libraryLessons')).map((l) => {
      const library = libraries.find((x) => roleId(x) === roleId(l))!.data.title;
      return { kind: `${library} lesson`, title: l.data.title, text: `Lesson ${l.data.lesson} in ${library} library.`, more: l.data.words.join(' '), url: libraryLessonUrl(l) };
    }),
    ...(await getGuides()).map((g) => ({ kind: 'Guide', title: g.data.title, text: g.data.summary, more: g.data.category, url: guideUrl(g) })),
  ];
  return new Response(JSON.stringify(items), { headers: { 'Content-Type': 'application/json' } });
}
