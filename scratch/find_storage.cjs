const fs = require('fs');
const storage = fs.readFileSync('server/storage.ts', 'utf8');

const regex = /async\s+([a-zA-Z0-9_]+)\s*\(/g;
let match;
const methods = [];
while ((match = regex.exec(storage)) !== null) {
  methods.push(match[1]);
}

const routes = fs.readFileSync('server/routes.ts', 'utf8');
const cron = fs.readFileSync('server/cron.ts', 'utf8');
const auth = fs.readFileSync('server/auth.ts', 'utf8');

const unused = [];
for (let m of methods) {
  // Check if used outside or inside (more than once for inside, since its definition counts as 1)
  const totalOccurrencesInStorage = (storage.match(new RegExp('\\b' + m + '\\b', 'g')) || []).length;
  const usedExternally = routes.includes('.' + m + '(') || cron.includes('.' + m + '(') || auth.includes('.' + m + '(');
  
  if (!usedExternally && totalOccurrencesInStorage <= 2) {
    // If it's only defined, totalOccurrences = 1 or 2 (interface + implementation)
    unused.push(m);
  }
}

console.log("Potentially Unused Storage Methods:");
console.log([...new Set(unused)].join('\n'));
