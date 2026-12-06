package com.loadboot.lbpush

import android.app.ActivityManager
import android.app.NotificationManager
import android.app.usage.UsageStatsManager
import android.content.Context
import android.os.Build
import android.os.PowerManager
import android.util.Log
import androidx.core.app.NotificationManagerCompat
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID

/**
 * Delivery receipts and phone health (bl_comm_0632).
 *
 * A LoadBoot push carries lb_rk (a random receipt key for this phone and this push) and lb_ack (the push-ack edge
 * function URL), both set by push-worker. The moment the message reaches LbMessagingService — app open, in the
 * background or swiped away — [received] posts {k, e:"received", p:<phone state>} to lb_ack. That is how the server
 * learns a push really arrived, and with the app closed or not ("fg").
 *
 * No network, or the server did not answer: the receipt is kept (SharedPreferences, at most [MAX_PENDING]) and sent by
 * [flush] — on the next push, and when the app opens (LbPush.flushReceipts() from mobile/src/lib/pushHealth.ts).
 * A late receipt still clears the "missed" state on the server.
 *
 * Phone state uses only APIs that need no permission (developer.android.com, checked 6 Dec 2026):
 *   ActivityManager.isBackgroundRestricted()           API 28+  true = the person restricted LoadBoot's background use
 *   UsageStatsManager.getAppStandbyBucket()            API 28+  10 active, 20 working set, 30 frequent, 40 rare, 45 restricted
 *   PowerManager.isIgnoringBatteryOptimizations(pkg)   API 23+  true = LoadBoot is on the power allowlist ("Unrestricted")
 *   NotificationManagerCompat.areNotificationsEnabled()          false = notifications blocked for the whole app
 *   NotificationChannel "default" importance           API 26+  0 (IMPORTANCE_NONE) = that channel is switched off
 * Auto-start (Transsion / Xiaomi / Oppo / Vivo...) has NO Android API: it cannot be read, only seen through receipts.
 */
object LbReceipt {
  private const val LOG = "LbPush"
  private const val PREFS = "lb_push"
  private const val K_INSTALL = "install_id"
  private const val K_PENDING = "pending_receipts"
  private const val MAX_PENDING = 50
  private const val CHANNEL = "default"

  /** One random id per app install, shared with the JS side (cc_app_device_checkin) so receipts and checkins meet. */
  @Synchronized
  fun installId(ctx: Context): String {
    val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    p.getString(K_INSTALL, null)?.let { return it }
    val id = UUID.randomUUID().toString()
    p.edit().putString(K_INSTALL, id).apply()
    return id
  }

  /** Whether LoadBoot is in the foreground right now (a receipt with fg=false is proof a push reaches a closed app). */
  fun inForeground(): Boolean = try {
    val info = ActivityManager.RunningAppProcessInfo()
    ActivityManager.getMyMemoryState(info)
    info.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
  } catch (e: Exception) {
    false
  }

  /** Everything the server and the card need to know about this phone. Never throws. */
  fun health(ctx: Context): JSONObject {
    val o = JSONObject()
    fun put(k: String, v: () -> Any?) {
      try { v()?.let { o.put(k, it) } } catch (e: Exception) { /* one missing value must not lose the rest */ }
    }
    put("maker") { Build.MANUFACTURER }
    put("brand") { Build.BRAND }
    put("model") { Build.MODEL }
    put("sdk") { Build.VERSION.SDK_INT }
    put("os_version") { Build.VERSION.RELEASE }
    put("notif") { NotificationManagerCompat.from(ctx).areNotificationsEnabled() }
    put("channel_importance") {
      if (Build.VERSION.SDK_INT >= 26) {
        (ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).getNotificationChannel(CHANNEL)?.importance
      } else null
    }
    put("bg_restricted") {
      if (Build.VERSION.SDK_INT >= 28) (ctx.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).isBackgroundRestricted else null
    }
    put("bucket") {
      if (Build.VERSION.SDK_INT >= 28) (ctx.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager).appStandbyBucket else null
    }
    put("battery_unrestricted") {
      (ctx.getSystemService(Context.POWER_SERVICE) as PowerManager).isIgnoringBatteryOptimizations(ctx.packageName)
    }
    put("power_save") { (ctx.getSystemService(Context.POWER_SERVICE) as PowerManager).isPowerSaveMode }
    return o
  }

  /** Called from LbMessagingService for every LoadBoot push that carries a receipt key. Runs on FCM's worker thread. */
  fun received(ctx: Context, key: String?, ackUrl: String?) {
    if (key.isNullOrEmpty() || ackUrl.isNullOrEmpty() || !ackUrl.startsWith("https://")) return
    val p = health(ctx)
    try {
      p.put("fg", inForeground())
      p.put("install", installId(ctx))
      p.put("at", System.currentTimeMillis())
    } catch (e: Exception) { /* */ }
    val body = JSONObject().put("k", key).put("e", "received").put("p", p)
    if (post(ackUrl, body)) flush(ctx) else keep(ctx, ackUrl, body)
  }

  /** Sends receipts that could not be sent before. Safe to call from any background thread. */
  @Synchronized
  fun flush(ctx: Context): Int {
    val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val list = try { JSONArray(prefs.getString(K_PENDING, "[]")) } catch (e: Exception) { JSONArray() }
    if (list.length() == 0) return 0
    val left = JSONArray()
    var sent = 0
    for (i in 0 until list.length()) {
      val it = list.optJSONObject(i) ?: continue
      val url = it.optString("u"); val b = it.optJSONObject("b") ?: continue
      if (post(url, b)) sent++ else left.put(it)
    }
    prefs.edit().putString(K_PENDING, left.toString()).apply()
    return sent
  }

  @Synchronized
  private fun keep(ctx: Context, url: String, body: JSONObject) {
    val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val list = try { JSONArray(prefs.getString(K_PENDING, "[]")) } catch (e: Exception) { JSONArray() }
    list.put(JSONObject().put("u", url).put("b", body))
    // keep only the newest MAX_PENDING
    val out = JSONArray()
    for (i in maxOf(0, list.length() - MAX_PENDING) until list.length()) out.put(list.get(i))
    prefs.edit().putString(K_PENDING, out.toString()).apply()
  }

  // 204 = taken (also for a key the server does not know: nothing more to do). 400 = malformed: never retried.
  private fun post(url: String, body: JSONObject): Boolean {
    if (!url.startsWith("https://")) return true
    var c: HttpURLConnection? = null
    return try {
      c = (URL(url).openConnection() as HttpURLConnection).apply {
        requestMethod = "POST"
        connectTimeout = 8000
        readTimeout = 8000
        doOutput = true
        setRequestProperty("Content-Type", "application/json")
      }
      c.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
      val code = c.responseCode
      code in 200..299 || code == 400 || code == 413
    } catch (e: Exception) {
      Log.w(LOG, "receipt not sent yet: ${e.javaClass.simpleName}")
      false
    } finally {
      c?.disconnect()
    }
  }
}
