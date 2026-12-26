// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

package ng.monimata.sharing

import android.app.NotificationManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.PersistableBundle
import androidx.core.app.NotificationCompat
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

/**
 * Sends one shared file, whether or not the app is open. Android runs it once
 * there's a connection and again after a failure, even if the phone restarts.
 * The API then says in a push what came of the file.
 *
 * It takes the pass along, so a file shared just before signing out still goes
 * to whoever shared it.
 */
class SendJob : JobService() {
  private val connections = ConcurrentHashMap<Int, HttpURLConnection>()

  override fun onStartJob(params: JobParameters): Boolean {
    thread {
      val file = File(params.extras.getString(FILE)!!)
      val outcome = send(params, file)
      if (outcome != Outcome.AGAIN) file.delete()
      if (outcome == Outcome.REFUSED) sayItFailed()
      jobFinished(params, outcome == Outcome.AGAIN)
    }
    return true
  }

  /** Android needs it to stop, as when the connection goes. Try again later. */
  override fun onStopJob(params: JobParameters): Boolean {
    val connection = connections[params.jobId] ?: return true
    thread { connection.disconnect() }
    return true
  }

  private enum class Outcome { SENT, AGAIN, REFUSED }

  private fun send(params: JobParameters, file: File): Outcome {
    if (!file.exists()) return Outcome.REFUSED
    val connection = URL(params.extras.getString(ADDRESS)).openConnection() as HttpURLConnection
    connections[params.jobId] = connection
    return try {
      connection.requestMethod = "POST"
      connection.doOutput = true
      connection.connectTimeout = 20_000
      connection.readTimeout = 60_000
      connection.setRequestProperty("Content-Type", "application/octet-stream")
      connection.setRequestProperty("X-Upload-Pass", params.extras.getString(PASS))
      connection.setFixedLengthStreamingMode(file.length())
      connection.outputStream.use { body -> file.inputStream().use { it.copyTo(body) } }
      when (connection.responseCode) {
        in 200..299 -> Outcome.SENT
        408, 429, in 500..599 -> againUnlessOld(file)
        else -> Outcome.REFUSED
      }
    } catch (_: IOException) {
      againUnlessOld(file)
    } finally {
      connections.remove(params.jobId)
      connection.disconnect()
    }
  }

  private fun againUnlessOld(file: File): Outcome {
    val age = System.currentTimeMillis() - file.lastModified()
    return if (age < TimeUnit.DAYS.toMillis(3)) Outcome.AGAIN else Outcome.REFUSED
  }

  /** In the app's own channel for news of receipts and statements. */
  private fun sayItFailed() {
    val meta = packageManager.getApplicationInfo(packageName, PackageManager.GET_META_DATA).metaData
    val push = "expo.modules.notifications.default_notification"
    val open = packageManager.getLaunchIntentForPackage(packageName)
    val notification = NotificationCompat.Builder(this, "updates")
      .setSmallIcon(meta.getInt("${push}_icon", applicationInfo.icon))
      .setContentTitle(getString(R.string.sharing_failed_title))
      .setContentText(getString(R.string.sharing_failed_body))
      .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE))
      .setAutoCancel(true)
    meta.getInt("${push}_color").takeIf { it != 0 }?.let { notification.color = getColor(it) }
    // One for any number of files: they'd all say the same.
    getSystemService(NotificationManager::class.java)
      .notify("sharing", 0, notification.build())
  }

  companion object {
    private const val FILE = "file"
    private const val ADDRESS = "address"
    private const val PASS = "pass"

    /** Far from the ids of the libraries' own jobs. */
    private const val FIRST_ID = 7_300_000

    /** False when Android wouldn't take the job. */
    @Synchronized
    internal fun send(context: Context, content: ByteArray, pass: UploadPass): Boolean {
      val jobs = context.getSystemService(JobScheduler::class.java)
      val folder = File(context.noBackupFilesDir, "shared").apply { mkdirs() }
      val file = File.createTempFile("file", null, folder)
      file.writeBytes(content)

      val id = generateSequence(FIRST_ID) { it + 1 }.first { jobs.getPendingJob(it) == null }
      fun job(atOnce: Boolean) = JobInfo.Builder(id, ComponentName(context, SendJob::class.java))
        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
        .setPersisted(true)
        .setExtras(
          PersistableBundle().apply {
            putString(FILE, file.path)
            putString(ADDRESS, pass.address)
            putString(PASS, pass.pass)
          },
        )
        .apply { if (atOnce && Build.VERSION.SDK_INT >= 31) setExpedited(true) }
        .build()

      // Android refuses to run one at once for an app that has asked too often.
      val taken = listOf(true, false).any { jobs.schedule(job(it)) == JobScheduler.RESULT_SUCCESS }
      if (!taken) file.delete()
      return taken
    }
  }
}
