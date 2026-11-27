import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";

// The report's fonts come from Google Fonts; nothing else may load while it prints.
const ALLOWED = /^(data:|https:\/\/fonts\.(googleapis|gstatic)\.com\/)/;

/**
 * Prints report HTML to A4 PDFs in headless Chrome. The report places its blocks on pages with
 * its own script, so it takes a real browser to print it exactly as it looks on screen.
 * The Chrome comes from @sparticuz/chromium, a build made to run on serverless hosts (Vercel)
 * as well as on Linux; keep its version in step with puppeteer-core's Chrome.
 */
export async function toPdfs(htmls: string[]): Promise<Uint8Array[]> {
  const browser = await puppeteer.launch({
    args: await puppeteer.defaultArgs({ args: chromium.args, headless: "shell" }),
    executablePath: await chromium.executablePath(),
    headless: "shell",
  });
  try {
    const out: Uint8Array[] = [];
    for (const html of htmls) {
      const page = await browser.newPage();
      await page.setRequestInterception(true);
      page.on("request", (req) => void (ALLOWED.test(req.url()) ? req.continue() : req.abort()));
      await page.setContent(html, { waitUntil: "load" });
      // The report lays itself out once its fonts are ready: wait for that, then one frame.
      await page.evaluate(() => document.fonts.ready.then(() => new Promise((done) => requestAnimationFrame(done))));
      out.push(await page.pdf({ preferCSSPageSize: true, printBackground: true }));
      await page.close();
    }
    return out;
  } finally {
    await browser.close();
  }
}
