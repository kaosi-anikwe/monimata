// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

package ng.monimata.sharing

import android.content.Context
import java.io.File
import org.json.JSONObject

/**
 * What stands in for a sign-in, which only the app's JavaScript has: it lets
 * the phone give MoniMata a file, and nothing else. `address` is where to send
 * it, and `until` when the pass stops working, in milliseconds.
 */
internal class UploadPass(val address: String, val pass: String, val until: Long) {
  val isGood get() = System.currentTimeMillis() < until

  fun keep(context: Context) {
    val fields = JSONObject().put("address", address).put("pass", pass).put("until", until)
    file(context).writeText(fields.toString())
  }

  companion object {
    /** Left out of backups: another phone has its own sign-in. */
    private fun file(context: Context) = File(context.noBackupFilesDir, "upload-pass.json")

    fun kept(context: Context): UploadPass? = try {
      val fields = JSONObject(file(context).readText())
      UploadPass(fields.getString("address"), fields.getString("pass"), fields.getLong("until"))
    } catch (_: Exception) {
      null
    }

    fun forget(context: Context) {
      file(context).delete()
    }
  }
}
