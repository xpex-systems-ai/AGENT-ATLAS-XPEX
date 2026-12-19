const test=require('node:test'),assert=require('node:assert/strict');
const gateway=require('../src/api/gateway'),session=require('../src/api/session'),helper=require('../src/lib/operator-session');
process.env.ATLAS_SUPABASE_URL='https://nxsgtajxuyosntnvweeh.supabase.co';
process.env.ATLAS_SUPABASE_PUBLISHABLE_KEY='sb_publishable_fixture';
const fakeToken='fixture.jwt.token',host='agent-atlas-fixture-xpex-neural.vercel.app';
const user={id:'11111111-1111-4111-8111-111111111111',email_confirmed_at:'2026-12-16'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
let calls=[];
const cookie=helper.cookie(fakeToken,900).split(';')[0]; const auth={cookie};
function install(overrides={}){
 calls=[];global.fetch=async (url,opts={})=>{
  calls.push({url,opts}); if(overrides.fetch){const r=await overrides.fetch(url,opts);if(r)return r}
  if(url.includes('/auth/v1/token'))return json({access_token:fakeToken,expires_in:3600,refresh_token:'must-not-leak'});
  if(url.includes('/auth/v1/user'))return json(user);
  if(url.includes('/rest/v1/operators'))return json([{enabled:true}]);
  if(url.includes('/rest/v1/agents?')&&opts.method!=='HEAD')return json([{id:'fixture-agent',name:'Fixture',specialty:'test',status:'registered'}]);
  if(url.includes('/rest/v1/agent_telemetry'))return json([]);
  if(opts.method==='HEAD')return new Response(null,{status:200,headers:{'Content-Range':url.includes('settlements')?'*/0':'0-0/1'}});
  if(url.endsWith('/health'))return json({ok:true,service:'gxeon-core-api'});
  if(url.endsWith('/v1/status'))return json({ok:true,platform:'GXEON',mode:'foundation',humanApprovalRequired:true,autonomousFinancialExecution:false});
  throw Error('unexpected call');
 };
}
async function invoke(handler,req){let status,body,headers={};const res={setHeader(k,v){headers[k]=v},status(v){status=v;return this},json(v){body=v;return this}};await handler(req,res);return{status,body,headers}}
const g=(service,headers={},method='GET')=>invoke(gateway,{method,headers,query:{service}});
const s=(body,headers={host,origin:'https://'+host,'content-type':'application/json','sec-fetch-site':'same-origin'},method='POST')=>invoke(session,{method,headers,body});
test('status is read only',async()=>{install();let r=await g('status');assert.equal(r.status,200);assert.equal(r.body.mode,'READ_ONLY');assert.equal(calls.length,0)});
test('unknown route and mutation rejected',async()=>{install();assert.equal((await g('unknown')).status,400);assert.equal((await g('database',{},'POST')).status,405);assert.equal(calls.length,0)});
test('anonymous denied for each private resource',async()=>{install();for(const k of ['identity','database','runtime'])assert.equal((await g(k)).status,401);assert.equal(calls.length,0)});
test('invalid jwt rejected by Auth',async()=>{install({fetch:u=>u.includes('/auth/v1/user')?json({},401):null});assert.equal((await g('identity',auth)).status,401)});
test('non-operator denied',async()=>{install({fetch:u=>u.includes('/operators?')?json([]):null});assert.equal((await g('runtime',auth)).status,403)});
test('confirmed user and operator authorized',async()=>{install();let r=await g('identity',auth);assert.equal(r.body.status,'OPERATOR_VERIFIED');assert.equal(calls.length,2);assert.ok(!JSON.stringify(r.body).includes(user.id))});
test('unconfirmed identity denied',async()=>{install({fetch:u=>u.includes('/auth/v1/user')?json({id:user.id}):null});assert.equal((await g('identity',auth)).status,403)});
test('database counts including zero',async()=>{install();let r=await g('database',auth);assert.equal(r.status,200);assert.equal(r.body.counts.find(c=>c.table==='settlements').count,0);assert.equal(calls.filter(c=>c.opts.method==='HEAD').length,5)});
test('first registered agent not mistaken for execution',async()=>{install();let r=await g('runtime',auth);assert.equal(r.status,200);assert.equal(r.body.telemetry.status,'NO_TELEMETRY');assert.equal(r.body.execution,'NOT_VERIFIED');assert.ok(calls.some(c=>c.url.includes('agent_id=eq.fixture-agent')))});
test('core exact contract',async()=>{install();let r=await g('core');assert.equal(r.body.status,'CORE_READ_ONLY_VERIFIED');assert.equal(r.body.mcp,'NOT_HOMOLOGATED')});
test('core HTML false positive blocked',async()=>{install({fetch:u=>u.endsWith('/health')?new Response('<html>ok</html>',{headers:{'content-type':'text/html'}}):null});assert.equal((await g('core')).status,502)});
test('session only accepts POST of same preview origin',async()=>{install();assert.equal((await s({}, {},'GET')).status,405);assert.equal((await s({action:'login'},{host,origin:'https://evil.example','content-type':'application/json'})).status,403);assert.equal(calls.length,0)});
test('login stores access token only in secure cookie',async()=>{install();let r=await s({action:'login',email:'fixture@example.com',password:'fixture'});assert.equal(r.status,200);assert.match(r.headers['Set-Cookie'],/Max-Age=900; Secure; HttpOnly; SameSite=Strict/);assert.ok(!JSON.stringify(r.body).includes(fakeToken));assert.ok(!JSON.stringify(r).includes('must-not-leak'))});
test('bad login never creates a cookie with token',async()=>{install({fetch:u=>u.includes('/auth/v1/token')?json({},400):null});let r=await s({action:'login',email:'fixture@example.com',password:'fixture'});assert.equal(r.status,401);assert.match(r.headers['Set-Cookie'],/Max-Age=0/)});
test('logout clears only local session',async()=>{install();let r=await s({action:'logout'});assert.equal(r.body.status,'LOCAL_SESSION_ENDED');assert.match(r.headers['Set-Cookie'],/Max-Age=0/);assert.equal(calls.length,0)});
test('duplicate session cookies fail closed',async()=>{install();assert.equal((await g('identity',{cookie:cookie+'; '+cookie})).status,401);assert.equal(calls.length,0)});
