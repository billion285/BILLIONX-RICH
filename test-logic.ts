
const roundAllocations = [
  { acceptedByUserId: 'tester5', betUserId: 'tester6', totalAmount: 600, totalCommission: 50, itemTotalAmount: 1000, itemTotalCommission: 50, status: 'pending' },
  { acceptedByUserId: 'tester4', betUserId: 'tester6', totalAmount: 100, totalCommission: 20, itemTotalAmount: 1000, itemTotalCommission: 50, status: 'pending' },
  { acceptedByUserId: 'Company', betUserId: 'tester6', totalAmount: 300, totalCommission: 15, itemTotalAmount: 1000, itemTotalCommission: 50, status: 'pending' },
];

const userId = 'tester5';
const subtreeRootId = 'tester6';
const stats = { memberBet: 0, memberDiscount: 0, agentHold: 0, agentDiscount: 0, companySend: 0, companyDiscount: 0 };

const subtreeMap = new Map();
subtreeMap.set('tester5', 'tester5');
subtreeMap.set('tester6', 'tester6');

for (const group of roundAllocations) {
  const amount = group.totalAmount;
  const aComm = group.totalCommission;
  const biAmount = group.itemTotalAmount;
  const biComm = group.itemTotalCommission;
  
  const proportion = biAmount > 0 ? (amount / biAmount) : 0;
  const mComm = biComm * proportion;
  
  const isKeptByChildSubtree = (subtreeMap.get(group.acceptedByUserId) === subtreeRootId);
  const discountGivenToDownline = group.acceptedByUserId === userId ? aComm : mComm;
  
  if (subtreeRootId === userId || !isKeptByChildSubtree) {
    stats.memberBet += amount;
    stats.memberDiscount += discountGivenToDownline;
  }
  
  if (group.acceptedByUserId === userId) {
    stats.agentHold += amount;
    stats.agentDiscount += discountGivenToDownline;
  } else if (!subtreeMap.has(group.acceptedByUserId)) {
    stats.companySend += amount;
    stats.companyDiscount += aComm;
    stats.agentDiscount += (mComm - aComm);
  }
}

console.log(stats);

