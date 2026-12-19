// Allowed websites that may call this Worker.
const ALLOWED_ORIGINS = [
  "https://bayzicks.com",
  "https://www.bayzicks.com",
  "https://thebayzicks.github.io",
];

function corsHeaders(origin) {
  const allowOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

function jsonResponse(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  });
}

// Address shown at the bottom of every email. Fill this in.
const MAIL_ADDRESS = "Lagos, Nigeria";
const WORKER_URL = "https://bayzicks-api.thebayzicks.workers.dev";

// Signed token so only the real email owner's link can unsubscribe them.
async function unsubToken(email, env) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.BREVO_API_KEY),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(email.toLowerCase()));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}


// ---- The Remote-Ready Kit: only for people who sign up ----
// worker/build.mjs fills this in with the PDF. Leave it empty here.
const KIT_PDF_BASE64 = "";
const KIT_NAME = "The Remote-Ready Kit 2027";
const KIT_FILE = "Remote-Ready-Kit-2027.pdf";
let kitBytes = null;

// The secret part of the kit link. It only ever goes out in the welcome email.
async function kitToken(env) { return unsubToken("kit:" + KIT_FILE, env); }

async function handleKit(url, env) {
  const t = url.searchParams.get("t") || "";
  if (!KIT_PDF_BASE64 || !env.BREVO_API_KEY || t !== (await kitToken(env))) {
    return new Response(
      `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bayzicks</title><body style="font-family:Arial,sans-serif;max-width:480px;margin:15vh auto;padding:0 20px;text-align:center;color:#15171C"><h2>This kit link does not work.</h2><p>Sign up on Bayzicks and we will email you your free kit.</p><p><a href="https://bayzicks.com" style="color:#0B6B4F">Go to Bayzicks</a></p></body>`,
      { status: 403, headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex" } }
    );
  }
  if (!kitBytes) {
    const raw = atob(KIT_PDF_BASE64);
    kitBytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) kitBytes[i] = raw.charCodeAt(i);
  }
  return new Response(kitBytes, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${KIT_FILE}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

// Saves the "Let's find your path" chat answers and emails them to Sherry.
const OWNER_EMAIL = "thebayzicks@gmail.com";
function clean(v, max) { return typeof v === "string" ? v.trim().slice(0, max || 300) : ""; }
function escHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

async function handleIntake(request, env, origin) {
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405, origin);
  let body;
  try { body = await request.json(); } catch { return jsonResponse({ error: "Request body must be valid JSON" }, 400, origin); }
  if (typeof body.company_website === "string" && body.company_website.trim() !== "") {
    return jsonResponse({ success: true }, 200, origin);
  }
  const email = clean(body.email, 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonResponse({ error: "Please provide a valid email address" }, 400, origin);
  if (body.consent !== true) return jsonResponse({ error: "Please agree to receive emails" }, 400, origin);
  if (!env.BREVO_API_KEY || !env.BREVO_LIST_ID) return jsonResponse({ error: "Service is not configured" }, 500, origin);

  const a = body.answers || {};
  const name = clean(body.name, 80);
  const matches = Array.isArray(body.matches) ? body.matches.slice(0, 3).map((m) => clean(m, 80)).filter(Boolean) : [];
  const lines = [
    ["Name", name], ["Email", email], ["Good at", clean(a.strengths, 300)], ["Also good at", clean(a.strengthsExtra, 300)],
    ["Goal", clean(a.goal, 100)], ["Budget", clean(a.budget, 100)], ["Has", clean(a.device, 100)],
    ["Time per day", clean(a.time, 100)], ["Experience", clean(a.experience, 100)], ["Background", clean(a.background, 500)], ["Matches shown", matches.join("; ")],
  ];
  const summary = lines.map(([k, v]) => k + ": " + (v || "-")).join("\n");

  const headers = { "api-key": env.BREVO_API_KEY, "Content-Type": "application/json", "Accept": "application/json" };
  const listIds = [Number(env.BREVO_LIST_ID)];
  const trySave = async (attributes) => fetch("https://api.brevo.com/v3/contacts", {
    method: "POST", headers, body: JSON.stringify({ email, listIds, updateEnabled: true, ...(attributes ? { attributes } : {}) }),
  });
  try {
    let r = await trySave({ CHAT_SUMMARY: summary.slice(0, 3000), SOURCE: "chat" });
    if (!r.ok) r = await trySave({ CHAT_SUMMARY: summary.slice(0, 3000) });
    if (!r.ok) r = await trySave(null);
    if (!r.ok) console.error("Brevo intake contact failed", r.status, await r.text());
  } catch (err) { console.error("Brevo intake contact error", err); }

  let mailOk = false;
  try {
    const m = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST", headers,
      body: JSON.stringify({
        sender: { name: "Bayzicks chat", email: "hello@bayzicks.com" },
        to: [{ email: OWNER_EMAIL }],
        replyTo: { email },
        subject: "New path chat: " + email,
        htmlContent: '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;white-space:pre-wrap;">' + escHtml(summary) + "</div>",
      }),
    });
    mailOk = m.ok;
    if (!m.ok) console.error("Brevo intake email failed", m.status, await m.text());
  } catch (err) { console.error("Brevo intake email error", err); }

  // Answers are safe if either the contact or the email was saved.
  return jsonResponse({ success: true, mailOk }, 200, origin);
}

// ---- Free webinar registration (webinar.html) ----
// Edit these lines when the plan changes.
const WEBINAR_TITLE = "The Digital Economy Map";
const SITE_URL = "https://bayzicks.com";

async function handleRegister(request, env, origin) {
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405, origin);
  let body;
  try { body = await request.json(); } catch { return jsonResponse({ error: "Request body must be valid JSON" }, 400, origin); }
  if (typeof body.company_website === "string" && body.company_website.trim() !== "") {
    return jsonResponse({ success: true }, 200, origin);
  }
  const email = clean(body.email, 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonResponse({ error: "Please provide a valid email address" }, 400, origin);
  if (body.consent !== true) return jsonResponse({ error: "Please agree to receive emails" }, 400, origin);
  if (!env.BREVO_API_KEY || !env.BREVO_LIST_ID) return jsonResponse({ error: "Service is not configured" }, 500, origin);

  const name = clean(body.name, 80);
  const question = clean(body.question, 500);
  const stage = clean(body.stage, 100);
  const headers = { "api-key": env.BREVO_API_KEY, "Content-Type": "application/json", "Accept": "application/json" };
  const listIds = [Number(env.BREVO_LIST_ID)];
  const trySave = async (attributes) => fetch("https://api.brevo.com/v3/contacts", {
    method: "POST", headers, body: JSON.stringify({ email, listIds, updateEnabled: true, ...(attributes ? { attributes } : {}) }),
  });
  try {
    let r = await trySave({ SOURCE: "webinar", ...(name ? { FIRSTNAME: name.split(" ")[0] } : {}) });
    if (!r.ok) r = await trySave({ SOURCE: "webinar" });
    if (!r.ok) r = await trySave(null);
    if (!r.ok) console.error("Brevo register contact failed", r.status, await r.text());
  } catch (err) { console.error("Brevo register contact error", err); }

  // Confirmation to the person who registered.
  const unsubUrl = `${WORKER_URL}/unsubscribe?e=${encodeURIComponent(email)}&t=${await unsubToken(email, env)}`;
  const hi = name ? "Hi " + escHtml(name.split(" ")[0]) + "," : "Hi,";
  const watchUrl = `${SITE_URL}/watch.html?t=${Date.now()}`;
  const linkLine = `<p><strong>Your personal link:</strong><br><a href="${watchUrl}" style="color:#0a8f6a;font-weight:bold;">${watchUrl}</a><br>Open it to watch the session. It starts 5 minutes after you open it for the first time, and you can come back and rewatch any time.</p>`;
  const html =
    `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.6;color:#222;max-width:560px;">` +
    `<p>${hi}</p><p>Thank you for registering for <strong>${WEBINAR_TITLE}</strong>, my free webinar.</p>` +
    `<p>This is a pre-recorded introduction to remote work and the digital economy, so you can watch whenever suits you.</p>` +
    linkLine +
    `<p>We cover the main ways people earn in the digital economy, what people who land remote roles do before they apply, and how to use AI tools to move faster.</p>` +
    `<p>One honest note: the webinar is free. At the end I share how to go further with my paid coaching, and it is completely up to you.</p>` +
    `<p>Questions after watching? Just reply to this email.</p>` +
    `<p>Talk soon,<br>Sherry<br>Bayzicks</p>` +
    `<p style="font-size:12px;color:#777;border-top:1px solid #ddd;padding-top:12px;margin-top:24px;">You are getting this because you registered for a Bayzicks webinar and agreed to receive emails.<br>` +
    (MAIL_ADDRESS ? `Bayzicks, ${MAIL_ADDRESS}<br>` : ``) + `<a href="${unsubUrl}" style="color:#777;">Unsubscribe</a></p></div>`;
  const text =
    `${name ? "Hi " + name.split(" ")[0] + "," : "Hi,"}\n\nThank you for registering for ${WEBINAR_TITLE}, my free webinar.\n\n` +
    `This is a pre-recorded introduction to remote work and the digital economy, so you can watch whenever suits you.\n\n` +
    `Your personal link (starts 5 minutes after you first open it, rewatch any time): ${watchUrl}\n\n` +
    `The webinar is free. At the end I share how to go further with my paid coaching, and it is completely up to you.\n\n` +
    `Questions after watching? Just reply to this email.\n\nTalk soon,\nSherry\nBayzicks\n\n--\n` +
    `You registered for a Bayzicks webinar and agreed to receive emails.\n` + (MAIL_ADDRESS ? `Bayzicks, ${MAIL_ADDRESS}\n` : ``) + `Unsubscribe: ${unsubUrl}`;
  try {
    const m = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST", headers,
      body: JSON.stringify({
        sender: { name: "Sherry from Bayzicks", email: "hello@bayzicks.com" },
        replyTo: { name: "Sherry from Bayzicks", email: OWNER_EMAIL },
        to: [{ email }],
        subject: "Your free webinar link: " + WEBINAR_TITLE,
        htmlContent: html, textContent: text,
      }),
    });
    if (!m.ok) console.error("Brevo register email failed", m.status, await m.text());
  } catch (err) { console.error("Brevo register email error", err); }

  // Heads-up to Sherry with their question.
  try {
    const summary = "Name: " + (name || "-") + "\nEmail: " + email + "\nWhere they are: " + (stage || "-") + "\nBiggest question: " + (question || "-");
    await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST", headers,
      body: JSON.stringify({
        sender: { name: "Bayzicks webinar", email: "hello@bayzicks.com" },
        to: [{ email: OWNER_EMAIL }],
        replyTo: { email },
        subject: "New webinar registration: " + email,
        htmlContent: '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;white-space:pre-wrap;">' + escHtml(summary) + "</div>",
      }),
    });
  } catch (err) { console.error("Brevo register owner email error", err); }

  return jsonResponse({ success: true }, 200, origin);
}

// ---- Webinar vote: live or recorded (vote.html) ----
async function handleVote(request, env, origin) {
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405, origin);
  let body;
  try { body = await request.json(); } catch { return jsonResponse({ error: "Request body must be valid JSON" }, 400, origin); }
  if (typeof body.company_website === "string" && body.company_website.trim() !== "") {
    return jsonResponse({ success: true }, 200, origin);
  }
  const email = clean(body.email, 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonResponse({ error: "Please provide a valid email address" }, 400, origin);
  if (body.consent !== true) return jsonResponse({ error: "Please agree to receive emails" }, 400, origin);
  const choice = body.choice === "live" ? "live" : body.choice === "recorded" ? "recorded" : "";
  if (!choice) return jsonResponse({ error: "Please pick live or recorded" }, 400, origin);
  if (!env.BREVO_API_KEY || !env.BREVO_LIST_ID) return jsonResponse({ error: "Service is not configured" }, 500, origin);

  const name = clean(body.name, 80);
  const when = clean(body.when, 100);
  const question = clean(body.question, 500);
  const headers = { "api-key": env.BREVO_API_KEY, "Content-Type": "application/json", "Accept": "application/json" };
  const listIds = [Number(env.BREVO_LIST_ID)];
  const trySave = async (attributes) => fetch("https://api.brevo.com/v3/contacts", {
    method: "POST", headers, body: JSON.stringify({ email, listIds, updateEnabled: true, ...(attributes ? { attributes } : {}) }),
  });
  try {
    let r = await trySave({ SOURCE: "webinar-vote-" + choice, ...(name ? { FIRSTNAME: name.split(" ")[0] } : {}) });
    if (!r.ok) r = await trySave({ SOURCE: "webinar-vote-" + choice });
    if (!r.ok) r = await trySave(null);
    if (!r.ok) console.error("Brevo vote contact failed", r.status, await r.text());
  } catch (err) { console.error("Brevo vote contact error", err); }

  try {
    const summary = "Vote: " + choice.toUpperCase() + "\nName: " + (name || "-") + "\nEmail: " + email +
      (choice === "live" ? "\nBest time: " + (when || "-") : "") + "\nQuestion: " + (question || "-");
    await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST", headers,
      body: JSON.stringify({
        sender: { name: "Bayzicks webinar", email: "hello@bayzicks.com" },
        to: [{ email: OWNER_EMAIL }],
        replyTo: { email },
        subject: "Webinar vote (" + choice + "): " + email,
        htmlContent: '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;white-space:pre-wrap;">' + escHtml(summary) + "</div>",
      }),
    });
  } catch (err) { console.error("Brevo vote owner email error", err); }
  return jsonResponse({ success: true }, 200, origin);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }
    if (url.pathname === "/unsubscribe" && request.method === "GET") {
      const e = (url.searchParams.get("e") || "").trim().toLowerCase();
      const t = url.searchParams.get("t") || "";
      const page = (msg) => new Response(
        `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bayzicks</title><body style="font-family:Arial,sans-serif;max-width:480px;margin:15vh auto;padding:0 20px;text-align:center;color:#222"><h2>${msg}</h2><p><a href="https://bayzicks.com" style="color:#1f3d2b">Back to Bayzicks</a></p></body>`,
        { headers: { "Content-Type": "text/html; charset=utf-8" } }
      );
      if (!e || !env.BREVO_API_KEY || (await unsubToken(e, env)) !== t) {
        return page("This unsubscribe link is not valid. Email thebayzicks@gmail.com and I will remove you.");
      }
      await fetch("https://api.brevo.com/v3/contacts/" + encodeURIComponent(e), {
        method: "PUT",
        headers: { "api-key": env.BREVO_API_KEY, "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ emailBlacklisted: true }),
      });
      return page("You have been unsubscribed. You will not get more emails from Bayzicks.");
    }
    if (url.pathname === "/kit" && request.method === "GET") {
      return handleKit(url, env);
    }
    if (url.pathname === "/vote") {
      return handleVote(request, env, origin);
    }
    if (url.pathname === "/register") {
      return handleRegister(request, env, origin);
    }
    if (url.pathname === "/intake") {
      return handleIntake(request, env, origin);
    }
    if (url.pathname !== "/subscribe") {
      return jsonResponse({ error: "Not found" }, 404, origin);
    }
    if (request.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405, origin);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: "Request body must be valid JSON" }, 400, origin);
    }

    // Honeypot: hidden field real people never fill in.
    if (typeof body.company_website === "string" && body.company_website.trim() !== "") {
      return jsonResponse({ success: true, message: "Successfully subscribed" }, 200, origin);
    }

    if (body.consent !== true) {
      return jsonResponse({ error: "Please agree to receive emails" }, 400, origin);
    }

    const email = typeof body.email === "string" ? body.email.trim() : "";
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({ error: "Please provide a valid email address" }, 400, origin);
    }

    // Everyone who signs up gets the same thing: the Remote-Ready Kit.
    if (!env.BREVO_API_KEY || !env.BREVO_LIST_ID) {
      return jsonResponse({ error: "Subscription service is not configured" }, 500, origin);
    }

    const brevoHeaders = {
      "api-key": env.BREVO_API_KEY,
      "Content-Type": "application/json",
      "Accept": "application/json",
    };

    // 1) Save the contact to the one list.
    let contactRes;
    try {
      contactRes = await fetch("https://api.brevo.com/v3/contacts", {
        method: "POST",
        headers: brevoHeaders,
        body: JSON.stringify({ email, listIds: [Number(env.BREVO_LIST_ID)], updateEnabled: true }),
      });
    } catch {
      return jsonResponse({ error: "Could not reach the subscription service" }, 502, origin);
    }
    if (!contactRes.ok) {
      const details = await contactRes.json().catch(() => null);
      console.error("Brevo contact request failed", contactRes.status, details);
      return jsonResponse({ error: "Subscription could not be completed" }, 502, origin);
    }

    // 2) Send ONE welcome email with a button that opens the kit.
    const KIT_URL = `${WORKER_URL}/kit?t=${await kitToken(env)}`;
    const button =
      `<p><a href="${KIT_URL}" style="display:inline-block;background:#0B6B4F;color:#ffffff;padding:12px 20px;border-radius:4px;text-decoration:none;font-weight:bold;">Open the Remote-Ready Kit</a></p>`;
    const unsubUrl = `${WORKER_URL}/unsubscribe?e=${encodeURIComponent(email.toLowerCase())}&t=${await unsubToken(email, env)}`;
    const BOOKING_URL = "https://selar.com/w1s276212u";
    // Paste your paid community link between the quotes.
    // While it is empty, the email leaves the community out.
    const COMMUNITY_URL = "";
    const link = (url, words) => `<a href="${url}" style="color:#0B6B4F;font-weight:bold;">${words}</a>`;
    const htmlContent =
      `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.6;color:#222;max-width:560px;">` +
      `<p>Hi, welcome to Bayzicks! I'm Sherry.</p>` +
      `<p>Here is your free copy of <strong>${KIT_NAME}</strong>.</p>` +
      `<p>I made this kit to take you from knowing nothing about how the remote world works to being ready to go after your first remote job. Inside, you will find:</p>` +
      `<ul><li>Free tools and free places to learn</li><li>How to set up your profiles and portfolio</li><li>Where to find remote jobs open to Nigeria</li><li>A 4-week start plan, so you know what to do first</li><li>How to get paid in dollars</li></ul>` +
      button +
      `<p><strong>Can I ask you a favour?</strong></p>` +
      `<p>Once you have used the kit, please reply to this email and tell me:</p>` +
      `<ol><li>What helped you most?</li><li>What was missing or confusing?</li></ol>` +
      `<p>Your answer helps me make the kit better. If it helped you, a sentence or two about how would mean a lot. I will ask you before I share your words anywhere.</p>` +
      `<p><strong>Want more help?</strong></p>` +
      (COMMUNITY_URL ? `<p>${link(COMMUNITY_URL, "Join our paid community")} to learn alongside other people on the same path.</p>` : ``) +
      `<p>If you still need help understanding the Remote-Ready Kit, you can ${link(BOOKING_URL, "book a paid 1-on-1 session")}. We will talk through your next steps together, and after the call you get a personal roadmap made just for you.</p>` +
      `<p>No pressure at all. The kit is yours to keep either way.</p>` +
      `<p>Talk soon,<br>Sherry<br>Bayzicks</p>` +
      `<p style="font-size:12px;color:#777;border-top:1px solid #ddd;padding-top:12px;margin-top:24px;">` +
      `You are getting this because you asked for the Remote-Ready Kit on bayzicks.com and agreed to receive our newsletter.<br>` +
      (MAIL_ADDRESS ? `Bayzicks, ${MAIL_ADDRESS}<br>` : ``) +
      `<a href="${unsubUrl}" style="color:#777;">Unsubscribe</a></p></div>`;
    const textContent =
      `Hi, welcome to Bayzicks! I'm Sherry.\n\n` +
      `Here is your free copy of ${KIT_NAME}:\n${KIT_URL}\n\n` +
      `I made this kit to take you from knowing nothing about how the remote world works to being ready to go after your first remote job. Inside, you will find:\n\n` +
      `- Free tools and free places to learn\n- How to set up your profiles and portfolio\n- Where to find remote jobs open to Nigeria\n- A 4-week start plan, so you know what to do first\n- How to get paid in dollars\n\n` +
      `Can I ask you a favour? Once you have used the kit, please reply to this email and tell me:\n\n1. What helped you most?\n2. What was missing or confusing?\n\n` +
      `Your answer helps me make the kit better. If it helped you, a sentence or two about how would mean a lot. I will ask you before I share your words anywhere.\n\n` +
      `Want more help?\n\n` +
      (COMMUNITY_URL ? `Join our paid community to learn alongside other people on the same path: ${COMMUNITY_URL}\n\n` : ``) +
      `If you still need help understanding the Remote-Ready Kit, you can book a paid 1-on-1 session. We will talk through your next steps together, and after the call you get a personal roadmap made just for you: ${BOOKING_URL}\n\n` +
      `No pressure at all. The kit is yours to keep either way.\n\n` +
      `Talk soon,\nSherry\nBayzicks\n\n--\n` +
      `You are getting this because you asked for the Remote-Ready Kit on bayzicks.com and agreed to receive our newsletter.\n` +
      (MAIL_ADDRESS ? `Bayzicks, ${MAIL_ADDRESS}\n` : ``) + `Unsubscribe: ${unsubUrl}`;

    try {
      const mailRes = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: brevoHeaders,
        body: JSON.stringify({
          sender: { name: "Sherry from Bayzicks", email: "hello@bayzicks.com" },
          replyTo: { name: "Sherry from Bayzicks", email: "thebayzicks@gmail.com" },
          to: [{ email }],
          subject: "Your Remote-Ready Kit is here",
          htmlContent,
          textContent,
        }),
      });
      if (!mailRes.ok) {
        console.error("Brevo email failed", mailRes.status, await mailRes.text());
        return jsonResponse({ error: "We could not send your kit. Please try again." }, 502, origin);
      }
    } catch (err) {
      console.error("Brevo email error", err);
      return jsonResponse({ error: "We could not send your kit. Please try again." }, 502, origin);
    }

    return jsonResponse({ success: true, message: "Successfully subscribed" }, 200, origin);
  },
};
