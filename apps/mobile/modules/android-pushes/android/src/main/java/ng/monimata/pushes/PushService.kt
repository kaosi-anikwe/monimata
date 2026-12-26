// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

package ng.monimata.pushes

import android.content.Context
import android.content.Intent
import com.google.firebase.messaging.RemoteMessage
import expo.modules.notifications.service.ExpoFirebaseMessagingService
import expo.modules.notifications.service.NotificationsService
import expo.modules.notifications.service.delegates.ExpoHandlingDelegate
import expo.modules.notifications.service.delegates.FirebaseMessagingDelegate

/**
 * Has expo-notifications draw every push. While the app isn't on screen,
 * Firebase would draw it instead, without its buttons and without stacking it
 * with the others from its account.
 */
class PushService : ExpoFirebaseMessagingService() {
  override val firebaseMessagingDelegate by lazy { Delegate(this) }

  override fun handleIntent(intent: Intent) {
    val extras = intent.extras
    // On screen, Firebase leaves it to expo-notifications as it is, which asks
    // the app whether to show it, but only if it has the marker.
    val onScreen = ExpoHandlingDelegate(this).isAppInForeground()
    if (!onScreen && extras != null && MARKERS.any { extras.getString(it) == "1" }) {
      // Without the marker Firebase takes it for data and leaves it to us.
      // expo-notifications then reads these from the data.
      MARKERS.forEach(intent::removeExtra)
      for ((from, to) in MOVED) {
        val value = extras.getString(from) ?: continue
        if (!extras.containsKey(to)) intent.putExtra(to, value)
      }
    }
    super.handleIntent(intent)
  }

  private companion object {
    val MARKERS = listOf("gcm.n.e", "gcm.notification.e")
    val MOVED = mapOf(
      "gcm.n.title" to "title",
      "gcm.n.body" to "message",
      "gcm.n.android_channel_id" to "channelId",
      "gcm.n.color" to "color",
      "gcm.n.tag" to "tag",
    )
  }
}

/** Without starting the app's JavaScript for each push: only a button needs it. */
class Delegate(context: Context) : FirebaseMessagingDelegate(context) {
  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    NotificationsService.receive(context, createNotification(remoteMessage))
  }
}
