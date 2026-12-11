const fs = require('fs');
let code = fs.readFileSync('server/routes.ts', 'utf8');

// Function to remove an app.method block safely by matching {} braces
function removeEndpoint(pattern) {
  const regex = new RegExp(`app\\.(get|post|patch|put|delete)\\(\\"${pattern}\\"[\\s\\S]*?\\}\\);`, 'g');
  
  code = code.replace(regex, (match) => {
    // Basic validation: count open and close braces. If they match at the end, it's a good block.
    // If it's a complex block with internal }); it might fail regex.
    return ""; 
  });
}

// Since regex for balanced braces is hard, we can use a small AST parser or just manual string processing.
function removeBlock(startStr) {
  let startIndex = code.indexOf(startStr);
  while (startIndex !== -1) {
    let braceCount = 0;
    let endIndex = -1;
    let started = false;
    
    for (let i = startIndex; i < code.length; i++) {
      if (code[i] === '{') {
        braceCount++;
        started = true;
      } else if (code[i] === '}') {
        braceCount--;
      }
      
      if (started && braceCount === 0) {
        // we found the matching closing brace. Next should be `);`
        if (code.substr(i+1, 2) === ');') {
          endIndex = i + 3;
        } else {
          endIndex = i + 1;
        }
        break;
      }
    }
    
    if (endIndex !== -1) {
      console.log("Removing block starting with: " + startStr.substring(0, 50));
      // Remove the block and trailing newlines
      code = code.substring(0, startIndex) + code.substring(endIndex);
    } else {
      console.log("Could not find end for: " + startStr);
      break;
    }
    startIndex = code.indexOf(startStr);
  }
}

const targets = [
  'app.post("/api/members/rates/batch"',
  'app.patch("/api/members/:id/independence"',
  'app.get("/api/members/:id/risk-settings"',
  'app.post("/api/members/:id/risk-settings"',
  'app.patch("/api/users/:id"',
  'app.get("/api/public/lottery-results"',
  'app.post("/api/rate-templates/grant"',
  'app.post("/api/rate-templates/seed"',
  'app.post("/api/rate-templates/fix-cascade"',
  'app.post("/api/rate-templates/apply"',
  'app.post("/api/risk-settings/apply-all"',
  'app.get("/api/betting-reports/slips"',
  'app.get("/api/betting-reports/memo"',
  'app.get("/api/betting-reports/top-memos"',
  'app.get("/api/reports/summary"',
  'app.get("/api/reports/members"',
  'app.get("/api/announcements/active"',
  'app.get("/api/public/announcements"',
  'app.get("/api/announcements/for-user"',
  'app.get("/api/debug/bets-status"',
  'app.post("/api/log/error"',
  'app.get("/api/log/error/pixel"',
  'app.get("/api/diag/users-count"',
  'app.get("/api/diag/public-user-stats-xyz888"'
];

for (const t of targets) {
  removeBlock(t);
}

fs.writeFileSync('server/routes.ts', code);
console.log("Done pruning routes.ts");
