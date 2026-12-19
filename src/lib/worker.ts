// How the site talks to your Cloudflare Worker.
import { WORKER_URL } from './site';

async function send(path: string, data: object) {
  try {
    const res = await fetch(WORKER_URL + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export const signUpForKit = (email: string, company_website = '') =>
  send('/subscribe', { email, consent: true, company_website });

export const saveQuiz = (data: object) => send('/intake', { ...data, consent: true });

// Gets the kit PDF with the private token from the email link.
export async function getKit(token: string): Promise<Blob | 'bad-link' | 'failed'> {
  try {
    const res = await fetch(`${WORKER_URL}/kit?token=${encodeURIComponent(token)}`);
    if (res.status === 403) return 'bad-link';
    if (!res.ok || !res.headers.get('Content-Type')?.includes('pdf')) return 'failed';
    return await res.blob();
  } catch {
    return 'failed';
  }
}

export async function unsubscribe(email: string, token: string): Promise<'done' | 'bad-link' | 'failed'> {
  try {
    const res = await fetch(WORKER_URL + '/unsubscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, token }),
    });
    return res.ok ? 'done' : res.status === 403 ? 'bad-link' : 'failed';
  } catch {
    return 'failed';
  }
}
