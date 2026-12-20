"use strict";
// Genesis 005: read-only agent interface, reusing the Genesis 004 authorization boundary.
const registry=require("../registry.json");
const gateway=require("./gateway");
const routes=Object.freeze({identity:"identity",database:"database",runtime:"runtime",core:"core",status:"status"});
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const normalize=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const categories=[...new Set(registry.entries.map(e=>e.category))].sort();
const manifest={
  version:"1.0.0",service:"agent-atlas",mission:"ATLAS-GLOBAL-GENESIS-005",mode:"READ_ONLY",
  registry:{version:registry.version,entries:registry.entries.length,categories:categories.length,classification:"EDITORIAL_CANDIDATES"},
  operations:[
    {name:"manifest",method:"GET",path:"/api/agent?op=manifest",auth:"none"},
    {name:"catalog",method:"GET",path:"/api/agent?op=catalog",auth:"none",parameters:{q:"optional string <= 120",category:"optional exact category",limit:"1..50, default 20",offset:"0..168, default 0"}},
    ...Object.keys(routes).map(name=>({name,method:"GET",path:"/api/agent?op="+name,auth:["identity","database","runtime"].includes(name)?"verified operator Supabase JWT or existing session cookie":"none"}))
  ],
  integrations:{nexus:{transport:"HTTPS GET",status:"CLIENT_CONTRACT_READY_NOT_CONNECTED"},mcp:{status:"REMOTE_HANDSHAKE_NOT_HOMOLOGATED",adapter:"NOT_DEPLOYED"},core:{operation:"core",status:"CHECK_LIVE"},supabase:{operation:"database",status:"REQUIRES_OPERATOR_SESSION"}},
  permissions:{readOnly:true,dispatch:false,write:false,payments:false},
  note:"Catalog entries are editorial candidates, not live funded opportunities. Registration and telemetry are not proof of execution."
};
function integer(v,def,min,max){if(v===undefined)return def;if(typeof v!=="string"||!/^\d{1,4}$/.test(v))return null;const n=Number(v);return n>=min&&n<=max?n:null}
module.exports=async function handler(req,res){
  res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");
  const send=(code,data)=>res.status(code).json(data);
  if(req.method!=="GET"){res.setHeader("Allow","GET");return send(405,{status:"METHOD_NOT_ALLOWED"})}
  const p=req.query||{},op=p.op===undefined?"manifest":p.op;
  if(typeof op!=="string"||!(op==="manifest"||op==="catalog"||own(routes,op)))return send(400,{status:"UNKNOWN_OPERATION"});
  const allowed=op==="catalog"?["op","q","category","limit","offset"]:["op"];
  if(Object.keys(p).some(k=>!allowed.includes(k)))return send(400,{status:"UNKNOWN_PARAMETER"});
  if(op==="manifest")return send(200,manifest);
  if(op==="catalog"){
    const q=p.q===undefined?"":p.q,category=p.category===undefined?"":p.category;
    const limit=integer(p.limit,20,1,50),offset=integer(p.offset,0,0,registry.entries.length);
    if(typeof q!=="string"||q.length>120||typeof category!=="string"||(category&&!categories.includes(category))||limit===null||offset===null)return send(400,{status:"INVALID_FILTER"});
    const term=normalize(q.trim());
    const matches=registry.entries.filter(e=>(!category||e.category===category)&&(!term||normalize([e.name,e.category,e.description,e.url].join(" ")).includes(term)));
    const items=matches.slice(offset,offset+limit).map(e=>({name:e.name,category:e.category,url:e.url,description:e.description,status:e.status,funding:e.funding,integration:e.integration}));
    return send(200,{status:"EDITORIAL_CANDIDATES",source:"registry.json",total:matches.length,offset,limit,nextOffset:offset+limit<matches.length?offset+limit:null,categories,items});
  }
  // Reuse the existing gateway's live authorization and upstream contract checks.
  return gateway({method:"GET",headers:req.headers||{},query:{service:routes[op]}},res);
};
