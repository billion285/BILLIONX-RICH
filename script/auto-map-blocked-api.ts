/**
 * Auto-Map Blocked API Slugs
 * 
 * ดึงรายชื่อหวยจาก DB แล้วจับคู่กับ mapping ของ API ต้นทาง
 * อ้างอิงจาก Desktop\API\server\utils\lottery-mapping.ts
 * 
 * Usage: npx tsx script/auto-map-blocked-api.ts
 * Add --apply flag to actually write to DB
 */
import 'dotenv/config';
import { Pool } from 'pg';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// =============================================
// Mapping table from API ต้นทาง (lottery-mapping.ts)
// ชื่อหวย JAORUAY → Standard ID ของ API
// =============================================
const JAORUAY_TO_API_MAPPING: [RegExp | string, string][] = [
  // ── ฮั่งเส็ง (Hang Seng) ──
  ['หุ้นฮั่งเส็ง VIP เช้า', 'hangseng_vip_morning'],
  ['หุ้นฮั่งเส็ง VIP บ่าย', 'hangseng_vip_afternoon'],
  ['หุ้นฮั่งเส็ง VISA เช้า', 'hangseng_visa_morning'],
  ['หุ้นฮั่งเส็ง VISA บ่าย', 'hangseng_visa_afternoon'],
  ['หุ้นฮั่งเส็งพิเศษ เช้า', 'hangseng_special_morning'],
  ['หุ้นฮั่งเส็งพิเศษ บ่าย', 'hangseng_special_afternoon'],
  ['หุ้นฮั่งเส็งเช้า', 'hangseng_morning'],
  ['หุ้นฮั่งเส็ง เช้า', 'hangseng_morning'],
  ['หุ้นฮั่งเส็งบ่าย', 'hangseng_afternoon'],
  ['หุ้นฮั่งเส็ง บ่าย', 'hangseng_afternoon'],

  // ── นิคเคอิ (Nikkei) ──
  ['หุ้นนิคเคอิ VIP เช้า', 'nikkei_vip_morning'],
  ['หุ้นนิคเคอิ VIP บ่าย', 'nikkei_vip_afternoon'],
  ['หุ้นนิคเคอิ VISA เช้า', 'nikkei_visa_morning'],
  ['หุ้นนิคเคอิ VISA บ่าย', 'nikkei_visa_afternoon'],
  ['หุ้นนิคเคอิพิเศษ เช้า', 'nikkei_special_morning'],
  ['หุ้นนิคเคอิพิเศษ บ่าย', 'nikkei_special_afternoon'],
  ['หุ้นนิคเคอิเช้า', 'nikkei_morning'],
  ['หุ้นนิคเคอิ เช้า', 'nikkei_morning'],
  ['หุ้นนิคเคอิบ่าย', 'nikkei_afternoon'],
  ['หุ้นนิคเคอิ บ่าย', 'nikkei_afternoon'],

  // ── จีน (China) ──
  ['หุ้นจีน VIP เช้า', 'china_vip_morning'],
  ['หุ้นจีน VIP บ่าย', 'china_vip_afternoon'],
  ['หุ้นจีน VISA เช้า', 'china_visa_morning'],
  ['หุ้นจีน VISA บ่าย', 'china_visa_afternoon'],
  ['หุ้นจีนพิเศษ เช้า', 'china_special_morning'],
  ['หุ้นจีนพิเศษ บ่าย', 'china_special_afternoon'],
  ['หุ้นจีนเช้า', 'china_morning'],
  ['หุ้นจีน เช้า', 'china_morning'],
  ['หุ้นจีนบ่าย', 'china_afternoon'],
  ['หุ้นจีน บ่าย', 'china_afternoon'],

  // ── หุ้นอื่นๆ ──
  ['หุ้นดาวโจนส์พิเศษ', 'dowjones_special'],
  ['หุ้นดาวโจนส์ VISA', 'dowjones_visa'],
  ['ดาวโจนส์ VIP', 'dowjones_vip'],
  ['ดาวโจนส์สตาร์', 'dowjones_star'],
  ['หุ้นดาวโจนส์', 'dowjones'],
  ['หุ้นสิงคโปร์ VIP', 'singapore_vip'],
  ['สิงคโปร์พิเศษ', 'singapore_special'],
  ['หุ้นสิงคโปร์', 'singapore'],
  ['หุ้นไต้หวัน VIP', 'taiwan_vip'],
  ['หุ้นไต้หวันพิเศษ', 'taiwan_special'],
  ['หุ้นไต้หวัน', 'taiwan'],
  ['หุ้นเกาหลี VIP', 'korea_vip'],
  ['หุ้นเกาหลีพิเศษ', 'korea_special'],
  ['หุ้นเกาหลี', 'korea'],
  ['หุ้นอังกฤษพิเศษ', 'english_special'],
  ['หุ้นอังกฤษ VISA', 'english_visa'],
  ['อังกฤษ VIP', 'english_vip'],
  ['หุ้นอังกฤษ', 'english'],
  ['หุ้นเยอรมันพิเศษ', 'german_special'],
  ['หุ้นเยอรมัน VISA', 'german_visa'],
  ['เยอรมัน VIP', 'german_vip'],
  ['หุ้นเยอรมัน', 'german'],
  ['หุ้นรัสเซียพิเศษ', 'russia_special'],
  ['หุ้นรัสเซีย VISA', 'russia_visa'],
  ['รัสเซีย VIP', 'russia_vip'],
  ['หุ้นรัสเซีย', 'russia'],
  ['หุ้นอินเดีย', 'india'],
  ['หุ้นไทยเย็น', 'stock_thai_evening'],
  ['หวยหุ้นไทย', 'stock_thai'],
  ['หุ้นเวียดนามพิเศษ เช้า', 'vietnam_special_morning'],
  ['หุ้นเวียดนามพิเศษ บ่าย', 'vietnam_special_afternoon'],

  // ── ฮานอย (Hanoi/Vietnam) ──
  ['ฮานอยเฉพาะกิจ', 'hanoi_specific'],
  ['ฮานอยสามัคคี', 'hanoi_samakkhi'],
  ['ฮานอยกาชาด', 'hanoi_redcross'],
  ['ฮานอยอาเซียน', 'hanoi_asean'],
  ['ฮานอยพิเศษ', 'hanoi_special'],
  ['สามอ่อยพัฒนา', 'hanoi_pattana'],
  ['ฮานอยพัฒนา', 'hanoi_pattana'],
  ['ฮานอยสตาร์', 'hanoi_star'],
  ['ฮานอย Extra', 'hanoi_extra'],
  ['ฮานอย VISA', 'hanoi_visa'],
  ['ฮานอยเช้า', 'hanoi_morning'],
  ['ฮานอย VIP', 'hanoi_vip'],
  ['ฮานอยปกติ', 'hanoi_normal'],
  ['ฮานอยดึก', 'hanoi_late'],
  ['ฮานอยทีวี', 'hanoi_tv'],
  ['ฮานอย HD', 'hanoi_hd'],
  ['ฮานอย 4D', 'hanoi_4d'],
  ['เวียดนาม VIP', 'vietnam_vip'],
  ['เวียดนามปกติ', 'vietnam_normal'],

  // ── ลาว (Laos) ──
  ['ลาวพัฒนาเช้า VIP', 'lao_pattana_morning_vip'],
  ['หลวงพระบาง VISA', 'lao_luangprabang_visa'],
  ['เวียงจันทน์ VISA', 'lao_vientiane_visa'],
  ['ลาวพิเศษรอบเที่ยง', 'lao_special_noon'],
  ['สาละวัน VISA', 'lao_salavan_visa'],
  ['ลาวสามัคคี VIP', 'lao_union_vip'],
  ['ลาวสตาร์ VIP', 'lao_star_vip'],
  ['ลาวนครหลวง', 'lao_nakhonluang'],
  ['ลาวพัฒนาเช้า', 'lao_pattana_morning'],
  ['ลาวพัฒนาเที่ยง', 'lao_pattana_noon'],
  ['ลาวรุ่งเรือง', 'lao_rungruang'],
  ['ลาวสันติภาพ', 'lao_santipap'],
  ['ลาวก้าวหน้า', 'lao_kaona'],
  ['ลาวพรีเมี่ยม', 'lao_premium'],
  ['ลาวมั่งคั่ง', 'lao_mungkang'],
  ['ลาวประตูชัย', 'lao_patuxay'],
  ['ลาวกาชาด', 'lao_redcross'],
  ['ลาวมั่นคง', 'lao_munkong'],
  ['ลาวร่ำรวย', 'lao_rumruay'],
  ['ลาวสบายดี', 'lao_sabaidee'],
  ['ประชาชนลาว', 'lao_citizen'],
  ['ลาวอาเซียน', 'lao_asean'],
  ['ลาวสามัคคี', 'lao_union'],
  ['ลาวไอยรา', 'lao_iyara'],
  ['ลาวซูเปอร์', 'lao_super'],
  ['ลาวพิเศษ', 'lao_special'],
  ['ลาวพัฒนา', 'lao_pattana'],
  ['ลาวเจริญ', 'lao_charoen'],
  ['ลาวมงคล', 'lao_mongkol'],
  ['ลาว Extra', 'lao_extra'],
  ['ลาวนิยม', 'lao_niyom'],
  ['ลาวสตาร์', 'lao_star'],
  ['ลาวเช้า', 'lao_morning'],
  ['ลาว VISA', 'lao_visa'],
  ['ลาวพลัส', 'lao_plus'],
  ['ลาว VIP', 'lao_vip'],
  ['ลาวทีวี', 'lao_tv'],
  ['ลาว HD', 'lao_hd'],

  // ── แม่โขง (Mekong) ──
  ['แม่โขงพิเศษ', 'mekong_special'],
  ['แม่โขงพัฒนา', 'mekong_pattana'],
  ['แม่โขงทูเดย์', 'mekong_today'],
  ['แม่โขงปกติ', 'mekong_normal'],
  ['แม่โขงเมก้า', 'mekong_mega'],
  ['แม่โขงสตาร์', 'mekong_star'],
  ['แม่โขงโกลด์', 'mekong_gold'],
  ['แม่โขงไนท์', 'mekong_night'],
  ['แม่โขงพลัส', 'mekong_plus'],
  ['แม่โขง VIP', 'mekong_vip'],
  ['แม่โขง HD', 'mekong_hd'],

  // ── อื่นๆ ──
  ['ฮ่องกง VISA', 'hongkong_visa'],
  ['มาเลย์', 'malay'],
  ['ยูโร', 'euro'],
];

/**
 * Match JAORUAY1 lottery name to API standard ID
 */
function findApiSlug(lotteryName: string): string | null {
  for (const [pattern, slug] of JAORUAY_TO_API_MAPPING) {
    if (typeof pattern === 'string') {
      if (lotteryName.includes(pattern)) return slug;
    } else {
      if (pattern.test(lotteryName)) return slug;
    }
  }
  return null;
}

async function main() {
  const applyMode = process.argv.includes('--apply');
  
  console.log('='.repeat(60));
  console.log('🔄 Auto-Map Blocked API Slugs');
  console.log(`   Mode: ${applyMode ? '✅ APPLY (จะเขียนลง DB)' : '👀 DRY RUN (แค่ดู)'}`);
  console.log('='.repeat(60));
  
  // Get all active lotteries
  const { rows: allLotteries } = await pool.query(
    `SELECT id, name, close_time, blocked_api_slug, external_slug 
     FROM lotteries 
     WHERE is_active = true AND id != 'GLOBAL'
     ORDER BY name`
  );
  
  console.log(`\nพบ ${allLotteries.length} หวยที่ active\n`);
  
  let mapped = 0;
  let alreadyMapped = 0;
  let notFound = 0;
  const results: { name: string; slug: string | null; status: string }[] = [];
  
  for (const lottery of allLotteries) {
    const apiSlug = findApiSlug(lottery.name);
    const currentSlug = lottery.blocked_api_slug;
    
    if (apiSlug) {
      if (currentSlug === apiSlug) {
        results.push({ name: lottery.name, slug: apiSlug, status: '✅ แมปแล้ว' });
        alreadyMapped++;
      } else {
        results.push({ name: lottery.name, slug: apiSlug, status: currentSlug ? `🔄 เปลี่ยน (${currentSlug} → ${apiSlug})` : '🆕 ใหม่' });
        
        if (applyMode) {
          await pool.query(
            `UPDATE lotteries SET blocked_api_slug = $1 WHERE id = $2`,
            [apiSlug, lottery.id]
          );
        }
        mapped++;
      }
    } else {
      results.push({ name: lottery.name, slug: null, status: '❌ ไม่พบ mapping' });
      notFound++;
    }
  }
  
  // Print results table
  console.log('┌─────────────────────────────────────┬────────────────────────────┬──────────────────────┐');
  console.log('│ ชื่อหวย                              │ API Slug                   │ สถานะ                │');
  console.log('├─────────────────────────────────────┼────────────────────────────┼──────────────────────┤');
  for (const r of results) {
    const name = r.name.padEnd(35);
    const slug = (r.slug || '-').padEnd(26);
    console.log(`│ ${name} │ ${slug} │ ${r.status}`);
  }
  console.log('└─────────────────────────────────────┴────────────────────────────┴──────────────────────┘');
  
  console.log(`\n📊 สรุป:`);
  console.log(`   ✅ แมปแล้ว: ${alreadyMapped}`);
  console.log(`   🆕 แมปใหม่: ${mapped}`);
  console.log(`   ❌ ไม่พบ: ${notFound}`);
  
  if (!applyMode && mapped > 0) {
    console.log(`\n💡 เพิ่ม --apply เพื่อบันทึกลง DB:`);
    console.log(`   npx tsx script/auto-map-blocked-api.ts --apply`);
  }
  
  if (applyMode && mapped > 0) {
    console.log(`\n✅ บันทึก ${mapped} รายการลง DB เรียบร้อย!`);
  }
  
  await pool.end();
}

main().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
