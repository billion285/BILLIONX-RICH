import fs from 'fs';

function hashStringToNumber(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash);
}

const LOTTERY_COLOR_PALETTE = [
  'Rose (ชมพูกุหลาบ)',
  'Amber (ส้มอำพัน/ทอง)',
  'Violet (ม่วงไวโอเล็ต)',
  'Emerald (เขียวมรกต)',
  'Teal (เขียวน้ำทะเล)',
  'Orange (ส้มสด)',
  'Sky (ฟ้าสดใส)',
  'Pink (ชมพูนม)',
  'Indigo (น้ำเงินคราม)',
  'Cyan (ฟ้าไซแอน/เทอร์ควอยซ์)',
  'Lime (เขียวมะนาว)',
  'Fuchsia (ชมพูบานเย็น)',
  'Red (แดง)',
  'Blue (น้ำเงินเข้ม)',
  'Green (เขียวสด)',
  'Yellow (เหลือง)',
  'Purple (ม่วงเข้ม)',
  'Slate (เทาสลレート)'
];

function getLotterySlipColorName(id, name) {
  if (name) {
    if (
      name.includes('รัฐบาล') ||
      name === 'ไทย' ||
      name === 'หวยไทย' ||
      name.includes('สลากกินแบ่ง') ||
      name.includes('ลาวพัฒนา')
    ) {
      return 'Slate (เทาสลレート)';
    }
    if (name.includes('ธ.ก.ส.') || name.includes('ธกส')) {
      return 'Emerald (เขียวมรกต)';
    }
    if (name.includes('ออมสิน')) {
      return 'Pink (ชมพูนม)';
    }
  }
  const key = id || name || 'lottery';
  const hash = hashStringToNumber(key);
  return LOTTERY_COLOR_PALETTE[hash % LOTTERY_COLOR_PALETTE.length];
}

const snap = JSON.parse(fs.readFileSync('server/seed/lotterySnapshot.json', 'utf8'));
const lotteries = snap.lotteries || [];

const colorMap = {};
LOTTERY_COLOR_PALETTE.forEach(c => colorMap[c] = []);

lotteries.forEach(l => {
  const color = getLotterySlipColorName(l.id, l.name);
  colorMap[color].push(l.name);
});

console.log('TOTAL_LOTTERIES=' + lotteries.length);
console.log('TOTAL_COLORS=' + LOTTERY_COLOR_PALETTE.length);

for (const [color, list] of Object.entries(colorMap)) {
  console.log(`[${color}] (${list.length}): ${list.join(', ')}`);
}
