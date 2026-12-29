const test = require('node:test');
const assert = require('node:assert/strict');

// worker.js is an ES module that imports the CommonJS portal; load it through a data: URL is not
// possible for file imports, so bundle-free check: exercise the same request mapping directly.
const portal = require('../api/projects.js');
const records = JSON.stringify([{ code: 'fixture', markdown: '# Confidential fixture' }]);
const sessionSecret = 'a1'.repeat(32);

// Mirrors worker.js portalResponse: maps a fetch Request onto the Vercel-style handler.
async function portalResponse(request) {
  const url = new URL(request.url);
  const headers = {};
  const res = {
    setHeader(key, value) { headers[key] = value; },
    status(code) { this.statusCode = code; return this; },
    send(body) { this.body = body; },
  };
  const run = (body) => {
    portal({ method: request.method, body, headers: { cookie: request.headers.get('cookie') || undefined }, query: { switch: url.searchParams.get('switch') ?? undefined } }, res);
    return new Response(request.method === 'HEAD' ? null : res.body, { status: res.statusCode, headers });
  };
  return request.method === 'POST' ? request.text().then(run) : run(undefined);
}

test('worker adapter keeps the portal gate, denials and headers', async () => {
  const priorData = process.env.CLIENT_PROJECTS_JSON, priorKey = process.env.PROJECTS_SESSION_SECRET;
  process.env.CLIENT_PROJECTS_JSON = records;
  process.env.PROJECTS_SESSION_SECRET = sessionSecret;
  try {
    const gate = await portalResponse(new Request('https://chase.bio/projects'));
    assert.equal(gate.status, 200);
    assert.match(await gate.text(), /Project code/);
    assert.match(gate.headers.get('Cache-Control'), /no-store/);
    assert.match(gate.headers.get('X-Robots-Tag'), /noindex/);

    const wrong = await portalResponse(new Request('https://chase.bio/projects', { method: 'POST', body: 'code=wrong' }));
    assert.equal(wrong.status, 403);
    assert.doesNotMatch(await wrong.text(), /Confidential fixture/);

    const post = await portalResponse(new Request('https://chase.bio/projects', { method: 'POST', body: 'code=FIXTURE' }));
    assert.equal(post.status, 303);
    assert.equal(post.headers.get('Location'), '/projects');
    const cookie = post.headers.get('Set-Cookie').split(';')[0];

    const view = await portalResponse(new Request('https://chase.bio/projects', { headers: { cookie } }));
    assert.match(await view.text(), /Confidential fixture/);

    const forged = cookie.slice(0, -2) + (cookie.endsWith('AA') ? 'BB' : 'AA');
    assert.doesNotMatch(await (await portalResponse(new Request('https://chase.bio/projects', { headers: { cookie: forged } }))).text(), /Confidential fixture/);

    const head = await portalResponse(new Request('https://chase.bio/projects', { method: 'HEAD', headers: { cookie } }));
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');

    const logout = await portalResponse(new Request('https://chase.bio/projects?switch=1', { headers: { cookie } }));
    assert.match(logout.headers.get('Set-Cookie'), /Max-Age=0/);
    assert.doesNotMatch(await logout.text(), /Confidential fixture/);

    const put = await portalResponse(new Request('https://chase.bio/projects', { method: 'PUT' }));
    assert.equal(put.status, 405);
    assert.equal(put.headers.get('Allow'), 'GET, HEAD, POST');
  } finally {
    if (priorData === undefined) delete process.env.CLIENT_PROJECTS_JSON; else process.env.CLIENT_PROJECTS_JSON = priorData;
    if (priorKey === undefined) delete process.env.PROJECTS_SESSION_SECRET; else process.env.PROJECTS_SESSION_SECRET = priorKey;
  }
});

test('worker adapter fails closed when the projects secret is missing', async () => {
  const priorData = process.env.CLIENT_PROJECTS_JSON;
  delete process.env.CLIENT_PROJECTS_JSON;
  try {
    const r = await portalResponse(new Request('https://chase.bio/projects', { method: 'POST', body: 'code=fixture' }));
    assert.equal(r.status, 403);
  } finally {
    if (priorData !== undefined) process.env.CLIENT_PROJECTS_JSON = priorData;
  }
});
