# Projects portal
The public link is /projects. A server-side POST matches a case-insensitive project code against CLIENT_PROJECTS_JSON; each record has code and markdown strings. When PROJECTS_SESSION_SECRET is configured, a valid code redirects to the clean /projects URL (303) and issues a 12-hour HttpOnly, Secure, SameSite=Lax cookie scoped to /projects. The cookie contains a signed opaque project identifier, not a code. The secret must be 32 random bytes encoded as exactly 64 hexadecimal characters (for example, generate via a secure random generator into the provider secret store without printing it). Keep this distinct from CLIENT_PROJECTS_JSON. Missing or invalid session secret means the original code-only POST flow continues; no cookies are trusted. Every subsequent GET requires a verified unexpired cookie whose project is still present. Switch project clears the cookie. Forwarding the clean URL does not grant access. Store real codes and proposals in the hosting provider's secret store, never Git, a static asset, or query string. Author-provided Markdown is rendered as escaped text with a minimal formatting subset. Return no-store/noindex on every portal response; this is a lightweight shared-code gate for low-sensitivity proposals, not account authentication or a vault. Use stronger unique credentials for confidential material. Vercel function rewrites /projects; on future Cloudflare migration port the request adapter to Worker fetch and use a Worker secret of the same JSON shape. Do not put secret values in build output or logs.
Local tests: node --test tests/projects.test.cjs

## Large private visual proposals
The generic portal can render paired screenshots, app-first sections, and enlarged
embedded images. For full-resolution proposals that exceed the provider's 64 KB
environment limit, deploy a prebuilt production package with the private
`private-proposals.json` **inside** the serverless function's .func directory
beside the handler. Never put this file in static output, the public repository,
a client-side asset path or a deployment log. The function consumes it only on POST or a GET with a verified, unexpired session cookie. Obtain the cookie only by providing the matching shared project code. The full-resolution bundle must be available to both POST and authenticated GET. Keep an updated compressed
same-content fallback in the secret store for Git-triggered builds.
Before promoting a prebuilt package, verify the expected project, public static
file allowlist, correct-code access, wrong-code and anonymous denials, no-store/
noindex and that the private JSON/function bundle cannot be fetched as files.
Future production deploys must rebuild from the full private source when
available so image resolution is not silently downgraded. Cloudflare migration
must preserve the same server-side access contract and high-resolution source.
