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
