import { type Express } from "express";
import { createServer as createViteServer, createLogger } from "vite";
import { type Server } from "http";
import viteConfig from "../vite.config";
import fs from "fs";
import path from "path";
import { nanoid } from "nanoid";

const viteLogger = createLogger();

export async function setupVite(server: Server, app: Express) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server, path: "/vite-hmr" },
    allowedHosts: true as const,
  };

  const vite = await createViteServer({
    ...viteConfig,
    configFile: false,
    customLogger: {
      ...viteLogger,
      error: (msg, options) => {
        viteLogger.error(msg, options);
        process.exit(1);
      },
    },
    server: serverOptions,
    appType: "custom",
  });

  app.use(vite.middlewares);

  app.use("*", async (req, res, next) => {
    const url = req.originalUrl;

    try {
      const clientTemplate = path.resolve(
        process.cwd(),
        "client",
        "index.html",
      );

      // always reload the index.html file from disk incase it changes
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`,
      );
      const page = await vite.transformIndexHtml(url, template);

      // Inject Site Settings (Open Graph / Title)
      try {
        const { storage } = await import("./storage");
        const settings = await storage.getSiteSettings();
        const ogTitle = settings?.ogTitle || settings?.browserTitle || "BILLIONXRICH";
        const ogDesc = settings?.ogDescription || "BILLIONXRICH";
        const ogImage = settings?.ogImageUrl || "";

        const finalPage = page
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
            <script>window.__INITIAL_SITE_SETTINGS__ = ${JSON.stringify(settings)};</script>
            </head>`);

        res.status(200).set({ "Content-Type": "text/html" }).end(finalPage);
      } catch (err) {
        // Fallback if storage fails
        res.status(200).set({ "Content-Type": "text/html" }).end(page);
      }
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}
