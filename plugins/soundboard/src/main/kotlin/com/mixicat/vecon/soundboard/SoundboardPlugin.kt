@file:JvmName("SoundboardPlugin")

package com.mixicat.vecon.soundboard

import app.valenced.plugins.plugin

/** Native entry point for Vecon Soundboard. */
@Suppress("UNUSED")
val soundboardPlugin = plugin {
    start {
        log.i("Loaded ${manifest.name} (${manifest.id}) in ${appInfo.packageName}")
        JavaRecorder.force(classLoader)
        MicInjector.install()
        bridge.registerMethod("${manifest.id}.beep") {
            MicInjector.beep()
            "${JavaRecorder.report} ${MicInjector.status()}"
        }
        bridge.registerMethod("${manifest.id}.status") { "${JavaRecorder.report} ${MicInjector.status()}" }
    }

    stop {
        MicInjector.uninstall()
        JavaRecorder.restore()
        // The voice engine keeps its choice of recorder until the app restarts.
        requireReload()
        log.i("Unloaded ${manifest.name} (${manifest.id})")
    }
}
