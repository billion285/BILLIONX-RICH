
/**
 * Line Message Parser Prototype
 * 
 * This script simulates receiving the message format from Line (as seen in the image)
 * and demonstrates how we can extract the lottery data.
 */

// 1. The Raw Message (Simulated from the Line image)
// Note: The arrows are blue boxes with arrows in the image, often represented as ⬆️ ⬇️ or similar emojis in text.
// We will try to match standard emojis or the structure.

const rawLineMessage1 = `
US ผลดาวโจนส์เมกา US
ประจำวันที่ 14/02/2026
➖ ➖ ➖ ➖ ➖ ➖
เลขที่ออก
⬆️ 3 7 6
   ➖ ➖
⬇️ 0 8
➖ ➖ ➖ ➖ ➖ ➖
USUSUSUSUSUSUS
`;

const rawLineMessage2 = `
แจ้งผล: HUAR~ROON
US ผลดาวโจนส์สตาร์ US
ประจำวันที่ 14/02/2026
➖ ➖ ➖ ➖ ➖ ➖
เลขที่ออก
⬆️ 0 4 5
   ➖ ➖
⬇️ 2 1
➖ ➖ ➖ ➖ ➖ ➖
USUSUSUSUSUSUS
`;

// 2. The Parser Function
function parseLineMessage(text: string) {
    console.log("---------------------------------------------------");
    console.log("Processing Line Message...");

    // Clean up the text first (remove fancy dashes/spaces)
    const cleanText = text.replace(/➖/g, '').replace(/_/g, '');

    // Regex Patterns
    // Name: Look for text between US ... US or similar
    // Or just look for specific known keywords if the format varies.
    // In the image: "US ผลดาวโจนส์เมกา US"
    const namePattern = /US\s+(.+?)\s+US/;

    const datePattern = /ประจำวันที่\s*(\d{1,2}\/\d{1,2}\/\d{4})/;

    // Numbers: Look for ⬆️ followed by digits (with spaces)
    const topPattern = /⬆️\s*([\d\s]+)/;
    const bottomPattern = /⬇️\s*([\d\s]+)/;

    // Extraction
    const nameMatch = text.match(namePattern);
    const dateMatch = text.match(datePattern);
    const topMatch = text.match(topPattern);
    const bottomMatch = text.match(bottomPattern);

    if (nameMatch && dateMatch && topMatch && bottomMatch) {
        // Clean up the numbers (remove spaces)
        const topNum = topMatch[1].replace(/\s/g, '');
        const bottomNum = bottomMatch[1].replace(/\s/g, '');

        console.log(`✅ SUCCESS: Found complete data!`);
        console.log(`   🏆 Lottery: ${nameMatch[1].trim()}`);
        console.log(`   📅 Date:    ${dateMatch[1]}`);
        console.log(`   🔺 Top 3:   ${topNum} (Raw: ${topMatch[1]})`);
        console.log(`   🔻 Bottom 2:${bottomNum} (Raw: ${bottomMatch[1]})`);

        return {
            status: 'success',
            lottery: nameMatch[1].trim(),
            date: dateMatch[1],
            top: topNum,
            bottom: bottomNum
        };
    } else {
        console.log("❌ FAILED: Could not parse all fields.");
        if (!nameMatch) console.log("   - Missing Name (Check pattern US ... US)");
        if (!dateMatch) console.log("   - Missing Date");
        if (!topMatch) console.log("   - Missing Top Prize (Check emoji ⬆️)");
        if (!bottomMatch) console.log("   - Missing Bottom Prize (Check emoji ⬇️)");
        return { status: 'failed' };
    }
}

// 3. Run Simulation
console.log("\n=== STARTING LINE PARSER SIMULATION ===\n");

parseLineMessage(rawLineMessage1);
parseLineMessage(rawLineMessage2);

console.log("\n=======================================\n");
