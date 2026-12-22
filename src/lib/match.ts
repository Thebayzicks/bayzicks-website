// Scores every role in src/data/quiz.json against someone's answers from best to worst fit.
import quiz from '../data/quiz.json';

export interface Answers { likes: string[]; goal: string; ways: string[]; budget: string; device: string; experience: string; time: string; extra: string; background: string }
// path: free lessons on Bayzicks (a role page or a library lesson). group: Operations, Sales and so on.
// ways: freelance, products, content, affiliate or ai. Every role with "job" in its goals also counts as a job.
export type Role = (typeof quiz.roles)[number] & { path?: string; group?: string; ways?: string[] };

export function match(a: Answers) {
  const typed = `${a.extra} ${a.background}`.toLowerCase();
  const hinted = Object.entries(quiz.hints).filter(([, words]) => words.some((w) => typed.includes(w))).map(([like]) => like);
  const likes = [...new Set([...a.likes, ...hinted])];
  const maxCost = Math.min(Number(a.budget), 2);
  return (quiz.roles as Role[])
    .map((role) => {
      const shared = role.likes.filter((l) => likes.includes(l));
      let score = shared.length * 3;
      if (a.experience === 'none') score += role.level === 1 ? 2 : role.level === 3 ? -5 : 0;
      else if (a.experience === 'some') score += role.level === 1 ? 1 : role.level === 2 ? 0.5 : shared.length >= 2 ? 1.5 : 0;
      else score += role.level === 1 ? -0.5 : role.level === 2 ? 1 : 2;
      if (shared.includes('trade')) score += 3;
      const nameHits = role.name.toLowerCase().replace(/[^a-z ]/g, ' ').split(' ').filter((w) => w.length > 3 && typed.includes(w.slice(0, 5))).length;
      score += Math.min(4, nameHits * 2);
      if (role.goals.includes(a.goal)) score += 2;
      const ways = [...(role.ways ?? []), ...(role.goals.includes('job') ? ['job'] : [])];
      score += ways.filter((w) => a.ways.includes(w)).length * 4;
      if (role.path?.startsWith('/roles/')) score += 0.5; // on a tie, prefer a role with free lessons on Bayzicks
      if (a.device === 'phone' && role.needs === 'laptop') score -= 6;
      if (role.cost > maxCost) score -= 4;
      if (a.time === 'short' && role.pace === 3) score -= 2;
      if (a.goal === 'side' && role.pace === 1) score += 1;
      if (a.goal === 'job' && role.level === 2) score += 0.5;
      return { role, shared, score };
    })
    .sort((x, y) => y.score - x.score);
}
