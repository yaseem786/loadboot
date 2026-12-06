package com.loadboot.lbpush

import com.google.firebase.messaging.RemoteMessage
import expo.modules.notifications.service.ExpoFirebaseMessagingService

// Takes over FCM from expo-notifications (its service sits at priority -1, this one at 0). A LoadBoot
// data-only push (lb_style = "chat", supabase/functions/_shared/fcm.ts) is drawn here, natively, so it shows
// with the app closed too — no JS has to start. Everything else, and the token, goes to expo as before.
// Then its delivery receipt goes to the server (LbReceipt, bl_comm_0632).
class LbMessagingService : ExpoFirebaseMessagingService() {
  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    if (remoteMessage.notification == null && remoteMessage.data[LbChat.KEY_STYLE] == LbChat.STYLE_CHAT) {
      LbChat.show(this, remoteMessage)
      receipt(remoteMessage)
      return
    }
    super.onMessageReceived(remoteMessage)
  }

  // bl_comm_0632: tell the server this push really reached the phone (and whether LoadBoot was open). After the
  // notification is drawn, so a slow network never delays it; a receipt that cannot go now is kept and sent later.
  private fun receipt(rm: RemoteMessage) {
    try {
      LbReceipt.received(applicationContext, rm.data["lb_rk"], rm.data["lb_ack"])
    } catch (e: Exception) { /* a receipt must never break a push */ }
  }
}
