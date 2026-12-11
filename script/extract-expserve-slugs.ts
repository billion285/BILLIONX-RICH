import fs from "fs";
import path from "path";

function extractSlugsFromHtml(html: string): string[] {
  // Matches href="/backward/[slug]"
  const re = /href="\/backward\/([^"]+)"/g;
  const slugs = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const slug = decodeURIComponent(m[1]).trim();
    if (slug) slugs.add(slug);
  }
  return Array.from(slugs).sort((a, b) => a.localeCompare(b));
}

async function main() {
  const input = path.join(process.cwd(), "data-lotto.html");
  const output = path.join(process.cwd(), "server", "services", "expserveSlugs.json");

  if (!fs.existsSync(input)) {
    throw new Error(`Missing ${input}`);
  }

  const html = fs.readFileSync(input, "utf8");
  const slugs = extractSlugsFromHtml(html);

  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, JSON.stringify({ version: 1, generatedAt: new Date().toISOString(), slugs }, null, 2), "utf8");

  console.log(`Extracted ${slugs.length} slugs -> ${output}`);
}

main().catch((err) => {
  console.error("extract-expserve-slugs failed:", err);
  process.exit(1);
});

