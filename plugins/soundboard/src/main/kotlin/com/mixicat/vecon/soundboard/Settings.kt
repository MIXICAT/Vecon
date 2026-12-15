package com.mixicat.vecon.soundboard

import java.io.File
import java.util.Properties

/** User choices, kept across app restarts. */
internal object Settings {
    private lateinit var file: File
    private val values = Properties()

    var hearSelf = true
        private set
    var myVolume = 0.6f
        private set

    fun load(directory: File) {
        file = File(directory, "settings.properties")
        // A missing or damaged file just means the defaults.
        runCatching { file.inputStream().use(values::load) }
        MicInjector.replaceMic = values.getProperty("replaceMic").toBoolean()
        MicInjector.soundboardOnly = values.getProperty("soundboardOnly").toBoolean()
        MicInjector.volume = number("volume", 1f, 2f)
        hearSelf = values.getProperty("hearSelf", "true").toBoolean()
        myVolume = number("myVolume", 0.6f, 1f)
    }

    fun setReplaceMic(value: Boolean) {
        MicInjector.replaceMic = value
        save("replaceMic", value)
    }

    fun setSoundboardOnly(value: Boolean) {
        MicInjector.soundboardOnly = value
        save("soundboardOnly", value)
    }

    fun setVolume(value: Float) {
        MicInjector.volume = value.coerceIn(0f, 2f)
        save("volume", MicInjector.volume)
    }

    fun setHearSelf(value: Boolean) {
        hearSelf = value
        if (!value) Monitor.stop()
        save("hearSelf", value)
    }

    fun setMyVolume(value: Float) {
        myVolume = value.coerceIn(0f, 1f)
        Monitor.setVolume(myVolume)
        save("myVolume", myVolume)
    }

    private fun number(key: String, fallback: Float, max: Float) =
        values.getProperty(key)?.toFloatOrNull()?.coerceIn(0f, max) ?: fallback

    private fun save(key: String, value: Any) {
        values.setProperty(key, value.toString())
        file.outputStream().use { values.store(it, null) }
    }
}
