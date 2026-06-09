import fs from "node:fs/promises";
import { chromium } from "@playwright/test";
import { PDFDocument } from "pdf-lib";

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function buildHtml({ title, url, content }) {
  const safeTitle = escapeHtml(title || "Untitled");
  const safeUrl = escapeHtml(url || "");

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    @page { size: 1404px 1872px; margin: 92px 96px; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      color: #111;
      background: #fff;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 34px;
      line-height: 1.55;
    }
    h1 {
      margin: 0 0 18px;
      font-size: 54px;
      line-height: 1.16;
      font-weight: 700;
    }
    .source {
      margin-bottom: 44px;
      color: #555;
      font-size: 24px;
      overflow-wrap: anywhere;
    }
    article {
      width: 100%;
    }
    article h1, article h2, article h3 {
      margin: 34px 0 16px;
      line-height: 1.25;
    }
    article h1 { font-size: 48px; }
    article h2 { font-size: 42px; }
    article h3 { font-size: 36px; }
    article p, article li {
      margin: 0 0 20px;
    }
    article img {
      max-width: 100%;
      height: auto;
      filter: grayscale(1);
    }
    article pre, article code {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 24px;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    article blockquote {
      margin: 24px 0;
      padding-left: 24px;
      border-left: 6px solid #999;
      color: #333;
    }
  </style>
</head>
<body>
  <h1>${safeTitle}</h1>
  ${safeUrl ? `<div class="source">${safeUrl}</div>` : ""}
  <article>${content || ""}</article>
</body>
</html>`;
}

export async function createPdf(input, outputPath) {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1404, height: 1872 },
      deviceScaleFactor: 1
    });
    await page.setContent(buildHtml(input), { waitUntil: "networkidle" });
    await page.pdf({
      path: outputPath,
      width: "1404px",
      height: "1872px",
      printBackground: true,
      preferCSSPageSize: true
    });
  } finally {
    await browser.close();
  }

  const stat = await fs.stat(outputPath);
  const pdf = await PDFDocument.load(await fs.readFile(outputPath));
  return {
    size: stat.size,
    pageCount: pdf.getPageCount()
  };
}
