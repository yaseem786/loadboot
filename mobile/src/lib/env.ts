// Which LoadBoot backend this build talks to. Mirrors app/shared/env.js on the web:
// only publishable keys live here (they ship inside every client anyway), never a
// service-role key, and the URL must match the declared project ref.
//
// Default is STAGING. Production is opt-in per build (EXPO_PUBLIC_LB_ENV=production),
// so a day-to-day development build can never touch a real carrier's data by accident.

type LbEnv = { name: 'staging' | 'production'; projectRef: string; supabaseUrl: string; supabaseKey: string };

const TARGETS: Record<LbEnv['name'], LbEnv> = {
  staging: {
    name: 'staging',
    projectRef: 'snslhvmkjusozgjelghi',
    supabaseUrl: 'https://snslhvmkjusozgjelghi.supabase.co',
    supabaseKey: 'sb_publishable_novfrtPFC2mGjIaKvjyJMA_TVRGGvhl',
  },
  production: {
    name: 'production',
    projectRef: 'rwscphuhpjoudvljvmdk',
    supabaseUrl: 'https://rwscphuhpjoudvljvmdk.supabase.co',
    supabaseKey: 'sb_publishable_lHr4JKuHCZEkkjaEh7vx3A_ya_XLG4V',
  },
};

const wanted = process.env.EXPO_PUBLIC_LB_ENV === 'production' ? 'production' : 'staging';
const env = TARGETS[wanted];

if (!env.supabaseUrl.startsWith(`https://${env.projectRef}.supabase.co`)) {
  throw new Error('[LoadBoot env] supabaseUrl does not match projectRef — refusing to run.');
}
if (!env.supabaseKey.startsWith('sb_publishable_')) {
  throw new Error('[LoadBoot env] only a publishable key may be bundled in the app.');
}

export const ENV = Object.freeze({ ...env, isProduction: env.name === 'production' });
