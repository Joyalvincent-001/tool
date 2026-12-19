/* Town Circle rules. Plain maths only, so it can be tested: node --test town-circle/rules.test.js */
(function (root) {
    const RULES = { rupeesPerCoin: 10, maxCoinsPerBill: 60, welcome: 50, voucherCoins: 150 };

    // Example shops for the demo. Not real members.
    // bill = minimum bill, profit = profit out of every Rs 100, off = voucher
    const SHOPS = [
        { name: 'Grocery', bill: 800, profit: 10, off: 40 },
        { name: 'Bakery', bill: 300, profit: 30, off: 40 },
        { name: 'Salon', bill: 600, profit: 50, off: 100 },
        { name: 'Juice', bill: 150, profit: 40, off: 30 },
        { name: 'Clothes', bill: 1500, profit: 35, off: 200 },
        { name: 'Opticals', bill: 2000, profit: 40, off: 200 },
        { name: 'Mobiles', bill: 500, profit: 40, off: 100 },
        { name: 'Meals', bill: 700, profit: 30, off: 100 },
        { name: 'Books', bill: 250, profit: 25, off: 30 },
        { name: 'Flowers', bill: 400, profit: 40, off: 50 }
    ];

    const coinsFor = paid => Math.min(RULES.maxCoinsPerBill, Math.max(0, Math.floor(paid / RULES.rupeesPerCoin)));

    // A voucher is never used at the shop where the last coins were earned.
    const canUseVoucher = (coins, last, shop) => coins >= RULES.voucherCoins && shop !== last;

    function visit(state, shop) {
        const s = SHOPS[shop], used = canUseVoucher(state.coins, state.last, shop);
        const off = used ? s.off : 0, paid = s.bill - off, earned = coinsFor(paid);
        return { coins: state.coins - (used ? RULES.voucherCoins : 0) + earned, last: shop, from: state.last, used, off, paid, earned };
    }

    // Safe = the discount takes half or less of the profit on that bill.
    function checkVoucher(bill, profitPer100, off) {
        if (![bill, profitPer100, off].every(Number.isFinite) || bill <= 0 || profitPer100 <= 0 || profitPer100 > 100 || off <= 0) return null;
        const profit = bill * profitPer100 / 100, max = Math.floor(profit / 2 + 1e-9);
        return { profit: Math.round(profit), left: Math.round(profit - off), max, safe: off <= max };
    }

    const api = { RULES, SHOPS, coinsFor, canUseVoucher, visit, checkVoucher };
    if (typeof module !== 'undefined') module.exports = api; else root.TownCircle = api;
})(this);
