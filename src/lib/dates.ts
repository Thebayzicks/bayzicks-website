// Finds when each piece of writing last changed, from the site's Git history.
// Anything changed but not saved to GitHub yet counts as changed today.
import { execFileSync } from 'node:child_process';

const git = (...args: string[]) => execFileSync('git', ['-c', 'core.quotePath=false', ...args], { encoding: 'utf8' });
const dates = new Map<string, string>();

function load() {
  if (git('rev-parse', '--is-shallow-repository').trim() === 'true') throw new Error('The full Git history is needed for the "Last updated" dates. Set fetch-depth: 0 in .github/workflows/deploy.yml.');
  let day = '';
  // Newest first, so the first date seen for a file is its latest change.
  for (const line of git('log', '--format=@%cs', '--name-only', '--', 'src/content').split('\n')) {
    if (line.startsWith('@')) day = line.slice(1);
    else if (line && !dates.has(line)) dates.set(line, day);
  }
  const today = new Date().toISOString().slice(0, 10);
  for (const line of git('status', '--porcelain', '--untracked-files=all', '--', 'src/content').split('\n')) if (line) dates.set(line.slice(3).replace(/^"|"$/g, ''), today);
}

export function lastUpdated(filePath = '') {
  if (!dates.size) load();
  return dates.get(filePath.replace(/\\/g, '/'));
}
