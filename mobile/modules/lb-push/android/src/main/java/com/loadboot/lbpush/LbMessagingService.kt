package com.loadboot.lbpush

import com.google.firebase.messaging.RemoteMessage
import expo.modules.notifications.service.ExpoFirebaseMessagingService

// Takes over FCM from expo-notifications (its service sits at priority -1, this one at 0). A LoadBoot
// data-only push (lb_style = "chat", supabase/functions/_shared/fcm.ts) is drawn here, natively, so it shows
// with the app closed too — no JS has to start. Everything else, and the token, goes to expo as before.
class LbMessagingService : ExpoFirebaseMessagingService() {
  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    if (remoteMessage.notification == null && remoteMessage.data[LbChat.KEY_STYLE] == LbChat.STYLE_CHAT) {
      LbChat.show(this, remoteMessage)
      return
    }
    super.onMessageReceived(remoteMessage)
  }
}
