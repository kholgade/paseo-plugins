import puppeteer from "puppeteer-core";
import { createRequire } from "node:module";
import { join, dirname } from "node:path";
const require = createRequire(import.meta.url);
let data = "";
for await (const chunk of process.stdin) data += chunk;
const { code, dark } = JSON.parse(data);
if (code.length > 30000 || /%%\s*\{|^\s*---|^\s*click\s/im.test(code))
  throw Error("Unsupported directives");
const browser = await puppeteer.launch({
  executablePath:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--disable-background-networking"],
  pipe: true,
});
try {
  const page = await browser.newPage();
  await page.setOfflineMode(true);
  await page.setRequestInterception(true);
  page.on("request", (r) => r.abort());
  await page.setViewport({ width: 1400, height: 900, deviceScaleFactor: 1.5 });
  await page.addScriptTag({
    path: join(dirname(require.resolve("mermaid")), "mermaid.min.js"),
  });
  await page.evaluate(
    async ({ code, dark }) => {
      document.body.style.background = dark ? "#191b20" : "white";
      window.mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        theme: dark ? "dark" : "default",
        maxEdges: 500,
      });
      const { svg } = await window.mermaid.render("diagram", code);
      document.body.innerHTML = svg;
    },
    { code, dark },
  );
  const svg = await page.$("svg");
  const box = await svg.boundingBox();
  if (!box || box.height > 5000 || box.width > 5000)
    throw Error("Diagram too large");
  const png = await svg.screenshot({ encoding: "base64" });
  if (png.length > 1800000) throw Error("Image too large");
  process.stdout.write(
    JSON.stringify({ png, width: box.width, height: box.height }),
  );
} finally {
  await browser.close();
}
