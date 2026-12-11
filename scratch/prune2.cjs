const fs = require('fs');
let code = fs.readFileSync('server/routes.ts', 'utf8');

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
        if (code.substr(i+1, 2) === ');') {
          endIndex = i + 3;
        } else {
          endIndex = i + 1;
        }
        break;
      }
    }
    
    if (endIndex !== -1) {
      console.log("Removing block: " + startStr);
      code = code.substring(0, startIndex) + code.substring(endIndex);
    }
    startIndex = code.indexOf(startStr);
  }
}

removeBlock('app.get("/api/bets/settled-summary"');
removeBlock('app.get("/api/health"');

fs.writeFileSync('server/routes.ts', code);
