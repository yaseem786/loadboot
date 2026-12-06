package com.loadboot.lbpush

import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// version(): lets the JS side tell a build that draws chat-style pushes from an older one
// (mobile/src/lib/push.ts saves such a phone with p256dh 'fcm2'; push-worker then sends it data-only).
//
// openAutoStart() / openAppDetails(): the "Notifications when the app is closed" card (mobile/src/screens/dash/autostart.tsx).
// Phones like the itel A60s (HiOS) deliver no push to a swiped-away app until LoadBoot's Auto-start is ON
// (tested 6 Dec 2026, push_outbox 24-26). There is no Android API for that page: each maker hides it in its own
// app, so we try the known screens one by one and fall back to LoadBoot's own App info page.
// The component names are community-sourced (AutoStarter-style helpers), not vendor docs, and can move with a
// firmware update — that is why each try is caught and the next one tried.
class LbPushModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LbPush")
    Function("version") { 2 }

    // Returns "oem:<package>/<class>" for the screen that opened, "details" for the App info fallback, or "none".
    Function("openAutoStart") { openAutoStart() }

    Function("openAppDetails") { launch(details()) }
  }

  private fun openAutoStart(): String {
    val brand = (android.os.Build.MANUFACTURER + " " + android.os.Build.BRAND).lowercase()
    val tries = CANDIDATES.filter { (keys, _) -> keys.any { brand.contains(it) } }.flatMap { it.second }
    for (c in tries) {
      val parts = c.split("/")
      if (launch(Intent().setComponent(ComponentName(parts[0], parts[1])))) return "oem:$c"
    }
    return if (launch(details())) "details" else "none"
  }

  private fun details(): Intent {
    val pkg = appContext.reactContext?.packageName ?: ""
    return Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$pkg"))
  }

  // startActivity is not limited by Android 11's package visibility; a missing or unexported screen throws
  // (ActivityNotFoundException / SecurityException), which simply moves on to the next candidate.
  private fun launch(i: Intent): Boolean {
    val act = appContext.currentActivity
    return try {
      if (act != null) act.startActivity(i)
      else {
        val ctx = appContext.reactContext ?: return false
        ctx.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
      true
    } catch (e: Exception) {
      false
    }
  }

  companion object {
    // Maker keys (matched against Build.MANUFACTURER + BRAND, lower case) → screens to try, in order.
    // The JS list in autostart.tsx (OEMS) must name the same makers.
    val CANDIDATES: List<Pair<List<String>, List<String>>> = listOf(
      // Transsion (itel / Tecno / Infinix): Phone Master → Auto-start. NOT yet confirmed on the owner's itel —
      // replace / put first the component his `adb shell dumpsys activity activities | findstr mResumedActivity` shows.
      listOf("itel", "tecno", "infinix", "transsion") to listOf(
        "com.transsion.phonemaster/com.cyin.himgr.autostart.AutoStartActivity",
      ),
      listOf("xiaomi", "redmi", "poco") to listOf(
        "com.miui.securitycenter/com.miui.permcenter.autostart.AutoStartManagementActivity",
      ),
      listOf("oppo", "realme", "oneplus") to listOf(
        "com.coloros.safecenter/com.coloros.safecenter.permission.startup.StartupAppListActivity",
        "com.coloros.safecenter/com.coloros.safecenter.startupapp.StartupAppListActivity",
        "com.oppo.safe/com.oppo.safe.permission.startup.StartupAppListActivity",
      ),
      listOf("vivo", "iqoo") to listOf(
        "com.vivo.permissionmanager/com.vivo.permissionmanager.activity.BgStartUpManagerActivity",
        "com.iqoo.secure/com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity",
        "com.iqoo.secure/com.iqoo.secure.ui.phoneoptimize.BgStartUpManager",
      ),
      listOf("huawei", "honor") to listOf(
        "com.huawei.systemmanager/com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity",
        "com.huawei.systemmanager/com.huawei.systemmanager.optimize.process.ProtectActivity",
      ),
    )
  }
}
