# terms_module.py — the flagship Terms of Service page.
#
# Written 6 Sep 2026, alongside privacy_module.py, so the two legal pages read as one family.
# It reuses PV_CSS from privacy_module and adds only what Terms needs.
#
# RULE FOR ANYONE EDITING THIS FILE: the numbered sections below are the CONTRACT. Their
# substance is carried over verbatim from the July 2026 Terms — the 5% fee on delivered-and-
# paid loads only, no forced dispatch, no minimum term, the liability cap, Texas law and the
# 30-day informal-resolution step. Restructure and explain them all you like; do not quietly
# reword what a party is agreeing to. The "In plain English" glosses are commentary sitting
# NEXT TO the clause, never a replacement for it — that is why each one is visually marked.

from privacy_module import PV_CSS, _sec, _table

# Carrier Health Policy incorporation (Clauses 9 + 13, written 15 Dec 2026, Health engine release prep).
# Fill BOTH on release day, in the same commit that goes live:
#   HEALTH_NOTICE    = the day the notice email goes out = policy v1 notice_from   (e.g. '18 January 2027')
#   HEALTH_EFFECTIVE = HEALTH_NOTICE + 30 days            = policy v1 effective_from
# Clause 18 promises notice BEFORE a material change takes effect, so the new Clause 13 paragraph says
# when it starts, and "Last updated" moves to HEALTH_NOTICE. While both are empty (branch / preview) the
# stamp keeps the old date and the paragraph shows "takes effect 30 days after we notify you".
HEALTH_NOTICE = '15 December 2026'
HEALTH_EFFECTIVE = '14 January 2027'

TM_CSS = '''<style>
.tm-clause{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:22px 24px;margin-bottom:14px;scroll-margin-top:80px}
.tm-clause h3{margin:0 0 10px;font-size:1.06rem;letter-spacing:-.01em;display:flex;gap:10px;align-items:baseline}
.tm-clause h3 .no{flex:0 0 auto;width:26px;height:26px;border-radius:8px;background:#10223B;color:#fff;
  font-size:.78rem;display:grid;place-items:center;font-weight:800}
.tm-clause p{margin:0 0 10px;line-height:1.72;color:#334155;font-size:.95rem}
.tm-clause p:last-child{margin-bottom:0}
.tm-plain{margin-top:12px;padding:12px 14px;border-left:3px solid #16a34a;background:#f0fdf4;border-radius:0 10px 10px 0}
.tm-plain b{display:block;font-size:.74rem;letter-spacing:.09em;text-transform:uppercase;color:#15803d;margin-bottom:4px}
.tm-plain span{font-size:.92rem;line-height:1.62;color:#14532d}
.tm-deal{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr))}
.tm-deal .d{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:22px}
.tm-deal .d .big{font-size:1.5rem;font-weight:800;letter-spacing:-.02em;color:#0883F7;margin-bottom:4px}
.tm-deal .d h3{margin:0 0 6px;font-size:1rem}
.tm-deal .d p{margin:0;font-size:.92rem;line-height:1.62;color:#475569}
.tm-ex{background:#10223B;color:#e2e8f0;border-radius:16px;padding:24px 26px;margin-top:22px}
.tm-ex h3{color:#fff;margin:0 0 14px;font-size:1.05rem}
.tm-ex .l{display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px solid rgba(255,255,255,.10);font-size:.95rem}
.tm-ex .l:last-of-type{border-bottom:none}
.tm-ex .l b{color:#fff}
.tm-ex .tot{margin-top:12px;padding-top:12px;border-top:2px solid rgba(255,255,255,.22);font-size:1.05rem;font-weight:800;color:#4ade80;display:flex;justify-content:space-between}
</style>'''


def _clause(no, title, paras, plain=None, anchor=None):
    ps = ''.join('<p>%s</p>' % p for p in paras)
    pl = ('<div class="tm-plain"><b>In plain English</b><span>%s</span></div>' % plain) if plain else ''
    aid = anchor or ('s%s' % no)
    return ('<div class="tm-clause" id="%s"><h3><span class="no">%s</span>%s</h3>%s%s</div>'
            % (aid, no, title, ps, pl))


def terms_page(ctx=None):
    """Returns (body_html, faq_schema_html)."""
    b = PV_CSS + TM_CSS

    _hstamp = (' <a href="#s13" style="color:#7dd3fc">Carrier Health Policy</a> incorporated <b>%s</b>, in force <b>%s</b> &middot;'
               % (HEALTH_NOTICE, HEALTH_EFFECTIVE)) if (HEALTH_NOTICE and HEALTH_EFFECTIVE) else ''
    _hstart = ('on <b>%s</b>' % HEALTH_EFFECTIVE) if HEALTH_EFFECTIVE else '30 days after we notify you of it'
    b += '''<section class="pv-hero"><div class="wrap">
<span class="pv-kick"><span class="dot"></span>LoadBoot Terms of Service</span>
<h1>The agreement, <span class="pv-grad">written to be read.</span></h1>
<p class="pv-lead">Every clause that costs you money or limits what you can claim is on this page, in order, with a plain-English note beside it. Nothing is buried, and there is no separate document you have not seen.</p>
<div class="pv-chips">
<span class="pv-chip"><b>Free</b> to join</span>
<span class="pv-chip"><b>5%</b> only on loads that pay</span>
<span class="pv-chip"><b>No</b> forced dispatch</span>
<span class="pv-chip"><b>No</b> minimum term or cancellation fee</span>
</div>
<div class="pv-stamp"><b>These are the LoadBoot Terms of Service.</b> Last updated <b>__TM_UPDATED__</b> &middot; <a href="#api" style="color:#7dd3fc">API use</a> section added <b>30 September 2026</b> &middot;__TM_HEALTH__ a binding agreement between you and LoadBoot LLC &middot; read with our <a href="privacy.html" style="color:#7dd3fc">Privacy Policy</a>, which forms part of it</div>
</div></section>'''.replace('__TM_UPDATED__', HEALTH_NOTICE or '6 September 2026').replace('__TM_HEALTH__', _hstamp)

    nav = [('deal', 'The deal'), ('fees', 'Fees'), ('roles', 'By your role'), ('market', 'What we promise'),
           ('terms', 'The full terms'), ('api', 'API use'), ('liability', 'Liability &amp; disputes'), ('faq', 'FAQ'), ('contact', 'Contact')]
    b += '<div class="pv-nav"><div class="wrap"><nav class="pv-nav-in">%s</nav></div></div>' % ''.join(
        '<a href="#%s">%s</a>' % (i, t) for i, t in nav)

    # ---------- THE DEAL ----------
    b += _sec('deal', 'Before the legal text', 'The commercial deal, in six lines',
        'These are the terms people actually want to know before they sign. Each one is a real clause below, not a marketing line.',
        '<div class="tm-deal">' + ''.join(
            '<div class="d"><div class="big">%s</div><h3>%s</h3><p>%s</p></div>' % t for t in [
            ('$0', 'Joining costs nothing',
             'No subscription, no setup fee, no per-seat charge. Brokers and shippers post freight free as well.'),
            ('5%', 'Dispatch fee &mdash; and only when you get paid',
             'A flat 5% on loads that are <b>delivered and paid</b>. If a load does not pay, no fee is due. The fee is shown before you book.'),
            ('$0', 'To leave',
             'No minimum term and no cancellation fee. Close your account from the portal or by email, whenever you want.'),
            ('0', 'Loads booked without your approval',
             'There is no forced dispatch. You approve every load before it is booked, on your own authority.'),
            ('Never', 'We hold your freight money',
             'Brokers and shippers pay you (or your factoring company) directly. LoadBoot invoices its own fee separately and never sits between you and your revenue.'),
            ('Yours', 'Your documents and data',
             'You keep ownership of everything you upload. We get a limited licence to store and display it so the platform can work &mdash; nothing more.'),
        ]) + '</div>')

    # ---------- FEES ----------
    b += _sec('fees', 'Fees', 'What you pay, and when',
        'One fee exists. Here it is, with the arithmetic done for you.',
        _table(['Who you are', 'What you pay', 'When'], [
            ['<b>Carrier / owner-operator</b>', 'Flat <b>5%</b> dispatch fee on the linehaul',
             'Only after the load is <b>delivered and paid</b>. A load that never pays carries no fee.'],
            ['<b>Broker</b>', '<b>Nothing.</b> Posting is free.', '&mdash;'],
            ['<b>Shipper</b>', '<b>Nothing.</b> Posting is free.', '&mdash;'],
            ['<b>Referral agent</b>', 'You are <b>paid</b>, not charged &mdash; 1% referral commission.',
             'Per the agent programme terms, once the referred account&rsquo;s loads settle.'],
        ]) +
        '<div class="tm-ex"><h3>Worked example &mdash; one $2,400 load</h3>'
        '<div class="l"><span>Load pays</span><b>$2,400.00</b></div>'
        '<div class="l"><span>LoadBoot dispatch fee (5%)</span><b>&minus; $120.00</b></div>'
        '<div class="l"><span>Paid to you, or to your factoring company</span><b>$2,280.00</b></div>'
        '<div class="tot"><span>If that load never pays</span><span>$0 fee</span></div></div>'
        '<div class="pv-note"><b>Fees can change, but never backwards.</b> We may change fees going forward with notice; a change never applies to a load you have already booked. The fee is stated before you book, every time.</div>', 'soft')

    # ---------- ROLES ----------
    from privacy_module import _role
    b += _sec('roles', 'By who you are', 'What you are agreeing to',
        'The same contract, but the parts that bind you differ by role.',
        '<div class="pv-grid pv-g2">' + ''.join([
            _role('Carriers &amp; owner-operators', 'Clauses 3, 4, 6, 13', [
                ('You are agreeing to', 'Keep active MC/USDOT authority, insurance at the levels on your account (typically $1M auto liability and $100K cargo), a current W-9 and a signed dispatch agreement. Run safely and lawfully &mdash; hours of service, equipment, permits and insurance are yours alone.'),
                ('We are agreeing to', 'Never book a load without your approval, act as your authorised agent under 49 CFR Part 371 on your own authority, and charge our 5% only on loads that deliver and pay.'),
                ('If a document lapses', 'The features that depend on it pause until it is current again. That is the protection working, not a penalty &mdash; it is what stops the network tendering you freight you are not covered for.'),
            ]),
            _role('Brokers &amp; shippers', 'Clauses 3, 5, 6', [
                ('You are agreeing to', 'That every load you post is genuine, lawful and yours to tender; that the rate and details are accurate; and that you will honour the written terms of every confirmed booking, including accessorials.'),
                ('What gets you removed', 'Ghost loads, bait-and-switch postings, re-brokering a LoadBoot-covered load without disclosure, and payment default. Any of these can end the account immediately and may be reported within the network.'),
                ('What you pay', 'Nothing. Posting is free, and it stays free.'),
            ]),
            _role('Referral agents', 'Clauses 7, 13', [
                ('You are agreeing to', 'That you are an independent business, not an employee, and that you cannot bind LoadBoot or any carrier.'),
                ('Getting paid', 'Commission follows the referred account&rsquo;s settled loads. Payouts go only to the identity and account you verified &mdash; which is why we ask for ID and bank proof.'),
            ]),
            _role('Everyone', 'Clauses 2, 9, 10, 18', [
                ('Eligibility', 'You are 18 or over, able to form a binding contract, and authorised to act for the business you register. You are responsible for everything done under your account.'),
                ('Acceptable use', 'No misrepresenting identity, authority, insurance or documents. No false loads. No scraping, reverse engineering or probing the platform. No circumventing verification, fees or safety controls.'),
                ('Changes', 'For material changes we give notice before they take effect. Continued use after the effective date is acceptance. The date at the top is always the live version.'),
            ]),
        ]) + '</div>')
    # ---------- WHAT WE PROMISE / WHAT THE MARKET DECIDES ----------
    b += _sec('market', 'The honest part', 'What we promise &mdash; and what the market decides',
        'This clause is unusual for a terms page. We keep it because it is the one most likely to be tested.',
        '<div class="pv-grid pv-g2">'
        '<div class="pv-promise"><div class="ic">&#9989;</div><h3>What we commit to on every load</h3>'
        '<p>Dispatchers who hunt and negotiate on your lanes. Written protection on accessorials &mdash; detention, TONU, layover, lumper. GPS-verified records that make a claim stick. Paperwork handled end to end. That standard of effort, tooling and transparency is what you are buying, and we hold ourselves to it.</p></div>'
        '<div class="pv-promise"><div class="ic">&#128202;</div><h3>What no honest platform can promise</h3>'
        '<p>The freight market itself. Rates, load volume and lane availability move with fuel, seasonality, capacity and the wider economy &mdash; the same market every carrier, broker and load board in America works in. So specific rates, volumes or income levels are not guaranteed by LoadBoot, exactly as they are not by any reputable competitor. Our answer to a soft market is effort and information &mdash; live market rates, cost-per-mile tooling, and dispatchers who say no to freight that does not pay &mdash; never an inflated promise.</p></div>'
        '</div>', 'soft')

    # ---------- THE FULL TERMS ----------
    C = []
    C.append(_clause(1, 'What LoadBoot is', [
        'LoadBoot is an operating system for trucking: a technology platform that connects verified motor carriers, licensed freight brokers and shippers, and provides dispatch support services to carriers. The Platform includes a verified load board, dispatch services, GPS-based shipment visibility, digital document workflows (rate confirmations, BOLs, PODs, W-9s, dispatch agreements), settlement records and communication tools.',
        'LoadBoot acts as a dispatch service and technology provider. Unless expressly stated otherwise in writing: we are not a motor carrier, we do not take possession of freight, and when providing dispatch services we act as the carrier&rsquo;s authorised agent under 49 CFR Part 371, arranging freight on behalf of the carrier and under the carrier&rsquo;s own operating authority. We do not allocate traffic among carriers.'],
        'We are not a trucking company and we never touch your freight. When we book, we are acting as your agent, on your authority &mdash; which is why every load is legally yours.'))
    C.append(_clause(2, 'Accounts &amp; eligibility', [
        'You must be at least 18, able to form a binding contract, and authorised to act for the business you register. You are responsible for the accuracy of your information, for safeguarding your login, and for all activity under your account. One company may operate multiple authorised users; you remain responsible for each of them.'],
        'If someone on your team does something under your account, that is on you &mdash; so give logins carefully.'))
    C.append(_clause(3, 'Verification', [
        'Access to core features requires verification appropriate to your role: <b>carriers</b> &mdash; active MC/USDOT operating authority, insurance meeting the levels stated on your account (typically $1M auto liability and $100K cargo), and a completed W-9 and dispatch agreement; <b>brokers</b> &mdash; active brokerage authority and the federal surety bond or trust (BMC-84/85); <b>shippers</b> &mdash; verified business identity. We verify against public federal records (including FMCSA data) and the documents you upload. If a required document lapses, the related features pause until it is current &mdash; that protection is a feature of the network, not a penalty.'],
        'Let your COI expire and your truck stops getting tendered until you replace it. We will warn you before it happens.'))
    C.append(_clause(4, 'Carrier terms', [
        'Every load is booked under the carrier&rsquo;s own authority. You approve every load before it is booked &mdash; there is no forced dispatch. You are solely responsible for safe and lawful operations, including hours of service, equipment condition, permits and insurance. Written load terms (rate confirmation, and where applicable detention, TONU, layover and lumper provisions) govern each shipment.'],
        'Nobody can put a load on your truck without you saying yes. Everything about how you run that load stays your responsibility.'))
    C.append(_clause(5, 'Broker &amp; shipper terms', [
        'Posting is free. You represent that every posted load is genuine, lawful and yours to tender; that rate and load details are accurate; and that you will honour the written terms of every confirmed booking, including published accessorial policies. Ghost loads, bait-and-switch postings, re-brokering a LoadBoot-covered load without disclosure, and payment default are grounds for immediate removal and may be reported within the network.'],
        'Post a load that is not real, or do not pay, and you are off the platform &mdash; and other members may hear about it.'))
    C.append(_clause(6, 'Fees &amp; payment', [
        'Joining the Platform is free. Carriers pay a flat 5% dispatch fee, charged only on loads that are delivered and paid &mdash; if a load does not pay, no fee is due. Brokers and shippers post at no charge. LoadBoot never takes custody of freight payments: brokers and shippers pay carriers (or their factoring company) directly, and LoadBoot invoices its own fee separately. Fees are stated before you book and may change prospectively with notice; changes never apply retroactively.'],
        'Our money is downstream of yours. We get paid after you do, and never out of a payment we are holding &mdash; because we never hold one.'))
    C.append(_clause(7, 'Independent businesses', [
        'Carriers, brokers, shippers and referral agents are independent businesses. Nothing in these Terms creates an employment, joint venture or partnership relationship with LoadBoot, and no party may bind another except as expressly authorised in a signed dispatch agreement.'],
        'You are not our employee and we are not your partner. We cannot sign anything on your behalf beyond what your dispatch agreement allows.'))
    C.append(_clause(8, 'What you can expect from us &mdash; and what the market decides', [
        'We put real work behind every account: dispatchers who hunt and negotiate on your lanes, written protection on accessorials, GPS-verified records that make claims stick, and paperwork handled end to end. We commit to that standard of effort, tooling and transparency on every load we touch.',
        'What no honest platform can promise is the freight market itself. Rates, load volume and lane availability move with fuel, seasonality, capacity and the broader economy &mdash; the same market every carrier, broker and load board in America operates in. Specific rates, volumes or income levels therefore are not guaranteed by LoadBoot, just as they are not by any reputable competitor. Our answer to a soft market is effort and information &mdash; live market rates, cost-per-mile tooling, and dispatchers who say &ldquo;no&rdquo; to freight that does not pay &mdash; never inflated promises.'],
        'We guarantee how hard we work, not what the market pays. Anyone guaranteeing you a rate per mile is either lucky or lying.'))
    C.append(_clause(9, 'Acceptable use', [
        'You agree not to: misrepresent your identity, authority, insurance or documents; post false or misleading loads; harvest data, scrape, reverse engineer or probe the Platform; interfere with other users or with Platform operation; use the Platform for any unlawful purpose; or circumvent verification, fees or safety controls. We may suspend or remove accounts that put the network at risk, with notice where practicable; for carrier accounts, as set out in the Carrier Health Policy (Section 13).'],
        None))
    C.append(_clause(10, 'Your content &amp; our platform', [
        'You retain ownership of documents and data you upload and grant LoadBoot a limited licence to store, process and display them as needed to operate the Platform. The Platform, its software, design, brand and content are LoadBoot&rsquo;s property or its licensors&rsquo; and are protected by law; no rights are granted except as stated here.'],
        'Your paperwork stays yours. We only get the permission we need to actually run the service &mdash; and the <a href="privacy.html#documents">Privacy Policy</a> lists exactly who can open each document.'))
    C.append(_clause(11, 'Privacy &amp; text messages', [
        'Our <a href="privacy.html">Privacy Policy</a> explains what we collect and how we use it, and forms part of these Terms. In summary: we use your data to run the Platform, we do not sell it, and communication preferences are always in your control.',
        '<b>Text messages (SMS).</b> We text you only if you tick the optional SMS box under the mobile number field when you register in the carrier portal. That box is unchecked by default and ticking it is not required to create an account. If you tick it, you agree to receive one-to-one operational text messages from LoadBoot about loads and dispatch: load details, pickup and delivery information, check-call and status updates, paperwork requests and replies to your messages. We do not send marketing texts. Message frequency varies. Message and data rates may apply. Reply STOP to opt out at any time, START to opt back in, and HELP for help, or contact <a href="mailto:hello@loadboot.com">hello@loadboot.com</a>. Consent to receive texts is not a condition of any purchase. Mobile carriers are not liable for delayed or undelivered messages. Mobile numbers and opt-in data are not shared with third parties for marketing &mdash; see the <a href="privacy.html#sms">Privacy Policy</a>.'],
        'We text you about your loads. STOP ends it, any time.'))
    C.append(_clause(12, 'Third-party services', [
        'The Platform interoperates with third-party services (for example FMCSA data, mapping, payment, factoring and accounting integrations such as QuickBooks). Those services are governed by their own terms, and LoadBoot is not responsible for them.'],
        'Every one of those companies is named, with what it can see, in the <a href="privacy.html#processors">Privacy Policy</a>.'))
    C.append(_clause(13, 'Term &amp; termination', [
        'There is no minimum term and no cancellation fee &mdash; you may close your account at any time from your portal or by writing to <a href="mailto:hello@loadboot.com">hello@loadboot.com</a>. Obligations already accrued (including fees on delivered-and-paid loads and the terms of confirmed bookings) survive termination, as do Sections 8&ndash;18. We may suspend or terminate accounts for material breach, fraud, safety risk or extended inactivity.',
        '<b>Carrier accounts &mdash; the Carrier Health Policy.</b> This paragraph takes effect ' + _hstart + '. For carrier accounts, standards, booking limits, suspensions and deactivations follow the published <a href="carrier-health-policy.html">Carrier Health Policy</a>, which forms part of these Terms. Under that policy we give written notice with the specific reason before a booking limit, suspension or deactivation starts, and a person approves each one. Only two kinds of step start at once, and we tell you the reason when they do: (a) a hold after a report of a Critical safety, fraud or payment-diversion item, which a person decides within the time the policy states; and (b) a compliance or verification hold (for example lapsed insurance or operating authority, or a changed bank account or contact detail), which is a safety stop, costs no points and lifts once the document or detail is confirmed. You may dispute an item and appeal a decision, and a person reviews every appeal. Loads already in transit when a limit or suspension starts may be completed and are paid. The policy never charges money fines and never penalises you for declining a load. We may change the policy as described in Section 18 (Changes to these Terms), with at least 30 days&rsquo; notice before a stricter rule takes effect, and a stricter rule applies only to what happens after it takes effect.'],
        'You can walk away whenever you like. Loads already running still have to finish, and fees already earned are still owed &mdash; but nothing locks you in. For carriers, the Carrier Health Policy is the rulebook for limits and suspensions: notice and a reason first, a person decides, you can appeal, and no fines.'))
    C.append(_clause(14, 'Disclaimers', [
        'The Platform is provided &ldquo;as is&rdquo; and &ldquo;as available.&rdquo; To the fullest extent permitted by law, LoadBoot disclaims all warranties, express or implied, including merchantability, fitness for a particular purpose and non-infringement. We verify counterparties diligently, but each user remains responsible for its own commercial decisions and counterparties&rsquo; performance.'],
        'We check brokers hard, but we cannot guarantee one will pay. Running your own credit judgement is still your job.'))
    C.append(_clause(15, 'Limitation of liability', [
        'To the fullest extent permitted by law: LoadBoot is not liable for indirect, incidental, special, consequential or punitive damages, or for lost profits, revenue, cargo or data; and LoadBoot&rsquo;s total aggregate liability arising out of the Platform is limited to the greater of (a) the dispatch fees you paid to LoadBoot in the six (6) months before the claim arose, or (b) one hundred U.S. dollars ($100). Some jurisdictions do not allow certain limitations, so parts of this section may not apply to you.'],
        '<b>Read this one twice.</b> If something goes badly wrong, the most you can recover from us is whatever you paid us in dispatch fees over the previous six months &mdash; or $100, whichever is larger. Cargo losses are what your cargo insurance is for.'))
    C.append(_clause(16, 'Indemnification', [
        'You will defend and hold harmless LoadBoot and its team from claims arising out of your freight operations, your breach of these Terms, your content, or your violation of law or third-party rights.'],
        'If someone sues us over how you ran a load, you cover it.'))
    C.append(_clause(17, 'Governing law &amp; disputes', [
        'These Terms are governed by the laws of the State of Texas, without regard to conflict-of-law rules. Before filing any claim, you agree to contact us at <a href="mailto:hello@loadboot.com">hello@loadboot.com</a> and give us thirty (30) days to work it out &mdash; most issues are resolved this way. Courts located in Texas will have exclusive jurisdiction over disputes not resolved informally, and each party waives trial by jury to the extent permitted.',
        '<b>Carriers with a signed Dispatch Service Agreement.</b> This paragraph takes effect ' + _hstart + '. If you are a carrier that has signed a LoadBoot Dispatch Service Agreement, the dispute clause of that agreement (binding AAA arbitration in Dallas County, Texas) governs every dispute between you and LoadBoot, whether it arises under that agreement or under these Terms. The 30-day informal step above still comes first. The court and jury-waiver sentence above then applies only to a proceeding to compel arbitration or to confirm, enforce or set aside an award.'],
        'Talk to us first &mdash; you have to give us 30 days. After that it is Texas courts, and neither side gets a jury. Carriers who signed our Dispatch Service Agreement go to arbitration in Dallas instead, exactly as that agreement says, so there is one rule, not two.'))
    C.append(_clause(18, 'Changes to these Terms', [
        'We may update these Terms as the Platform evolves. For material changes we will give notice (portal notice or email) before they take effect; continued use after the effective date constitutes acceptance. The &ldquo;Last updated&rdquo; date above always reflects the current version.'],
        None))
    C.append(_clause(19, 'Contact', [
        'Questions about these Terms: <a href="mailto:hello@loadboot.com">hello@loadboot.com</a>. Live chat and our 24/7 phone line are on the <a href="contact.html">contact page</a>. LoadBoot LLC, 30 N Gould St Ste N, Sheridan, WY 82801.'],
        None))

    b += _sec('terms', 'The agreement', 'The full terms, all nineteen clauses',
        'Nothing is summarised away. The green notes beside a clause are our plain-English explanation of it &mdash; helpful, but the clause itself is what binds.',
        ''.join(C))

    # ---------- API USE (added 30 Sep 2026, bl_dev_0505) ----------
    # Applies only to developer accounts and API keys. Accepted as a versioned fact in the Developer Portal
    # (app_private.dev_api_terms() 'version' = api-v1.1-2026-09-30, bl_dev_0511: A5 licence + Clause 16 in A7). Change a clause here -> bump that version in a
    # migration so every developer is asked again. Clauses 1-19 above are untouched.
    A = []
    A.append(_clause('A1', 'Who this section applies to', [
        'This section applies to anyone who creates a LoadBoot developer account or uses a LoadBoot API key (the &ldquo;API&rdquo;). It is part of these Terms: Clauses 1&ndash;19 and our <a href="privacy.html">Privacy Policy</a> apply to your use of the API as well. Where this section and another clause both speak to the API, this section governs.'],
        'Building on our API? These are the extra rules. Everything else on this page still applies.', anchor='api-1'))
    A.append(_clause('A2', 'API keys', [
        'API keys are confidential and belong to your account. Do not share them, sell them, or place them in client-side code, mobile apps, web pages or public repositories. You are responsible for every request made with your keys. If a key may have been exposed, revoke it in the Developer Portal and tell us at <a href="mailto:hello@loadboot.com">hello@loadboot.com</a> promptly.'],
        'Treat a key like a password. Whatever is done with it is on you.', anchor='api-2'))
    A.append(_clause('A3', 'Sandbox and production access', [
        'Sandbox keys return test data. Sandbox loads are not real freight and must not be shown to anyone as real loads. Production access requires LoadBoot&rsquo;s approval, which we may grant, limit to certain scopes, or withdraw. Posting loads through the API (write access) is available only to verified broker accounts, and every load posted that way is subject to Clause 5 exactly as if it were posted in the portal.'],
        'Test all you like in the sandbox. Real data needs our approval first.', anchor='api-3'))
    A.append(_clause('A4', 'Attribution and link-back', [
        'Every load you obtain from the API and show to anyone must be labelled &ldquo;via LoadBoot&rdquo; and link back to LoadBoot using the <code>url</code> field the API returns for that load (it carries the load reference and your partner id). Do not remove, hide or alter that label or link, and do not show &ldquo;via LoadBoot&rdquo; on loads that did not come from the API.'],
        'Our loads carry our name and a link back to us. That is the price of the data.', anchor='api-4'))
    A.append(_clause('A5', 'How you may use API data', [
        'Subject to these Terms, LoadBoot grants you a limited, non-exclusive, non-transferable, revocable licence to use the API and API data for the product you described when you applied. You may use data from the API only to show loads and load status to users of the product you described when you applied. You may not: resell, sublicense or redistribute API data; bulk-download it or store more of it, or for longer, than your product needs; build a competing load board or database from it; scrape the Platform or get around the API; or use API data to move a load, a broker or a shipper off LoadBoot or around its fees. Clause 9 (Acceptable use) applies in full.'],
        'Show our loads in your product. Do not copy them, sell them, or use them to go around us.', anchor='api-5'))
    A.append(_clause('A6', 'Rate limits and fair use', [
        'Every key has a rate limit, shown in the Developer Portal documentation. Do not try to get around a limit, for example by spreading requests across several keys or several accounts. We may lower a limit, or pause a key, to protect the Platform.'],
        'One product, one account, within the limits. Extra accounts to dodge limits get closed.', anchor='api-6'))
    A.append(_clause('A7', 'Logging and changes to the API', [
        'We log every API request (the key used, the endpoint, the result and the time) to run, secure and support the API. Request logs are kept for the period shown in the Developer Portal (currently 90 days). We may change, version or retire endpoints; for a change that breaks existing integrations we will try to give notice in the Developer Portal or by email first. The API is provided under Clauses 14 and 15 (Disclaimers and Limitation of liability) like the rest of the Platform, and Clause 16 (Indemnification) also covers claims arising from your application or its use of API data.'],
        'We keep a record of your calls. If we must break something, we will try to warn you first.', anchor='api-7'))
    A.append(_clause('A8', 'Suspension and ending API access', [
        'We may suspend or revoke keys, or a developer account, for a breach of this section, a security risk, misuse of data, or extended inactivity, with notice where practicable. You may stop using the API and close your developer account at any time. When your API access ends, stop showing API data and delete the API data you still hold within 30 days, except where the law requires you to keep it.'],
        'Break these rules and your keys stop. When you leave, you delete our data.', anchor='api-8'))
    A.append(_clause('A9', 'Accepting and updating this section', [
        'You accept this section by ticking the box when you create a developer account, or by pressing &ldquo;Accept&rdquo; in the Developer Portal. When we change this section materially we will change its version, and you will be asked to accept the new version in the Developer Portal; production access cannot be requested until you do. Clause 18 applies to every other change.'],
        None, anchor='api-9'))

    b += _sec('api', 'For developers', 'API use',
        'These clauses apply only if you use a LoadBoot API key or have a developer account. Version <b>api-v1.1</b>, 30 September 2026.',
        ''.join(A))

    # ---------- LIABILITY & DISPUTES, CALLED OUT ----------
    b += _sec('liability', 'The two clauses that matter most in a bad week',
        'If something goes wrong, this is where you will end up',
        'Most people sign a terms page and never look at it again &mdash; until a claim. So here are those clauses on their own, in the open.',
        '<div class="pv-grid pv-g2">'
        '<div class="pv-promise"><div class="ic">&#9878;</div><h3>What you can recover from us</h3>'
        '<p>Capped at the greater of the dispatch fees you paid us in the previous six months, or $100. We do not cover indirect or consequential loss, lost profit, or cargo.<br><br>'
        '<b>What actually covers cargo:</b> your cargo policy, and for a broker&rsquo;s non-payment, their BMC-84 bond &mdash; which is exactly why we verify both before anyone books.</p></div>'
        '<div class="pv-promise"><div class="ic">&#129309;</div><h3>How a dispute has to start</h3>'
        '<p>Email <a href="mailto:hello@loadboot.com">hello@loadboot.com</a> and give us 30 days. That is not a formality &mdash; almost everything gets resolved there, and it is a required step before a claim.<br><br>'
        'After that: Texas law, Texas courts, and both sides waive a jury trial.</p></div>'
        '</div>', 'soft')

    # ---------- FAQ ----------
    faqs = [
        ('Is there really no monthly fee?', 'No. Joining is free, there is no subscription and no per-seat charge. Carriers pay a flat 5% dispatch fee on loads that are delivered and paid. Brokers and shippers post for free.'),
        ('What if a broker never pays me — do I still owe the 5%?', 'No. The fee applies only to loads that are delivered <i>and</i> paid. A load that does not pay carries no fee. We are downstream of your money, deliberately.'),
        ('Can LoadBoot book a load without asking me?', 'No. There is no forced dispatch. Every load is approved by you before it is booked, and it runs under your own operating authority with us acting as your agent under 49 CFR Part 371.'),
        ('Does LoadBoot hold my freight payment?', 'Never. Brokers and shippers pay you or your factoring company directly. We invoice our own fee separately and are never in the middle of your revenue.'),
        ('Is there a contract term or cancellation fee?', 'Neither. Close your account any time from the portal or by emailing hello@loadboot.com. Loads already confirmed still have to be completed, and fees already earned are still owed.'),
        ('What happens if my insurance or authority expires?', 'The features that depend on that document pause until it is current. We warn you before the expiry date. It is the same check that stops a broker tendering you freight you are not covered for.'),
        ('How much can I claim from LoadBoot if something goes wrong?', 'The cap is the greater of the dispatch fees you paid us in the previous six months, or $100. Cargo loss is what your cargo insurance is for, and a broker&rsquo;s non-payment is what their BMC-84 bond is for.'),
        ('Where would a dispute be heard?', 'You must email us first and allow 30 days to resolve it informally. If that fails, Texas law applies and Texas courts have exclusive jurisdiction; both sides waive a jury trial.'),
        ('Do these Terms cover the Android app too?', 'Yes. The app is the same portal packaged for your phone, and both these Terms and the Privacy Policy apply to it identically.'),
        ('What happens when the Terms change?', 'For anything material we notify account holders by portal notice or email before it takes effect, and the date at the top of the page always reflects the live version. Changes to fees never apply to a load you have already booked.'),
    ]
    rows = ''.join('<details><summary>%s</summary><p>%s</p></details>' % (q, a) for q, a in faqs)
    import json as _json, re as _re
    def _plain(x):
        x = _re.sub(r'<[^>]+>', '', x)
        for a, c in [('&mdash;', '—'), ('&rsquo;', '’'), ('&ldquo;', '“'), ('&rdquo;', '”'),
                     ('&amp;', '&'), ('&rarr;', '→'), ('&middot;', '·'), ('&ndash;', '–'), ('&minus;', '−')]:
            x = x.replace(a, c)
        return x.strip()
    schema = '<script type="application/ld+json">%s</script>' % _json.dumps({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        'mainEntity': [{'@type': 'Question', 'name': _plain(q),
                        'acceptedAnswer': {'@type': 'Answer', 'text': _plain(a)}} for q, a in faqs]},
        ensure_ascii=False)
    b += _sec('faq', 'Questions people actually ask', 'Straight answers', '',
              '<div class="pv-faq">%s</div>' % rows)

    # ---------- CONTACT ----------
    b += _sec('contact', 'Contact', 'Who you are contracting with', '',
        '<div class="pv-grid pv-g2">'
        '<div class="pv-promise"><div class="ic">&#9993;</div><h3>LoadBoot LLC</h3>'
        '<p>30 N Gould St Ste N, Sheridan, WY 82801, USA<br><br>'
        'Questions about these Terms: <a href="mailto:hello@loadboot.com">hello@loadboot.com</a><br>'
        'Privacy: <a href="mailto:privacy@loadboot.com">privacy@loadboot.com</a><br>'
        'Security: <a href="mailto:security@loadboot.com">security@loadboot.com</a><br>'
        '24/7: <a href="tel:+18153651168" data-lb-contact="inline">+1 (815) 365-1168</a></p></div>'
        '<div class="pv-promise"><div class="ic">&#128220;</div><h3>The rest of the paperwork</h3>'
        '<p>These Terms sit alongside a small set of other documents, all of which we keep current:</p>'
        '<div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap">'
        '<a class="btn btn-secondary" href="privacy.html">Privacy Policy</a>'
        '<a class="btn btn-secondary" href="security.html">Security &amp; Trust</a>'
        '<a class="btn btn-secondary" href="cookies.html">Cookie Policy</a>'
        '<a class="btn btn-secondary" href="delete-account.html">Delete your account</a>'
        '</div></div></div>'
        '<div class="pv-note" style="margin-top:26px"><b>Your signed dispatch agreement still governs.</b> If you are a carrier working with a LoadBoot dispatcher, that agreement sits on top of these Terms and controls where the two differ. You can download your copy from your portal at any time.</div>')

    b += ('<section class="pv-sec"><div class="wrap"><div class="pv-cta">'
          '<h2>Something here you do not like?</h2>'
          '<p>Tell us before you sign, not after. If a clause does not make sense for how you run, we would rather explain it &mdash; or hear that it is wrong &mdash; than have you agree to something you have not read.</p>'
          '<div class="row"><a class="btn btn-primary" href="mailto:hello@loadboot.com">Ask about a clause</a>'
          '<a class="btn btn-secondary" href="contact.html">Talk to a human</a></div>'
          '</div></div></section>')

    return b, schema
