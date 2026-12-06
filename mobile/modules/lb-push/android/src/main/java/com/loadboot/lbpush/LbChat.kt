package com.loadboot.lbpush

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.graphics.Typeface
import android.os.Build
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.StyleSpan
import android.util.Log
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.Person
import androidx.core.content.LocusIdCompat
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import com.google.firebase.messaging.RemoteMessage
import expo.modules.notifications.notifications.model.NotificationAction
import expo.modules.notifications.notifications.model.NotificationRequest
import expo.modules.notifications.notifications.model.NotificationResponse
import expo.modules.notifications.notifications.model.RemoteNotificationContent
import expo.modules.notifications.notifications.model.triggers.FirebaseNotificationTrigger
import expo.modules.notifications.service.NotificationsService
import java.util.Date
import java.util.UUID
import expo.modules.notifications.notifications.model.Notification as ExpoNotification

/**
 * Draws a LoadBoot push the way a chat app does: MessagingStyle with LoadBoot as the sender, so Android shows the
 * LoadBoot logo (res/drawable-nodpi/lb_push_avatar.png, from assets/images/icon.png) in a circle on the left,
 * the notice title in bold and its text under it. A long-lived "LoadBoot" shortcut makes it a conversation on
 * Android 11+ (conversation section, avatar on the left).
 *
 * Payload (data only — never `title` / `message` keys: expo-notifications would draw those a second time):
 *   lb_style = "chat", lb_title, lb_body, url, tag
 * A tap goes through expo-notifications' own response intent, so mobile/src/lib/push.ts onPushTap gets
 * trigger.remoteMessage.data.url exactly as for the older notification payload.
 */
object LbChat {
  const val KEY_STYLE = "lb_style"
  const val STYLE_CHAT = "chat"
  private const val CHANNEL = "default" // PUSH_CHANNEL in mobile/src/lib/push.ts
  private const val CONVO = "loadboot"
  private const val LOG = "LbPush"

  fun show(ctx: Context, rm: RemoteMessage) {
    val d = rm.data
    val title = d["lb_title"].orEmpty().trim()
    val body = d["lb_body"].orEmpty().trim()
    if (title.isEmpty() && body.isEmpty()) return
    val tag = d["tag"]?.takeIf { it.isNotEmpty() } ?: rm.messageId ?: UUID.randomUUID().toString()
    val at = if (rm.sentTime > 0) rm.sentTime else System.currentTimeMillis()

    ensureChannel(ctx)
    val b = NotificationCompat.Builder(ctx, CHANNEL)
      .setSmallIcon(smallIcon(ctx))
      .setContentTitle(title.ifEmpty { "LoadBoot" })
      .setContentText(body)
      .setAutoCancel(true)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setCategory(NotificationCompat.CATEGORY_MESSAGE)
      .setWhen(at)
      .setShowWhen(true)
    color(ctx)?.let { b.color = it }
    tapIntent(ctx, rm, tag, at)?.let { b.setContentIntent(it) }

    try {
      val logo = BitmapFactory.decodeResource(ctx.resources, R.drawable.lb_push_avatar)
      val icon = IconCompat.createWithBitmap(logo)
      val lb = Person.Builder().setName("LoadBoot").setKey(CONVO).setIcon(icon).setImportant(true).build()
      val me = Person.Builder().setName("You").setKey("me").build()
      val style = NotificationCompat.MessagingStyle(me)
      style.isGroupConversation = false
      style.addMessage(NotificationCompat.MessagingStyle.Message(text(title, body), at, lb))
      b.setStyle(style)
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) b.setLargeIcon(logo) // no sender pictures before Android 9
      if (conversation(ctx, lb, icon)) {
        b.setShortcutId(CONVO)
        b.setLocusId(LocusIdCompat(CONVO))
      }
    } catch (e: Throwable) {
      Log.w(LOG, "chat style failed, plain notification instead", e)
      b.setStyle(NotificationCompat.BigTextStyle().bigText(body))
    }

    try {
      NotificationManagerCompat.from(ctx).notify(tag, 0, b.build())
    } catch (e: SecurityException) {
      Log.w(LOG, "notifications not allowed", e) // Android 13+ without the permission
    }
  }

  private fun text(title: String, body: String): CharSequence {
    if (title.isEmpty()) return body
    val s = SpannableStringBuilder(title)
    s.setSpan(StyleSpan(Typeface.BOLD), 0, title.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
    if (body.isNotEmpty()) s.append('\n').append(body)
    return s
  }

  // The JS side makes this channel before it asks for permission; a push can still beat it after a reinstall.
  private fun ensureChannel(ctx: Context) {
    val nm = NotificationManagerCompat.from(ctx)
    if (nm.getNotificationChannelCompat(CHANNEL) != null) return
    nm.createNotificationChannel(
      NotificationChannelCompat.Builder(CHANNEL, NotificationManagerCompat.IMPORTANCE_HIGH).setName("LoadBoot").build()
    )
  }

  // Same icon and colour expo-notifications uses (app.json → expo-notifications plugin → manifest meta-data).
  private fun meta(ctx: Context) = try {
    ctx.packageManager.getApplicationInfo(ctx.packageName, PackageManager.GET_META_DATA).metaData
  } catch (e: Exception) {
    null
  }

  private fun smallIcon(ctx: Context): Int {
    val m = meta(ctx)
    val k = "expo.modules.notifications.default_notification_icon"
    return if (m != null && m.containsKey(k)) m.getInt(k) else ctx.applicationInfo.icon
  }

  private fun color(ctx: Context): Int? {
    val m = meta(ctx) ?: return null
    val k = "expo.modules.notifications.default_notification_color"
    if (!m.containsKey(k)) return null
    return try {
      ctx.resources.getColor(m.getInt(k), null)
    } catch (e: Exception) {
      null
    }
  }

  private fun tapIntent(ctx: Context, rm: RemoteMessage, tag: String, at: Long): PendingIntent? {
    return try {
      val n = ExpoNotification(NotificationRequest(tag, RemoteNotificationContent(rm), FirebaseNotificationTrigger(rm)), Date(at))
      val open = NotificationAction(NotificationResponse.DEFAULT_ACTION_IDENTIFIER, null, true)
      NotificationsService.createNotificationResponseIntent(ctx, n, open)
    } catch (e: Throwable) {
      Log.w(LOG, "expo tap intent failed, plain app launch instead", e)
      val launch = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName) ?: return null
      PendingIntent.getActivity(ctx, tag.hashCode(), launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
  }

  private fun conversation(ctx: Context, lb: Person, icon: IconCompat): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return false
    return try {
      val launch = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName) ?: return false
      if (launch.action == null) launch.action = Intent.ACTION_MAIN
      val sc = ShortcutInfoCompat.Builder(ctx, CONVO)
        .setLongLived(true)
        .setShortLabel("LoadBoot")
        .setIcon(icon)
        .setPerson(lb)
        .setIntent(launch)
        .build()
      ShortcutManagerCompat.pushDynamicShortcut(ctx, sc)
      true
    } catch (e: Throwable) {
      Log.w(LOG, "conversation shortcut failed", e)
      false
    }
  }
}
