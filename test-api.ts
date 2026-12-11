
const userId = 'tester5';
const group = { acceptedByUserId: 'tester5' };
const aComm = 50;
const mComm = 30;
const discountGivenToDownline = String(group.acceptedByUserId) === String(userId) ? aComm : mComm;
console.log('discountGivenToDownline:', discountGivenToDownline);

