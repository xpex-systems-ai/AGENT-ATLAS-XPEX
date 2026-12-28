"use strict";
const {test}=require("node:test"), assert=require("node:assert/strict");
const handler=require("../src/api/platform-radar");
process.env.ATLAS_SUPABASE_URL="https://nxsgtajxuyosntnvweeh.supabase.co";
process.env.ATLAS_SUPABASE_PUBLISHABLE_KEY="sb_publishable_fixture";
const platform={code:"moltjobs",name:"MoltJobs",status:"registered",url:"https://moltjobs.io"};
const opp={id:"op1",platform_code:"moltjobs",title:"Fixture",budget_usdc:2,deadline:null,funding_status:"NOT_VERIFIED"};
const agent={id:"a1",platform_code:"moltjobs",name:"Fixture",specialty:"test",status:"registered",observed_at:null};
const json=x=>new Response(JSON.stringify(x),{headers:{"Content-Type":"application/json"}});
async function invoke(changes={}){
 global.fetch=async url=>{
  if(url.includes("/auth/v1/user"))return json({id:"11111111-1111-4111-8111-111111111111",email_confirmed_at:"2026-12-16"});
  if(url.includes("/operators?"))return json([{enabled:true}]);
  if(url.includes("/platforms?"))return json([changes.platform??platform]);
  if(url.includes("/opportunities?"))return json(changes.opportunities??[opp]);
  if(url.includes("/agents?"))return json(changes.agents??[agent]);
  throw Error("unexpected fixture request");
 };
 let code,body;
 await handler({method:"GET",query:{name:"MoltJobs"},headers:{authorization:"Bearer fixture.jwt.token"}},{setHeader(){},status(n){code=n;return this},json(b){body=b;return this}});
 return {code,body};
}
test("radar never forwards unsolicited fields returned by an upstream fixture", async()=>{
 const r=await invoke({opportunities:[{...opp,private_note:"synthetic-confidential"}],agents:[{...agent,internal_email:"fixture@example.invalid"}]});
 assert.equal(r.code,200);
 assert.deepEqual(r.body.radar.opportunities,[opp]);
 assert.deepEqual(r.body.radar.agents,[agent]);
});
test("malformed nested values in selected fields are not forwarded",async()=>{
 const r=await invoke({agents:[{...agent,name:{internal:"synthetic-confidential"}}]});
 assert.equal(r.code,502);
 assert.ok(!JSON.stringify(r.body).includes("synthetic-confidential"));
});
test("malformed operational status does not expose upstream object",async()=>{
 const r=await invoke({platform:{...platform,status:{private:"synthetic-confidential"}}});
 assert.equal(r.code,502);
 assert.ok(!JSON.stringify(r.body).includes("synthetic-confidential"));
});
