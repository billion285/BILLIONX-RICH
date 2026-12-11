import fs from 'fs';
import path from 'path';

// Master Mapping Table: Thai Name → API Standard ID
const NAME_TO_STANDARD_ID = [
  // ── ฮั่งเส็ง / ชั่งเส็ง ──
  ['หุ้นฮั่งเส็ง VIP เช้า', 'hangseng_vip_morning'],
  ['หุ้นฮั่งเส็ง VIP บ่าย', 'hangseng_vip_afternoon'],
  ['หุ้นฮั่งเส็ง VISA เช้า', 'hangseng_visa_morning'],
  ['หุ้นฮั่งเส็ง VISA บ่าย', 'hangseng_visa_afternoon'],
  ['หุ้นฮั่งเส็งพิเศษ เช้า', 'hangseng_special_morning'],
  ['หุ้นฮั่งเส็งพิเศษ บ่าย', 'hangseng_special_afternoon'],
  ['ฮั่งเส็ง VIP เช้า', 'hangseng_vip_morning'],
  ['ฮั่งเส็ง VIP บ่าย', 'hangseng_vip_afternoon'],
  ['ฮั่งเส็ง VISA เช้า', 'hangseng_visa_morning'],
  ['ฮั่งเส็ง VISA บ่าย', 'hangseng_visa_afternoon'],
  ['ฮั่งเส็งพิเศษ เช้า', 'hangseng_special_morning'],
  ['ฮั่งเส็งพิเศษ บ่าย', 'hangseng_special_afternoon'],
  ['ชั่งเส็ง VIP เช้า', 'hangseng_vip_morning'],
  ['ชั่งเส็ง VIP บ่าย', 'hangseng_vip_afternoon'],
  ['ชั่งเส็ง VISA เช้า', 'hangseng_visa_morning'],
  ['ชั่งเส็ง VISA บ่าย', 'hangseng_visa_afternoon'],
  ['ชั่งเส็งพิเศษ เช้า', 'hangseng_special_morning'],
  ['ชั่งเส็งพิเศษ บ่าย', 'hangseng_special_afternoon'],
  ['หุ้นฮั่งเส็งเช้า', 'hangseng_morning'],
  ['หุ้นฮั่งเส็ง เช้า', 'hangseng_morning'],
  ['หุ้นฮั่งเส็งบ่าย', 'hangseng_afternoon'],
  ['หุ้นฮั่งเส็ง บ่าย', 'hangseng_afternoon'],
  ['ฮั่งเส็งเช้า', 'hangseng_morning'],
  ['ฮั่งเส็ง เช้า', 'hangseng_morning'],
  ['ฮั่งเส็งบ่าย', 'hangseng_afternoon'],
  ['ฮั่งเส็ง บ่าย', 'hangseng_afternoon'],
  ['ชั่งเส็งเช้า', 'hangseng_morning'],
  ['ชั่งเส็ง เช้า', 'hangseng_morning'],
  ['ชั่งเส็งบ่าย', 'hangseng_afternoon'],
  ['ชั่งเส็ง บ่าย', 'hangseng_afternoon'],

  // ── นิคเคอิ / นิเคอิ ──
  ['หุ้นนิคเคอิ VIP เช้า', 'nikkei_vip_morning'],
  ['หุ้นนิคเคอิ VIP บ่าย', 'nikkei_vip_afternoon'],
  ['หุ้นนิคเคอิ VISA เช้า', 'nikkei_visa_morning'],
  ['หุ้นนิคเคอิ VISA บ่าย', 'nikkei_visa_afternoon'],
  ['หุ้นนิคเคอิพิเศษ เช้า', 'nikkei_special_morning'],
  ['หุ้นนิคเคอิพิเศษ บ่าย', 'nikkei_special_afternoon'],
  ['นิคเคอิ VIP เช้า', 'nikkei_vip_morning'],
  ['นิคเคอิ VIP บ่าย', 'nikkei_vip_afternoon'],
  ['นิคเคอิ VISA เช้า', 'nikkei_visa_morning'],
  ['นิคเคอิ VISA บ่าย', 'nikkei_visa_afternoon'],
  ['นิคเคอิพิเศษ เช้า', 'nikkei_special_morning'],
  ['นิคเคอิพิเศษ บ่าย', 'nikkei_special_afternoon'],
  ['นิเคอิ VIP เช้า', 'nikkei_vip_morning'],
  ['นิเคอิ VIP บ่าย', 'nikkei_vip_afternoon'],
  ['นิเคอิ VISA เช้า', 'nikkei_visa_morning'],
  ['นิเคอิ VISA บ่าย', 'nikkei_visa_afternoon'],
  ['นิเคอิพิเศษ เช้า', 'nikkei_special_morning'],
  ['นิเคอิพิเศษ บ่าย', 'nikkei_special_afternoon'],
  ['หุ้นนิคเคอิเช้า', 'nikkei_morning'],
  ['หุ้นนิคเคอิ เช้า', 'nikkei_morning'],
  ['หุ้นนิคเคอิบ่าย', 'nikkei_afternoon'],
  ['หุ้นนิคเคอิ บ่าย', 'nikkei_afternoon'],
  ['นิคเคอิเช้า', 'nikkei_morning'],
  ['นิคเคอิ เช้า', 'nikkei_morning'],
  ['นิคเคอิบ่าย', 'nikkei_afternoon'],
  ['นิคเคอิ บ่าย', 'nikkei_afternoon'],
  ['นิเคอิเช้า', 'nikkei_morning'],
  ['นิเคอิ เช้า', 'nikkei_morning'],
  ['นิเคอิบ่าย', 'nikkei_afternoon'],
  ['นิเคอิ บ่าย', 'nikkei_afternoon'],

  // ── จีน ──
  ['หุ้นจีน VIP เช้า', 'china_vip_morning'],
  ['หุ้นจีน VIP บ่าย', 'china_vip_afternoon'],
  ['หุ้นจีน VISA เช้า', 'china_visa_morning'],
  ['หุ้นจีน VISA บ่าย', 'china_visa_afternoon'],
  ['หุ้นจีนพิเศษ เช้า', 'china_special_morning'],
  ['หุ้นจีนพิเศษ บ่าย', 'china_special_afternoon'],
  ['จีน VIP เช้า', 'china_vip_morning'],
  ['จีน VIP บ่าย', 'china_vip_afternoon'],
  ['จีน VISA เช้า', 'china_visa_morning'],
  ['จีน VISA บ่าย', 'china_visa_afternoon'],
  ['จีนพิเศษ เช้า', 'china_special_morning'],
  ['จีนพิเศษ บ่าย', 'china_special_afternoon'],
  ['หุ้นจีนเช้า', 'china_morning'],
  ['หุ้นจีน เช้า', 'china_morning'],
  ['หุ้นจีนบ่าย', 'china_afternoon'],
  ['หุ้นจีน บ่าย', 'china_afternoon'],
  ['จีนเช้า', 'china_morning'],
  ['จีน เช้า', 'china_morning'],
  ['จีนบ่าย', 'china_afternoon'],
  ['จีน บ่าย', 'china_afternoon'],

  // ── ดาวโจนส์ ──
  ['หุ้นดาวโจนส์พิเศษ', 'dowjones_special'],
  ['ดาวโจนส์พิเศษ', 'dowjones_special'],
  ['หุ้นดาวโจนส์ VISA', 'dowjones_visa'],
  ['ดาวโจนส์ VISA', 'dowjones_visa'],
  ['ดาวโจนส์ VIP', 'dowjones_vip'],
  ['ดาวโจนส์สตาร์', 'dowjones_star'],
  ['หุ้นดาวโจนส์', 'dowjones'],
  ['ดาวโจนส์', 'dowjones'],

  // ── สิงคโปร์ ──
  ['หุ้นสิงคโปร์ VIP', 'singapore_vip'],
  ['สิงคโปร์ VIP', 'singapore_vip'],
  ['สิงคโปร์พิเศษ', 'singapore_special'],
  ['หุ้นสิงคโปร์', 'singapore'],
  ['สิงคโปร์', 'singapore'],

  // ── ไต้หวัน ──
  ['หุ้นไต้หวัน VIP', 'taiwan_vip'],
  ['ไต้หวัน VIP', 'taiwan_vip'],
  ['หุ้นไต้หวันพิเศษ', 'taiwan_special'],
  ['ไต้หวันพิเศษ', 'taiwan_special'],
  ['หุ้นไต้หวัน', 'taiwan'],
  ['ไต้หวัน', 'taiwan'],

  // ── เกาหลี ──
  ['หุ้นเกาหลี VIP', 'korea_vip'],
  ['เกาหลี VIP', 'korea_vip'],
  ['หุ้นเกาหลีพิเศษ', 'korea_special'],
  ['เกาหลีพิเศษ', 'korea_special'],
  ['หุ้นเกาหลี', 'korea'],
  ['เกาหลี', 'korea'],

  // ── อังกฤษ ──
  ['หุ้นอังกฤษพิเศษ', 'english_special'],
  ['อังกฤษพิเศษ', 'english_special'],
  ['หุ้นอังกฤษ VISA', 'english_visa'],
  ['อังกฤษ VISA', 'english_visa'],
  ['อังกฤษ VIP', 'english_vip'],
  ['หุ้นอังกฤษ', 'english'],
  ['อังกฤษ', 'english'],

  // ── เยอรมัน ──
  ['หุ้นเยอรมันพิเศษ', 'german_special'],
  ['เยอรมันพิเศษ', 'german_special'],
  ['หุ้นเยอรมัน VISA', 'german_visa'],
  ['เยอรมัน VISA', 'german_visa'],
  ['เยอรมัน VIP', 'german_vip'],
  ['หุ้นเยอรมัน', 'german'],
  ['เยอรมัน', 'german'],

  // ── รัสเซีย ──
  ['หุ้นรัสเซียพิเศษ', 'russia_special'],
  ['รัสเซียพิเศษ', 'russia_special'],
  ['หุ้นรัสเซีย VISA', 'russia_visa'],
  ['รัสเซีย VISA', 'russia_visa'],
  ['รัสเซีย VIP', 'russia_vip'],
  ['หุ้นรัสเซีย', 'russia'],
  ['รัสเซีย', 'russia'],

  // ── หุ้นอื่นๆ ──
  ['หุ้นอินเดีย', 'india'],
  ['อินเดีย', 'india'],
  ['หุ้นไทยเย็น', 'stock_thai_evening'],
  ['ไทยเย็น', 'stock_thai_evening'],
  ['หวยหุ้นไทย', 'stock_thai'],
  ['หุ้นเวียดนามพิเศษ เช้า', 'vietnam_special_morning'],
  ['หุ้นเวียดนามพิเศษ บ่าย', 'vietnam_special_afternoon'],
  ['เวียดนามพิเศษ เช้า', 'vietnam_special_morning'],
  ['เวียดนามพิเศษ บ่าย', 'vietnam_special_afternoon'],

  // ── ฮานอย ──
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

  // ── ลาว ──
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

  // ── แม่โขง ──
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
  ['สลากกินแบ่งรัฐบาล', 'thai_glo'],
  ['หวยรัฐบาล', 'thai_glo'],
  ['รัฐบาลไทย', 'thai_glo'],
  ['มาเลย์', 'malay'],
  ['ยูโร', 'euro'],
  ['ธ.ก.ส.', 'baac'],
];

function findStandardIdByName(name: string): string | null {
  for (const [pattern, standardId] of NAME_TO_STANDARD_ID) {
    if (name.includes(pattern)) return standardId;
  }
  return null;
}

const snapshotPath = path.resolve(process.cwd(), 'server/seed/lotterySnapshot.json');
const data = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));

let mappedCount = 0;
data.lotteries = data.lotteries.map((l: any) => {
  const standardId = findStandardIdByName(l.name);
  if (standardId) {
    l.externalSlug = standardId;
    l.blockedApiSlug = standardId;
    mappedCount++;
  }
  return l;
});

fs.writeFileSync(snapshotPath, JSON.stringify(data, null, 2), 'utf8');
console.log(`Successfully mapped ${mappedCount} lotteries in snapshot`);
