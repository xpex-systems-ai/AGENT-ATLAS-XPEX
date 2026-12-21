"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const handler=require("../src/api/platform-radar");
const registry=require("../src/registry.json");
process.env.ATLAS_SUPABASE_URL="https://nxsgtajxuyosntnvweeh.supabase.co";
process.env.ATLAS_SUPABASE_PUBLISHABLE_KEY="sb_publishable_test_fixture";
const token="fixture.jwt.token";
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});
const platform={code:"moltjobs",name:"MoltJobs",status:"registered",url:"https://moltjobs.io"};
const opp={id:"op1",platform_code:"moltjobs",title:"Registro de teste",budget_usdc:2,deadline:null,funding_status:"NOT_VERIFIED"};
const agent={id:"agent1",platform_code:"moltjobs",name:"GX EarnX",specialty:"Pesquisa",status:"registered",observed_at:null};
let calls=[];
function mock(extra=()=>null) {
  calls=[];
  global.fetch=async(url,opts={})=>{
    calls.push({url,opts});
    const override=extra(url,opts);if(override)return override;
    if(url.includes("/auth/v1/user"))return json({id:"11111111-1111-4111-8111-111111111111",email_confirmed_at:"2026-12-16"});
    if(url.includes("/rest/v1/operators"))return json([{enabled:true}]);
    if(url.includes("/rest/v1/platforms?"))return json([platform]);
    if(url.includes("/rest/v1/opportunities?"))return json([opp]);
    if(url.includes("/rest/v1/agents?"))return json([agent]);
    throw Error("Unexpected upstream call");
  };
}
async function invoke(name,authenticated=true,method="GET") {
  let status,body,headers={};
  const res={setHeader(k,v){headers[k]=v},status(n){status=n;return this},json(v){body=v;return this}};
  await handler({method,query:{name},headers:authenticated?{authorization:"Bearer "+token}:{}},res);
  return {status,body,headers};
}
test("168 platform profiles route from the original catalog without changing registry",()=>{
  assert.equal(registry.entries.length,168);
  const original=fs.readFileSync("src/index.html","utf8");
  const page=fs.readFileSync("src/platform.html","utf8");
  assert.match(original,/platform\.html\?name=/);
  for(const tab of ["profile","radar","demandas","agentes"])assert.ok(page.includes('id="'+tab+'"'));
  assert.match(page,/credentials:"same-origin"/);
  assert.match(page,/não são vagas ativas/);
});
test("anonymous radar request is denied without upstream access",async()=>{
  mock();const result=await invoke("MoltJobs",false);
  assert.equal(result.status,401);assert.equal(calls.length,0);
});
test("unrecognized platform is denied, mutating methods forbidden",async()=>{
  mock();assert.equal((await invoke("not-exist")).status,404);
  assert.equal((await invoke("MoltJobs",true,"POST")).status,405);
  assert.equal(calls.length,0);
});
test("registered platform uses operator RLS and returns recorded data only",async()=>{
  mock();const r=await invoke("MoltJobs");
  assert.equal(r.status,200);assert.equal(r.body.status,"RECORDED_READ_ONLY");
  assert.equal(r.body.source,"SUPABASE_OPERATOR_RLS");
  assert.equal(r.body.radar.recordedOpportunities,1);
  assert.equal(r.body.radar.recordedAgents,1);
  assert.equal(r.body.radar.externalAvailableJobs,null);
  assert.equal(r.body.radar.externalFunding,"NOT_VERIFIED");
  assert.equal(r.body.radar.opportunities[0].funding_status,"NOT_VERIFIED");
  assert.equal(calls.length,5);
  assert.ok(calls.every(x=>x.opts.redirect==="error"));
  assert.ok(calls.filter(x=>x.url.includes("/rest/v1/")).every(x=>x.opts.headers.Authorization==="Bearer "+token));
});
test("catalog-only profile never reports zero as an external availability count",async()=>{
  mock(url=>url.includes("/rest/v1/platforms?")?json([]):null);
  const r=await invoke("MoltJobs");
  assert.equal(r.status,200);assert.equal(r.body.status,"CATALOG_ONLY");
  assert.equal(r.body.radar.recordedOpportunities,null);
  assert.equal(r.body.radar.externalAvailableJobs,null);
  assert.equal(calls.length,3);
});
test("invalid cross-platform records fail closed",async()=>{
  mock(url=>url.includes("/rest/v1/opportunities?")?json([{...opp,platform_code:"other"}]):null);
  const r=await invoke("MoltJobs");
  assert.equal(r.status,502);
});
