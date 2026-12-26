// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

package ng.monimata.switcher

import android.os.Build
import android.view.WindowManager.LayoutParams.FLAG_SECURE
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Leaves the app's picture out of Android's app switcher while the app lock is
 * on. Android takes the picture as the app leaves the front, before JavaScript
 * hears of it, so covering the screen from there is too late.
 */
class AppSwitcherModule : Module() {
  private var hidden = false

  override fun definition() = ModuleDefinition {
    Name("AppSwitcher")

    Function("setHidden") { hide: Boolean ->
      hidden = hide
      apply()
    }

    // The setting belongs to an activity, and Android can make a new one.
    OnActivityEntersForeground { apply() }
  }

  private fun apply() {
    val activity = appContext.currentActivity ?: return
    activity.runOnUiThread {
      when {
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU ->
          activity.setRecentsScreenshotEnabled(!hidden)
        // Android 12 and older can only block every picture, screenshots too.
        hidden -> activity.window.addFlags(FLAG_SECURE)
        else -> activity.window.clearFlags(FLAG_SECURE)
      }
    }
  }
}
