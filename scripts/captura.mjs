// Uso: node scripts/captura.mjs <ruta> <archivo.png> [ancho] [alto] [tema] [presentacion]
// Saca una captura con Chromium y avisa si hay errores o desplazamiento horizontal.
import { chromium } from "playwright-core";

const [path = "/", file = "captura.png", width = "1280", height = "800", theme = "light", present = "no"] =
  process.argv.slice(2);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: Number(width), height: Number(height) },
  hasTouch: Number(width) < 600,
});
page.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log(`[${m.type()}]`, m.text().slice(0, 400)));
page.on("pageerror", (e) => console.log("[pageerror]", e.message.slice(0, 400)));
await page.addInitScript(
  ([t, p]) => {
    localStorage.setItem("traza:tema", t);
    localStorage.setItem("traza:presentacion", p);
  },
  [theme, present],
);
await page.goto((process.env.BASE ?? "http://localhost:3000") + path, { waitUntil: "load" });
await page.waitForTimeout(1500);
const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
console.log(extra > 0 ? `DESBORDE HORIZONTAL: ${extra}px` : "sin desborde horizontal");
await page.screenshot({ path: file, fullPage: process.env.FULL === "1" });
await browser.close();
