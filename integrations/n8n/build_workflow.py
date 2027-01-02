import json,uuid
from pathlib import Path
HOST="xpex-data-quality-api.p.rapidapi.com"
sample_code="""// Replace these two synthetic examples with your own upstream input when ready.
return [
  { json: { kind: 'json', payloadJson: '{"id":1,"status":"ready"}', schema: {type:'object',required:['id','status'],properties:{id:{type:'number'}}} } },
  { json: { kind: 'csv', csv: 'id,name,name\\n1,A,A\\n1,A,A\\n2,,B\\n3,C', delimiter: ',', hasHeader: true } }
];"""
prepare_code="""const items = $input.all();
if (items.length < 1 || items.length > 2) throw Error('Submit one or two records per manual run.');
const host = 'xpex-data-quality-api.p.rapidapi.com';
function bytes(s) {
  let n=0;
  for(const ch of s){const p=ch.codePointAt(0);n+=p<=127?1:p<=2047?2:p<=65535?3:4;}
  return n;
}
return items.map(({json:v},index)=>{
  if (!v || typeof v !== 'object') throw Error('Invalid input item.');
  let path,body;
  if (v.kind === 'json') {
    if (typeof v.payloadJson !== 'string' || bytes(v.payloadJson)>65536) throw Error('JSON must be text up to 64 KiB.');
    body={payloadJson:v.payloadJson};
    if(v.schema!==undefined){
      if(!v.schema || typeof v.schema!=='object' || Array.isArray(v.schema)) throw Error('Schema must be an object.');
      if(bytes(JSON.stringify(v.schema))>8192)throw Error('Schema limit is 8 KiB.');
      body.schema=v.schema;
    }
    path='/v1/json/validate';
  } else if (v.kind === 'csv') {
    if (typeof v.csv !== 'string' || bytes(v.csv)>65536) throw Error('CSV must be text up to 64 KiB.');
    if(v.delimiter!==undefined&&! [',',';','\\t','|'].includes(v.delimiter))throw Error('Unsupported CSV delimiter.');
    if(v.hasHeader!==undefined&&typeof v.hasHeader!=='boolean')throw Error('hasHeader must be boolean.');
    body={csv:v.csv,delimiter:v.delimiter??',',hasHeader:v.hasHeader??true};
    path='/v1/csv/audit';
  } else throw Error('Choose kind json or csv.');
  if(bytes(JSON.stringify(body))>131072) throw Error('Encoded request body exceeds 128 KiB.');
  return {json:{kind:v.kind, endpoint:'https://'+host+path, body},pairedItem:{item:index}};
});"""
summary_code="""const input = $input.all();
const prepared = $('Prepare bounded requests').all();
if(input.length!==prepared.length)throw Error('Unexpected result count.');
const checks=input.map(({json:r},i)=>{
  const kind=prepared[i].json.kind;
  const status=Number(r.statusCode);
  const body=r.body;
  const out={kind,httpStatus:Number.isInteger(status)?status:null,completed:false,qualityPass:false};
  if(status!==200||!body||typeof body!=='object'){out.outcome='transport_or_service_error';return out;}
  if(kind==='json'&&typeof body.valid==='boolean'&&body.engine==='xpex-json-validate-worker-lab'){
    out.completed=true;out.qualityPass=body.valid;
    out.errorCount=Number.isInteger(body.errorCount)&&body.errorCount>=0?body.errorCount:null;
  } else if(kind==='csv'&&body.completed===true&&typeof body.qualityPass==='boolean'&&body.engine==='xpex-csv-audit'){
    out.completed=true;out.qualityPass=body.qualityPass;
    const keys=['unevenRows','duplicateHeaders','duplicateRows','blankRows','emptyCells','blankHeaders'];
    out.counts={};
    for(const k of keys)out.counts[k]=Number.isInteger(body.counts?.[k])&&body.counts[k]>=0?body.counts[k]:null;
  } else {out.outcome='invalid_or_incomplete_service_response';return out;}
  out.outcome=out.qualityPass?'pass':'needs_review';
  return out;
});
return [{json:{workflow:'XPeX Data Quality Gate',checks,allChecksCompleted:checks.every(x=>x.completed),qualityPass:checks.every(x=>x.completed&&x.qualityPass)}}];"""
uid=lambda n:str(uuid.uuid5(uuid.NAMESPACE_URL,'https://github.com/xpex-systems-ai/AGENT-ATLAS-XPEX/integrations/n8n/'+n))
def node(name,typ,version,position,parameters,**extra):
 return dict(id=uid(name),name=name,type='n8n-nodes-base.'+typ,typeVersion=version,position=position,parameters=parameters,**extra)
nodes=[
node('Start manually','manualTrigger',1,[0,0],{}),
node('Synthetic examples','code',2,[220,0],{"jsCode":sample_code}),
node('Prepare bounded requests','code',2,[480,0],{"jsCode":prepare_code}),
node('XPeX Data Quality API','httpRequest',4.4,[750,0],{"method":"POST","url":"={{ $json.endpoint }}","authentication":"genericCredentialType","genericAuthType":"httpHeaderAuth","sendHeaders":True,"headerParameters":{"parameters":[{"name":"X-RapidAPI-Host","value":HOST},{"name":"Accept","value":"application/json"}]},"sendBody":True,"contentType":"json","specifyBody":"json","jsonBody":"={{ JSON.stringify($json.body) }}","options":{"timeout":15000,"redirect":{"redirect":{"followRedirects":False}},"response":{"response":{"fullResponse":True,"neverError":True,"responseFormat":"json"}}}},retryOnFail=False),
node('Summarize quality gate','code',2,[1020,0],{"jsCode":summary_code}),
node('Guide','stickyNote',1,[0,-560],{"content":'## XPeX Data Quality Gate · v1\n\nThis manual workflow helps data engineers check JSON records and CSV exports before forwarding data to an automation, database, or agent. The included examples deliberately contain valid JSON and CSV data with four defects.\n\n### Setup\nSubscribe to the [Data Quality API](https://rapidapi.com/jrsmidia8602/api/xpex-data-quality-api/pricing) using your own account. Create an HTTP Header Auth credential with Name X-RapidAPI-Key and Value your own key. Select it in the XPeX Data Quality API node. The free plan has a monthly request limit; each manual run sends at most two calls.\n\n### Run and interpret\nRun the workflow manually, then open Summarize quality gate. Both checks should complete, the JSON should pass, and the CSV should report duplicate rows, repeated headers, an empty cell, and an uneven row. A false qualityPass means review is needed, even when the HTTP request succeeds. A transport error is not a successful audit.\n\n### Adapt safely\nReplace the synthetic records in the examples node with one or two approved input records. Use JSON text and an optional schema, or CSV text with a supported delimiter. Respect the 64 KiB input limit. Send only information you are authorized to share. The summary returns counts rather than source values; external providers may retain execution metadata. No automatic trigger or retry is included.',"height":500,"width":1050})
]
nodes.extend([
node('Input notes','stickyNote',1,[0, 180],{"content":'## 1 · Prepare approved inputs\nThe manual trigger starts the sample batch. The Code node produces two fictional records: a valid JSON object with an optional schema and a CSV containing four intentional defects. Replace the sample data only after confirming permission; use one or two records per run.',"height":240,"width":390,"color":4}),
node('Transport notes','stickyNote',1,[430, 180],{"content":'## 2 · Bound and send the API requests\nThe preparation node selects a fixed XPeX RapidAPI route and validates payload sizes. JSON text and CSV text are limited to 64 KiB per input, optional schema to 8 KiB, and encoded request bodies to 128 KiB. The HTTP node uses your own Header Auth credential, a 15-second timeout, no redirect and no retry. Each run consumes up to two requests; provider limits apply.',"height":280,"width":480,"color":4}),
node('Results notes','stickyNote',1,[950, 180],{"content":'## 3 · Inspect the quality gate\nOpen the final summary. JSON should pass with zero errors; the CSV should be flagged for duplicate rows, duplicate headers, an empty cell and uneven columns. A completed request is not a quality pass. Authentication, transport and malformed service responses are classified separately. No data is written downstream automatically.',"height":260,"width":380,"color":4})
])
con={a['name']:{"main":[[{"node":b['name'],"type":"main","index":0}]]} for a,b in zip(nodes[:4],nodes[1:5])}
workflow={"name":"XPeX Data Quality Gate | JSON & CSV","nodes":nodes,"connections":con,"active":False,"settings":{"executionOrder":"v1","saveDataErrorExecution":"none","saveDataSuccessExecution":"none","saveManualExecutions":False,"saveExecutionProgress":False},"pinData":{},"versionId":uid('v1'),"meta":{"templateCredsSetupCompleted":False}}
Path('workflow.json').write_text(json.dumps(workflow,indent=2)+"\n")
