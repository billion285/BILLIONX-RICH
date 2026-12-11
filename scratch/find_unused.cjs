const fs = require("fs");
const cp = require("child_process");

const routesFile = fs.readFileSync("server/routes.ts", "utf8");
const regex = /app\.(get|post|put|patch|delete)\(["']([^"']+)["']/g;
let match;
const endpoints = [];
while ((match = regex.exec(routesFile)) !== null) {
  endpoints.push(match[2]);
}

const unused = [];
for (let e of endpoints) {
  // Convert /api/users/:id to /api/users
  let searchStr = e.replace(/\/:[^/]+/g, "");
  if (searchStr === "/api") continue;

  try {
    // using powershell Select-String
    cp.execSync(`powershell -Command "Select-String -Path client\\src\\* -Pattern '${searchStr}' -Recurse"`, {stdio: 'pipe'});
  } catch (err) {
    unused.push(e);
  }
}

console.log("Potentially unused endpoints:");
console.log(unused.join("\n"));
