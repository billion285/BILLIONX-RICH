import fs from "fs";
import path from "path";

type Snapshot = {
  lotteries: { name: string; externalSlug: string | null }[];
};

type SlugList = { slugs: string[] };

async function main() {
  const snapshotPath = path.join(process.cwd(), "server", "seed", "lotterySnapshot.json");
  const slugListPath = path.join(process.cwd(), "server", "services", "expserveSlugs.json");

  if (!fs.existsSync(snapshotPath)) throw new Error(`Missing ${snapshotPath}`);
  if (!fs.existsSync(slugListPath)) throw new Error(`Missing ${slugListPath} (run npm run expserve:slugs)`);

  const snapshot = JSON.parse(fs.readFileSync(snapshotPath, "utf8")) as Snapshot;
  const slugList = JSON.parse(fs.readFileSync(slugListPath, "utf8")) as SlugList;
  const supported = new Set(slugList.slugs ?? []);

  const withSlug = snapshot.lotteries.filter((l) => !!l.externalSlug);
  const missingSlug = snapshot.lotteries.filter((l) => !l.externalSlug);
  const unsupported = withSlug.filter((l) => !supported.has(l.externalSlug as string));

  console.log(`lotteries total: ${snapshot.lotteries.length}`);
  console.log(`- with externalSlug: ${withSlug.length}`);
  console.log(`- missing externalSlug: ${missingSlug.length}`);
  console.log(`- externalSlug not in data-lotto.html: ${unsupported.length}`);

  if (missingSlug.length) {
    console.log("\nMissing externalSlug:");
    for (const l of missingSlug) console.log(`- ${l.name}`);
  }
  if (unsupported.length) {
    console.log("\nUnsupported externalSlug (not found in data-lotto.html):");
    for (const l of unsupported) console.log(`- ${l.name}: ${l.externalSlug}`);
  }
}

main().catch((err) => {
  console.error("check-expserve-coverage failed:", err);
  process.exit(1);
});

