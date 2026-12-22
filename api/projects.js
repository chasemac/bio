const { createHash, timingSafeEqual } = require('node:crypto');
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const hash = value => createHash('sha256').update(value).digest();

function matchingProject(raw, code) {
  if (typeof code !== 'string' || !/^[a-z0-9-]{1,80}$/i.test(code.trim())) return null;
  let records;
  try { records = JSON.parse(raw || '[]'); } catch { return null; }
  if (!Array.isArray(records)) return null;
  const digest = hash(code.trim().toLowerCase());
  return records.find(record => record && typeof record.code === 'string' &&
    typeof record.markdown === 'string' && timingSafeEqual(hash(record.code.toLowerCase()), digest)) || null;
}

function inline(text) {
  return escapeHtml(text).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>');
}

function proposal(markdown) {
  let output = '', list = false, section = false;
  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line.startsWith('- ') && list) { output += '</ul>'; list = false; }
    if (!line) continue;
    if (line.startsWith('# ')) output += '<h1>' + inline(line.slice(2)) + '</h1>';
    else if (line.startsWith('## ')) {
      if (section) output += '</section>';
      section = true; output += '<section class="proposal-card"><h2>' + inline(line.slice(3)) + '</h2>';
    } else if (line.startsWith('- ')) {
      if (!list) { output += '<ul>'; list = true; }
      output += '<li>' + inline(line.slice(2)) + '</li>';
    } else output += '<p>' + inline(line) + '</p>';
  }
  return output + (list ? '</ul>' : '') + (section ? '</section>' : '');
}

const headers = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};

function page(content, title = 'Projects') {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><title>' + escapeHtml(title) + ' | Chase McElroy</title><link rel="icon" href="/assets/favicon.ico"><link rel="stylesheet" href="/css/styles.css"><link rel="stylesheet" href="/css/projects.css"></head><body><a class="skip" href="#main">Skip to content</a><header class="site-header"><div class="wrap portal-bar"><a class="brand" href="/">chase.bio</a><nav aria-label="Primary"><a href="/">Home</a> <a href="/projects" aria-current="page">Projects</a></nav></div></header><main id="main" class="portal wrap">' + content + '</main><footer class="portal-footer wrap"><p>Chase McElroy · Projects</p></footer></body></html>';
}

function gate(error = false) {
  return page('<section class="gate"><p class="eyebrow">Client projects</p><h1>Your project starts here.</h1><p class="lede">Enter the project code Chase shared with you to open your proposal.</p><form method="post" action="/projects"><label for="code">Project code</label>' + (error ? '<p class="gate-error" id="code-error" role="alert">That code didn’t match. Please check it and try again.</p>' : '') + '<input id="code" name="code" type="password" maxlength="80" required autocapitalize="none" autocomplete="off" spellcheck="false"' + (error ? ' aria-invalid="true" aria-describedby="code-error"' : '') + '><button class="button" type="submit">View project <span aria-hidden="true">→</span></button></form><p class="gate-help">Don’t have a code? <a href="/#contact">Get in touch.</a></p></section>');
}

function codeFromBody(body) {
  if (typeof body === 'string') return body.length <= 1024 ? new URLSearchParams(body).get('code') : null;
  if (body && typeof body === 'object' && !Array.isArray(body)) return body.code;
  return null;
}

function handle(method, body, records) {
  if (method === 'GET' || method === 'HEAD') return { status: 200, body: gate() };
  if (method !== 'POST') return { status: 405, body: gate() };
  const project = matchingProject(records, codeFromBody(body));
  return project ? { status:200, body:page('<article class="proposal"><a class="back-link" href="/projects">← Projects</a><p class="eyebrow">Prepared for you</p>' + proposal(project.markdown) + '<p class="proposal-next"><a class="button" href="/#contact">Let’s talk about your project →</a></p></article>', 'Project proposal') } : { status: 403, body: gate(true) };
}

function handler(req, res) {
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
  const result = handle(req.method, req.body, process.env.CLIENT_PROJECTS_JSON);
  if (result.status === 405) res.setHeader('Allow', 'GET, HEAD, POST');
  res.status(result.status).send(req.method === 'HEAD' ? '' : result.body);
}
module.exports = handler;
module.exports.handle = handle;
module.exports.headers = headers;
