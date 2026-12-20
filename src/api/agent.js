"use strict";
// Genesis 005-A — allowlisted read-only agent interface. No dispatch or mutations.
const registry=require("../registry.json");
const gateway=require("./gateway");
const {getOperator,sessionToken,request}=require("../lib/operator-session");
const version="1.0.0";
const registryFields=["name","category","url","status","funding","integration","description"];
const listings={
  "atlas.agents":{table:"agents",fields:["id","platform_code","name","specialty","status","observed_at"],order:"id.asc"},
  "atlas.opportunities":{table:"opportunities",fields:["id","platform_code","title","budget_usdc","deadline","funding_status"],order:"id.asc"},
  "atlas.evidence":{table:"evidence",fields:["id","review_status","created_at"],order:"id.asc"}
};
const delegates={"atlas.identity":"identity","atlas.snapshot":"database","atlas.runtime":"runtime","atlas.core":"core","atlas.gateway":"status"};
const actions=[
  {action:"atlas.capabilities",scope:"public",params:[],response:"version, mode, actions, unavailable"},
  {action:"atlas.contract",scope:"public",params:[],response:"version, endpoint, method, auth, errors, pagination, actions"},
  {action:"atlas.discover",scope:"public",params:["q","category","offset","limit"],response:"items, pagination, source, registryVersion, registryStatus"},
  {action:"atlas.inspect",scope:"public",params:["name"],response:"item, source, registryVersion, registryStatus"},
  {action:"atlas.gateway",scope:"public",params:[],response:"Genesis 004 gateway status"},
  {action:"atlas.core",scope:"public",params:[],response:"Genesis 004 core health/status contracts"},
  {action:"atlas.identity",scope:"operator",params:[],response:"Genesis 004 operator verification"},
  {action:"atlas.snapshot",scope:"operator",params:[],response:"Genesis 004 table counts, including settlements"},
  {action:"atlas.runtime",scope:"operator",params:[],response:"Genesis 004 first registered agent and telemetry"},
  ...Object.keys(listings).map(action=>({action,scope:"operator",params:["offset","limit"],response:"items, pagination, source",fields:listings[action].fields}))
];
const unavailable={dispatch:"DISABLED",writes:"DISABLED",financialExecution:"DISABLED",mcp:"NOT_HOMOLOGATED",nexus:"NOT_HOMOLOGATED"};
const contract={
  version,endpoint:"/api/agent",method:"GET",mode:"READ_ONLY",
  auth:{public:"none",operator:"Supabase operator bearer JWT or existing secure operator session; validated by Genesis 004"},
  errors:{400:"INVALID_ACTION_OR_QUERY",401:"OPERATOR_SESSION_REQUIRED_OR_INVALID",403:"OPERATOR_NOT_VERIFIED",404:"NOT_FOUND",405:"METHOD_NOT_ALLOWED",409:"AMBIGUOUS_NAME",502:"UPSTREAM_OR_CONTRACT_UNAVAILABLE",503:"NOT_CONFIGURED"},
  pagination:{defaultLimit:20,maxLimit:50,maxOffset:10000,zeroBased:true,nextOffset:"number or null; null when exhausted or beyond supported offset"},
  actions,unavailable,
  semantics:{registry:"Editorial candidates; original funding and integration statuses are not proof.",opportunities:"Recorded funding_status and budget_usdc are not independently verified funding or settlement.",evidence:"Metadata only; recorded evidence is not proof of execution.",runtime:"Registration and telemetry are not execution proof.",delegates:"Unchanged Genesis 004 gateway response envelopes."}
};
const own=(object,key)=>Object.prototype.hasOwnProperty.call(object,key);
const normal=s=>s.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().trim();
const project=(row,fields)=>Object.fromEntries(fields.map(key=>[key,row[key]??null]));
const scalar=value=>value===null||typeof value==="string"||typeof value==="boolean"||(typeof value==="number"&&Number.isFinite(value));
const validRow=(row,fields)=>row!==null&&typeof row==="object"&&!Array.isArray(row)&&fields.every(f=>own(row,f)&&scalar(row[f]));
function pagination(q){
  const parse=(value,fallback,max,min)=>value===undefined?fallback:/^(0|[1-9]\d*)$/.test(value)&&Number(value)<=max&&Number(value)>=min?Number(value):null;
  const offset=parse(q.offset,0,10000,0),limit=parse(q.limit,20,50,1);
  return offset===null||limit===null?null:{offset,limit};
}
function page(items,{offset,limit}){
  const more=items.length>limit;
  return {items:items.slice(0,limit),pagination:{offset,limit,nextOffset:more&&offset+limit<=10000?offset+limit:null,truncated:more&&offset+limit>10000}};
}
const registryMeta={source:"ATLAS_REGISTRY",registryVersion:registry.version,registryStatus:registry.status};
module.exports=async function handler(req,res){
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  const send=(code,data)=>res.status(code).json({version,...data,checkedAt:new Date().toISOString()});
  if(req.method!=="GET"){res.setHeader("Allow","GET");return send(405,{status:"METHOD_NOT_ALLOWED"})}
  const q=req.query||{},action=q.action,def=actions.find(a=>a.action===action);
  if(!def||Object.keys(q).some(k=>!["action",...def.params].includes(k)||typeof q[k]!=="string"||q[k].length>200))
    return send(400,{status:"INVALID_ACTION_OR_QUERY"});
  try{
    if(action==="atlas.capabilities")return send(200,{status:"READY",mode:"READ_ONLY",actions,unavailable});
    if(action==="atlas.contract")return send(200,{status:"READY",...contract});
    if(action==="atlas.inspect"){
      if(!q.name||!q.name.trim())return send(400,{status:"INVALID_ACTION_OR_QUERY"});
      const matches=registry.entries.filter(row=>normal(row.name)===normal(q.name));
      if(matches.length!==1)return send(matches.length?409:404,{status:matches.length?"AMBIGUOUS_NAME":"NOT_FOUND"});
      return send(200,{status:"EDITORIAL_RECORD",...registryMeta,item:project(matches[0],registryFields)});
    }
    if(action==="atlas.discover"){
      const p=pagination(q);
      if(!p)return send(400,{status:"INVALID_ACTION_OR_QUERY"});
      const items=registry.entries.filter(row=>(!q.category||normal(row.category)===normal(q.category))&&(!q.q||normal([row.name,row.category,row.description].join(" ")).includes(normal(q.q))));
      return send(200,{status:"EDITORIAL_RECORDS",...registryMeta,total:items.length,...page(items.slice(p.offset,p.offset+p.limit+1).map(row=>project(row,registryFields)),p)});
    }
    // Use the existing gateway verbatim for its established contracts and operator checks.
    if(own(delegates,action))return await gateway({method:"GET",headers:req.headers||{},query:{service:delegates[action]}},res);
    const p=pagination(q);
    if(!p)return send(400,{status:"INVALID_ACTION_OR_QUERY"});
    const op=await getOperator(sessionToken({headers:req.headers||{}}));
    if(!op.ok)return send(op.http,{status:op.status});
    const spec=listings[action];
    const query=new URLSearchParams({select:spec.fields.join(","),order:spec.order,offset:String(p.offset),limit:String(p.limit+1)});
    const response=await request(op.base+"/rest/v1/"+spec.table+"?"+query,{method:"GET",headers:op.headers});
    if(!response.ok)return send(502,{status:"UPSTREAM_UNAVAILABLE"});
    const rows=await response.json();
    if(!Array.isArray(rows)||rows.length>p.limit+1||!rows.every(row=>validRow(row,spec.fields)&&typeof row.id==="string"))return send(502,{status:"CONTRACT_UNVERIFIED"});
    return send(200,{status:"RECORDED_READ_ONLY",source:"SUPABASE_OPERATOR_RLS",...page(rows.map(row=>project(row,spec.fields)),p),note:action==="atlas.opportunities"?contract.semantics.opportunities:action==="atlas.evidence"?contract.semantics.evidence:contract.semantics.runtime});
  }catch{return send(502,{status:"UPSTREAM_UNAVAILABLE"})}
};
