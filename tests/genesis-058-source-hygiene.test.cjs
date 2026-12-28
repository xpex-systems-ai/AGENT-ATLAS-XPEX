"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
test("restored source does not retain the old deployment feedback injection",()=>{
 const html=fs.readFileSync("src/index.html","utf8");
 assert.doesNotMatch(html,/vercel\.live\/_next-live\/feedback\/feedback\.js/);
 assert.doesNotMatch(html,/data-deployment-id=["']dpl_/);
});
test("embedded catalog is identical to canonical registry",()=>{
 const html=fs.readFileSync("src/index.html","utf8");
 const m=html.match(/const rows=(\[.*?\]),\$=/s);
 assert.ok(m);
 assert.deepEqual(JSON.parse(m[1]),require("../src/registry.json").entries);
});
