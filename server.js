// Pichchi Nova: same-origin backend proxy. Keep all API secrets on the server.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 3000);
const GROQ_API_KEY = process.env.GROQ_API_KEY || '';
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || '';
const PROVIDER = GROQ_API_KEY ? 'groq' : (OPENAI_API_KEY ? 'openai' : 'none');
const MODEL = PROVIDER === 'groq'
  ? (process.env.GROQ_MODEL || 'llama-3.3-70b-versatile')
  : (process.env.OPENAI_MODEL || 'gpt-4o-mini');
const API_KEY = PROVIDER === 'groq' ? GROQ_API_KEY : OPENAI_API_KEY;
const ACCESS_PIN = process.env.PICHCHI_ACCESS_PIN || '';
const MAX_BODY = 64 * 1024;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 20;
const rate = new Map();
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon'
};

function send(res, status, data, extra = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...extra });
  res.end(JSON.stringify(data));
}
function allowRequest(ip) {
  const now = Date.now();
  const entry = rate.get(ip);
  if (!entry || now - entry.start >= RATE_WINDOW_MS) {
    rate.set(ip, { start: now, count: 1 });
    return true;
  }
  entry.count += 1;
  return entry.count <= RATE_LIMIT;
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', chunk => {
      raw += chunk;
      if (Buffer.byteLength(raw) > MAX_BODY) {
        reject(Object.assign(new Error('অনুরোধটি অনেক বড়।'), { status: 413 }));
        req.destroy();
      }
    });
    req.on('end', () => {
      try { resolve(JSON.parse(raw || '{}')); }
      catch { reject(Object.assign(new Error('সঠিক JSON অনুরোধ পাঠান।'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self)');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');

  if (req.method === 'GET' && req.url === '/api/health') {
    return send(res, 200, { ok: true, aiConfigured: Boolean(API_KEY), provider: PROVIDER, accessPinRequired: Boolean(ACCESS_PIN), model: MODEL });
  }

  if (req.method === 'POST' && req.url === '/api/chat') {
    const ip = req.socket.remoteAddress || 'unknown';
    if (!allowRequest(ip)) return send(res, 429, { error: 'অনেক দ্রুত অনুরোধ পাঠানো হচ্ছে। এক মিনিট পর আবার চেষ্টা করুন।' }, { 'Retry-After': '60' });
    try {
      const body = await readBody(req);
      if (ACCESS_PIN && req.headers['x-pichchi-pin'] !== ACCESS_PIN) return send(res, 401, { error: 'অ্যাক্সেস PIN সঠিক নয়। সেটিংসে PIN দিন।' });
      if (typeof body.message !== 'string' || !body.message.trim()) return send(res, 400, { error: 'একটি বার্তা লিখুন।' });
      if (!API_KEY) return send(res, 503, { error: 'AI সংযুক্ত নয়। Render Environment-এ GROQ_API_KEY যোগ করুন।' });

      const history = Array.isArray(body.history) ? body.history.slice(-10).map(item => ({
        role: item && item.role === 'assistant' ? 'assistant' : 'user',
        content: String(item && item.text || '').slice(0, 2500)
      })).filter(item => item.content.trim()) : [];
      const messages = [
        { role: 'system', content: 'তোমার নাম পিচ্চি নোভা। তুমি একজন ব্যক্তিগত, নিরাপদ ও সহায়ক বাংলা AI সহকারী। ব্যবহারকারীর ভাষায় স্বাভাবিক ও পরিষ্কারভাবে উত্তর দাও। কোনো কাজ বাস্তবে সম্পন্ন না করলে সম্পন্ন হয়েছে বলবে না। ফোন, অন্য অ্যাপ, ফাইল বা অ্যাকাউন্টে প্রবেশের দাবি করবে না। টাকা খরচ, বার্তা পাঠানো, কিছু মুছে ফেলা বা বাহ্যিক কোনো পদক্ষেপের আগে ব্যবহারকারীর স্পষ্ট অনুমতি প্রয়োজন। অনিশ্চিত হলে তা পরিষ্কারভাবে বলবে।' },
        ...history,
        { role: 'user', content: body.message.trim().slice(0, 6000) }
      ];
      const endpoint = PROVIDER === 'groq'
        ? 'https://api.groq.com/openai/v1/chat/completions'
        : 'https://api.openai.com/v1/chat/completions';
      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: MODEL, messages, max_tokens: 2048 }),
        signal: AbortSignal.timeout(45_000)
      });
      const data = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        const message = data.error && data.error.message ? data.error.message : 'AI অনুরোধটি সম্পন্ন হয়নি।';
        return send(res, upstream.status >= 500 ? 502 : upstream.status, { error: message });
      }
      const reply = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      return send(res, 200, { reply: String(reply || '').trim() || 'দুঃখিত, এবার উত্তর তৈরি করা যায়নি।' });
    } catch (error) {
      const status = error.status || (error.name === 'TimeoutError' ? 504 : 400);
      return send(res, status, { error: status === 504 ? 'AI উত্তর দিতে বেশি সময় নিয়েছে। আবার চেষ্টা করুন।' : (error.message || 'অনুরোধটি সম্পন্ন হয়নি।') });
    }
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'এই পদ্ধতি সমর্থিত নয়।' });
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch { res.writeHead(400); return res.end('Bad request'); }
  if (pathname === '/') pathname = '/index.html';
  const file = path.resolve(ROOT, `.${pathname}`);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (error, data) => {
    if (error) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Not found'); }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': path.extname(file) === '.html' || path.basename(file) === 'sw.js' ? 'no-cache' : 'public, max-age=3600'
    });
    if (req.method === 'HEAD') return res.end();
    res.end(data);
  });
});

server.listen(PORT, '0.0.0.0', () => console.log(`Pichchi Nova listening on port ${PORT} (${PROVIDER})`));
