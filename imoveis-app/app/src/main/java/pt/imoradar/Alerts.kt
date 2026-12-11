package pt.imoradar

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

/** Corre as pesquisas guardadas em segundo plano e avisa quando há anúncios novos. */
class AlertWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {

    override suspend fun doWork(): Result {
        val db = AppDb.get(applicationContext)
        val searches = db.searches().withAlerts()
        if (searches.isEmpty()) return Result.success()
        val runner = SearchRunner(applicationContext)
        for (s in searches) {
            val c = s.criteria ?: continue
            val found = ArrayList<Listing>()
            try {
                runner.run(c, pages = 1, onResults = { found += it })
            } catch (e: Exception) {
                continue
            }
            val known = db.searches().hits(s.id).toHashSet()
            val firstRun = known.isEmpty() && s.lastRun == 0L
            val now = System.currentTimeMillis()
            val novos = found.filter { it.url !in known }
            val drops = found.filter { it.url in known && it.priceDrop != null }
            db.searches().addHits(found.map { SearchHit(s.id, it.url, now) })
            db.searches().update(s.copy(lastRun = now, lastNew = if (firstRun) 0 else novos.size))
            if (!firstRun && (novos.isNotEmpty() || drops.isNotEmpty())) notify(applicationContext, s, novos, drops)
        }
        Repo(applicationContext).purgeOld()
        return Result.success()
    }

    companion object {
        private const val WORK = "imoradar-alerts"
        const val CHANNEL = "alerts"

        fun schedule(ctx: Context) {
            val hours = Prefs(ctx).alertHours.toLong()
            val req = PeriodicWorkRequestBuilder<AlertWorker>(hours, TimeUnit.HOURS)
                .setConstraints(
                    Constraints.Builder()
                        .setRequiredNetworkType(NetworkType.CONNECTED)
                        .setRequiresBatteryNotLow(true)
                        .build()
                )
                .setInitialDelay(30, TimeUnit.MINUTES)
                .build()
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.UPDATE, req)
        }

        fun cancel(ctx: Context) = WorkManager.getInstance(ctx).cancelUniqueWork(WORK)

        fun createChannel(ctx: Context) {
            val ch = NotificationChannel(CHANNEL, "Alertas de pesquisas", NotificationManager.IMPORTANCE_DEFAULT)
            ch.description = "Anúncios novos e descidas de preço nas pesquisas guardadas"
            ctx.getSystemService(NotificationManager::class.java).createNotificationChannel(ch)
        }

        fun canNotify(ctx: Context) = Build.VERSION.SDK_INT < 33 ||
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

        private fun notify(ctx: Context, s: SavedSearch, novos: List<Listing>, drops: List<Listing>) {
            if (!canNotify(ctx)) return
            val title = buildString {
                if (novos.isNotEmpty()) append("${novos.size} novo(s)")
                if (drops.isNotEmpty()) { if (isNotEmpty()) append(" · "); append("${drops.size} baixa(s) de preço") }
                append(" — ").append(s.name)
            }
            val lines = (drops.map { "↓ ${it.title} — ${it.price?.let(Fmt::money) ?: ""}" } +
                novos.map { "${it.title} — ${it.price?.let(Fmt::money) ?: it.priceText}" }).take(6)
            val intent = Intent(ctx, ResultsActivity::class.java)
                .putExtra(ResultsActivity.EXTRA_SAVED, s.id)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            val pi = PendingIntent.getActivity(
                ctx, s.id.toInt(), intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val style = NotificationCompat.InboxStyle()
            lines.forEach { style.addLine(it) }
            val n = NotificationCompat.Builder(ctx, CHANNEL)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(title)
                .setContentText(lines.firstOrNull() ?: "")
                .setStyle(style)
                .setContentIntent(pi)
                .setAutoCancel(true)
                .build()
            try {
                NotificationManagerCompat.from(ctx).notify(s.id.toInt(), n)
            } catch (_: SecurityException) {
            }
        }
    }
}
