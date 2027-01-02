import { chromium } from "playwright";
import type { ParsedDocument } from "@baymax/contracts/knowledge-opportunities";
import { parseHtml } from "./html.parser.ts";
/** Offline rendering of the already authorized bytes. Never navigate or load external resources. */
export async function parseRenderedHtml(
  bytes: Uint8Array,
  url: string,
  executablePath: string,
): Promise<ParsedDocument> {
  const html = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    chromiumSandbox: true,
    timeout: 4000,
    args: ["--disable-background-networking"],
    env: { PATH: "/usr/bin:/bin", LANG: "C.UTF-8" },
  });
  try {
    const context = await browser.newContext({
      offline: true,
      serviceWorkers: "block",
      acceptDownloads: false,
      javaScriptEnabled: true,
    });
    try {
      await context.route("**/*", (route) => route.abort());
      await context.routeWebSocket("**/*", (socket) => socket.close());
      const page = await context.newPage();
      context.on("page", (popup) => {
        if (popup !== page) void popup.close().catch(() => undefined);
      });
      const csp =
        "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; img-src 'none'; form-action 'none'; frame-src 'none'; base-uri 'none'\">";
      await page.setContent(csp + html, {
        waitUntil: "domcontentloaded",
        timeout: 2500,
      });
      if (page.url() !== "about:blank") throw Error("Unexpected navigation");
      const rendered = await page.content();
      if (Buffer.byteLength(rendered) > 1_000_000)
        throw Error("Rendered size limit");
      const result = parseHtml(new TextEncoder().encode(rendered), url);
      return {
        ...result,
        parser: "rendered-html",
        limitations: [...result.limitations, "offline-rendering"],
      };
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
}
