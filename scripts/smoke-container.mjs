import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

const origin = process.argv[2] ?? "http://localhost:3000";

async function get(path) {
  const response = await fetch(new URL(path, origin), {
    headers: { cookie: "locale=en" },
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, 200, `GET ${path} returned ${response.status}`);
  return response;
}

// Proxy có thể vừa khởi động khi Compose trả quyền điều khiển cho script.
const deadline = Date.now() + 30_000;
let home;
while (true) {
  try {
    home = await (await get("/")).text();
    break;
  } catch (error) {
    if (Date.now() >= deadline) throw error;
    await delay(1000);
  }
}
assert.match(home, /<title>[^<]*Dear World/i);

const login = await (await get("/cms/login")).text();
assert.match(login, /Sign in|Đăng nhập/);

for (const asset of ["/favicon/android-chrome-192x192.png", "/favicon/email-banner.jpg"]) {
  const response = await get(asset);
  assert.match(response.headers.get("content-type") ?? "", /^image\//);
  assert.ok((await response.arrayBuffer()).byteLength > 0, `Empty asset ${asset}`);
}

const nextAsset = home.match(/(?:src|href)="(\/_next\/static\/[^"?]+\.(?:js|css))(?:\?[^"]*)?"/)?.[1];
assert.ok(nextAsset, "The map page did not reference a Next.js static asset");
assert.ok((await (await get(nextAsset)).arrayBuffer()).byteLength > 0, `Empty asset ${nextAsset}`);

const viewport = "/api/submissions?west=-180&south=-90&east=180&north=90";
const submissions = await (await get(viewport)).json();
assert.ok(Array.isArray(submissions), "The viewport API did not return a list");

console.log("Container smoke test passed for the map, CMS login, static assets and viewport API.");
