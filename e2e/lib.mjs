// Shared helpers. Dependency-free on purpose (the API sweep needs nothing installed).
import { mkdirSync, writeFileSync } from "node:fs";

export const API = process.env.E2E_API || "http://localhost:4000";
export const WEB = process.env.E2E_WEB || "http://localhost:5180";
export const OUT = new URL("./out/", import.meta.url).pathname;
export const PASSWORD = "password123"; // the seed's documented demo password
export const NEW_PASSWORD = "Synthetic-pass-123!";
export const DEMO = {
  player: "player@test.com",
  coach: "coach@test.com",
  parent: "observer@test.com",
  admin: "admin@test.com",
};
mkdirSync(OUT + "shots", { recursive: true });

export const save = (name, data) => writeFileSync(OUT + name, JSON.stringify(data, null, 2));

// The API trusts one proxy hop, so X-Forwarded-For gives each simulated person
// their own rate-limit bucket. limits.mjs measures what happens WITHOUT this.
let ipSeq = Number(process.env.E2E_IP_BASE || 1);
export const nextIp = () => {
  ipSeq += 1;
  return `10.${(ipSeq >> 16) & 255}.${(ipSeq >> 8) & 255}.${ipSeq & 255}`;
};

export async function call(method, path, opts = {}) {
  const r = await once(method, path, opts);
  // The harness restarts the API between sections; a pooled socket to the old
  // process fails before anything is sent. Try once more.
  return r.status === 0 && /fetch failed/.test(r.text) ? once(method, path, opts) : r;
}

async function once(method, path, { token, body, ip, base = API, timeout = 20000 } = {}) {
  const started = Date.now();
  try {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        "X-Forwarded-For": ip || nextIp(),
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeout),
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* not JSON: recorded by the caller */
    }
    return { status: res.status, json, text, ms: Date.now() - started };
  } catch (err) {
    return { status: 0, json: null, text: String(err), ms: Date.now() - started };
  }
}

export async function login(email, password = PASSWORD) {
  const r = await call("POST", "/api/auth/login", { body: { email, password } });
  if (r.status !== 200) throw new Error(`login ${email}: ${r.status} ${r.text.slice(0, 300)}`);
  return { token: r.json.data.tokens.accessToken, user: r.json.data.user };
}

export const isoDay = (offset = 0) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
export const isoAt = (offsetHours = 0) => new Date(Date.now() + offsetHours * 3600000).toISOString();
