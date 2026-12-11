package pt.imoradar

import android.app.Application
import org.osmdroid.config.Configuration

class App : Application() {
    override fun onCreate() {
        super.onCreate()
        AlertWorker.createChannel(this)
        Configuration.getInstance().userAgentValue = "ImoRadar/${BuildConfig.VERSION_NAME} (Android)"
        Configuration.getInstance().osmdroidBasePath = cacheDir.resolve("osmdroid")
        Configuration.getInstance().osmdroidTileCache = cacheDir.resolve("osmdroid/tiles")
    }
}
