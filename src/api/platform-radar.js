"use strict";
// Atlas Genesis 006: per-platform recorded radar. Read only, operator RLS, no live marketplace claims.
const registry = require("../registry.json");
const {getOperator,sessionToken,request} = require("../lib/operator-session");

function safeName(name) {
  return typeof name === "string" && name.length > 0 && name.length <= 128 && !/[\u0000-\u001f]/.test(name);
}
function findPlatform(name) {
  const matches = registry.entries.filter(x => x.name.toLocaleLowerCase("pt-BR") === name.toLocaleLowerCase("pt-BR"));
  return matches.length === 1 ? matches[0] : null;
}
function validValue(field, value) {
  if (value === null) return !["id", "platform_code", "code", "name"].includes(field);
  if (field === "budget_usdc") return typeof value === "string" || (typeof value === "number" && Number.isFinite(value));
  return typeof value === "string";
}
function validRows(rows, fields, cap) {
  return Array.isArray(rows) && rows.length <= cap &&
    rows.every(row => row !== null && typeof row === "object" && !Array.isArray(row) &&
      fields.every(field => Object.prototype.hasOwnProperty.call(row, field) && validValue(field, row[field])));
}
async function load(op, table, columns, code) {
  const query = new URLSearchParams({
    select: columns.join(","),
    platform_code: "eq." + code,
    order: "id.asc",
    limit: "101"
  });
  const response = await request(op.base + "/rest/v1/" + table + "?" + query, {
    method: "GET",
    headers: op.headers
  });
  if (!response.ok) throw Error("UPSTREAM_READ_FAILED");
  const rows = await response.json();
  if (!validRows(rows, columns, 101)) throw Error("INVALID_UPSTREAM_ROWS");
  if (!rows.every(row => row.platform_code === code && typeof row.id === "string")) {
    throw Error("PLATFORM_MISMATCH");
  }
  return {items: rows.slice(0, 100).map(row => Object.fromEntries(columns.map(column => [column, row[column]]))), truncated: rows.length > 100};
}
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const send = (http, data) => res.status(http).json({...data, checkedAt: new Date().toISOString()});
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return send(405, {status: "METHOD_NOT_ALLOWED"});
  }
  const name = req.query && req.query.name;
  if (!safeName(name)) return send(400, {status: "INVALID_PLATFORM_NAME"});
  const item = findPlatform(name);
  if (!item) return send(404, {status: "PLATFORM_NOT_IN_REGISTRY"});
  try {
    const op = await getOperator(sessionToken(req));
    if (!op.ok) return send(op.http, {status: op.status});
    const query = new URLSearchParams({select: "code,name,status,url", name: "eq." + item.name, limit: "2"});
    const response = await request(op.base + "/rest/v1/platforms?" + query, {
      method: "GET",
      headers: op.headers
    });
    if (!response.ok) return send(502, {status: "UPSTREAM_UNAVAILABLE"});
    const rows = await response.json();
    if (!validRows(rows, ["code","name","status","url"], 2)) {
      return send(502, {status: "CONTRACT_UNVERIFIED"});
    }
    if (!rows.length) {
      return send(200, {
        status: "CATALOG_ONLY",
        source: "EDITORIAL_REGISTRY",
        platform: {name: item.name, category: item.category, registryStatus: item.status},
        operational: null,
        radar: {status: "NOT_CONNECTED", recordedOpportunities: null, recordedAgents: null,
          externalAvailableJobs: null, externalFunding: "NOT_VERIFIED"}
      });
    }
    if (rows.length !== 1 || rows[0].name !== item.name ||
        typeof rows[0].code !== "string" || !/^[a-z0-9_-]{1,64}$/.test(rows[0].code)) {
      return send(502, {status: "CONTRACT_UNVERIFIED"});
    }
    const p = rows[0];
    const [opportunities, agents] = await Promise.all([
      load(op, "opportunities", ["id","platform_code","title","budget_usdc","deadline","funding_status"], p.code),
      load(op, "agents", ["id","platform_code","name","specialty","status","observed_at"], p.code)
    ]);
    return send(200, {
      status: "RECORDED_READ_ONLY",
      source: "SUPABASE_OPERATOR_RLS",
      platform: {name: item.name, category: item.category, registryStatus: item.status},
      operational: {code: p.code, status: p.status},
      radar: {
        status: "DATABASE_SNAPSHOT",
        recordedOpportunities: opportunities.truncated ? null : opportunities.items.length,
        recordedAgents: agents.truncated ? null : agents.items.length,
        opportunitiesTruncated: opportunities.truncated,
        agentsTruncated: agents.truncated,
        externalAvailableJobs: null,
        externalFunding: "NOT_VERIFIED",
        opportunities: opportunities.items,
        agents: agents.items
      },
      note: "Contagens de registros internos, nao vagas ativas no marketplace. Valores e funding declarados nao sao comprovacao de pagamento."
    });
  } catch {
    return send(502, {status: "UPSTREAM_UNAVAILABLE"});
  }
};
