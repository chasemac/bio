const { createHash, timingSafeEqual } = require('node:crypto');
const { gunzipSync } = require('node:zlib');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const hash = value => createHash('sha256').update(value).digest();

function matchingProject(raw, code) {
  if (typeof code !== 'string' || !/^[a-z0-9-]{1,80}$/i.test(code.trim())) return null;
  let records;
  try { const value = typeof raw === 'string' && raw.startsWith('gzip:') ? gunzipSync(Buffer.from(raw.slice(5), 'base64'), {maxOutputLength:256*1024}).toString('utf8') : raw; records = JSON.parse(value || '[]'); } catch { return null; }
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

function text(value) { return escapeHtml(typeof value === 'string' ? value : ''); }
function safeImage(value) { return typeof value === 'string' && /^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(value) ? value : ''; }
function mockup(mock, art = {}) {
  const m = mock || {};
  const products = Array.isArray(m.products) ? m.products.slice(0,4) : [];
  const tabs = Array.isArray(m.tabs) ? m.tabs.slice(0,5) : [];
  const type = ['browser','phone','search'].includes(m.type) ? m.type : 'browser';
  return '<div class="mock-frame mock-' + type + '" role="img" aria-label="' + text(m.alt || 'Conceptual interface mockup') + '">' +
    '<div class="mock-top"><span class="mock-dots" aria-hidden="true">● ● ●</span><span>' + text(m.address) + '</span><span aria-hidden="true">⋮</span></div>' +
    '<div class="mock-brand">' + text(m.brand) + '</div><div class="mock-hero"><span class="mock-eyebrow">' + text(m.eyebrow) + '</span><strong>' + text(m.title) + '</strong><p>' + text(m.description) + '</p>' +
    (m.cta ? '<span class="mock-cta">' + text(m.cta) + '</span>' : '') + '</div>' +
    (products.length ? '<div class="mock-products">' + products.map((item) => '<div class="mock-product">' + (typeof item.photo==='string' && Object.prototype.hasOwnProperty.call(art,item.photo) && safeImage(art[item.photo]) ? '<div class="mock-art mock-photo"><img src="' + safeImage(art[item.photo]) + '" alt="" loading="lazy"></div>' : '<div class="mock-art mock-art-' + (['bottle','lipstick','jar'].includes(item.shape) ? item.shape : 'bottle') + '"><i aria-hidden="true"></i></div>') + '<b>' + text(item.name) + '</b><span>' + text(item.detail) + '</span></div>').join('') + '</div>' : '') +
    (tabs.length ? '<div class="mock-tabs">' + tabs.map(tab => '<span>' + text(tab) + '</span>').join('') + '</div>' : '') + '</div>';
}

function contactLinks(contact, discovery) {
  const c = contact || {};
  const links = [];
  if (typeof c.email === 'string' && /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(c.email)) {
    if (discovery && typeof discovery.subject === 'string') {
      links.push('<a class="button" href="mailto:' + escapeHtml(c.email) + '?subject=' + encodeURIComponent(discovery.subject) + '">' + text(discovery.label) + '</a>');
    }
    links.push('<a class="button'+(discovery?' button-secondary':'')+'" href="mailto:' + escapeHtml(c.email) + '">Email ' + escapeHtml(c.email) + '</a>');
  }
  if (typeof c.phone === 'string' && /^\+[0-9]{7,15}$/.test(c.phone)) {
    links.push('<a class="button button-secondary" href="tel:' + escapeHtml(c.phone) + '">Call ' + escapeHtml(c.phoneLabel || c.phone) + '</a>');
  }
  return links.length ? '<div class="proposal-contact" aria-label="Contact details">' + links.join('') + '</div>' : '<a class="button" href="/#contact">Let’s talk about your project →</a>';
}

function paymentTimeline(value) {
  if (!value || !Array.isArray(value.milestones)) return '';
  const rows = items => (Array.isArray(items) ? items.slice(0,10) : []).map((step,index) =>
    '<li><span class="pay-number">'+(index+1)+'</span><div><b>'+text(step.title)+'</b><p>'+text(step.when)+'</p></div><strong>'+text(step.amount)+'</strong></li>').join('');
  return '<section class="payment-card" id="payment"><p class="eyebrow">Payment milestones</p><h2>'+text(value.title)+'</h2><p>'+text(value.intro)+'</p><div class="payment-summary"><span>'+text(value.beforeLabel)+'</span><strong>'+text(value.beforeAmount)+'</strong></div><ol class="payment-rows">'+rows(value.milestones)+'</ol><div class="payment-total"><b>Total project price</b><strong>'+text(value.total)+'</strong></div>'+
    (Array.isArray(value.alternatives)?'<details class="payment-options"><summary>Payment schedule for website-only or apps-only</summary>'+value.alternatives.slice(0,3).map(a=>'<h3>'+text(a.title)+'</h3><ol class="payment-rows">'+rows(a.milestones)+'</ol><div class="payment-total"><b>Total</b><strong>'+text(a.total)+'</strong></div>').join('')+'</details>':'')+
    (value.stopNote?'<p class="onboarding-note">'+text(value.stopNote)+'</p>':'')+'<p class="small-note">'+text(value.invoiceNote)+'</p><p class="small-note">'+text(value.releaseNote)+'</p></section>';
}

function onboardingChecklist(value) {
  if (!value || !Array.isArray(value.groups)) return '';
  return '<section class="onboarding-card" id="getting-started"><p class="eyebrow">Getting started</p><h2>'+text(value.title)+'</h2><p>'+text(value.intro)+'</p><div class="onboarding-grid">'+value.groups.slice(0,4).map(group=>'<section class="onboarding-group"><h3>'+text(group.title)+'</h3><ul>'+ (Array.isArray(group.items)?group.items.slice(0,10).map(item=>'<li><span aria-hidden="true" class="check-mark">✓</span><div><b>'+text(item.title)+'</b><p>'+text(item.detail)+'</p></div></li>').join(''):'')+'</ul></section>').join('')+'</div><p class="onboarding-note">'+text(value.note)+'</p></section>';
}

function visualProposal(presentation, markdown) {
  const p = presentation || {};
  const comparisons = Array.isArray(p.comparisons) ? p.comparisons.slice(0,8) : [];
  const packages = Array.isArray(p.packages) ? p.packages.slice(0,5) : [];
  const priorities = Array.isArray(p.priorities) ? p.priorities.slice(0,4) : [];
  function mobileVisual(m) {
    if (!m || !['listing','products'].includes(m.type)) return '';
    if (m.type==='listing') {
      const photo=safeImage(m.image);
      return '<div class="mobile-visual mobile-listing"><div class="mobile-listing-domain"><b>'+text(m.brand)+'</b><span>'+text(m.address)+'</span></div><div class="mobile-listing-main"><div><strong>'+text(m.title)+'</strong><p>'+text(m.description)+'</p></div>'+(photo?'<img src="'+photo+'" alt="'+text(m.imageAlt)+'" loading="lazy">':'')+'</div>'+
        (Array.isArray(m.links)?'<div class="mobile-sitelinks">'+m.links.slice(0,4).map(v=>'<span>'+text(v)+'</span>').join('')+'</div>':'')+'</div>';
    }
    return '<div class="mobile-visual mobile-products">'+(Array.isArray(m.items)?m.items.slice(0,4).map(v=>{
      const photo=safeImage(v.image);return '<article class="mobile-product">'+(photo?'<img src="'+photo+'" alt="'+text(v.alt)+'" loading="lazy" decoding="async">':'')+'<b>'+text(v.title)+'</b><strong>'+text(v.price)+'</strong><span>'+text(v.seller)+'</span></article>';
    }).join(''):'')+'</div>';
  }
  function visualImage(source, alt, width, mobile) {
    const screenshot = safeImage(source);
    if (!screenshot) return '';
    const naturalWidth = Number.isInteger(width) && width >= 100 && width <= 2400 ? width : 880;
    const id = 'zoom-' + (++zoomCounter);
    const mobileMarkup=mobileVisual(mobile);
    return '<div class="zoom-figure'+(mobileMarkup?' has-mobile-visual':'')+'" id="'+id+'">'+(mobileMarkup?'<div class="mobile-reflow">'+mobileMarkup+'<a class="original-capture" href="#'+id+'-expanded">View original desktop image ↗</a></div>':'')+'<a class="visual-zoom" href="#'+id+'-expanded" aria-label="Enlarge '+text(alt)+'"><img src="'+screenshot+'" alt="'+text(alt)+'" loading="lazy" decoding="async" width="'+naturalWidth+'"><span>Tap to enlarge ↗</span></a><div class="zoom-overlay" id="'+id+'-expanded" role="region" aria-label="Enlarged illustration"><a class="zoom-close button" href="#'+id+'">Close larger view</a><div class="zoom-scroll">'+(mobileMarkup?'<div class="zoom-mobile-reflow">'+mobileMarkup+'<p class="small-note">Original desktop image (scaled to fit)</p></div>':'')+'<img src="'+screenshot+'" alt="'+text(alt)+'" loading="lazy" decoding="async" width="'+naturalWidth*2+'"></div></div></div>';
  }
  let zoomCounter=0;
  function evidence(card) {
    const screenshot = safeImage(card.image);
    return '<figure class="evidence"><span class="visual-label">' + (screenshot ? 'Current experience · actual capture' : 'Current discovery · verified context') + '</span>' +
      (screenshot ? visualImage(screenshot,card.alt,card.displayWidth,card.mobile) : '<p>' + text(card.evidence) + '</p>') +
      '<figcaption>' + text(card.caption || card.evidence) + '</figcaption></figure>';
  }
  function concept(card) {
    const screenshot = safeImage(card.conceptImage);
    return '<figure class="concept"><span class="visual-label">Design direction · mockup</span>' +
      (screenshot ? visualImage(screenshot,card.conceptAlt,card.conceptDisplayWidth,card.conceptMobile) : mockup(card.mock, p.art || {})) +
      '<figcaption>'+text(card.conceptCaption)+'</figcaption></figure>';
  }
  function comparison(card) {
    if (Array.isArray(card.pairs)) return card.pairs.slice(0,4).map(pair=>'<div class="visual-pair"><h4>'+text(pair.title)+'</h4><div class="compare-grid">'+evidence(pair)+concept(pair)+'</div></div>').join('');
    return '<div class="compare-grid'+(card.conceptOnly?' concept-only':'')+'">'+(card.conceptOnly?'':evidence(card))+concept(card)+'</div>';
  }
  return '<article class="proposal visual-proposal"><a class="back-link" href="/projects">← Projects</a><div class="pitch-hero"><p class="eyebrow">' + text(p.eyebrow) + '</p><h1>' + text(p.title) + '</h1><p class="pitch-lede">' + text(p.intro) + '</p>' +
    '<div class="priority-grid">' + priorities.map((item,index)=>'<div><span>0'+(index+1)+'</span><b>'+text(item.title)+'</b><p>'+text(item.detail)+'</p></div>').join('') + '</div><div class="pitch-actions">'+(p.primaryAction?'<a href="#section-1" class="button">'+text(p.primaryAction)+'</a>':'')+'<a href="#investment" class="button'+(p.primaryAction?' button-secondary':'')+'">View investment ↓</a></div></div>' +
    '<h2 class="pitch-heading">'+text(p.sectionHeading || 'What I’d improve')+'</h2>' + comparisons.map((card,index)=>'<section class="visual-card" id="section-'+(index+1)+'"><div class="visual-heading"><span class="visual-number">'+String(index+1).padStart(2,'0')+'</span><div><h3>'+text(card.title)+'</h3><p>'+text(card.summary)+'</p></div></div>'+comparison(card)+(card.note?'<p class="small-note">'+text(card.note)+'</p>':'')+'</section>').join('') +
    '<section class="investment" id="investment"><p class="eyebrow">Investment</p><h2>Choose your starting point.</h2><div class="package-grid">'+packages.map(item=>'<article class="package'+(item.highlight?' package-featured':'')+'"><h3>'+text(item.title)+'</h3><strong class="package-price">'+text(item.price)+'</strong><span>'+text(item.unit)+'</span><p>'+text(item.detail)+'</p></article>').join('')+'</div><p class="small-note">'+text(p.priceNote)+'</p></section>' + paymentTimeline(p.payments) + onboardingChecklist(p.onboarding) +
    '<section class="support-card"><p class="eyebrow">After launch</p><h2>'+text(p.supportTitle)+'</h2><p>'+text(p.supportIntro)+'</p><ul>'+ (Array.isArray(p.supportItems)?p.supportItems.slice(0,8).map(item=>'<li>'+text(item)+'</li>').join(''):'')+'</ul></section>' +
    '<details class="scope-details"><summary>Full project scope, timeline and terms</summary><div class="scope-content">'+proposal(markdown)+'</div></details><div class="proposal-next"><p>'+text(p.closing)+'</p>'+contactLinks(p.contact,p.discovery)+'</div></article>';
}

const headers = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self' data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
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
  return project ? { status:200, body:page(project.presentation ? visualProposal(project.presentation, project.markdown) : '<article class="proposal"><a class="back-link" href="/projects">← Projects</a><p class="eyebrow">Prepared for you</p>' + proposal(project.markdown) + '<p class="proposal-next"><a class="button" href="/#contact">Let’s talk about your project →</a></p></article>', 'Project proposal') } : { status: 403, body: gate(true) };
}

function handler(req, res) {
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
  let records = process.env.CLIENT_PROJECTS_JSON;
  // Optional private high-resolution proposal asset bundle from a prebuilt deployment.
  // This file must exist only inside the serverless function, never in static output or Git.
  if (req.method === 'POST') {
    try { records = readFileSync(join(__dirname, 'private-proposals.json'), 'utf8'); }
    catch (error) { if (error.code !== 'ENOENT') records = null; }
  }
  const result = handle(req.method, req.body, records);
  if (result.status === 405) res.setHeader('Allow', 'GET, HEAD, POST');
  res.status(result.status).send(req.method === 'HEAD' ? '' : result.body);
}
module.exports = handler;
module.exports.handle = handle;
module.exports.headers = headers;
