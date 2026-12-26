const test = require('node:test');
const assert = require('node:assert/strict');
const {handle, headers} = require('../api/projects.js');
const records = JSON.stringify([{code:'fixture',markdown:'# Confidential fixture\n\n## Scope\n\n- **Price**: $15\n- <script>alert(1)</script>'},{code:'other',markdown:'# Different recipient'}]);
test('GET and HEAD do not leak proposal or code',()=> {for(const method of ['GET','HEAD']){const r=handle(method,null,records);assert.equal(r.status,200);assert.match(r.body,/Project code/);assert.doesNotMatch(r.body,/Confidential fixture|Different recipient|fixture/);}});
test('bad or missing codes are indistinguishable',()=> {for(const code of ['', 'wrong', ['fixture'], 'fixture<script>', undefined]){const r=handle('POST',{code},records);assert.equal(r.status,403);assert.doesNotMatch(r.body,/Confidential fixture|Different recipient/);}});
test('POST works for a matching form string and parsed body, case insensitive',()=>{for(const body of ['code=FIXTURE',{code:'fixture ' }]){const r=handle('POST',body,records);assert.equal(r.status,200);assert.match(r.body,/Confidential fixture/);assert.match(r.body,/<strong>Price<\/strong>/);assert.doesNotMatch(r.body,/<script>|Different recipient/);}});
test('other code only gets own proposal',()=>{const r=handle('POST',{code:'other'},records);assert.match(r.body,/Different recipient/);assert.doesNotMatch(r.body,/Confidential fixture/);});
test('fails closed without data and rejects non-form methods',()=>{assert.equal(handle('POST',{code:'fixture'},'invalid').status,403);assert.equal(handle('PUT',null,records).status,405);});
test('proposal is not cached or indexed, no cross-origin resources',()=>{assert.match(headers['Cache-Control'],/no-store/);assert.match(headers['X-Robots-Tag'],/noindex/);assert.match(headers['Content-Security-Policy'],/frame-ancestors 'none'/);});
test('visual proposal is gated, escapes content and rejects arbitrary image URLs',()=>{
 const visual = JSON.stringify([{code:'fixture',markdown:'# Full terms',presentation:{title:'<script>private</script>',comparisons:[{image:'https://outside.test/a.webp',mock:{title:'<img>'},evidence:'Current observation'}],packages:[]}}]);
 assert.doesNotMatch(handle('GET',null,visual).body,/Current observation/);
 assert.doesNotMatch(handle('POST',{code:'wrong'},visual).body,/Current observation/);
 const body=handle('POST',{code:'fixture'},visual).body;
 assert.match(body,/&lt;script&gt;private/);
 assert.match(body,/Current observation/);
 assert.match(body,/<details/);
 assert.doesNotMatch(body,/https:\/\/outside\.test|<script>/);
});
test('contact details appear only for the matching proposal, valid email/telephone links',()=>{
 const visual=JSON.stringify([{code:'fixture',markdown:'# Full terms',presentation:{title:'Fixture',contact:{email:'owner@example.test',phone:'+15550001234',phoneLabel:'555.000.1234'}}}]);
 const body=handle('POST',{code:'fixture'},visual).body;
 assert.match(body,/href="mailto:owner@example.test"/);
 assert.match(body,/href="tel:\+15550001234"/);
 assert.match(body,/555\.000\.1234/);
 assert.doesNotMatch(body,/href="\/#contact"/);
 assert.doesNotMatch(handle('GET',null,visual).body,/owner@example.test|555\.000\.1234/);
 assert.doesNotMatch(handle('POST',{code:'wrong'},visual).body,/owner@example.test|555\.000\.1234/);
 const malformed=JSON.stringify([{code:'fixture',markdown:'# Terms',presentation:{contact:{email:'bad"onclick="alert(1)',phone:'javascript:alert(1)'}}}]);
 assert.doesNotMatch(handle('POST',{code:'fixture'},malformed).body,/onclick|javascript:alert/);
});
test('compressed secret is supported, invalid compression fails closed, timeline is private and escaped',()=>{
 const {gzipSync}=require('node:zlib');
 const data=JSON.stringify([{code:'fixture',markdown:'# Terms',presentation:{title:'Fixture',payments:{title:'Payment plan',milestones:[{title:'Start',when:'Scope <approved>',amount:'$500'}],total:'$500'}}}]);
 const compressed='gzip:'+gzipSync(data).toString('base64');
 const body=handle('POST',{code:'fixture'},compressed).body;
 assert.match(body,/Payment plan/);
 assert.match(body,/Scope &lt;approved&gt;/);
 assert.match(body,/\$500/);
 assert.doesNotMatch(handle('GET',null,compressed).body,/Payment plan/);
 assert.equal(handle('POST',{code:'fixture'},'gzip:invalid').status,403);
});
test('onboarding checklist remains gated and escapes project-specific instructions',()=>{
 const visual=JSON.stringify([{code:'fixture',markdown:'# Terms',presentation:{onboarding:{title:'Get started',groups:[{title:'Access',items:[{title:'Shop platform',detail:'<img src=x onerror=alert(1)>'}]}],note:'No passwords'}}}]);
 const body=handle('POST',{code:'fixture'},visual).body;
 assert.match(body,/id="getting-started"/);
 assert.match(body,/Shop platform/);
 assert.match(body,/&lt;img src=x/);
 assert.doesNotMatch(body,/<img src=x/);
 assert.doesNotMatch(handle('GET',null,visual).body,/Shop platform/);
});
test('app-first sections, paired images, zoom, CTA and stop credit stay gated',()=>{
 const data='data:image/webp;base64,AA==';
 const visual=JSON.stringify([{code:'fixture',markdown:'# Terms',presentation:{
   title:'App first',primaryAction:'See app',comparisons:[{title:'App',conceptOnly:true,conceptImage:data,conceptAlt:'Concept app',conceptDisplayWidth:390},
   {title:'Search',pairs:[{title:'Listing',image:data,alt:'Real listing',conceptImage:data,conceptAlt:'Mockup listing',displayWidth:876,conceptDisplayWidth:876},
   {title:'Products',image:data,alt:'Real products',conceptImage:data,conceptAlt:'Mockup products'}]}],
   packages:[{title:'Apps'},{title:'Complete'},{title:'Website'}],
   payments:{title:'Payment plan',milestones:[{title:'Start',amount:'$500'}],stopNote:'Refund or credit $500'},
   contact:{email:'owner@example.test',phone:'+15550001234'},discovery:{label:'Start discovery',subject:'Start & discovery'}}}]);
 const body=handle('POST',{code:'fixture'},visual).body;
 assert.match(body,/href="#section-1"/);assert.match(body,/id="section-1"/);
 assert.ok(body.indexOf('Concept app')<body.indexOf('Real listing'));
 assert.ok(body.indexOf('Real listing')<body.indexOf('Mockup listing'));
 assert.ok(body.indexOf('Listing')<body.indexOf('Products'));
 assert.match(body,/href="#zoom-1-expanded"/);assert.match(body,/id="zoom-1-expanded"/);
 assert.match(body,/Current experience · actual capture/);assert.match(body,/Design direction · mockup/);
 assert.match(body,/Refund or credit \$500/);
 assert.match(body,/mailto:owner@example.test\?subject=Start%20%26%20discovery/);
 for(const r of [handle('GET',null,visual),handle('POST',{code:'wrong'},visual)]) assert.doesNotMatch(r.body,/Concept app|zoom-1-expanded|Real listing|Refund or credit|owner@example.test|data:image/);
});
test('semantic mobile reflow of paired evidence remains gated and escapes values',()=>{
 const img='data:image/webp;base64,AA==',visual=JSON.stringify([{code:'fixture',markdown:'# Terms',presentation:{sectionHeading:'Build and fix',comparisons:[{title:'Google',pairs:[{title:'Listing',image:img,alt:'Original',mobile:{type:'listing',brand:'<script>',address:'shop.example',title:'Readable result',description:'Text',image:'https://bad.example/a.png'},conceptImage:img,conceptMobile:{type:'products',items:[{title:'Product',seller:'Brand shop',price:'$12.99',image:img,alt:'Product'}]}}]}]}}]);
 const r=handle('POST',{code:'fixture'},visual);
 assert.match(r.body,/Build and fix/);assert.match(r.body,/mobile-listing/);assert.match(r.body,/mobile-products/);assert.match(r.body,/Readable result/);assert.match(r.body,/View original desktop image/);assert.match(r.body,/&lt;script&gt;/);assert.doesNotMatch(r.body,/<script>|https:\/\/bad\.example/);
 for(const q of [handle('GET',null,visual),handle('POST',{code:'wrong'},visual)])assert.doesNotMatch(q.body,/Readable result|Brand shop|data:image/);
});

const sessionSecret='a1'.repeat(32), nowSeconds=1800000000;
function withSession(extra={}) { return {sessionSecret, nowSeconds, ...extra}; }
function cookiePair(response) { return response.headers['Set-Cookie'].split(';')[0]; }
test('valid POST redirects to a clean URL, then GET and refresh use only the signed project cookie',()=>{
 const post=handle('POST',{code:'FiXtUrE'},records,withSession());
 assert.equal(post.status,303);assert.equal(post.body,'');assert.equal(post.headers.Location,'/projects');
 assert.match(post.headers['Set-Cookie'],/^__Secure-projects_session=v1\./);
 for(const attr of ['Path=/projects','HttpOnly','Secure','SameSite=Lax','Max-Age=43200'])assert.ok(post.headers['Set-Cookie'].includes('; '+attr));
 assert.doesNotMatch(post.headers['Set-Cookie'],/fixture|other/);
 const cookie=cookiePair(post);
 for(let i=0;i<2;i++){
  const r=handle('GET',null,records,withSession({cookie}));
  assert.equal(r.status,200);assert.match(r.body,/Confidential fixture/);
  assert.doesNotMatch(r.body,/Different recipient/);assert.match(r.body,/href="\/projects\?switch=1"/);
 }
 assert.doesNotMatch(handle('GET',null,records,withSession()).body,/Confidential fixture/);
});
test('sessions cannot be forged, extended, reused after project removal or key rotation, or trusted without key',()=>{
 const cookie=cookiePair(handle('POST',{code:'fixture'},records,withSession()));
 const [prefix,expiry,id,sig]=cookie.split('.');
 const flip=s=> (s[0]==='a'?'b':'a')+s.slice(1);
 const others=[
  withSession({cookie:prefix+'.'+expiry+'.'+id+'.'+flip(sig)}),
  withSession({cookie:prefix+'.'+expiry+'.'+flip(id)+'.'+sig}),
  withSession({cookie:prefix+'.'+(Number(expiry)+1)+'.'+id+'.'+sig}),
  withSession({cookie,nowSeconds:nowSeconds+43200}),
  withSession({cookie,sessionSecret:'b2'.repeat(32)}),
  withSession({cookie,sessionSecret:undefined}),
  withSession({cookie,sessionSecret:'weak'}),
  withSession({cookie:cookie+'; '+cookie}),
 ];
 for(const opts of others)assert.doesNotMatch(handle('GET',null,records,opts).body,/Confidential fixture|Different recipient/);
 assert.doesNotMatch(handle('GET',null,JSON.stringify([{code:'other',markdown:'# Different recipient'}]),withSession({cookie})).body,/Confidential fixture|Different recipient/);
});
test('another project cookie only grants the matching code, wrong code and switch project clear cookies',()=>{
 const cookie=cookiePair(handle('POST',{code:'other'},records,withSession()));
 const other=handle('GET',null,records,withSession({cookie}));
 assert.match(other.body,/Different recipient/);assert.doesNotMatch(other.body,/Confidential fixture/);
 const wrong=handle('POST',{code:'bad'},records,withSession({cookie}));
 assert.equal(wrong.status,403);assert.match(wrong.headers['Set-Cookie'],/Max-Age=0/);assert.doesNotMatch(wrong.body,/Different recipient/);
 const logout=handle('GET',null,records,withSession({cookie,switchProject:true}));
 assert.match(logout.body,/Project code/);assert.match(logout.headers['Set-Cookie'],/Max-Age=0/);assert.doesNotMatch(logout.body,/Different recipient/);
 assert.match(handle('POST',{code:'fixture'},records,withSession({sessionSecret:'short'})).body,/Confidential fixture/);
 assert.equal(handle('PUT',null,records,withSession({cookie})).status,405);
 assert.doesNotMatch(handle('HEAD',null,records,withSession({cookie})).body,/Different recipient/);
});
test('all five priority anchors are present and numbered, nested scope has one h1, primary captures decode eagerly',()=>{
 const img='data:image/webp;base64,AA==';
 const visual=JSON.stringify([{code:'fixture',markdown:'# Full terms\n## Scope',presentation:{title:'Project',priorities:Array.from({length:5},(_,i)=>({title:'Priority '+(i+1)})),comparisons:Array.from({length:5},(_,i)=>({title:'Area '+(i+1),image:img,alt:'Capture '+(i+1),conceptImage:img})),payments:{milestones:[{title:'Start',amount:'$500'}],stopNote:'Stop notice',alternatives:[{title:'Alternative'}]}}}]);
 const body=handle('POST',{code:'fixture'},visual).body;
 assert.match(body,/data-count="5"/);
 for(let i=1;i<=5;i++){
  assert.ok(body.includes('<span>0'+i+'</span><b><a href="#section-'+i+'">Priority '+i));
  assert.ok(body.includes('id="section-'+i+'"'));
 }
 assert.equal((body.match(/<h1>/g)||[]).length,1);
 assert.match(body,/<h2>Full terms<\/h2><section class="proposal-card"><h3>Scope<\/h3>/);
 assert.match(body,/alt="Capture 5" loading="eager" decoding="sync"/);
 assert.ok(body.indexOf('Stop notice')<body.indexOf('Payment schedule for website-only or apps-only'));
});

test('request adapter passes cookie and redirect headers, clears on switch and never returns HEAD bytes',()=>{
 const handler=require('../api/projects.js');
 const priorData=process.env.CLIENT_PROJECTS_JSON,priorKey=process.env.PROJECTS_SESSION_SECRET;
 try{
  process.env.CLIENT_PROJECTS_JSON=records;
  process.env.PROJECTS_SESSION_SECRET=sessionSecret;
  function request(method,body,cookie,query={}){
   const result={headers:{}};
   const res={setHeader(k,v){result.headers[k]=v;},status(code){result.status=code;return this;},send(html){result.body=html;}};
   handler({method,body,headers:{cookie},query},res);return result;
  }
  const post=request('POST',{code:'fixture'});
  assert.equal(post.status,303);assert.equal(post.headers.Location,'/projects');
  assert.match(post.headers['Cache-Control'],/no-store/);
  const cookie=cookiePair(post);
  assert.match(request('GET',null,cookie).body,/Confidential fixture/);
  assert.doesNotMatch(request('GET',null).body,/Confidential fixture/);
  assert.equal(request('HEAD',null,cookie).body,'');
  const logout=request('GET',null,cookie,{switch:'1'});
  assert.match(logout.headers['Set-Cookie'],/Max-Age=0/);assert.match(logout.body,/Project code/);
  assert.equal(request('PUT',null,cookie).headers.Allow,'GET, HEAD, POST');
 }finally{
  if(priorData===undefined)delete process.env.CLIENT_PROJECTS_JSON;else process.env.CLIENT_PROJECTS_JSON=priorData;
  if(priorKey===undefined)delete process.env.PROJECTS_SESSION_SECRET;else process.env.PROJECTS_SESSION_SECRET=priorKey;
 }
});
