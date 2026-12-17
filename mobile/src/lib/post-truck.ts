// The "Post your truck" form's switch: any screen opens it, <PostTruckHost /> (screens/post-truck.tsx) draws it.
export type PostPreset = { origin?: string; radius?: string | number; dest?: string; equipment?: string; min_rpm?: string | number; /** bl_disp_0720: "Post" on one truck */ truck_id?: string };
export type Req = { n: number; k: 'quick'; /** start on this truck (back from Add driver / Add truck) */ truck?: string } | { n: number; k: 'full'; existing: any | null; kind?: string; preset?: PostPreset | null } | null;

let cur: Req = null;
let seq = 0;
const subs = new Set<() => void>();
export const setReq = (r: Req) => {
  cur = r;
  subs.forEach((f) => f());
};
export const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

/** openQuickPost(kind) :4206 — a backhaul needs the delivery city + direction, so it goes to the full form */
export function openQuickPost(kind?: string, truck?: string) {
  if (kind === 'backhaul') return openPostingForm(null, 'backhaul');
  setReq({ n: ++seq, k: 'quick', truck });
}
/** openPostingForm(existing, kindPreset, preset) :4313 */
export function openPostingForm(existing?: any | null, kind?: string, preset?: PostPreset | null) {
  setReq({ n: ++seq, k: 'full', existing: existing || null, kind, preset: existing ? null : preset || null });
}

// afterPostRefresh() :4196 — the screens that show postings redraw after a post
const postedSubs = new Set<() => void>();
export function onPosted(f: () => void) {
  postedSubs.add(f);
  return () => {
    postedSubs.delete(f);
  };
}
export const afterPost = () => postedSubs.forEach((f) => { try { f(); } catch {} });
export const current = () => cur;
