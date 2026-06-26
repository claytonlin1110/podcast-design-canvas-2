// Browser acceptance for locked canvas layer immovability (#190).
// Run: node tests/browser-canvas-layer-lock.mjs
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const port = 8768;

function mime(path) {
  const ext = extname(path);
  if (ext === ".html") return "text/html";
  if (ext === ".css") return "text/css";
  if (ext === ".js") return "text/javascript";
  return "application/octet-stream";
}

function startServer() {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      const rel = req.url === "/" ? "/index.html" : req.url.split("?")[0];
      const file = join(root, rel.replace(/^\//, ""));
      if (!file.startsWith(root) || !existsSync(file)) {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      res.writeHead(200, { "Content-Type": mime(file) });
      res.end(readFileSync(file));
    });
    server.listen(port, () => resolve(server));
  });
}

async function completeSetup(page) {
  await page.getByRole("button", { name: "Start blank episode" }).click();
  await page.waitForSelector("form.setup-import");
  await page.locator("#f-episodeName").fill("Founders Unfiltered #7");
  await page.locator("#f-sp-0-name").fill("Sam Rivera");
  await page.locator("#f-sp-1-name").fill("Dana Kim");
  await page.locator("#f-sp-2-name").fill("Alex Chen");
  await page.locator(".setup-preset-card").first().click();
  await page.locator(".guided-workspace").waitFor({ state: "visible" });
}

async function openCanvasEditor(page) {
  await page.locator(".workspace-checklist-open").filter({ hasText: "Open canvas editor" }).first().click();
  await page.locator(".canvas-step").waitFor({ state: "visible" });
}

async function titleLayerRow(page) {
  return page.locator(".canvas-layer").filter({ hasText: "Title moment" }).first();
}

async function titleStageNode(page) {
  return page.locator('.canvas-stage [data-layer-id].canvas-obj-title').first();
}

async function dragTitle(page, deltaX, deltaY) {
  const node = await titleStageNode(page);
  const box = await node.boundingBox();
  if (!box) {
    throw new Error("title layer not found on canvas stage");
  }
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + deltaX, startY + deltaY, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(150);
}

async function boxNear(a, b, tolerance = 2) {
  return Math.abs(a.x - b.x) <= tolerance
    && Math.abs(a.y - b.y) <= tolerance
    && Math.abs(a.width - b.width) <= tolerance
    && Math.abs(a.height - b.height) <= tolerance;
}

async function main() {
  const server = await startServer();
  let browser;
  let failed = false;
  const log = (ok, msg) => {
    console.log(`${ok ? "  ok" : " FAIL"} ${msg}`);
    if (!ok) failed = true;
  };

  try {
    const { chromium } = await import("playwright");
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "networkidle" });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: "networkidle" });

    await completeSetup(page);
    await openCanvasEditor(page);
    log(await page.locator(".canvas-step").isVisible(), "Canvas editor opens from workspace");

    const titleRow = await titleLayerRow(page);
    const beforeLockBox = await (await titleStageNode(page)).boundingBox();
    await titleRow.getByRole("button", { name: "Lock" }).click();
    log(await titleRow.locator('button:has-text("Unlock")').isVisible(), "Title layer lock toggles on");

    const upDisabled = await titleRow.getByRole("button", { name: /Move Title moment up/ }).isDisabled();
    const downDisabled = await titleRow.getByRole("button", { name: /Move Title moment down/ }).isDisabled();
    log(upDisabled && downDisabled, "Reorder buttons disabled while title layer is locked");

    await dragTitle(page, 120, 80);
    const afterLockedDrag = await (await titleStageNode(page)).boundingBox();
    log(await boxNear(beforeLockBox, afterLockedDrag), "Locked title layer ignores drag");

    await titleRow.getByRole("button", { name: "Unlock" }).click();
    log(!(await titleRow.getByRole("button", { name: /Move Title moment up/ }).isDisabled()), "Unlock re-enables reorder controls");

    const beforeUnlockDrag = await (await titleStageNode(page)).boundingBox();
    await dragTitle(page, 100, 60);
    const afterUnlockDrag = await (await titleStageNode(page)).boundingBox();
    log(!(await boxNear(beforeUnlockDrag, afterUnlockDrag)), "Unlocked title layer moves on drag");
  } catch (err) {
    console.error(err);
    failed = true;
  } finally {
    if (browser) await browser.close();
    server.close();
  }

  if (failed) {
    process.exit(1);
  }
  console.log("\nBrowser canvas layer lock: all checks passed.");
}

main();
