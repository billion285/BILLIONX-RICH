// This file is disabled as part of removing auto-sync features.
// Use Manual Result Entry in Admin Panel instead.

/*
// Original content removed to prevent compilation errors and usage.
import { storage } from "./storage";
import { db } from "./db";
...
*/

export function startLottoResultsScheduler() {
    console.log("Lotto sync scheduler is disabled.");
}

export async function scrapeResultsForRound(roundId: string) {
    throw new Error("Lotto sync is disabled.");
}
