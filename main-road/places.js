/* Places: Kerala first, then the rest of India. The sheet script checks the state and Kerala district again. */
(function () {
    const KERALA = {
        'Thiruvananthapuram': ['Thiruvananthapuram', 'Neyyattinkara', 'Nedumangad', 'Attingal', 'Varkala', 'Kattakada', 'Balaramapuram'],
        'Kollam': ['Kollam', 'Karunagappally', 'Kottarakkara', 'Punalur', 'Paravur', 'Chathannoor', 'Anchal'],
        'Pathanamthitta': ['Thiruvalla', 'Pathanamthitta', 'Adoor', 'Pandalam', 'Ranni', 'Kozhencherry', 'Mallappally'],
        'Alappuzha': ['Alappuzha', 'Cherthala', 'Kayamkulam', 'Mavelikkara', 'Chengannur', 'Haripad', 'Ambalappuzha'],
        'Kottayam': ['Kottayam', 'Changanassery', 'Pala', 'Ettumanoor', 'Vaikom', 'Erattupetta', 'Kanjirappally', 'Ponkunnam', 'Kuravilangad'],
        'Idukki': ['Thodupuzha', 'Kattappana', 'Munnar', 'Adimali', 'Nedumkandam', 'Kumily'],
        'Ernakulam': ['Kochi', 'Aluva', 'Angamaly', 'Perumbavoor', 'Muvattupuzha', 'Kothamangalam', 'North Paravur', 'Tripunithura', 'Kakkanad', 'Kalamassery', 'Piravom', 'Koothattukulam'],
        'Thrissur': ['Thrissur', 'Chalakudy', 'Irinjalakuda', 'Kodungallur', 'Guruvayur', 'Chavakkad', 'Kunnamkulam', 'Wadakkanchery'],
        'Palakkad': ['Palakkad', 'Ottapalam', 'Shoranur', 'Chittur', 'Pattambi', 'Cherpulassery', 'Mannarkkad', 'Alathur'],
        'Malappuram': ['Malappuram', 'Manjeri', 'Perinthalmanna', 'Tirur', 'Ponnani', 'Kottakkal', 'Nilambur', 'Valanchery', 'Kondotty', 'Tanur', 'Parappanangadi'],
        'Kozhikode': ['Kozhikode', 'Vadakara', 'Koyilandy', 'Ramanattukara', 'Feroke', 'Mukkam', 'Koduvally', 'Thamarassery', 'Payyoli'],
        'Wayanad': ['Kalpetta', 'Mananthavady', 'Sulthan Bathery'],
        'Kannur': ['Kannur', 'Thalassery', 'Payyanur', 'Taliparamba', 'Mattannur', 'Kuthuparamba', 'Iritty', 'Sreekandapuram', 'Panoor'],
        'Kasaragod': ['Kasaragod', 'Kanhangad', 'Nileshwaram', 'Uppala']
    };
    const STATES = ['Kerala', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
        'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry'];
    const OTHER = 'Other town or village';
    const SAVED = 'jv-main-road-town';
    const opt = (value, text = value) => Object.assign(document.createElement('option'), { value, textContent: text });

    // Fills three selects plus a text box for "other". onChange gets {state, district, town} or null.
    function picker(ids, onChange, { kerala = false } = {}) {
        const $ = id => document.getElementById(id);
        const state = $(ids.state), district = $(ids.district), town = $(ids.town), other = $(ids.other), otherBox = $(ids.otherBox) || other;
        const districtBox = $(ids.districtBox) || district;
        state.replaceChildren(...(kerala ? ['Kerala'] : STATES).map(s => opt(s)));
        district.replaceChildren(opt('', 'Choose district'), ...Object.keys(KERALA).map(d => opt(d)));
        function fillTowns() {
            const list = KERALA[district.value] || [];
            town.replaceChildren(opt('', list.length ? 'Choose town' : 'Choose district first'), ...list.map(t => opt(t)), ...(list.length ? [opt(OTHER)] : []));
        }
        function show() {
            const inKerala = state.value === 'Kerala';
            district.hidden = !inKerala; town.hidden = !inKerala;
            if (ids.districtLabel) $(ids.districtLabel).hidden = !inKerala;
            if (ids.townLabel) $(ids.townLabel).hidden = !inKerala;
            otherBox.hidden = inKerala && town.value !== OTHER;
            if (ids.outside) $(ids.outside).hidden = inKerala;
        }
        function value() {
            const s = state.value;
            if (s !== 'Kerala') return other.value.trim() ? { state: s, district: '', town: other.value.trim() } : null;
            if (!district.value || !town.value) return null;
            const t = town.value === OTHER ? other.value.trim() : town.value;
            return t ? { state: s, district: district.value, town: t } : null;
        }
        function set(p) {
            if (!p) return;
            state.value = p.state; district.value = p.district || ''; fillTowns();
            if ((KERALA[p.district] || []).includes(p.town)) town.value = p.town; else if (p.town) { town.value = OTHER; other.value = p.town; }
            show();
        }
        const changed = () => { show(); onChange && onChange(value()); };
        state.addEventListener('change', changed);
        district.addEventListener('change', () => { fillTowns(); changed(); });
        town.addEventListener('change', changed);
        other.addEventListener('change', changed);
        fillTowns(); show();
        return { value, set };
    }
    const saved = {
        get() { try { const p = JSON.parse(localStorage.getItem(SAVED)); return p && p.state && p.town ? p : null; } catch { return null; } },
        set(p) { try { localStorage.setItem(SAVED, JSON.stringify(p)); } catch {} }
    };
    const label = p => p ? p.town + (p.district && p.district !== p.town ? ', ' + p.district : '') + (p.state !== 'Kerala' ? ', ' + p.state : '') : '';
    window.Places = { KERALA, STATES, picker, saved, label };
})();
