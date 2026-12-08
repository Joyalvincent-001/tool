/**
 * Joyal Vincent Kuriakose - Marketing Budget Calculator Micro-Tool (India INR Edition)
 */

document.addEventListener('DOMContentLoaded', () => {
    // Config & Strategy Rules for India
    const CONFIG = {
        b2b: {
            name: "B2B SaaS / IT Exports",
            ratios: { steady: 0.07, balanced: 0.12, aggressive: 0.20 },
            breakdown: [
                { name: "Google & Intent Search Ads", pct: 35 },
                { name: "LinkedIn & B2B Performance", pct: 30 },
                { name: "SEO & Thought Leadership", pct: 20 },
                { name: "WhatsApp & Email Automation", pct: 15 }
            ],
            advice: "For Indian B2B & SaaS brands, capture high-intent Google Search traffic first, then retarget leads via WhatsApp automation for maximum conversion."
        },
        ecom: {
            name: "Indian D2C / E-Commerce",
            ratios: { steady: 0.08, balanced: 0.15, aggressive: 0.25 },
            breakdown: [
                { name: "Meta Ads (Instagram / FB)", pct: 50 },
                { name: "Google Shopping & Ads", pct: 25 },
                { name: "WhatsApp Marketing & COD Recoveries", pct: 15 },
                { name: "Influencer Marketing (Reels)", pct: 10 }
            ],
            advice: "Indian D2C brands win through strong Instagram Reels visual ads combined with instant WhatsApp order & COD verification flows."
        },
        local: {
            name: "Local Business / Real Estate",
            ratios: { steady: 0.05, balanced: 0.10, aggressive: 0.16 },
            breakdown: [
                { name: "Google Maps & Local Search", pct: 45 },
                { name: "Hyper-local Meta Lead Ads", pct: 30 },
                { name: "WhatsApp Lead Nurturing", pct: 15 },
                { name: "Local SEO & GMB Optimization", pct: 10 }
            ],
            advice: "Local services & real estate in India get immediate ROI by dominating hyper-local Meta Lead Forms and calling leads within 5 minutes via WhatsApp."
        },
        creator: {
            name: "Agency / Personal Brand",
            ratios: { steady: 0.06, balanced: 0.10, aggressive: 0.18 },
            breakdown: [
                { name: "LinkedIn & Personal Branding", pct: 40 },
                { name: "YouTube / Video Content", pct: 30 },
                { name: "Direct WhatsApp Lead Funnels", pct: 18 },
                { name: "Meta Lead Gen Campaign", pct: 12 }
            ],
            advice: "Personal brands scale fastest by converting organic LinkedIn and Instagram content into direct 1-on-1 WhatsApp consultations."
        }
    };

    // State
    let selectedType = 'b2b';

    // Elements
    const pills = document.querySelectorAll('.pill-btn');
    const revInput = document.getElementById('monthlyRevInput');
    const lakhHelperText = document.getElementById('lakhHelperText');
    const growthRadios = document.querySelectorAll('input[name="growthGoal"]');
    const monthlyDisplay = document.getElementById('monthlyBudgetDisplay');
    const annualSubtitle = document.getElementById('annualBudgetSubtitle');
    const breakdownGrid = document.getElementById('breakdownGrid');
    const adviceText = document.getElementById('consultantAdviceText');
    const copyBtn = document.getElementById('copyReportBtn');

    function getGrowthGoal() {
        let val = 'balanced';
        growthRadios.forEach(r => { if (r.checked) val = r.value; });
        return val;
    }

    // Format Indian Rupees (INR) into Lakhs / Crores or comma separated
    function formatINR(amount) {
        if (amount >= 10000000) {
            return '₹' + (amount / 10000000).toFixed(2) + ' Cr';
        } else if (amount >= 100000) {
            return '₹' + (amount / 100000).toFixed(2) + ' Lakhs';
        } else {
            return '₹' + Math.round(amount).toLocaleString('en-IN');
        }
    }

    function formatNumberIN(amount) {
        return '₹' + Math.round(amount).toLocaleString('en-IN');
    }

    // Recalculate & Render
    function updateCalculator() {
        const typeData = CONFIG[selectedType] || CONFIG.b2b;
        const monthlyRev = parseFloat(revInput.value) || 0;
        const growthPace = getGrowthGoal();

        // Update Lakh helper text
        lakhHelperText.textContent = `${formatINR(monthlyRev)} / month`;

        const spendRatio = typeData.ratios[growthPace] || 0.12;
        const monthlyBudget = monthlyRev * spendRatio;
        const annualBudget = monthlyBudget * 12;

        // Render Top Metrics
        monthlyDisplay.innerHTML = `${formatNumberIN(monthlyBudget)} <span class="per-mo">/ month</span>`;
        annualSubtitle.textContent = `Equivalent to ${formatINR(annualBudget)}/year (${(spendRatio * 100).toFixed(1)}% of monthly revenue)`;

        // Render Breakdown Grid
        breakdownGrid.innerHTML = '';
        typeData.breakdown.forEach(item => {
            const itemSpend = (monthlyBudget * item.pct) / 100;
            const card = document.createElement('div');
            card.className = 'channel-card';
            card.innerHTML = `
                <div class="channel-card-top">
                    <span class="channel-title">${item.name}</span>
                    <span class="channel-pct">${item.pct}%</span>
                </div>
                <div class="channel-amount">${formatNumberIN(itemSpend)}/mo</div>
            `;
            breakdownGrid.appendChild(card);
        });

        // Render Consultant Advice
        adviceText.textContent = typeData.advice;
    }

    // Pill Button Clicks
    pills.forEach(pill => {
        pill.addEventListener('click', (e) => {
            pills.forEach(p => p.classList.remove('active'));
            e.target.classList.add('active');
            selectedType = e.target.getAttribute('data-value');
            updateCalculator();
        });
    });

    // Radio Input Clicks
    growthRadios.forEach(radio => {
        radio.addEventListener('change', (e) => {
            growthRadios.forEach(r => r.closest('.radio-box').classList.remove('active'));
            e.target.closest('.radio-box').classList.add('active');
            updateCalculator();
        });
    });

    // Revenue Input Listener
    revInput.addEventListener('input', updateCalculator);

    // Copy Result to Clipboard
    copyBtn.addEventListener('click', () => {
        const typeData = CONFIG[selectedType];
        const monthlyBudget = monthlyDisplay.innerText.replace('/ month', '').trim();
        const textToCopy = `Joyal Vincent Kuriakose - Marketing Spend Summary (India):\nBusiness Model: ${typeData.name}\nSuggested Monthly Budget: ${monthlyBudget}\nStrategy Note: ${typeData.advice}`;
        
        navigator.clipboard.writeText(textToCopy).then(() => {
            copyBtn.textContent = '✅ Copied to Clipboard!';
            setTimeout(() => {
                copyBtn.textContent = '📋 Copy Result Summary';
            }, 2500);
        });
    });

    // Initial Trigger
    updateCalculator();
});
