// What the Agent Portal tour says — a copy of app/agent/tour-content.js (dispatcher track), character for character,
// including its small markup (<p>, <b>). components/tour.tsx (TourView) draws it.
// As in lib/tour-content.ts, the web's CSS selectors become target ids that a screen registers:
//   [data-tour="disp-apply" | "disp-status" | "disp-steps" | "disp-rules" | "disp-academy" | "dw-queue"] → same id (AgCard / WCard `tour`)
//   [data-tour="dw-tabs"], .dw-tabs → 'dw-tabs' (the workspace's bottom bar; on a phone it is the tab strip)
//   [data-tour="dw-kpis"], .dw-kpis → 'dw-kpis' (the Today tiles)
//   .cp-top-right .cp-bell → 'ag-bell'      .lbt-help → 'help' (the "?" button registers itself)
// Scope: the dispatcher track only. The web's 'both' flow adds the referral stops and the 'referral' flow is the
// Referral Partner program; both are outside this build, so every agent with the dispatcher track gets this flow.
import type { TourScreen, TourStep } from '@/lib/tour-content';

const HELP: TourStep = {
  id: 'help',
  screen: 'dashboard',
  chapter: 'Stuck?',
  icon: 'chat',
  target: ['help'],
  padding: 6,
  radius: 999,
  title: 'This button is always here',
  text: 'Tap <b>?</b> on any screen for a short guide to that screen, quick tips, or to replay this tour. Support is one tap further.',
};

const ALERTS: TourStep = {
  id: 'alerts',
  screen: 'dashboard',
  chapter: 'Staying in the loop',
  icon: 'bell',
  target: ['ag-bell'],
  title: 'We tap you on the shoulder',
  text: 'A status change, a message from the team, a commission or a payout update: it shows up here, and by email.',
};

const DISP_BODY: TourStep[] = [
  {
    id: 'disp.apply',
    optional: true,
    screen: 'dashboard',
    route: '#dashboard',
    chapter: 'Your application',
    icon: 'clipboard',
    tone: 'orange',
    target: ['disp-apply'],
    title: 'Start here: your application',
    text: 'Tell us how you find loads today, which boards you have your own access to, and the loads you have booked yourself. Honest answers move fastest; the team reads every one.',
    tip: 'You can save and come back. Nothing is sent until you press <b>Submit</b>.',
  },
  {
    id: 'disp.status',
    optional: true,
    screen: 'dashboard',
    route: '#dashboard',
    chapter: 'Where you stand',
    icon: 'shield',
    target: ['disp-status'],
    title: 'Your status, always current',
    text: 'Screening, skills test, working trial, verified, active. This card says exactly where you are and what happens next. When the team leaves a note, it appears here first.',
  },
  {
    id: 'disp.steps',
    optional: true,
    screen: 'dashboard',
    chapter: 'Where you stand',
    icon: 'route',
    target: ['disp-steps'],
    title: 'The path, step by step',
    text: 'Each stage lights up as you pass it. Most people go from screening to a working trial in days, not weeks.',
  },
  {
    id: 'dw.tabs',
    optional: true,
    screen: 'dashboard',
    chapter: 'Your workspace',
    icon: 'grid',
    tone: 'orange',
    target: ['dw-tabs'],
    title: 'Your dispatch workspace',
    text: '<b>Today</b> for the work queue, <b>Board</b> for loads that fit your carrier, <b>Trucks</b>, <b>Bookings</b>, <b>Messages</b> and your carrier <b>Packet</b>. Everything you need to keep a truck moving, on one screen.',
    tip: 'On a phone the bottom bar becomes these tabs.',
  },
  {
    id: 'dw.kpis',
    optional: true,
    screen: 'dashboard',
    chapter: 'Your workspace',
    icon: 'trend',
    target: ['dw-kpis'],
    title: 'Your numbers at a glance',
    text: 'Loads moving, rate confirmations you are waiting on, gross for the week, average rate per mile and your commission so far. Open the portal and you know your day in five seconds.',
  },
  {
    id: 'dw.queue',
    optional: true,
    screen: 'dashboard',
    chapter: 'Your workspace',
    icon: 'check',
    tone: 'green',
    target: ['dw-queue'],
    title: 'The work queue tells you what is next',
    text: 'Empty truck tomorrow, a rate con still missing, a check call due. Hot items float to the top. Tap one and you land where the work is.',
    tip: 'Clear the queue and the trucks are covered, the paperwork is in and nothing is late.',
  },
  {
    id: 'disp.rules',
    optional: true,
    screen: 'dashboard',
    chapter: 'The rules',
    icon: 'alert',
    tone: 'orange',
    target: ['disp-rules'],
    title: 'Six rules that keep you legal',
    text: 'Book under the carrier’s own authority, stay inside your assigned scope, go through brokers, never touch freight money, never re-broker, never book before you have a truck. Read them once; they protect you and the carrier.',
  },
  {
    id: 'disp.academy',
    optional: true,
    screen: 'dashboard',
    chapter: 'Learn the craft',
    icon: 'book',
    target: ['disp-academy'],
    title: 'Dispatcher Academy',
    text: 'Short lessons on rates, brokers, rate confirmations and check calls. Built from what our best dispatchers do every day. Free, and worth an hour before your first trial load.',
  },
];

const DISPATCHER: TourStep[] = [
  {
    id: 'welcome',
    hero: true,
    kind: 'welcome',
    title: 'Welcome to the dispatcher portal',
    text: '<p>This is where you apply, track your status and, once you are on a carrier, run the whole day: loads, trucks, bookings and messages.</p><p>Two minutes and you will know your way around. Skip any time.</p>',
    meta: '2 minutes · skip any time',
  },
  ...DISP_BODY,
  ALERTS,
  HELP,
  {
    id: 'done',
    hero: true,
    kind: 'done',
    title: 'You are set',
    text: 'Pick where to start:',
    actions: [
      { label: 'My dashboard', icon: 'grid', route: '#dashboard' },
      { label: 'Settings', icon: 'cog', route: '#settings' },
    ],
  },
];

// The help panel's title and tips per screen (SCREENS), the screens a dispatcher can open.
const SCREENS: Record<string, TourScreen> = {
  dashboard: {
    title: 'Dashboard',
    tips: ['Your status card says exactly what happens next.', 'Once you are on a carrier, the workspace tabs live here.', 'Pull down to refresh.'],
  },
  settings: {
    title: 'Settings',
    tips: ['Your signed agreement and tax form are downloadable here.', 'Reset your password from Security.', 'We never ask for your password by email or phone.'],
  },
};

export const AGENT_TOUR = { flows: { dispatcher: DISPATCHER }, screens: SCREENS };
