import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const w=JSON.parse(fs.readFileSync(new URL('./workflow.json',import.meta.url),'utf8'));
const get=name=>w.nodes.find(n=>n.name===name);
const code=(name,items=[],prepared=[])=>new Function('$input','$',get(name).parameters.jsCode)({all:()=>items},()=>({all:()=>prepared}));
const sample=code('Synthetic examples');
const prep=items=>code('Prepare bounded requests',items);
const summary=(input,prepared)=>code('Summarize quality gate',input,prepared);
const routeHost='xpex-data-quality-api.p.rapidapi.com';
const localSecret='synthetic-in-memory-test';
// Response fixtures derived from the documented endpoint contract. No external request is made.
async function mockGate(item){
 const kind=item.json.kind;
 let body;
 if(kind==='json'){
  let valid;try{JSON.parse(item.json.body.payloadJson);valid=true;}catch{valid=false;}
  body={engine:'xpex-json-validate-worker-lab',valid,errorCount:valid?0:1};
 } else {
  body={engine:'xpex-csv-audit',completed:true,qualityPass:false,counts:{duplicateRows:1,duplicateHeaders:1,unevenRows:1,emptyCells:1,blankRows:0,blankHeaders:0}};
 }
 return {json:{statusCode:200,body}};
}

test('safe inactive template with manual trigger and supported nodes',()=>{
 assert.equal(w.active,false);
 assert.deepEqual(w.nodes.filter(n=>n.type.includes('Trigger')).map(n=>n.type),['n8n-nodes-base.manualTrigger']);
 assert.equal(w.nodes.some(n=>n.credentials),false);
 assert.equal(JSON.stringify(w).includes(localSecret),false);
 assert.equal(w.settings.saveManualExecutions,false);
 assert.equal(w.settings.saveDataSuccessExecution,'none');
});
test('valid node graph and expected four execution edges',()=>{
 const names=new Set(w.nodes.map(n=>n.name));assert.equal(names.size,9);assert.equal(w.nodes.filter(n=>n.type.endsWith("stickyNote")).length,4);
 assert.equal(Object.keys(w.connections).length,4);
 for(const [name,x] of Object.entries(w.connections)){assert.ok(names.has(name));for(const edge of x.main.flat())assert.ok(names.has(edge.node));}
});
test('HTTP node uses legal host, local credential, no redirect or retry',()=>{
 const n=get('XPeX Data Quality API');
 assert.equal(n.parameters.genericAuthType,'httpHeaderAuth');
 assert.equal(n.parameters.headerParameters.parameters[0].value,routeHost);
 assert.equal(n.parameters.options.redirect.redirect.followRedirects,false);
 assert.equal(n.retryOnFail,false);
 assert.equal(n.parameters.options.timeout,15000);
});
test('two examples produce correct fixed URLs and body',()=>{
 const p=prep(sample);assert.equal(p.length,2);
 assert.equal(p[0].json.endpoint,'https://'+routeHost+'/v1/json/validate');
 assert.equal(p[1].json.endpoint,'https://'+routeHost+'/v1/csv/audit');
 assert.equal(p[1].json.body.delimiter,',');
});
test('unapproved route override cannot redirect credential',()=>{
 const p=prep([{json:{kind:'json',payloadJson:'{}',endpoint:'https://evil.invalid'}}]);
 assert.equal(p[0].json.endpoint,'https://'+routeHost+'/v1/json/validate');
 assert.deepEqual(Object.keys(p[0].json.body),['payloadJson']);
 assert.throws(()=>prep([{json:{kind:'https://evil.invalid'}}]));
});
test('restrict manual batch and JSON size',()=>{
 assert.throws(()=>prep([]));assert.throws(()=>prep([...sample,...sample]));
 assert.throws(()=>prep([{json:{kind:'json',payloadJson:'x'.repeat(65537)}}]));
});
test('UTF-8 bytes and oversized encoded body fail closed',()=>{
 assert.throws(()=>prep([{json:{kind:'csv',csv:'😀'.repeat(16385)}}]));
 assert.throws(()=>prep([{json:{kind:'json',payloadJson:'"'.repeat(65536)}}]));
});
test('reject bad CSV options and schemas',()=>{
 assert.throws(()=>prep([{json:{kind:'csv',csv:'a,b',delimiter:'x'}}]));
 assert.throws(()=>prep([{json:{kind:'csv',csv:'a,b',hasHeader:'false'}}]));
 assert.throws(()=>prep([{json:{kind:'json',payloadJson:'{}',schema:[]}}]));
});
test('contract fixtures, CSV defects and JSON pass',async()=>{
 const prepared=prep(sample),responses=await Promise.all(prepared.map(mockGate)),r=summary(responses,prepared)[0].json;
 assert.equal(r.allChecksCompleted,true);assert.equal(r.qualityPass,false);
 assert.equal(r.checks[0].qualityPass,true);assert.equal(r.checks[0].errorCount,0);
 assert.equal(r.checks[1].qualityPass,false);
 for(const k of ['duplicateRows','duplicateHeaders','unevenRows','emptyCells'])assert.equal(r.checks[1].counts[k],1);
 assert.equal(JSON.stringify(r).includes('A,A'),false);
});
test('contract fixture: malformed JSON not a false pass',async()=>{
 const prepared=prep([{json:{kind:'json',payloadJson:'{bad}'}}]);
 const r=summary(await Promise.all(prepared.map(mockGate)),prepared)[0].json;
 assert.equal(r.checks[0].completed,true);assert.equal(r.checks[0].qualityPass,false);assert.equal(r.checks[0].errorCount,1);
});
test('transport and service errors fail quality gate, no raw text returned',()=>{
 const p=prep(sample);
 const r=summary([{json:{statusCode:401,body:{error:'secret'} }},{json:{statusCode:200,body:{bad:'private'}}}],p)[0].json;
 assert.equal(r.allChecksCompleted,false);assert.equal(r.qualityPass,false);
 assert.equal(JSON.stringify(r).includes('secret'),false);
 assert.equal(JSON.stringify(r).includes('private'),false);
});
test('missing results cannot become a success',()=>assert.throws(()=>summary([],prep(sample))));
