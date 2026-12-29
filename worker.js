// Serves chase.bio from Cloudflare. Static files come from the repo root; /projects
// runs the existing portal handler in api/projects.js unchanged.
import portal from "./api/projects.js";

const APEX = "chase.bio";
// Hosts that Vercel redirected to https://chase.bio/ with 308, keeping path and query.
const REDIRECT_HOSTS = new Set(["www.chase.bio", "chasemcelroy.com", "www.chasemcelroy.com", "chase.lt", "www.chase.lt"]);
const SITE_HOSTS = new Set([APEX, ...REDIRECT_HOSTS]);
const PORTAL_PATHS = new Set(["/projects", "/projects/", "/api/projects", "/api/projects.js"]);
const NOT_FOUND = "The page could not be found\n\nNOT_FOUND\n\n";

function portalResponse(request, env) {
  const url = new URL(request.url);
  const headers = {};
  const res = {
    setHeader(key, value) { headers[key] = value; },
    status(code) { this.statusCode = code; return this; },
    send(body) { this.body = body; },
  };
  const run = (body) => {
    portal({ method: request.method, body, headers: { cookie: request.headers.get("cookie") || undefined }, query: { switch: url.searchParams.get("switch") ?? undefined } }, res);
    return new Response(request.method === "HEAD" ? null : res.body, { status: res.statusCode, headers });
  };
  return request.method === "POST" ? request.text().then(run) : run(undefined);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Vercel sent plain HTTP to HTTPS with 308 on the same host.
    if (url.protocol === "http:" && SITE_HOSTS.has(url.hostname)) {
      url.protocol = "https:";
      return Response.redirect(url.href, 308);
    }
    if (REDIRECT_HOSTS.has(url.hostname)) {
      return Response.redirect(`https://${APEX}${url.pathname}${url.search}`, 308);
    }
    if (PORTAL_PATHS.has(url.pathname)) {
      const response = await portalResponse(request, env);
      return withTestNoindex(response, url);
    }
    // html_handling "none" keeps /index.html a 200 like Vercel; serve it at / too.
    const assetRequest = url.pathname === "/" ? new Request(new URL("/index.html", url), request) : request;
    let response = await env.ASSETS.fetch(assetRequest);
    if (response.status === 404) {
      response = new Response(request.method === "HEAD" ? null : NOT_FOUND, { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }
    return withTestNoindex(response, url);
  },
};

function withTestNoindex(response, url) {
  if (!url.hostname.endsWith(".workers.dev")) return response;
  const test = new Response(response.body, response);
  test.headers.set("X-Robots-Tag", "noindex");
  return test;
}
