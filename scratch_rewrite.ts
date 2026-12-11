
        // New logic inside roundAllocations loop:
        
        // We will accumulate these per bet item per child to avoid double counting
        // But wait! group represents one allocation row.
        // It's already grouped by bi.id and bia.accepted_by_user_id.
        // So for a specific bet item, we just iterate through its allocations.
        
        // Wait, the loop in storage.ts is:
        // for (const group of roundAllocations) {
        //   ...
        // }
        // BUT roundAllocations is flat! It contains allocations for MULTIPLE bet items!
        // We need to accumulate stats securely. Since we process row by row, we can just ADD to the stats.
        // Is it safe to add per row?
        // Let's look at the stats we update:
        // stats.memberBet, stats.memberDiscount, stats.companySend, stats.companyDiscount, stats.agentHold, stats.agentDiscount
        
        /*
        const amount = parseFloat(String(group.totalAmount || '0'));
        const aComm = parseFloat(String(group.totalCommission || '0'));
        const aWin = (group.status === 'won') ? parseFloat(String(group.totalWinAmount || '0')) : 0;
        
        // We only add to stats if this allocation is relevant to the Viewer.
        // Remember, the Viewer is 'userId'.
        // The Downline is 'subtreeRootId'.
        
        if (String(group.acceptedByUserId) === String(userId)) {
           // Viewer's own allocation
           stats.agentHold += amount;
           stats.memberDiscount += aComm;
           stats.agentDiscount += aComm;
           stats.memberWin += aWin;
           stats.agentWin += aWin;
        } else if (String(group.acceptedByUserId) === String(originalCurrentUser.parentId)) {
           // Viewer's parent allocation
           stats.companySend += amount;
           stats.companyDiscount += aComm;
           stats.agentDiscount -= aComm;
           stats.companyWin += aWin;
           stats.agentWin -= aWin;
        } else if (!subtreeMap.has(group.acceptedByUserId)) {
           // Any other upline (outside viewer's subtree)
           stats.companySend += amount;
        }
        
        // Wait! What about stats.memberBet?
        // stats.memberBet is the sum of ALL amounts passed OUT of the child's subtree.
        // If a row is NOT kept by the child subtree, it contributes to memberBet.
        const isKeptByChildSubtree = (subtreeMap.get(group.acceptedByUserId) === subtreeRootId);
        if (!isKeptByChildSubtree) {
           stats.memberBet += amount;
        }
        */

