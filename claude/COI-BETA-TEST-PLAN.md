# COI — Beta pe har scenario ka test (step by step)

Beta **prod** se juda hai, is liye yeh sab aapke **asli prod account** pe hoga.
**Do kirdar:** 📱 = phone (LoadBoot Beta, carrier login) · 🖥 = laptop (Command Center, staff login)

---

## ⚠️ Shuru karne se pehle — 3 baatein

1. **CC (laptop) ka naya hissa abhi prod web pe nahi hai** (`[no-deploy]`). Test ke 🖥 steps — Review drawer,
   VIN proof, FMCSA strip — ek web deploy (15 credits) ke baad hi dikhenge. Is liye 📱 wale steps abhi ho sakte hain;
   🖥 wale deploy ke baad.
2. **"Agent copy" 14 din ka time deta hai.** Agar test beech mein chhor diya to 14 din baad insurance wapas review mein
   jayega aur **bookings ruk jayengi**. Har test ko **Scenario 6** (agent copy received) tak le jayein, ya mujhe batayein,
   main state saaf kar dunga.
3. Phone pe pehle check karein: **Account → neeche commit `b2cbab5e`** dikhe. Na dikhe to app 2 dafa band karke kholein.

---

## Scenario 1 — Carrier COI upload karta hai 📱
1. Documents → Certificate of Insurance (COI) → file upload karein.
2. **Dekhein:** "Checking your file", phir "Uploading — please wait" (button pe hi likha aata hai).
3. **Dekhein:** COI row pe ek line ka link **"What to ask your agent"** → popup khulta hai jis mein holder (LoadBoot)
   ki details hain.
4. **Dekhein:** Add truck abhi band hai, yaani insurance approve hone se pehle truck nahi maanga jata.

## Scenario 2 — Staff COI review karta hai 🖥 (deploy ke baad)
1. CC → Carrier 360 → aapka carrier → Onboarding & compliance → COI row → **🛡 Review**.
2. **Dekhein — Certificate check:** holder, $1M auto, $100k cargo, insured name hamare naam se milta hai, expiry,
   PDF edit check (AI ne parha).
3. **Dekhein — FMCSA filing panel:** aaj raat 10:10 PM PST ke run ke baad hi bharega (amounts, insurer ka naam nahi).
4. **Dekhein — Coverage:** Any auto / Scheduled (AI ki pasand pe tag), VIN chips, VIN paste karke "Pull VINs".
5. **Galat raste (refuse hone chahiye):**
   - Reject bina reason ke → error aana chahiye.
   - Came from = carrier ho to agent-copy switch **OFF nahi** hona chahiye.
6. **Approve karein:** Coverage = **Scheduled**, VINs **khali**, agent copy **ON**, expiry daal dein.

## Scenario 3 — Card "A": 2 kaam baqi 📱
1. Dashboard pe card: **"Insurance approved · 2 things to finish · by <date>"**, din wala pill, progress bar.
2. **Dekhein:** "Insurance copy from your agent · due <date>" aur neeche likha "If it has not arrived by then…".
3. Rows: **"Your insurance agent emails us a copy"** + **"Truck VINs (Upload →)"**.
4. **✕ nahi hona chahiye** (jab tak kuch baqi hai).
5. **"Copy message for my agent"** dabayein → "✓ Copied" → kisi notes app mein paste karein: message mein vehicle
   schedule wali line honi chahiye.
6. **Email (aapke inbox mein):** subject "Insurance approved ✓ — 2 things to finish by …", andar quote box (wahi
   message), "Truck VINs are still needed" card, button **Upload ID cards now**.
7. **Bell:** dabane pe seedha ID card popup khulna chahiye.

## Scenario 4 — Insurance ID cards upload 📱
1. Card → **Upload insurance ID cards** → 2 files dalein (ek photo, ek PDF).
2. **Dekhein:** har file ke neeche "VIN 1XKY…4821 · <insurer> · ✓ read" (AI ne parha).
3. Ek **ghalat/dhundli tasveer** bhi try karein → "read" nahi hona chahiye; batayein kya likha aaya.
4. **Send for review** → card pe: **"2 ID cards sent — we are checking them (Add more →)"**.

## Scenario 5 — Staff VIN proof check 🖥 (deploy ke baad)
1. Carrier 360 → **VIN proof**: har card, VINs, Truck # (agar fleet mein hai), "Matches COI / Different policy /
   Policy not read".
2. CC → Documents queue: type **"🪪 VIN proof"**, aur seedha Approve button **nahi** hona chahiye.
3. **5a — Ask again:** reason likh kar → 📱 phone pe bell, popup khulta hai, card wapas "Truck VINs (Upload →)".
   Phir Scenario 4 dobara karein.
4. **5b — Add N VINs to coverage** → 📱 bell "VINs added", card **"B"**: "2 trucks covered ✓", sirf 1 kaam baqi
   (agent copy).

## Scenario 6 — Agent copy aa gayi (card "C") 🖥 + 📱
1. Kisi doosre email se (jaise "agent" ban kar) wahi COI **hello@loadboot.com** pe bhejein.
2. 🖥 Staff us ko agent copy ke taur pe approve kare.
3. 📱 **Card C:** "✓ Insurance verified · N trucks covered · Post →", ab **✕ hai**.
4. ✕ dabayein → card chhup jaye. Agent copy ke baad 2 din ke andar ek dafa dobara dikh sakta hai — yeh theek hai.

## Scenario 7 — COI seedha agent se aaya, VINs ke saath 🖥
1. Review mein Came from = **agent**, edit check saaf, VINs bhare → ab agent-copy switch OFF ho sakta hai.
2. Approve → 📱 card seedha **B/C** (koi agent copy nahi maangi).

## Scenario 8 — "Any auto" coverage 🖥 → 📱
1. Review mein Coverage = **Any auto** → approve.
2. 📱 "Every truck covered (any auto)" — VINs **nahi** maange jane chahiye.

## Scenario 9 — Staff "Request VIN schedule" 🖥 → 📱
1. CC mein Request VIN schedule → 📱 bell + email ka link **ID card popup** kholta hai.

## Scenario 10 — Approve ke baad truck 📱
1. "Add your truck" notice aata hai, dashboard pe truck wali line, factoring alert.
2. Add truck → form khulne se pehle insurance status check hota hai.

## Scenario 11 — FMCSA filing (kal) 🖥
1. Kal se Carrier 360 pe FMCSA insurance strip (ok / below required / none on file / not required).
2. Isay hum force nahi kar sakte. Main kal subah ke run ki ginti aap ko khud bataunga.

---

## Jo is test mein nahi aayega
- **Reminder / hold email** (due date se pehle / baad) — 14 din intezar karna padega. Chahein to main yeh **staging pe
  waqt aage karke** chala kar dikha dun.
- **Web carrier portal** ka card/popup — wahi deploy ke baad laptop browser pe bhi dekh sakte hain.

**Har scenario ke baad:** jo ghalat lage, screenshot + scenario number bhej dein.
