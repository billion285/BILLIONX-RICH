const fs = require('fs');
const path = require('path');

function getAllFiles(dir, fileList = []) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const filePath = path.join(dir, file);
    if (fs.statSync(filePath).isDirectory()) {
      getAllFiles(filePath, fileList);
    } else if (file.endsWith('.tsx') || file.endsWith('.ts')) {
      fileList.push(filePath);
    }
  }
  return fileList;
}

const frontendFiles = getAllFiles('client/src');
const frontendContent = frontendFiles.map(f => fs.readFileSync(f, 'utf8')).join('\n');

const routesFile = fs.readFileSync('server/routes.ts', 'utf8');
const regex = /app\.(get|post|put|patch|delete)\(["']([^"']+)["']/g;
let match;
const endpoints = [];
while ((match = regex.exec(routesFile)) !== null) {
  endpoints.push({ method: match[1], path: match[2] });
}

const unused = [];
for (let e of endpoints) {
  let searchStr = e.path.replace(/\/:[^/]+/g, "");
  if (searchStr === '/api' || searchStr === '/api/login' || searchStr === '/api/logout' || searchStr === '/api/auth/user') continue;
  
  if (!frontendContent.includes(searchStr)) {
    unused.push(`${e.method.toUpperCase()} ${e.path}`);
  }
}

console.log("Potentially Unused Endpoints:");
console.log(unused.join('\n'));
