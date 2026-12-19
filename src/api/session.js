"use strict";
const {config,request,getOperator,cookie,validToken}=require("../lib/operator-session");
module.exports=async function handler(req,res){
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  const send=(code,status)=>res.status(code).json({status});
  if(req.method!=="POST"){res.setHeader("Allow","POST");return send(405,"METHOD_NOT_ALLOWED")}
  const host=req.headers.host,origin=req.headers.origin;
  if(typeof host!=="string"||!/^agent-atlas-[a-z0-9-]+-xpex-neural\.vercel\.app$/.test(host)||origin!=="https://"+host||req.headers["sec-fetch-site"]&&req.headers["sec-fetch-site"]!=="same-origin")return send(403,"ORIGIN_REJECTED");
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"]||""))return send(415,"JSON_REQUIRED");
  try{
    const body=typeof req.body==="string"?JSON.parse(req.body):req.body;
    if(!body||typeof body!=="object"||Array.isArray(body))return send(400,"INVALID_REQUEST");
    if(body.action==="logout"){res.setHeader("Set-Cookie",cookie());return send(200,"LOCAL_SESSION_ENDED")}
    if(body.action!=="login"||typeof body.email!=="string"||typeof body.password!=="string"||body.email.length>254||body.password.length>1024||!body.email.includes("@")||!body.password)return send(400,"INVALID_REQUEST");
    res.setHeader("Set-Cookie",cookie());
    const c=config();if(!c)return send(503,"NOT_CONFIGURED");
    const r=await request(c.base+"/auth/v1/token?grant_type=password",{method:"POST",headers:{apikey:c.key,"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({email:body.email.trim(),password:body.password})});
    if(r.status===429)return send(429,"AUTH_RATE_LIMITED");
    if(r.status===400||r.status===401||r.status===403)return send(401,"LOGIN_REJECTED");
    if(!r.ok)return send(502,"AUTH_UPSTREAM_UNAVAILABLE");
    const d=await r.json();
    if(!validToken(d.access_token)||!Number.isFinite(d.expires_in)||d.expires_in<1)return send(502,"AUTH_CONTRACT_UNVERIFIED");
    const op=await getOperator(d.access_token);
    if(!op.ok)return send(op.http,op.status);
    const ttl=Math.min(900,Math.floor(d.expires_in));
    if(d.access_token.length>3800)return send(502,"AUTH_CONTRACT_UNVERIFIED");
    res.setHeader("Set-Cookie",cookie(d.access_token,ttl));
    return send(200,"OPERATOR_VERIFIED");
  }catch{return send(502,"AUTH_UPSTREAM_UNAVAILABLE")}
};
