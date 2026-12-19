"use strict";
// Read-only, fixed allowlist. No credentials in source, no arbitrary URL proxy.
const repos=["AGENT-ATLAS-XPEX","GXEON-AI"];
const dashboard="https://gxeon-ai-gxeon-dashboard-4fjopei4a-xpex-neural.vercel.app/";
const tables=["platforms","agents","opportunities","evidence","settlements"];
async function request(url,options={}){return fetch(url,{...options,redirect:"error",signal:AbortSignal.timeout(6500)})}
module.exports=async function handler(req,res){
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  const send=(status,data)=>res.status(status).json({...data,checkedAt:new Date().toISOString()});
  if(req.method!=="GET"){res.setHeader("Allow","GET");return send(405,{status:"METHOD_NOT_ALLOWED"})}
  const service=req.query?.service;
  if(typeof service!=="string"||!["github","dashboard","database","status"].includes(service))return send(400,{status:"UNKNOWN_SERVICE"});
  try{
    if(service==="status")return send(200,{status:"READY",mode:"READ_ONLY",databaseConfigured:!!(process.env.ATLAS_SUPABASE_URL&&process.env.ATLAS_SUPABASE_PUBLISHABLE_KEY),services:["github","dashboard","database"]});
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
    const auth=req.headers.authorization;
    if(typeof auth!=="string"||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth)||auth.length>8192)return send(401,{status:"OPERATOR_SESSION_REQUIRED"});
    const base=process.env.ATLAS_SUPABASE_URL,key=process.env.ATLAS_SUPABASE_PUBLISHABLE_KEY;
    if(!base||!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(base)||!key?.startsWith("sb_publishable_"))return send(503,{status:"NOT_CONFIGURED"});
    const headers={apikey:key,Authorization:auth,Accept:"application/json"};
    const user=await request(base+"/auth/v1/user",{headers});
    if(!user.ok)return send(401,{status:"INVALID_SESSION"});
    const u=await user.json();
    if(!/^[0-9a-f-]{36}$/i.test(u.id||""))return send(401,{status:"INVALID_SESSION"});
    const operator=await request(base+"/rest/v1/operators?select=enabled&user_id=eq."+encodeURIComponent(u.id)+"&enabled=eq.true&limit=1",{headers});
    if(!operator.ok)return send(403,{status:"OPERATOR_NOT_VERIFIED"});
    const rows=await operator.json();
    if(!Array.isArray(rows)||rows.length!==1||rows[0].enabled!==true)return send(403,{status:"OPERATOR_NOT_VERIFIED"});
    const counts=await Promise.all(tables.map(async table=>{
      const r=await request(base+"/rest/v1/"+table+"?select=*",{method:"HEAD",headers:{...headers,Prefer:"count=exact",Range:"0-0"}});
      const count=r.headers.get("content-range")?.match(/\/(\d+)$/)?.[1];
      return {table,status:r.ok&&count!==undefined?"VERIFIED":"UNAVAILABLE",count:r.ok&&count!==undefined?Number(count):null};
    }));
    return send(counts.every(x=>x.status==="VERIFIED")?200:502,{status:counts.every(x=>x.status==="VERIFIED")?"VERIFIED":"PARTIAL",counts});
  }catch{return send(502,{status:"UPSTREAM_UNAVAILABLE"})}
};