// The dispatcher home's teaching blocks (app/carrier/app.js :1301-1341): hero, "Your path" steps, salary package,
// "What the job actually is" and the Dispatcher Academy lessons. Words are the web's; emoji become line icons.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Glyph } from '@/components/glyph';
import { useCp, w } from '@/theme/cp';

import { AgCard, Sub } from './kit';

export function DHero() {
  const { p, dark } = useCp();
  const x = p.x;
  return (
    <View
      style={{
        borderRadius: 18,
        padding: 22,
        borderWidth: 1,
        borderColor: 'rgba(8,131,247,0.35)',
        backgroundColor: dark ? '#0D2A4D' : '#EAF3FE',
        overflow: 'hidden',
      }}
    >
      <Text style={{ fontFamily: w[800], fontSize: 11.5, letterSpacing: 1.4, color: x.link }}>LOADBOOT DISPATCH ACADEMY</Text>
      <Text style={{ fontFamily: w[800], fontSize: 24, lineHeight: 27.6, color: p.ink, marginTop: 6, marginBottom: 4 }}>Your salaried dispatch career starts here</Text>
      <Sub>Dispatch for US carriers on a real salary — base + per-truck + performance bonus. Learn the craft below while your application is reviewed.</Sub>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
        {(
          [
            ['wallet', 'Salary + bonus'],
            ['truck', 'Dedicated carrier'],
            ['globe', 'Remote worldwide'],
            ['chart', 'Grows with your book'],
          ] as const
        ).map(([ic, t]) => (
          <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 5, paddingHorizontal: 11, borderRadius: 99, backgroundColor: x.panel }}>
            <Glyph name={ic} size={14} color={x.ink2} sw={2} />
            <Text style={{ fontFamily: w[700], fontSize: 12, color: x.ink2 }}>{t}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const ORDER = ['screening', 'skills_test', 'trial', 'verified', 'active'];
const STEPS: [string, string][] = [
  ['Apply', 'Submit your detailed application + CV.'],
  ['Screening', 'We review experience, English and load-board skill.'],
  ['Skills test', 'A short test + mock broker call.'],
  ['Paid trial', 'Real loads, real coaching.'],
  ['Hired & assigned', 'Get your carrier + SOP — salary starts.'],
];

/** dSteps(status) */
export function DSteps({ status }: { status?: string | null }) {
  const { p } = useCp();
  const x = p.x;
  const idx = ORDER.indexOf(status || '');
  return (
    <AgCard icon="route" title="Your path to a salaried seat" tour="disp-steps">
      <View style={{ gap: 8 }}>
        {STEPS.map(([t, s], i) => {
          const done = idx >= i;
          return (
            <View
              key={t}
              style={{ borderRadius: 12, padding: 12, borderWidth: 1, borderColor: done ? 'rgba(34,197,94,0.4)' : p.line, backgroundColor: done ? 'rgba(34,197,94,0.07)' : x.panel }}
            >
              <Text style={{ fontFamily: w[800], fontSize: 14.4, color: done ? x.ok : x.link }}>{(done ? '✓ ' : i + 1 + '. ') + t}</Text>
              <Sub style={{ marginTop: 3 }}>{s}</Sub>
            </View>
          );
        })}
      </View>
    </AgCard>
  );
}

export function DSalary() {
  const { p } = useCp();
  return (
    <AgCard icon="wallet" title="Your salary package">
      <View style={{ gap: 8 }}>
        {[
          ['Base salary', 'A fixed monthly base that starts the day a carrier is assigned to you.'],
          ['Per-active-truck', 'Extra for every truck you keep loaded — your pay grows as your book grows (5–8 → 10–15 trucks).'],
          ['Performance bonus', 'Paid monthly on your KPIs: utilization, on-time, gross/truck, retention.'],
        ].map(([t, s]) => (
          <View key={t} style={{ borderRadius: 12, padding: 12, backgroundColor: 'rgba(8,131,247,0.06)', borderWidth: 1, borderColor: 'rgba(8,131,247,0.2)' }}>
            <Text style={{ fontFamily: w[800], fontSize: 14.4, color: p.x.link }}>{t}</Text>
            <Sub style={{ marginTop: 3 }}>{s}</Sub>
          </View>
        ))}
      </View>
      <Sub style={{ opacity: 0.85 }}>Exact figures for your tier are in your written offer and scale with your book and results.</Sub>
    </AgCard>
  );
}

export function DWhat() {
  return (
    <AgCard icon="clipboard" title="What the job actually is">
      <Sub style={{ lineHeight: 24 }}>
        Hunt and book loads for your assigned carriers · negotiate rates to their minimum · keep every truck loaded with low deadhead · manage pickups, docs, HOS and detention · communicate daily
        with your carrier and the Command Center · hit your KPIs. One carrier at a time, booked under their authority.
      </Sub>
    </AgCard>
  );
}

const LESSONS: [string, string, string][] = [
  [
    'eye',
    'Load boards 101 (DAT & Truckstop)',
    'You book on the CARRIER’s own DAT/Truckstop seat under their MC. Learn to filter by lane, equipment and rate-per-mile, spot ghost/duplicate postings, verify the broker’s MC and authority, and read a rate confirmation before you commit a truck.',
  ],
  [
    'scale',
    'FMCSA & Hours-of-Service (HOS)',
    'A driver has 11 driving / 14 on-duty hours and a 70-hour/8-day limit. Never book a load the driver legally can’t finish on time. Know the 30-minute break and the 34-hour reset — it protects the carrier and your on-time score.',
  ],
  [
    'chat',
    'Rate negotiation',
    'Know the carrier’s cost per mile and minimum. Anchor high, cite the lane’s market rate, bundle detention/TONU terms in writing, and never haul below cost. A confident, informed dispatcher wins better rates.',
  ],
  [
    'pin',
    'US geography & lanes',
    'Learn the strong outbound markets, backhaul-poor regions and produce seasons. Plan reloads off the drop point to cut deadhead — high utilization is the metric that pays you and the carrier.',
  ],
  [
    'shield',
    'Compliance — you are the carrier’s agent',
    'You dispatch as a bona fide agent (FMCSA 88 FR 39368): book under the carrier’s authority, source each load for one assigned carrier (no allocation), never touch freight money, never re-broker. This keeps you — and LoadBoot — legal.',
  ],
  [
    'doc',
    'Paperwork that pays',
    'Rate confirmation → BOL → POD. Capture detention and TONU with timestamps. Clean, on-time documents are how the carrier gets paid fast — and how you keep the account.',
  ],
];

/** det() — a lesson that opens on tap (the web's <details>) */
function Lesson({ icon, title, body }: { icon: string; title: string; body: string }) {
  const { p } = useCp();
  const x = p.x;
  const [open, setOpen] = useState(false);
  return (
    <View style={{ borderWidth: 1, borderColor: p.line, borderRadius: 11, backgroundColor: x.panel, overflow: 'hidden' }}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 11, paddingHorizontal: 13 }}
      >
        <Glyph name={icon} size={18} color={x.link} sw={2} />
        <Text style={{ flex: 1, fontFamily: w[800], fontSize: 14.4, color: p.ink }}>{title}</Text>
        <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
          <Glyph name="chevron" size={16} color={x.ink3} sw={2.2} />
        </View>
      </Pressable>
      {open ? <Text style={{ paddingHorizontal: 13, paddingBottom: 12, fontFamily: w[400], fontSize: 13.6, lineHeight: 23.8, color: x.ink2 }}>{body}</Text> : null}
    </View>
  );
}

export function DAcademy() {
  return (
    <AgCard icon="medal" title="Dispatcher Academy — learn the craft" tour="disp-academy">
      <Sub>Tap each lesson. Knowing these cold is what separates a hired dispatcher from an applicant.</Sub>
      <View style={{ gap: 8 }}>
        {LESSONS.map(([ic, t, b]) => (
          <Lesson key={t} icon={ic} title={t} body={b} />
        ))}
      </View>
    </AgCard>
  );
}
