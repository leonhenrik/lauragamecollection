import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { next } from '@vercel/functions';

const COOKIE_NAME = '__Host-laura_session';
const COOKIE_SECONDS = 400 * 24 * 60 * 60;
const LEGACY_SESSION_SECONDS = 30 * 24 * 60 * 60;
const LOGIN_PATH = '/auth/login';
const NO_STORE = { 'Cache-Control': 'no-store' };

function loginPage(error = false): Response {
  const message = error ? '<p class="error" role="alert">Incorrect password. Please try again.</p>' : '';
  return new Response(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#f6f5f1">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <title>Laura's Games</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; background: #e7e7e2; color: #252624; font-family: -apple-system, BlinkMacSystemFont, sans-serif; }
    main { min-height: 100vh; min-height: 100dvh; max-width: 500px; margin: auto; padding: 28px 25px; background: #f6f5f1; display: flex; flex-direction: column; justify-content: center; }
    .brand { font-size: 19px; font-weight: 800; letter-spacing: -.8px; }
    h1 { margin: 14px 0 8px; font-size: 36px; letter-spacing: -1.5px; }
    p { color: #6b6c66; line-height: 1.5; }
    form { margin-top: 24px; }
    label { display: block; margin-bottom: 8px; font-size: 14px; font-weight: 600; }
    input, button { width: 100%; padding: 16px; border-radius: 14px; font: inherit; }
    input { border: 1px solid #d5d5ce; background: white; font-size: 16px; }
    button { margin-top: 14px; border: 0; background: #252624; color: white; font-weight: 700; cursor: pointer; }
    input:focus-visible, button:focus-visible { outline: 3px solid #eb693e; outline-offset: 3px; }
    .error { color: #a23627; font-size: 14px; }
  </style>
</head>
<body>
  <main>
    <div class="brand">Laura's Games</div>
    <h1>Welcome back.</h1>
    <p>Enter the password to play.</p>
    ${message}
    <form method="post" action="${LOGIN_PATH}">
      <label for="password">Password</label>
      <input id="password" name="password" type="password" autocomplete="current-password" required maxlength="1024">
      <button type="submit">Let's play</button>
    </form>
  </main>
</body>
</html>`, {
    status: error ? 401 : 200,
    headers: {
      ...NO_STORE,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
    },
  });
}

function redirectTo(path: string, cookie?: string): Response {
  const headers = new Headers({ ...NO_STORE, Location: path });
  if (cookie) headers.set('Set-Cookie', cookie);
  return new Response(null, { status: 303, headers });
}

function signature(value: string, password: string, secret: string): string {
  const key = createHmac('sha256', Buffer.from(secret, 'hex')).update(password).digest();
  return createHmac('sha256', key).update(value).digest('hex');
}

function newSession(password: string, secret: string): string {
  const value = `v2.${randomBytes(32).toString('hex')}`;
  return `${value}.${signature(value, password, secret)}`;
}

function sessionCookie(token: string): string {
  return `${COOKIE_NAME}=${token}; Path=/; Max-Age=${COOKIE_SECONDS}; HttpOnly; Secure; SameSite=Lax`;
}

function getSession(request: Request, password: string, secret: string): string | null {
  const cookies = (request.headers.get('cookie') || '').split(';')
    .map((cookie) => cookie.trim())
    .filter((cookie) => cookie.startsWith(`${COOKIE_NAME}=`));
  if (cookies.length !== 1) return null;

  const token = cookies[0].slice(COOKIE_NAME.length + 1);
  const match = /^(v2\.[a-f0-9]{64}|[0-9]{10})\.([a-f0-9]{64})$/.exec(token);
  if (!match) return null;
  const legacy = !match[1].startsWith('v2.');
  if (legacy) {
    const expiry = Number(match[1]);
    const now = Math.floor(Date.now() / 1000);
    if (expiry <= now || expiry > now + LEGACY_SESSION_SECONDS) return null;
  }
  const actual = Buffer.from(match[2], 'hex');
  const expected = Buffer.from(signature(match[1], password, secret), 'hex');
  if (!timingSafeEqual(actual, expected)) return null;
  return legacy ? newSession(password, secret) : token;
}

export default async function proxy(request: Request): Promise<Response> {
  const password = process.env.SITE_PASSWORD;
  const secret = process.env.SESSION_SECRET;
  if (!password || password.length < 20 || password.length > 1024 || !secret || !/^[a-f0-9]{64}$/i.test(secret)) {
    return new Response('Authentication is not configured. Contact the site administrator.', {
      status: 503,
      headers: { ...NO_STORE, 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  const url = new URL(request.url);
  if (url.pathname === '/apple-touch-icon.png' && (request.method === 'GET' || request.method === 'HEAD')) {
    return next();
  }

  const session = getSession(request, password, secret);
  if (url.pathname === LOGIN_PATH) {
    if (request.method === 'GET') return session ? redirectTo('/', sessionCookie(session)) : loginPage();
    if (request.method !== 'POST') {
      return new Response('Method not allowed', { status: 405, headers: { ...NO_STORE, Allow: 'GET, POST' } });
    }
    if (request.headers.get('origin') !== url.origin) {
      return new Response('Forbidden', { status: 403, headers: NO_STORE });
    }
    const contentType = request.headers.get('content-type') || '';
    if (!/^application\/x-www-form-urlencoded(?:\s*;|$)/i.test(contentType)) {
      return new Response('Unsupported media type', { status: 415, headers: NO_STORE });
    }
    const body = await request.text();
    if (body.length > 4096) {
      return new Response('Request too large', { status: 413, headers: NO_STORE });
    }
    const fields = new URLSearchParams(body);
    const values = fields.getAll('password');
    const candidate = values.length === 1 ? values[0] : '';
    const actual = createHash('sha256').update(candidate).digest();
    const expected = createHash('sha256').update(password).digest();
    if (!timingSafeEqual(actual, expected)) return loginPage(true);

    return redirectTo('/', sessionCookie(newSession(password, secret)));
  }

  if (!session) {
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return Response.json({ error: 'Authentication required.' }, { status: 401, headers: NO_STORE });
    }
    return redirectTo(LOGIN_PATH);
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && request.headers.get('origin') !== url.origin) {
    return new Response('Forbidden', { status: 403, headers: NO_STORE });
  }

  return next({ headers: { ...NO_STORE, 'Set-Cookie': sessionCookie(session) } });
}
