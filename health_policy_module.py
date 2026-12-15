# health_policy_module.py — carrier-health-policy.html, the published Carrier Health Policy (bl_health_0702..0704).
# Same family as the legal pages (privacy_module CSS + legal_module helpers).
#
# EVERY number on this page is a value in app_private.health_policy_version.settings (version 1) or a row of
# app_private.health_policy. If the policy changes, publish a new version AND change this page in the same piece of
# work — the carrier's Account Health page links here, and a page that disagrees with the engine is worse than none.
# Values checked against staging on 15 Dec 2026: start 300, +5 per clean delivered load (180 days), Low 25 / Medium 75 /
# High 150, Critical -> 0, age-out 90/180/180/365, bands 200/100, metrics over the last 20 loads within 180 days graded
# from 5, dispute 7 days, decisions within 14 days, appeal 90 days, records 3 years, dues not part of health.
# v1 published 15 Dec 2026 (notice_from), effective 14 Jan 2027 (effective_from) - keep in step with terms_module HEALTH_*.

from privacy_module import PV_CSS, _sec, _table, _promise
from legal_module import _hero, _nav, _faq_block, _legal_footer_links

SEV_CHIP = {'critical': '<b style="color:#dc2626">Critical</b>', 'high': '<b style="color:#ea580c">High</b>',
            'medium': '<b style="color:#d97706">Medium</b>', 'low': '<b style="color:#2563eb">Low</b>'}
SEV_EFFECT = {'critical': 'Rating to 0 &middot; account on hold', 'high': '&minus;150', 'medium': '&minus;75', 'low': '&minus;25'}
SEV_AGE = {'critical': '365 days', 'high': '180 days', 'medium': '180 days', 'low': '90 days'}

# (category heading, [(title, what it means, example, severity)])  — the v1 rows of app_private.health_policy
POLICY = [
    ('Fraud &amp; identity', [
        ('No double brokering', 'Re-brokering, co-brokering or handing a load to another carrier without the broker&rsquo;s written consent.', 'Accepting a load and giving it to another MC; posting a LoadBoot load on another board.', 'critical'),
        ('Use only your own identity', 'Operating under another carrier&rsquo;s MC/DOT, or opening a second account to get around a hold or restriction.', 'Booking with a borrowed MC; a new account after a suspension.', 'critical'),
        ('Documents must be genuine', 'A forged or altered COI, BOL, POD, rate confirmation or any other document.', 'Edited POD dates; a COI the insurer did not issue.', 'critical'),
        ('Payments go only to your verified account', 'Changing or redirecting payment details to an account that is not the carrier&rsquo;s own, or asking a broker to pay elsewhere.', 'Asking for pay to a third party&rsquo;s bank.', 'critical'),
    ]),
    ('Cargo security', [
        ('Never hold freight for payment', 'Refusing to deliver, or threatening to hold a load, to force a payment or a rate change.', '&ldquo;Pay me first or the load stays in my yard.&rdquo;', 'critical'),
        ('No theft or misdirection of cargo', 'Confirmed theft, or taking freight anywhere other than the agreed delivery.', 'Missing pallets confirmed by staff; delivery to an unknown address.', 'critical'),
    ]),
    ('Safety &amp; conduct', [
        ('No violence, threats or harassment', 'Violence, threats or harassment toward any person on a LoadBoot load or in LoadBoot channels.', 'Threats to a dock worker, broker or LoadBoot staff.', 'critical'),
        ('No driving under the influence', 'A verified report that a driver operated under the influence of alcohol or drugs on a LoadBoot load.', 'A police or shipper report confirmed by staff.', 'critical'),
    ]),
    ('Load integrity', [
        ('Show up for every load you book', 'The truck never arrives for pickup and no notice was given before the appointment.', 'No call, no truck, no answer on the pickup day.', 'high'),
        ('Run the driver and truck you booked with', 'Changing the driver or truck without the broker&rsquo;s approval.', 'Another driver shows up whose name was never sent.', 'high'),
        ('Status updates must be true', 'Marking a load picked up, in transit or delivered when it was not.', '&ldquo;Delivered&rdquo; pressed while still 300 miles away.', 'high'),
        ('Claim only real detention and lumper', 'A detention, lumper or TONU claim that the timestamps or receipts do not support.', 'Detention hours beyond the check-in and check-out times.', 'high'),
    ]),
    ('Cargo claims', [
        ('Deliver freight without damage or shortage', 'A staff-verified, carrier-liable damage or shortage claim of $2,500 or more.', 'Wet-damaged product from a leaking trailer.', 'high'),
        ('Deliver freight without damage or shortage', 'A staff-verified, carrier-liable damage or shortage claim below $2,500.', 'A damaged carton or one short case.', 'medium'),
    ]),
    ('Professional conduct', [
        ('Keep communication professional', 'Verified abusive (not threatening) messages or calls to a broker, shipper, receiver or LoadBoot staff.', 'Insults or slurs in chat or on a call.', 'medium'),
        ('Do not go around LoadBoot on direct customers', 'Soliciting a LoadBoot-direct shipper to book you outside LoadBoot (Dispatch Service Agreement, Section 13: during the agreement and 180 days after).', 'Offering a LoadBoot-direct shipper a cheaper rate directly.', 'medium'),
    ]),
    ('Performance', [
        ('Keep each performance metric at or above its floor', 'A performance metric is below its floor at the weekly check. The item clears by itself when the metric recovers.', 'On-time pickup at 80% over your last 20 loads.', 'medium'),
    ]),
    ('Paperwork &amp; profile', [
        ('Upload the POD within 72 hours', 'No proof of delivery 72 hours after delivery, after a reminder.', 'Delivered Monday, still no POD on Thursday after the reminder.', 'low'),
        ('Keep your profile matching FMCSA', 'Company name, address, phone or email on LoadBoot does not match FMCSA after we asked you to fix it.', 'A new phone number on LoadBoot that FMCSA still shows the old way.', 'low'),
    ]),
]


def health_policy_page(ctx=None):
    b = PV_CSS
    b += _hero('LoadBoot Carrier Health Policy &middot; Version 1',
        'Written rules, visible points,',
        'and a way back from every step.',
        'Your account has one Account Health Rating from 0 to 1000. Points come off only for the items in the table below, '
        'each with a written reason you can see and dispute. Points come back when an item is overturned, fixed or ages out. '
        'Clean loads add to it. Nothing here is a fine, and nothing here touches your pay.',
        ['Starts at <b>300</b>', '<b>200+</b> is Healthy', '<b>7</b> days to dispute any item', '<b>No</b> fines, ever'],
        '<b>Version 1.</b> Published 15 December 2026. It takes effect on <b>14 January 2027</b>, '
        '<b>30 days</b> after carriers were told by email and in the app. Until then your Account Health page is a preview and nothing counts.')
    b += _nav([('rating', 'The rating'), ('table', 'Policy table'), ('metrics', 'Performance'), ('holds', 'Holds'),
               ('ladder', 'The ladder'), ('rewards', 'Rewards'), ('rights', 'Your rights'), ('outside', 'What never counts'), ('faq', 'FAQ')])

    # ---- 1. the rating
    b += _sec('rating', 'How it works', 'One rating, from 0 to 1000',
        'The rating is simple arithmetic you can check on your Account Health page at any time.',
        _table(['', 'Rule'], [
            ['<b>Start</b>', 'Every carrier starts at <b>300</b>.'],
            ['<b>Clean loads</b>', '<b>+5</b> for every delivered load in the last 180 days with no item against it.'],
            ['<b>Items</b>', 'Low <b>&minus;25</b>, Medium <b>&minus;75</b>, High <b>&minus;150</b>. A confirmed <b>Critical</b> item sets the rating to <b>0</b>.'],
            ['<b>Age-out</b>', 'An item stops counting after 90 days (Low), 180 days (Medium and High) or 365 days (Critical). Its date is shown next to it.'],
            ['<b>Repeats</b>', 'The same kind of item again within 180 days counts one level higher. A third High item within 180 days is treated as Critical.'],
            ['<b>Bands</b>', '<b>Healthy</b> 200 and above &middot; <b>At risk</b> 100 to 199 &middot; <b>Critical</b> below 100.'],
        ]) +
        '<div class="pv-note"><b>A first dispute pauses the points.</b> When you dispute a Low or Medium item for the first time, '
        'its points stop counting until a person decides. If it is overturned, it is removed as if it never happened.</div>')

    # ---- 2. the table
    rows = []
    for cat, items in POLICY:
        rows.append(['<b style="font-size:.8rem;letter-spacing:.06em;text-transform:uppercase;color:#64748b">%s</b>' % cat, '', '', ''])
        for t, d, e, s in items:
            rows.append(['<b>%s</b><br><span class="who">%s</span>' % (t, d), '<i>%s</i>' % e, SEV_CHIP[s], '%s<br><span class="who">counts for %s</span>' % (SEV_EFFECT[s], SEV_AGE[s])])
    b += _sec('table', 'The published table', 'Exactly what can cost points',
        'If it is not in this table, it cannot cost you points. Staff pick the row; the severity and the points come from the table '
        'and cannot be typed in by hand. Every item names the load, the date and the evidence.',
        _table(['Rule', 'Example', 'Severity', 'Effect'], rows), 'soft')

    # ---- 3. performance
    b += _sec('metrics', 'Performance', 'Five metrics, measured on your last 20 loads',
        'Measured over your last 20 delivered loads within 180 days, and graded only once you have 5. Below 5 they are shown to you '
        'and never count. Each one has a target (where you want to be) and a floor (where an item starts).',
        _table(['Metric', 'Target', 'Floor', 'How it is measured'], [
            ['<b>Load fall-off rate</b>', '5% or less', '10%', 'Loads you cancelled after booking, plus no-shows. <b>Free:</b> cancelling within 15 minutes of booking, or 24 hours or more before pickup.'],
            ['<b>On-time pickup</b>', '95% or more', '85%', 'Appointment pickups where you checked in on time, with 15 minutes&rsquo; grace. First-come, first-served loads are not graded.'],
            ['<b>On-time delivery</b>', '95% or more', '85%', 'Appointment deliveries completed on time, with 15 minutes&rsquo; grace.'],
            ['<b>Tracking</b>', '90% or more', '50%', 'Loads where live tracking started at least 2 hours before the pickup appointment and stayed on to delivery.'],
            ['<b>Load defect rate</b>', '5% or less', '10%', 'Delivered loads with a staff-verified claim, or a 1&ndash;2 star rating with a reason from at least 2 different customers.'],
        ]) +
        '<div class="pv-note"><b>The weekly check.</b> Every Monday the metrics are locked. A metric below its floor at that check adds one '
        'Medium item, which clears by itself as soon as the metric is back above the floor. Between checks you see the live numbers.</div>' +
        '<div class="pv-grid pv-g2" style="margin-top:14px">'
        '<div class="pv-promise"><div class="ic">&#9989;</div><h3>Left out automatically</h3><p>A load the broker, shipper or LoadBoot cancelled; an appointment changed after booking; '
        'a load that was late because the load before it on LoadBoot ran late; a platform outage; a crash that was not preventable.</p></div>'
        '<div class="pv-promise"><div class="ic">&#128221;</div><h3>Left out when you ask</h3><p>Detention at the shipper that you can show, severe weather, a road closure, '
        'or a roadside inspection hold. Ask from the load on your Account Health page; a person answers with a reason.</p></div></div>')

    # ---- 4. holds
    b += _sec('holds', 'Holds', 'Holds stop booking, but cost no points',
        'A hold is not a punishment. It is a safety stop that lifts the moment the cause is fixed, usually within 2 business days of the fix.',
        _promise([
            ('&#128196;', 'Compliance hold', 'Authority not active, insurance cancelled or expired, or a required document expired. Upload the new document and the hold lifts once it is verified.'),
            ('&#128274;', 'Verification hold', 'Your FMCSA phone, email or address changed, a new bank account was added, or the same bank (or FMCSA phone or email) appears on another carrier account. We confirm it is really you, on the contact details we had before the change, usually within 1 business day. No points; loads already booked continue.'),
            ('&#9888;', 'FMCSA safety rating', 'Conditional: no high-value or hazmat loads. Unsatisfactory: compliance hold until the rating changes.'),
        ]), 'soft')

    # ---- 5. ladder
    b += _sec('ladder', 'The ladder', 'Every step is written down, with notice',
        'You always see which step you are on and what would move you to the next one. Restriction, suspension and deactivation are '
        'always approved by a person, never by the system alone.',
        _table(['Step', 'When', 'What it means', 'Notice'], [
            ['<b>Healthy</b>', 'Rating 200+, metrics on target', 'Nothing limited.', '&mdash;'],
            ['<b>Heads-up</b>', 'A metric within 5 points of its floor, or rating 200&ndash;249', 'A message in the app. No limits.', '&mdash;'],
            ['<b>Warning</b>', 'A new item, a metric below its floor, or rating under 200', 'No limits. 7 days to dispute the item. Under 200 we ask for a plan of action.', 'At once, with the reason'],
            ['<b>Cure period</b>', 'Still below the floor, or At risk', 'Your next 10 loads or 60 days to get the metric back to target.', 'At once'],
            ['<b>Restricted</b>', 'Cure period failed; 30 days At risk with no accepted plan of action; or 2 open High items', 'No high-value, hazmat or premium direct loads; at most 2 active loads. The Top Carrier badge is paused.', '7 days before it starts'],
            ['<b>Suspended</b>', 'Rating under 100 from items; or a restriction broken again within 180 days', 'No new bookings for at least 7 days and until a plan of action is accepted. Loads already in transit finish and are paid.', '72 hours before it starts'],
            ['<b>Deactivated</b>', 'A second suspension within 180 days not cured; or a confirmed Critical item', 'Account closed, always by a person.', '30 days for performance; at once after a confirmed Critical item'],
        ]) +
        '<div class="pv-note"><b>Zero-tolerance reports.</b> A report of a Critical item puts the account on hold straight away, because the '
        'risk to people and freight is too high to wait. You have 72 hours to respond, and a person decides within 2 business days. '
        'If the report is not upheld, the hold is lifted and the item is removed.</div>')

    # ---- 5b. rewards (Phase 6, bl_health_0715) - only perks that are really built are listed here
    b += _sec('rewards', 'Rewards', 'Two rewards for a clean account',
        'A clean account earns something you can lose. Both rewards are checked automatically every time your account updates, '
        'and your Account Health page shows how close you are. We list only what is really built &mdash; nothing here is a promise of more freight or faster pay.',
        _table(['Reward', 'How you earn it', 'What you get', 'When it pauses or ends'], [
            ['<b>&#9733; Top Carrier</b>', 'All five performance metrics on target, at least <b>10</b> delivered loads in the last 90 days, a Healthy rating and no open items.',
             'A <b>Top Carrier</b> badge next to your name wherever brokers see your facts &mdash; the carrier directory, the eligible-carrier list and your trust profile.',
             'Paused while booking limits are on. It comes back by itself once the targets are met again.'],
            ['<b>&#128737; LoadBoot Protected</b>', 'Rating <b>400</b> or more for 90 days (no more than 10 days below), no open High or Critical items, and a <b>verified phone number</b> (the Dashboard card &ldquo;Verify your phone number&rdquo;) &mdash; the number we call.',
             'Before any restriction, suspension or deactivation, a person at LoadBoot <b>calls you</b>, and you get <b>72 hours</b> to work it out with us. Nothing changes on your account in those 72 hours.',
             'Ends when the rating stays under 400 for more than 10 of the last 90 days, a High or Critical item opens, or your phone number changes and is not verified again. You can earn it again.'],
        ]) +
        '<div class="pv-note"><b>Not covered by Protected.</b> Holds (compliance and verification) are safety stops, not penalties: they start at once and '
        'lift as soon as the cause is fixed. A zero-tolerance (Critical) report also starts at once, as described above. '
        'We email you when you earn or lose a reward; you can turn those emails off in your notification settings.</div>', 'soft')

    # ---- 6. rights
    b += _sec('rights', 'Due process', 'Your rights under this policy', '',
        _promise([
            ('&#128172;', 'A written reason, every time', 'Every item names the rule, the load, the date and the evidence. You never have to guess what happened.'),
            ('&#9878;', 'Dispute within 7 days', 'Dispute any item from your Account Health page within 7 days. A person &mdash; not the system &mdash; decides, with a written reason, usually within 7 days and never more than 14.'),
            ('&#128260;', 'Appeal for 90 days', 'After a deactivation you can appeal for 90 days. A person reviews it and answers in writing.'),
            ('&#128200;', 'See your own record', 'Your rating, every item, every metric and your full history are on your Account Health page.'),
            ('&#128452;', 'Records kept 3 years', 'Items and decisions are kept for 3 years, then deleted &mdash; 5 years only where an account was removed for fraud, as the <a href="delete-account.html#kept">account deletion page</a> explains. Aged-out items stop counting long before that.'),
            ('&#128737;', 'Brokers see facts, not your file', 'Brokers see whether your account is open to book, your delivered-load facts and, once you earn it, the Top Carrier badge. They never see your rating, your item list or the notes behind it.'),
        ]), 'soft')

    # ---- 7. what never counts
    b += _sec('outside', 'What never counts', 'Things this policy will never measure or punish', '',
        _table(['Never counts', 'Why'], [
            ['<b>Turning down a load or an offer</b>', 'You choose which loads to run. Saying no is never an item.'],
            ['<b>Working with other brokers or load boards</b>', 'You are an independent carrier. Where else you haul is your business.'],
            ['<b>Your routes, hours of service or fuel stops</b>', 'We measure outcomes (on time, tracked, delivered intact), never how you run your truck.'],
            ['<b>Platform dues or invoices</b>', 'Money owed to LoadBoot is handled by billing, not by your Account Health.'],
            ['<b>Money</b>', 'No item is ever a fine or a deduction from your pay.'],
        ]) + _legal_footer_links('carrier-health-policy.html'))

    faq_html, schema = _faq_block([
        ('What is the LoadBoot Account Health Rating?',
         'A number from 0 to 1000 that shows whether your carrier account is in good standing. It starts at 300, goes up by 5 for each clean delivered load in the last 180 days, and goes down only for the items in the published policy table. 200 and above is Healthy, 100 to 199 is At risk, below 100 is Critical.'),
        ('Can one bad load ruin my account?',
         'No. A single Medium item costs 75 points, so a new carrier starting at 300 is still Healthy afterwards. Only a confirmed Critical item &mdash; fraud, theft, threats, driving impaired &mdash; drops the rating to 0.'),
        ('How do I get points back?',
         'Three ways: dispute the item and have it overturned, fix it where the rule allows (a late POD, a profile mismatch, a metric back above its floor), or wait until it ages out. Clean delivered loads also add 5 points each.'),
        ('Do late loads count when I am new?',
         'Performance metrics are graded only once you have 5 delivered loads in the last 180 days. Before that they are shown to you but never count.'),
        ('Does cancelling a load hurt my account?',
         'Not if you cancel within 15 minutes of booking or 24 hours or more before pickup. Later cancellations count in your fall-off rate. A no-show with no notice is a High item.'),
        ('Can LoadBoot suspend me without warning?',
         'No. Restriction comes with 7 days&rsquo; notice and suspension with 72 hours&rsquo;, and a person approves both. Only two kinds of hold start at once, and both tell you the reason: a report of a Critical item (you get 72 hours to respond and a person decides within 2 business days), and a compliance or verification hold, a safety stop that costs no points and lifts once the document or detail is confirmed. Loads already in transit when a restriction or suspension starts finish and are paid.'),
        ('Do brokers see my rating?',
         'Brokers see facts: whether your account is open to book, your delivered-load record and the Top Carrier badge if you have earned it. They never see your rating, your item list or the notes behind it.'),
        ('What do Top Carrier and LoadBoot Protected give me?',
         'Top Carrier puts a badge next to your name wherever brokers see your facts. LoadBoot Protected means a person calls you, and you get 72 hours to work it out with us, before any restriction, suspension or deactivation. Holds and zero-tolerance reports are not covered.'),
    ], 'faq')
    b += faq_html
    return b, schema
