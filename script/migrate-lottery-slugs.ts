import 'dotenv/config';
import { db } from "../server/db";
import { lotteries } from "../shared/schema";
import { eq, isNull } from "drizzle-orm";

/**
 * Mapping of lottery name patterns to exphuay.com slugs.
 * Pattern matching is case-insensitive.
 */
const SLUG_MAPPINGS: { pattern: RegExp; slug: string }[] = [
    // === หวยลาว (Specific First) ===
    { pattern: /ลาว.*พัฒนา.*เช้า.*(?:VIP|วีไอพี)/i, slug: "laospattana-morning-vip" },
    { pattern: /ลาว.*พัฒนา.*เช้า/i, slug: "laopattana-morning" },
    { pattern: /ลาว.*พัฒนา.*(?:กลางวัน|มิดเดย์)/i, slug: "laopattanamidday" },
    { pattern: /ลาว.*(?:Star|สตาร์).*(?:VIP|วีไอพี)/i, slug: "laostarsvip" },
    { pattern: /ลาว.*(?:Star|สตาร์)/i, slug: "laostars" },
    { pattern: /ลาว.*(?:Union|ยูเนี่ยน|สามัคคี).*(?:VIP|วีไอพี)/i, slug: "laounionvip" },
    { pattern: /ลาว.*(?:Union|ยูเนี่ยน|สามัคคี)/i, slug: "laounion" },
    { pattern: /ลาว.*(?:VIP|วีไอพี)/i, slug: "laosvip" },
    { pattern: /ลาว.*(?:TV|ทีวี)/i, slug: "laotv" },
    { pattern: /ลาว.*(?:Extra|เอ็กซ์ตร้า)/i, slug: "laoextra" },
    { pattern: /ลาว.*(?:HD|เอชดี)/i, slug: "laoshd" },
    { pattern: /ลาว.*(?:Premium|พรีเมียม)/i, slug: "laopremium" },
    { pattern: /ลาว.*(?:Plus|พลัส)/i, slug: "laoplus" },
    { pattern: /ลาว.*(?:Super|ซุปเปอร์)/i, slug: "laosuper" },
    { pattern: /ลาว.*กาชาด/i, slug: "laoredcross" },
    { pattern: /ลาว.*สันติภาพ/i, slug: "laosantipap" },
    { pattern: /ลาว.*(?:Special|สเปเชียล|พิเศษ)/i, slug: "laospecial" },
    { pattern: /ลาว.*(?:Asean|อาเซียน)/i, slug: "laosasean" },
    { pattern: /ลาว.*นครหลวง/i, slug: "loasnakonluuang" },
    { pattern: /ลาว.*(?:จำเริญ|เจริญ)/i, slug: "laojaroen" },
    { pattern: /ลาว.*มงคล/i, slug: "laomongkol" },
    { pattern: /ลาว.*สบายดี/i, slug: "laossabaidee" },
    { pattern: /ลาว.*รุ่งเรือง|ลาว.*ร่ำรวย/i, slug: "laorumruay" },
    { pattern: /ลาว.*มั่งคั่ง/i, slug: "laomungkung" },
    { pattern: /ลาว.*มั่นคง/i, slug: "laomunkong" },
    { pattern: /ลาว.*ปะตูไซ/i, slug: "laopatuxay" },
    { pattern: /ลาว.*ชาวบ้าน/i, slug: "laocitizen" },
    { pattern: /ลาว.*นิยม/i, slug: "laosniyom" },
    { pattern: /ลาว.*(?:ศิริราศ|สิยารา)/i, slug: "laosiyara" },
    { pattern: /ลาว.*พัฒนา|ลาว.*ดีเวลลอป/i, slug: "laosdevelops" },
    { pattern: /ลาว.*ก้าวหน้า/i, slug: "laokaownah" },
    { pattern: /ลาว.*เช้า/i, slug: "laochowlottery" },

    // === หวยเวียดนาม (Hanoi) ===
    { pattern: /ฮานอย.*(?:VIP|วีไอพี)/i, slug: "mlnhngo" },
    { pattern: /ฮานอย.*พิเศษ/i, slug: "xsthm" },
    { pattern: /ฮานอย.*เช้า/i, slug: "xsktvn" },
    { pattern: /ฮานอย.*(?:TV|ทีวี)/i, slug: "minhngoctv" },
    { pattern: /ฮานอย.*สตาร์/i, slug: "minhngocstar" },
    { pattern: /ฮานอย.*กาชาด/i, slug: "xosoredcross" },
    { pattern: /ฮานอย.*สามัคคี/i, slug: "xosounion" },
    { pattern: /ฮานอย.*พัฒนา/i, slug: "xosodevelop" },
    { pattern: /ฮานอย.*เฉพาะกิจ/i, slug: "xstachroi" },
    { pattern: /ฮานอย.*ดึก/i, slug: "xsdky" },
    { pattern: /ฮานอย.*(?:Asean|อาเซียน)/i, slug: "hanoiasean" },
    { pattern: /ฮานอย.*(?:Visa|วีซ่า)/i, slug: "hanoi-visa" },
    { pattern: /ฮานอย.*4D/i, slug: "ketqua4d" },
    { pattern: /ฮานอย/i, slug: "minhngoc" },

    // === หวยหุ้น VIP ===
    { pattern: /นิเคอิ.*VIP.*เช้า/i, slug: "nikkei-vip-morning" },
    { pattern: /นิเคอิ.*VIP.*บ่าย/i, slug: "nikkei-vip-afternoon" },
    { pattern: /จีน.*VIP.*เช้า/i, slug: "szse-vip-morning" },
    { pattern: /จีน.*VIP.*บ่าย/i, slug: "szse-vip-afternoon" },
    { pattern: /ฮั่งเส็ง.*VIP.*เช้า/i, slug: "hsi-vip-morning" },
    { pattern: /ฮั่งเส็ง.*VIP.*บ่าย/i, slug: "hsi-vip-afternoon" },
    { pattern: /ไต้หวัน.*VIP/i, slug: "twse-vip" },
    { pattern: /เกาหลี.*VIP/i, slug: "ktop30-vip" },
    { pattern: /ดาวโจนส์.*VIP/i, slug: "dowjones-vip" },
    { pattern: /สิงคโปร์.*VIP/i, slug: "sgx-vip" },

    // === หวยหุ้นปกติ ===
    { pattern: /นิเคอิ.*เช้า/i, slug: "nikkei-morning" },
    { pattern: /นิเคอิ.*บ่าย/i, slug: "nikkei-afternoon" },
    { pattern: /จีน.*เช้า/i, slug: "szse-morning" },
    { pattern: /จีน.*บ่าย/i, slug: "szse-afternoon" },
    { pattern: /ฮั่งเส็ง.*เช้า/i, slug: "hsi-morning" },
    { pattern: /ฮั่งเส็ง.*บ่าย/i, slug: "hsi-afternoon" },
    { pattern: /ไต้หวัน/i, slug: "twse" },
    { pattern: /เกาหลี/i, slug: "ktop30" },
    { pattern: /ดาวโจนส์สตาร์/i, slug: "dowjonestar" },
    { pattern: /ดาวโจนส์/i, slug: "dji" },
    { pattern: /สิงคโปร์/i, slug: "sgx" },

    // === หวยหุ้น Special ===
    { pattern: /นิเคอิ.*Special.*เช้า/i, slug: "nikkei-special-morning" },
    { pattern: /นิเคอิ.*Special.*บ่าย/i, slug: "nikkei-special-afternoon" },
    { pattern: /จีน.*Special.*เช้า/i, slug: "szse-special-morning" },
    { pattern: /จีน.*Special.*บ่าย/i, slug: "szse-special-afternoon" },
    { pattern: /ฮั่งเส็ง.*Special.*เช้า/i, slug: "hsi-special-morning" },
    { pattern: /ฮั่งเส็ง.*Special.*บ่าย/i, slug: "hsi-special-afternoon" },
    { pattern: /ไต้หวัน.*Special/i, slug: "twse-special" },
    { pattern: /สิงคโปร์.*Special/i, slug: "sgx-special" },
    { pattern: /ดาวโจนส์.*Special/i, slug: "dowjone-special" },
    { pattern: /เกาหลี.*Special/i, slug: "krx-special" },

    // === หวยหุ้น VISA ===
    { pattern: /นิเคอิ.*Visa.*เช้า/i, slug: "nikkei-visa-morning" },
    { pattern: /นิเคอิ.*Visa.*บ่าย/i, slug: "nikkei-visa-afternoon" },
    { pattern: /จีน.*Visa.*เช้า/i, slug: "szse-visa-morning" },
    { pattern: /จีน.*Visa.*บ่าย/i, slug: "szse-visa-afternoon" },
    { pattern: /ฮ่องกง.*Visa/i, slug: "hongkong-visa" },
    { pattern: /ฮั่งเส็ง.*Visa.*เช้า/i, slug: "hangseng-visa-morning" },
    { pattern: /ฮั่งเส็ง.*Visa.*บ่าย/i, slug: "hangseng-visa-afternoon" },

    // === แม่โขง ===
    { pattern: /แม่โขง.*(?:VIP|วีไอพี)/i, slug: "maekhongvip" },
    { pattern: /แม่โขง.*(?:Gold|โกลด์)/i, slug: "maekhonggold" },
    { pattern: /แม่โขง.*(?:HD|เอชดี)/i, slug: "maekhonghd" },
    { pattern: /แม่โขง.*(?:Mega|เมก้า)/i, slug: "maekhongmega" },
    { pattern: /แม่โขง.*(?:Plus|พลัส)/i, slug: "maekhongplus" },
    { pattern: /แม่โขง.*(?:Star|สตาร์)/i, slug: "maekhongstar" },
    { pattern: /แม่โขง.*(?:Special|สเปเชียล|พิเศษ)/i, slug: "maekhongspecial" },
    { pattern: /แม่โขง.*(?:Today|ทูเดย์)/i, slug: "maekhongtoday" },
    { pattern: /แม่โขง.*(?:Night|ไนท์|กลางคืน)/i, slug: "maekhongnight" },
    { pattern: /แม่โขง.*พัฒนา/i, slug: "maekhongphatthana" },

    // === หวยยุโรป ===
    { pattern: /อังกฤษ.*(?:VIP|วีไอพี)/i, slug: "england-vip" },
    { pattern: /เยอรมัน.*(?:VIP|วีไอพี)/i, slug: "germany-vip" },
    { pattern: /รัสเซีย.*(?:VIP|วีไอพี)/i, slug: "russia-vip" },
    { pattern: /FTSE.*(?:Visa|วีซ่า)/i, slug: "ftse-visa" },
    { pattern: /FTSE|อังกฤษ/i, slug: "ftse100" },
    { pattern: /DAX.*(?:Visa|วีซ่า)/i, slug: "dax-visa" },
    { pattern: /DAX.*(?:Special|สเปเชียล|พิเศษ)/i, slug: "dax-special" },
    { pattern: /DAX|เยอรมัน/i, slug: "gdaxi" },
    { pattern: /RUSX.*(?:Special|สเปเชียล|พิเศษ)/i, slug: "rusx-special" },
    { pattern: /UKX.*(?:Special|สเปเชียล|พิเศษ)/i, slug: "ukx-special" },

    // === หวยอื่นๆ ===
    { pattern: /รัฐบาล/i, slug: "goverment" },
    { pattern: /ธกส|BAAC/i, slug: "baac" },
    { pattern: /ออมสิน|GSB/i, slug: "gsb" },
    { pattern: /หุ้นไทย|ไทยเย็น/i, slug: "set" },
    { pattern: /อียิปต์|EGX/i, slug: "egx30" },
    { pattern: /มาเลเซีย/i, slug: "magnum4d" },
    { pattern: /เวียงจันทน์.*Visa/i, slug: "vientiane-visa" },
    { pattern: /หลวงพระบาง.*Visa/i, slug: "luangprabang-visa" },
    { pattern: /สาละวัน.*Visa/i, slug: "salavan-visa" },
    { pattern: /พม่า|Myanmar/i, slug: "asiamyanmar" },
    { pattern: /อินดีเดีย|India/i, slug: "bsesn" },
    { pattern: /EU.*Lucky/i, slug: "euluckynumber" },
    { pattern: /MOEX.*Bluechip.*Visa/i, slug: "moexbluechip-visa" },
    { pattern: /MOEX|รัสเซีย/i, slug: "moexbc" },
];

function findSlugForLottery(name: string): string | null {
    for (const mapping of SLUG_MAPPINGS) {
        if (mapping.pattern.test(name)) {
            return mapping.slug;
        }
    }
    return null;
}

async function migrateExternalSlugs() {
    console.log("Starting externalSlug migration...");

    // Get all lotteries
    const allLotteries = await db.select().from(lotteries);
    console.log(`Found ${allLotteries.length} lotteries to process.`);

    let updated = 0;
    let skipped = 0;
    let noMatch = 0;

    for (const lottery of allLotteries) {
        const currentSlug = (lottery as any).externalSlug;
        const newSlug = findSlugForLottery(lottery.name);

        if (!newSlug) {
            console.log(`  ✗ ${lottery.name} → (no match found, keeping: ${currentSlug || 'none'})`);
            noMatch++;
            continue;
        }

        // Skip only if slug is already correct
        if (currentSlug === newSlug) {
            skipped++;
            continue;
        }

        // Update with new slug (overwrite old incorrect slug)
        await db.update(lotteries)
            .set({ externalSlug: newSlug } as any)
            .where(eq(lotteries.id, lottery.id));
        console.log(`  ✓ ${lottery.name} → ${newSlug}${currentSlug ? ` (was: ${currentSlug})` : ''}`);
        updated++;
    }

    console.log("\n=== Migration Summary ===");
    console.log(`Updated: ${updated}`);
    console.log(`Skipped (already correct): ${skipped}`);
    console.log(`No match found: ${noMatch}`);
    console.log("Done!");

    process.exit(0);
}

migrateExternalSlugs().catch((err) => {
    console.error("Migration failed:", err);
    process.exit(1);
});
