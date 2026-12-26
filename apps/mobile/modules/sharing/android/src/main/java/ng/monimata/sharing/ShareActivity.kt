// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

package ng.monimata.sharing

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.Uri
import android.os.Bundle
import android.widget.Toast
import androidx.core.content.IntentCompat
import java.io.ByteArrayOutputStream
import kotlin.concurrent.thread

private const val MOST_BYTES = 5 * 1024 * 1024
private const val MOST_FILES = 10

/**
 * MoniMata in the phone's share sheet. It copies what's shared, says so, and is
 * gone: the user stays in the app they shared from, and [SendJob] does the rest.
 */
class ShareActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    // Back from being cleared away: its files were taken the first time.
    if (savedInstanceState != null) return finish()
    // They can be read only while this activity is here.
    thread {
      val said = take(shared(intent))
      runOnUiThread {
        Toast.makeText(applicationContext, said, Toast.LENGTH_SHORT).show()
        finish()
      }
    }
  }

  private fun shared(intent: Intent): List<Uri> {
    val stream = Intent.EXTRA_STREAM
    val all = when (intent.action) {
      Intent.ACTION_SEND ->
        listOfNotNull(IntentCompat.getParcelableExtra(intent, stream, Uri::class.java))
      Intent.ACTION_SEND_MULTIPLE ->
        IntentCompat.getParcelableArrayListExtra(intent, stream, Uri::class.java).orEmpty()
      else -> emptyList()
    }
    // Any app can start this one, so it can't be made to read MoniMata's own files.
    return all.filter { it.scheme == "content" && it.authority?.startsWith(packageName) == false }
  }

  /** Has each file sent, and returns what to tell the user. */
  private fun take(files: List<Uri>): String {
    val pass = UploadPass.kept(this)
    if (pass == null || !pass.isGood) return getString(R.string.sharing_sign_in)
    if (files.size > MOST_FILES) return getString(R.string.sharing_too_many)

    var sent = 0
    var tooBig = false
    for (uri in files) {
      val content = read(uri)
      if (content == null || content.isEmpty()) continue
      if (content.size > MOST_BYTES) {
        tooBig = true
        continue
      }
      if (SendJob.send(this, content, pass)) sent++
    }
    return when {
      sent == 0 && tooBig -> getString(R.string.sharing_too_big)
      sent == 0 -> getString(R.string.sharing_unreadable)
      sent < files.size -> getString(R.string.sharing_sent_some, sent, files.size)
      !isOnline() -> getString(R.string.sharing_offline)
      else -> resources.getQuantityString(R.plurals.sharing_sent, sent, sent)
    }
  }

  /** The file, or as much of it as shows it's too big. */
  private fun read(uri: Uri): ByteArray? = try {
    contentResolver.openInputStream(uri)?.use { stream ->
      val content = ByteArrayOutputStream()
      val part = ByteArray(64 * 1024)
      while (content.size() <= MOST_BYTES) {
        val count = stream.read(part)
        if (count < 0) break
        content.write(part, 0, count)
      }
      content.toByteArray()
    }
  } catch (_: Exception) {
    // Whatever the other app's provider throws.
    null
  }

  private fun isOnline(): Boolean {
    val network = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    return network.activeNetwork != null
  }
}
