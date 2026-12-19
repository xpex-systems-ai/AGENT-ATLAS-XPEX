"use strict";
// Server-only helpers. The publishable key has no privileged role; all reads use the operator JWT.
const COOKIE="__Host-atlas_operator";
const JWT=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const validToken=t=>typeof t==="string"&&t.length<=8192&&JWT.test(t);
function config(){
  const base=process.env.ATLAS_SUPABASE_URL,key=process.env.ATLAS_SUPABASE_PUBLISHABLE_KEY;
  return base==="https://nxsgtajxuyosntnvweeh.supabase.co"&&typeof key==="string"&&key.startsWith("sb_publishable_")?{base,key}:null;
}
async function request(url,options={}){return fetch(url,{...options,redirect:"error",signal:AbortSignal.timeout(6500)})}
function sessionToken(req){
  const auth=req.headers.authorization;
  if(auth!==undefined)return typeof auth==="string"&&auth.startsWith("Bearer ")&&validToken(auth.slice(7))?auth.slice(7):null;
  const raw=req.headers.cookie;
  if(typeof raw!=="string"||raw.length>16000)return null;
  const cookies=raw.split(";").map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+"="));
  if(cookies.length!==1)return null;
  const token=cookies[0].slice(COOKIE.length+1);
  return validToken(token)?token:null;
}
function cookie(token="",ttl=0){return COOKIE+"="+token+"; Path=/; Max-Age="+ttl+"; Secure; HttpOnly; SameSite=Strict"}
function fail(http,status){return {ok:false,http,status}}
async function getOperator(token){
  if(!validToken(token))return fail(401,"OPERATOR_SESSION_REQUIRED");
  const c=config();
  if(!c)return fail(503,"NOT_CONFIGURED");
  const {base,key}=c;
  const headers={apikey:key,Authorization:"Bearer "+token,Accept:"application/json"};
  const user=await request(base+"/auth/v1/user",{headers});
  if(user.status===401||user.status===403)return fail(401,"INVALID_SESSION");
  if(!user.ok)return fail(502,"AUTH_UPSTREAM_UNAVAILABLE");
  const u=await user.json();
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(u.id||"")||u.is_anonymous===true||!u.email_confirmed_at)return fail(403,"OPERATOR_NOT_VERIFIED");
  const r=await request(base+"/rest/v1/operators?select=enabled&user_id=eq."+encodeURIComponent(u.id)+"&enabled=eq.true&limit=1",{headers});
  if(!r.ok)return fail(r.status===401||r.status===403?403:502,"OPERATOR_NOT_VERIFIED");
  const rows=await r.json();
  if(!Array.isArray(rows)||rows.length!==1||rows[0].enabled!==true)return fail(403,"OPERATOR_NOT_VERIFIED");
  return {ok:true,base,headers};
}
module.exports={config,request,getOperator,sessionToken,cookie,validToken};
