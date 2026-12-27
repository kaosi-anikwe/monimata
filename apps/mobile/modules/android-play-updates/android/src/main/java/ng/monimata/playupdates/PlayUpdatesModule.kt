// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

package ng.monimata.playupdates

import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.install.model.UpdateAvailability.UPDATE_AVAILABLE
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Asks Google Play whether it has a newer version for this phone. Only Play
 * knows: it has no public address to ask, and gives a release to some phones
 * before others.
 */
class PlayUpdatesModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PlayUpdates")

    // False too when Play can't say, as when the app didn't come from it.
    AsyncFunction("hasNewVersion") { promise: Promise ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      AppUpdateManagerFactory.create(context).appUpdateInfo
        .addOnSuccessListener { promise.resolve(it.updateAvailability() == UPDATE_AVAILABLE) }
        .addOnFailureListener { promise.resolve(false) }
    }
  }
}
