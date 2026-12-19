"use strict";
// Read-only, fixed allowlist. No credentials in source, no arbitrary URL proxy.
const repos=["AGENT-ATLAS-XPEX","GXEON-AI"];
const dashboard="https://gxeon-ai-gxeon-dashboard-4fjopei4a-xpex-neural.vercel.app/";
const tables=["platforms","agents","opportunities","evidence","settlements"];
const core="https://gxeon-core-api-production.up.railway.app";
const {getOperator,sessionToken,request}=require("../lib/operator-session");
module.exports=async function handler(req,res){
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  const send=(status,data)=>res.status(status).json({...data,checkedAt:new Date().toISOString()});
  if(req.method!=="GET"){res.setHeader("Allow","GET");return send(405,{status:"METHOD_NOT_ALLOWED"})}
  const service=req.query?.service;
  if(typeof service!=="string"||!["github","dashboard","database","status","identity","core","runtime"].includes(service))return send(400,{status:"UNKNOWN_SERVICE"});
  try{
    if(service==="status")return send(200,{status:"READY",mode:"READ_ONLY",databaseConfigured:!!require("../lib/operator-session").config(),services:["github","dashboard","database","identity","core","runtime"]});
    if(service==="github"){
      const items=await Promise.all(repos.map(async name=>{
        const r=await request("https://api.github.com/repos/xpex-systems-ai/"+name,{headers:{"Accept":"application/vnd.github+json","User-Agent":"Agent-Atlas-ReadOnly"}});
        if(!r.ok)return {name,http:r.status,status:"UNAVAILABLE"};
        const j=await r.json();
        if(j.private!==false||j.full_name!=="xpex-systems-ai/"+name)return {name,status:"UNVERIFIED"};
        return {name,status:"VERIFIED_PUBLIC",http:r.status,defaultBranch:j.default_branch,updatedAt:j.updated_at,url:j.html_url};
      }));
      return send(items.every(x=>x.status==="VERIFIED_PUBLIC")?200:502,{status:items.every(x=>x.status==="VERIFIED_PUBLIC")?"VERIFIED":"PARTIAL",items});
    }
    if(service==="dashboard"){
      const r=await request(dashboard,{headers:{"Accept":"text/html"}});
      return send(r.ok?200:502,{status:r.ok?"HTTP_REACHABLE":"UNAVAILABLE",http:r.status,url:dashboard,note:"HTTP only; not proof of authenticated API or agent execution"});
    }
    if(service==="core"){
      const probes=await Promise.allSettled(["/health","/v1/status"].map(async path=>{
        const r=await request(core+path,{headers:{Accept:"application/json"}});
        const type=r.headers.get("content-type")||"";
        if(!r.ok||!type.toLowerCase().includes("application/json"))return {path,http:r.status,status:"CONTRACT_UNVERIFIED"};
        const d=await r.json();
        const verified=path==="/health"?d.ok===true&&d.service==="gxeon-core-api":d.ok===true&&d.platform==="GXEON"&&d.humanApprovalRequired===true&&d.autonomousFinancialExecution===false;
        return {path,http:r.status,status:verified?"VERIFIED":"CONTRACT_UNVERIFIED",...(verified&&path==="/v1/status"?{mode:typeof d.mode==="string"&&d.mode.length<40?d.mode:null,databaseConfigured:d.databaseConfigured===true,modelRouterConfigured:d.modelRouterConfigured===true,humanApprovalRequired:true,autonomousFinancialExecution:false}:{})};
      }));
      const items=probes.map((p,i)=>p.status==="fulfilled"?p.value:{path:["/health","/v1/status"][i],status:"UNAVAILABLE"});
      const ok=items.every(x=>x.status==="VERIFIED");
      return send(ok?200:502,{status:ok?"CORE_READ_ONLY_VERIFIED":"CORE_NOT_VERIFIED",items,mcp:"NOT_HOMOLOGATED",execution:"DISABLED"});
    }
    const op=await getOperator(sessionToken(req));
    if(!op.ok)return send(op.http,{status:op.status});
    const {base,headers}=op;
    if(service==="identity")return send(200,{status:"OPERATOR_VERIFIED",mode:"READ_ONLY"});
    if(service==="runtime"){
      const a=await request(base+"/rest/v1/agents?select=id,name,specialty,status,observed_at&order=observed_at.asc.nullslast,id.asc&limit=1",{headers});
      if(!a.ok)return send(502,{status:"RUNTIME_READ_UNAVAILABLE"});
      const agents=await a.json();
      if(!Array.isArray(agents)||agents.length>1)return send(502,{status:"RUNTIME_CONTRACT_UNVERIFIED"});
      if(!agents.length)return send(404,{status:"AGENT_NOT_REGISTERED"});
      if(typeof agents[0].id!=="string"||!/^[a-zA-Z0-9_-]{1,128}$/.test(agents[0].id))return send(502,{status:"RUNTIME_CONTRACT_UNVERIFIED"});
      const t=await request(base+"/rest/v1/agent_telemetry?select=observed_at,received_at,evidence_sha256&agent_id=eq."+encodeURIComponent(agents[0].id)+"&order=observed_at.desc&limit=1",{headers});
      if(!t.ok)return send(502,{status:"RUNTIME_READ_UNAVAILABLE"});
      const telemetry=await t.json();
      if(!Array.isArray(telemetry)||telemetry.length>1)return send(502,{status:"RUNTIME_CONTRACT_UNVERIFIED"});
      const v=agents[0],last=telemetry[0];
      return send(200,{status:"AGENT_REGISTRY_VERIFIED",agent:{id:v.id,name:v.name,specialty:v.specialty,status:v.status,observedAt:v.observed_at},telemetry:last?{status:"RECORDED_NOT_EXECUTION_PROOF",observedAt:last.observed_at,receivedAt:last.received_at,evidenceHashPresent:/^[a-f0-9]{64}$/i.test(last.evidence_sha256||"")}:{status:"NO_TELEMETRY"},mcp:"NOT_HOMOLOGATED",execution:"NOT_VERIFIED"});
    }
    const counts=await Promise.all(tables.map(async table=>{
      const r=await request(base+"/rest/v1/"+table+"?select=*&limit=1",{method:"HEAD",headers:{...headers,Prefer:"count=exact"}});
      const count=r.headers.get("content-range")?.match(/\/(\d+)$/)?.[1];
      return {table,status:r.ok&&count!==undefined?"VERIFIED":"UNAVAILABLE",count:r.ok&&count!==undefined?Number(count):null};
    }));
    return send(counts.every(x=>x.status==="VERIFIED")?200:502,{status:counts.every(x=>x.status==="VERIFIED")?"VERIFIED":"PARTIAL",counts});
  }catch{return send(502,{status:"UPSTREAM_UNAVAILABLE"})}
};