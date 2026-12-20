const test=require("node:test"),assert=require("node:assert/strict"),crypto=require("node:crypto"),fs=require("node:fs");
const handler=require("../src/api/agent");
const registry=require("../src/registry.json");
process.env.ATLAS_SUPABASE_URL="https://nxsgtajxuyosntnvweeh.supabase.co";
process.env.ATLAS_SUPABASE_PUBLISHABLE_KEY="sb_publishable_test_fixture";
const token="fixture.jwt.token",auth={authorization:"Bearer "+token},cookie={cookie:"__Host-atlas_operator="+token};
const user={id:"11111111-1111-4111-8111-111111111111",email_confirmed_at:"2026-12-16"};
const agent={id:"a1",platform_code:"p",name:"Fixture",specialty:"test",status:"registered",observed_at:null};
const opp={id:"o1",platform_code:"p",title:"Fixture",budget_usdc:1,deadline:null,funding_status:"unverified"};
const evidence={id:"e1",review_status:"pending",created_at:"2026-12-16T00:00:00Z"};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json"}});
let calls=[];
function install(override=()=>null){
 calls=[];
 global.fetch=async(url,opts={})=>{
  calls.push({url,opts});
  const result=await override(url,opts);if(result)return result;
  if(url.includes("/auth/v1/user"))return json(user);
  if(url.includes("/rest/v1/operators"))return json([{enabled:true}]);
  if(opts.method==="HEAD")return new Response(null,{status:200,headers:{"Content-Range":"0-0/1"}});
  if(url.includes("/rest/v1/agents?"))return json([agent]);
  if(url.includes("/rest/v1/opportunities?"))return json([opp]);
  if(url.includes("/rest/v1/evidence?"))return json([{...evidence,details:"must-not-leak",source_url:"must-not-leak"}]);
  if(url.includes("/rest/v1/agent_telemetry"))return json([]);
  if(url.endsWith("/health"))return json({ok:true,service:"gxeon-core-api"});
  if(url.endsWith("/v1/status"))return json({ok:true,platform:"GXEON",mode:"foundation",humanApprovalRequired:true,autonomousFinancialExecution:false});
  throw Error("Unexpected upstream request");
 };
}
async function invoke(action,params={},headers={},method="GET"){
 let status,body,outputHeaders={};
 const res={setHeader(k,v){outputHeaders[k]=v},status(v){status=v;return this},json(v){body=v;return this}};
 await handler({method,headers,query:{action,...params}},res);
 return {status,body,headers:outputHeaders};
}
test("Registry blob is unchanged from Genesis 004",()=>{
 const b=fs.readFileSync("src/registry.json");
 assert.equal(crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex"),"80d54b9c516f1f49e7c2842703184550b39ae47c");
 assert.equal(registry.entries.length,168);
});
test("capabilities match contract; no upstream requests",async()=>{
 install();const a=await invoke("atlas.capabilities"),b=await invoke("atlas.contract");
 assert.equal(a.status,200);assert.equal(b.status,200);assert.equal(a.body.version,"1.0.0");
 assert.deepEqual(a.body.actions,b.body.actions);assert.equal(a.body.actions.length,12);
 assert.equal(a.body.unavailable.dispatch,"DISABLED");assert.equal(b.body.unavailable.nexus,"NOT_HOMOLOGATED");
 assert.equal(b.body.method,"GET");assert.equal(calls.length,0);assert.equal(a.headers["Cache-Control"],"no-store");
});
test("pagination is bounded and deterministic across pages",async()=>{
 install();const a=await invoke("atlas.discover",{limit:"2"}),b=await invoke("atlas.discover",{limit:"2",offset:"2"});
 assert.equal(a.status,200);assert.equal(a.body.total,168);assert.equal(a.body.pagination.nextOffset,2);
 assert.deepEqual([...a.body.items,...b.body.items],registry.entries.slice(0,4));
 const last=await invoke("atlas.discover",{offset:"167",limit:"50"});assert.equal(last.body.items.length,1);assert.equal(last.body.pagination.nextOffset,null);assert.equal(calls.length,0);
});
test("search and accented category filter",async()=>{
 install();const a=await invoke("atlas.discover",{q:"moltjobs",category:"trabalho"});assert.equal(a.body.total,1);assert.equal(a.body.items[0].name,"MoltJobs");
 const b=await invoke("atlas.discover",{category:"inteligencia"});assert.ok(b.body.total>0);assert.ok(b.body.items.every(x=>x.category==="Inteligência"));
});
test("exact inspect preserves editorial status and rejects missing record",async()=>{
 install();const a=await invoke("atlas.inspect",{name:"moltjobs"});assert.equal(a.status,200);assert.deepEqual(a.body.item,registry.entries.find(x=>x.name==="MoltJobs"));assert.equal(a.body.item.funding,"NOT_VERIFIED");
 assert.equal((await invoke("atlas.inspect",{name:"no-such-item"})).status,404);assert.equal((await invoke("atlas.inspect")).status,400);
});
test("rejects unknown actions, duplicates, extra parameters and injection",async()=>{
 install();for(const [a,p] of [["atlas.dispatch",{}],["constructor",{}],[["atlas.discover","atlas.discover"],{}],["atlas.discover",{limit:["1","2"]}],["atlas.discover",{url:"https://example.com"}],["atlas.agents",{select:"*"}],["atlas.inspect",{name:"x".repeat(201)}],["atlas.core",{url:"https://example.com"}]])assert.equal((await invoke(a,p)).status,400);
 assert.equal(calls.length,0);
});
test("invalid pagination rejected",async()=>{
 install();for(const params of [{limit:"0"},{limit:"51"},{limit:"1e1"},{limit:"01"},{offset:"-1"},{offset:"10001"},{offset:"1.1"}])assert.equal((await invoke("atlas.discover",params)).status,400);
 assert.equal((await invoke("atlas.agents",{limit:"999"})).status,400);assert.equal(calls.length,0);
});
test("mutating methods fail before all upstream work",async()=>{
 install();for(const method of ["POST","PUT","DELETE","PATCH","OPTIONS"]){const a=await invoke("atlas.agents",{},auth,method);assert.equal(a.status,405);assert.equal(a.headers.Allow,"GET")}assert.equal(calls.length,0);
});
test("every protected action denies anonymous callers",async()=>{
 install();for(const a of ["atlas.identity","atlas.snapshot","atlas.runtime","atlas.agents","atlas.opportunities","atlas.evidence"])assert.equal((await invoke(a)).status,401);assert.equal(calls.length,0);
});
test("invalid token rejected, disabled operator denied before data read",async()=>{
 install(()=>null);assert.equal((await invoke("atlas.agents",{},{authorization:"Bearer invalid"})).status,401);assert.equal(calls.length,0);
 install(url=>url.includes("/rest/v1/operators")?json([]):null);assert.equal((await invoke("atlas.agents",{},auth)).status,403);assert.equal(calls.length,2);
});
test("upstream auth 401 and no database query",async()=>{
 install(url=>url.includes("/auth/v1/user")?json({},401):null);assert.equal((await invoke("atlas.evidence",{},auth)).status,401);assert.equal(calls.length,1);
});
test("protected agents list uses operator RLS, exact fields, bounded page",async()=>{
 install();const a=await invoke("atlas.agents",{offset:"2",limit:"1"},auth);
 assert.equal(a.status,200);assert.equal(a.body.source,"SUPABASE_OPERATOR_RLS");assert.deepEqual(a.body.items,[agent]);
 assert.equal(calls.length,3);const call=calls[2],url=new URL(call.url);
 assert.equal(url.pathname,"/rest/v1/agents");assert.equal(url.searchParams.get("select"),"id,platform_code,name,specialty,status,observed_at");assert.equal(url.searchParams.get("offset"),"2");assert.equal(url.searchParams.get("limit"),"2");
 assert.equal(call.opts.method,"GET");assert.equal(call.opts.headers.Authorization,auth.authorization);assert.equal(call.opts.redirect,"error");assert.ok(!JSON.stringify(a.body).includes(token));
});
test("opportunity funding is recorded only, cookie accepted",async()=>{
 install();const a=await invoke("atlas.opportunities",{},cookie);assert.equal(a.status,200);assert.deepEqual(a.body.items,[opp]);assert.match(a.body.note,/not independently verified/);
});
test("evidence only returns metadata even if upstream returns extra fields",async()=>{
 install();const a=await invoke("atlas.evidence",{},auth);assert.equal(a.status,200);assert.deepEqual(a.body.items,[evidence]);assert.ok(!JSON.stringify(a.body).includes("must-not-leak"));
});
test("malformed upstream fails closed",async()=>{
 for(const value of [{data:[agent]},[{...agent,id:null}],[{...agent,name:{secret:"x"}}],Array(3).fill(agent),[{id:"a"}]]){
  install(url=>url.includes("/rest/v1/agents?")?json(value):null);
  assert.equal((await invoke("atlas.agents",{limit:"1"},auth)).status,502);
 }
});
test("pagination rejects overlong result and sets nextOffset using lookahead",async()=>{
 install(url=>url.includes("/rest/v1/agents?")?json([agent,{...agent,id:"a2"}]):null);
 const a=await invoke("atlas.agents",{limit:"1",offset:"1"},auth);assert.equal(a.body.items.length,1);assert.equal(a.body.pagination.nextOffset,2);
});
test("upstream error payload never exposed",async()=>{
 install(url=>url.includes("/rest/v1/agents?")?json({message:"secret fixture"},403):null);
 const a=await invoke("atlas.agents",{},auth);assert.equal(a.status,502);assert.ok(!JSON.stringify(a.body).includes("secret fixture"));
});
test("delegated contracts preserve existing gateway and runtime limitations",async()=>{
 install();assert.equal((await invoke("atlas.gateway")).body.mode,"READ_ONLY");
 assert.equal((await invoke("atlas.identity",{},auth)).body.status,"OPERATOR_VERIFIED");
 const s=await invoke("atlas.snapshot",{},auth);assert.equal(s.body.counts.length,5);
 const r=await invoke("atlas.runtime",{},auth);assert.equal(r.body.telemetry.status,"NO_TELEMETRY");assert.equal(r.body.execution,"NOT_VERIFIED");
 const c=await invoke("atlas.core");assert.equal(c.body.status,"CORE_READ_ONLY_VERIFIED");assert.equal(c.body.mcp,"NOT_HOMOLOGATED");
});
