// Country dial codes + the one way a "country code + typed number" becomes an E.164 number.
// Lifted out of the carrier signup form (bl_dial_0581) so the dispatcher phone verification (bl_disp_0610) uses the
// same list and the same joining rules.
export const CC_LIST = [
    ['🇺🇸/🇨🇦 United States / Canada', '+1'], ['🇲🇽 Mexico', '+52'], ['🇧🇷 Brazil', '+55'], ['🇦🇷 Argentina', '+54'], ['🇨🇴 Colombia', '+57'], ['🇨🇱 Chile', '+56'], ['🇵🇪 Peru', '+51'], ['🇻🇪 Venezuela', '+58'], ['🇪🇨 Ecuador', '+593'], ['🇬🇹 Guatemala', '+502'], ['🇨🇺 Cuba', '+53'], ['🇩🇴 Dominican Rep.', '+1809'], ['🇵🇷 Puerto Rico', '+1787'], ['🇯🇲 Jamaica', '+1876'],
    ['🇬🇧 United Kingdom', '+44'], ['🇮🇪 Ireland', '+353'], ['🇫🇷 France', '+33'], ['🇩🇪 Germany', '+49'], ['🇪🇸 Spain', '+34'], ['🇵🇹 Portugal', '+351'], ['🇮🇹 Italy', '+39'], ['🇳🇱 Netherlands', '+31'], ['🇧🇪 Belgium', '+32'], ['🇨🇭 Switzerland', '+41'], ['🇦🇹 Austria', '+43'], ['🇸🇪 Sweden', '+46'], ['🇳🇴 Norway', '+47'], ['🇩🇰 Denmark', '+45'], ['🇫🇮 Finland', '+358'], ['🇵🇱 Poland', '+48'], ['🇨🇿 Czechia', '+420'], ['🇸🇰 Slovakia', '+421'], ['🇭🇺 Hungary', '+36'], ['🇷🇴 Romania', '+40'], ['🇧🇬 Bulgaria', '+359'], ['🇬🇷 Greece', '+30'], ['🇺🇦 Ukraine', '+380'], ['🇷🇺 Russia', '+7'], ['🇹🇷 Türkiye', '+90'], ['🇷🇸 Serbia', '+381'], ['🇭🇷 Croatia', '+385'], ['🇧🇦 Bosnia', '+387'], ['🇦🇱 Albania', '+355'], ['🇱🇹 Lithuania', '+370'], ['🇱🇻 Latvia', '+371'], ['🇪🇪 Estonia', '+372'], ['🇬🇪 Georgia', '+995'], ['🇦🇲 Armenia', '+374'], ['🇦🇿 Azerbaijan', '+994'],
    ['🇵🇰 Pakistan', '+92'], ['🇮🇳 India', '+91'], ['🇧🇩 Bangladesh', '+880'], ['🇱🇰 Sri Lanka', '+94'], ['🇳🇵 Nepal', '+977'], ['🇦🇫 Afghanistan', '+93'], ['🇨🇳 China', '+86'], ['🇯🇵 Japan', '+81'], ['🇰🇷 South Korea', '+82'], ['🇵🇭 Philippines', '+63'], ['🇮🇩 Indonesia', '+62'], ['🇲🇾 Malaysia', '+60'], ['🇸🇬 Singapore', '+65'], ['🇹🇭 Thailand', '+66'], ['🇻🇳 Vietnam', '+84'], ['🇲🇲 Myanmar', '+95'], ['🇰🇭 Cambodia', '+855'], ['🇰🇿 Kazakhstan', '+7'], ['🇺🇿 Uzbekistan', '+998'], ['🇰🇬 Kyrgyzstan', '+996'], ['🇹🇯 Tajikistan', '+992'], ['🇹🇲 Turkmenistan', '+993'], ['🇲🇳 Mongolia', '+976'], ['🇭🇰 Hong Kong', '+852'], ['🇹🇼 Taiwan', '+886'],
    ['🇦🇪 UAE', '+971'], ['🇸🇦 Saudi Arabia', '+966'], ['🇶🇦 Qatar', '+974'], ['🇰🇼 Kuwait', '+965'], ['🇧🇭 Bahrain', '+973'], ['🇴🇲 Oman', '+968'], ['🇯🇴 Jordan', '+962'], ['🇱🇧 Lebanon', '+961'], ['🇮🇶 Iraq', '+964'], ['🇮🇷 Iran', '+98'], ['🇮🇱 Israel', '+972'], ['🇾🇪 Yemen', '+967'], ['🇸🇾 Syria', '+963'],
    ['🇪🇬 Egypt', '+20'], ['🇲🇦 Morocco', '+212'], ['🇩🇿 Algeria', '+213'], ['🇹🇳 Tunisia', '+216'], ['🇱🇾 Libya', '+218'], ['🇳🇬 Nigeria', '+234'], ['🇬🇭 Ghana', '+233'], ['🇰🇪 Kenya', '+254'], ['🇪🇹 Ethiopia', '+251'], ['🇹🇿 Tanzania', '+255'], ['🇺🇬 Uganda', '+256'], ['🇿🇦 South Africa', '+27'], ['🇿🇼 Zimbabwe', '+263'], ['🇿🇲 Zambia', '+260'], ['🇸🇳 Senegal', '+221'], ['🇨🇮 Ivory Coast', '+225'], ['🇨🇲 Cameroon', '+237'], ['🇸🇩 Sudan', '+249'], ['🇸🇴 Somalia', '+252'],
    ['🇦🇺 Australia', '+61'], ['🇳🇿 New Zealand', '+64'], ['🇫🇯 Fiji', '+679'],
];

const CODES = Array.from(new Set(CC_LIST.map((r) => r[1]))).sort((a, b) => b.length - a.length);

// "+92" + "0300 1234567" -> "+923001234567". Never doubles the code, drops the national trunk 0.
export function joinDial(code, typed) {
  const raw = String(typed || '').trim(); let d = raw.replace(/\D/g, ''); const cc = String(code || '').replace(/\D/g, '');
  if (!d) return '';
  if (/^\s*(\+|00)/.test(raw)) return '+' + d.replace(/^00/, '');           // typed a full international number
  if (!cc) return raw;                                                       // no country chosen: leave it as typed
  if (d.startsWith(cc) && d.length - cc.length >= 9 && d.length >= 11) d = d.slice(cc.length);   // code typed again
  else if (cc !== '39') d = d.replace(/^0+/, '');                            // trunk 0 (Italy keeps its 0)
  return '+' + cc + d;
}

// "+923001234567" -> { code: "+92", rest: "3001234567" }; anything without a known code -> { code: "", rest: as given }
export function splitDial(full) {
  const raw = String(full || '').trim();
  const m = /^(\+|00)/.test(raw) ? '+' + raw.replace(/^00/, '').replace(/\D/g, '') : '';
  if (m) { const c = CODES.find((x) => m.startsWith(x)); if (c) return { code: c, rest: m.slice(c.length) }; }
  return { code: '', rest: raw };
}

// The dial code of a country typed as text ("pakistan", "Philippines"), or "".
export function dialForCountry(name) {
  const n = String(name || '').trim().toLowerCase();
  if (n.length < 3) return '';
  const alias = { usa: '+1', us: '+1', america: '+1', canada: '+1', uk: '+44', england: '+44', emirates: '+971', dubai: '+971' };
  if (alias[n]) return alias[n];
  const hit = CC_LIST.find((r) => r[0].toLowerCase().replace(/^[^a-z]+/, '').split(' / ').some((x) => x.trim() === n))
    || CC_LIST.find((r) => r[0].toLowerCase().includes(n));
  return hit ? hit[1] : '';
}

// A country-code <select> placed in front of an existing phone <input>. value() is the joined E.164 number.
export function dialPicker(input, opts) {
  const o = opts || {};
  const sel = document.createElement('select');
  if (o.selClass) sel.className = o.selClass;
  sel.setAttribute('style', 'flex:none;width:' + (o.selWidth || '150px') + ';' + (o.selStyle || ''));
  sel.setAttribute('aria-label', 'Country code');
  const first = document.createElement('option'); first.value = ''; first.textContent = 'Country code'; sel.appendChild(first);
  CC_LIST.forEach((r) => { const op = document.createElement('option'); op.value = r[1]; op.textContent = r[1] + '  ' + r[0]; sel.appendChild(op); });
  const el = document.createElement('div'); el.setAttribute('style', 'display:flex;gap:8px;align-items:stretch');
  input.style.flex = '1'; input.style.minWidth = '0';
  el.appendChild(sel); el.appendChild(input);
  return {
    el, sel,
    value: () => joinDial(sel.value, input.value),
    hasCode: () => /^\+[1-9]/.test(joinDial(sel.value, input.value)),
    set: (full) => { const p = splitDial(full); if (p.code) sel.value = p.code; input.value = p.rest; },
    suggest: (country) => { if (!sel.value) { const c = dialForCountry(country); if (c) { sel.value = c; return true; } } return false; },
  };
}
