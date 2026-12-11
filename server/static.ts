import express, { type Express } from "express";
import fs from "fs";
import path from "path";

export function serveStatic(app: Express) {
  const distPath = path.resolve(__dirname, "public");
  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`,
    );
  }

  // Hashed assets (JS/CSS chunks) - cache for 1 year (immutable, filename changes on rebuild)
  app.use("/assets", express.static(path.join(distPath, "assets"), {
    maxAge: "1y",
    immutable: true,
  }));

  // All other static files - short cache with revalidation
  app.use(express.static(distPath, {
    maxAge: "1h",
    setHeaders: (res, filePath) => {
      // HTML files should never be cached to prevent stale chunk references
      if (filePath.endsWith(".html")) {
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      }
    },
  }));

  // fall through to index.html if the file doesn't exist
  app.use("*", async (_req, res) => {
    try {
      const indexPath = path.resolve(distPath, "index.html");
      let page = await fs.promises.readFile(indexPath, "utf-8");

      // Inject Site Settings
      try {
        const { storage } = await import("./storage");
        const settings = await storage.getSiteSettings();
        const ogTitle = settings?.ogTitle || settings?.browserTitle || "BILLIONXRICH";
        const ogDesc = settings?.ogDescription || "BILLIONXRICH";
        const ogImage = settings?.ogImageUrl || "";

        // Strip large data URI fields from inline settings to keep HTML small.
        // Data URIs (base64 images) can be 500KB+ and bloat every page load.
        // The client will fetch full settings from /api/site-settings separately.
        const inlineSettings: any = settings ? { ...settings } : null;
        if (inlineSettings) {
          inlineSettings.logoUrl = "/logo.png";
          inlineSettings.faviconUrl = "/favicon.png";
          inlineSettings.logoType = "image";
          if (typeof inlineSettings.ogImageUrl === 'string' && inlineSettings.ogImageUrl.startsWith('data:')) {
            inlineSettings.ogImageUrl = null;
          }
        }

        page = page
          .replace(/<title>.*?<\/title>/, `<title>${ogTitle}</title>`)
          .replace(/<meta name="description" content=".*?" \/>/, `<meta name="description" content="${ogDesc}" />`)
          .replace('</head>', `
            <meta property="og:title" content="${ogTitle}" />
            <meta property="og:description" content="${ogDesc}" />
            <meta property="og:image" content="${ogImage}" />
            <meta property="twitter:card" content="summary_large_image" />
            <meta property="twitter:title" content="${ogTitle}" />
            <meta property="twitter:description" content="${ogDesc}" />
            <meta property="twitter:image" content="${ogImage}" />
            <script>window.__INITIAL_SITE_SETTINGS__ = ${JSON.stringify(inlineSettings)};</script>
            </head>`);
      } catch (e) {
        console.error("Failed to load site settings for static serve:", e);
      }

      res.status(200).set({
        "Content-Type": "text/html",
        "Cache-Control": "no-cache, no-store, must-revalidate",
        "Pragma": "no-cache",
        "Expires": "0",
      }).end(page);
    } catch (e) {
      console.error("Failed to serve index.html:", e);
      res.status(500).end("Internal Server Error");
    }
  });
}
