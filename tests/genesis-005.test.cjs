"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const handler=require("../src/api/agent");
async function call(query,method="GET"){const r={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(x){this.body=x;return this}};await handler({method,query,headers:{}},r);return r}
test("manifest read only",async()=>{const r=await call({op:"manifest"});assert.equal(r.code,200);assert.equal(r.body.registry.entries,168);assert.equal(r.body.registry.categories,12);assert.equal(r.body.permissions.dispatch,false)});
test("catalog pagination",async()=>{const r=await call({op:"catalog",limit:"5"});assert.equal(r.body.total,168);assert.equal(r.body.items.length,5);assert.equal(r.body.nextOffset,5)});
test("catalog search",async()=>{const r=await call({op:"catalog",q:"MoltJobs"});assert.equal(r.body.total,1);assert.equal(r.body.items[0].name,"MoltJobs")});
test("catalog rejects malformed input",async()=>{for(const q of [{limit:"51"},{offset:"-1"},{category:"fake"},{q:["a","b"]},{url:"https://example.com"}])assert.equal((await call({op:"catalog",...q})).code,400)});
test("unknown operations rejected",async()=>{for(const op of ["dispatch","settle","__proto__","constructor"])assert.equal((await call({op})).code,400)});
test("write blocked",async()=>assert.equal((await call({op:"catalog"},"POST")).code,405));
test("private reads require session",async()=>{for(const op of ["identity","database","runtime"])assert.equal((await call({op})).code,401)});
