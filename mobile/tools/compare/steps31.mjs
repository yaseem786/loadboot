// Fleet page, premium pass (7 Dec 2026): `STEPS=./steps31.mjs OUT=<dir> PFX=<before|after> node web.mjs <prem|premb> <off|on> '#fleet'`
// prem = no truck, no driver; premb = 2 trucks, 5 drivers (d5 carries the owner's own email → "this looks like you").
// Writes the whole page plus one picture per card (readiness, drivers, the self card, services, ELD help, trucks, service log).
// `W=1280` gives the laptop width (file suffix "desk"). Native twin: `node nat.mjs <prem|premb> <off|on>` → nat/<mode>-fleet-*.png.
export default async function (page, mode, theme) {
  const dir = process.env.OUT || 'ref', pfx = process.env.PFX || 'after', W = +(process.env.W || 360);
  const suf = W > 600 ? 'desk' : theme;
  const out = (n) => `${dir}/${pfx}-${mode}${n ? '-' + n : ''}-${suf}.png`;
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(3500);
  await page.setViewportSize({ width: W, height: 9000 }); await page.waitForTimeout(900);
  await page.screenshot({ path: out('') });
  const card = async (n, text, sel = '.cp-card') => { const el = page.locator(sel).filter({ hasText: text }).last(); if (await el.count()) await el.screenshot({ path: out(n) }).catch(() => {}); };
  await card('ready', /FLEET (SETUP|CAPACITY)|Capacity:/);
  await card('drivers', /^Drivers/);
  await card('trucks', 'Trucks & equipment');
  await card('services', 'Services you offer');
  await card('service-log', 'Service & maintenance');
  await card('eld', 'ELD & telematics');
  await card('opt', 'Fleet optimization');
  await card('self', /looks like (this is )?you/i, '.da-card');
  if (mode === 'premb' && pfx === 'after') {
    // tick a service (saves → the counter and the saved line), then "Driver is someone else" → the invite form with the email empty
    await page.getByRole('checkbox', { name: /^Hazmat/ }).click(); await page.waitForTimeout(500);
    await card('services-saved', 'Services you offer');
    await page.getByText('Driver is someone else', { exact: true }).click(); await page.waitForTimeout(1500);
    console.log('invite email field:', JSON.stringify(await page.locator('.da-send input[type=email]').inputValue()), '· phone:', JSON.stringify(await page.locator('.da-send input[type=tel]').inputValue()));
    await page.setViewportSize({ width: W, height: 900 }); await page.waitForTimeout(400);
    await page.screenshot({ path: out('self-invite') });
  }
}
