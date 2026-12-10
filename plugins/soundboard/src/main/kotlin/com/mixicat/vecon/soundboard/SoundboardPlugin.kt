@file:JvmName("SoundboardPlugin")

package com.mixicat.vecon.soundboard

import app.valenced.plugins.plugin

/** Native entry point for Vecon Soundboard. */
@Suppress("UNUSED")
val soundboardPlugin = plugin {
    start {
        log.i("Loaded ${manifest.name} (${manifest.id}) in ${appInfo.packageName}")
        bridge.registerMethod("${manifest.id}.beep") {
            MicInjector.beep()
            MicInjector.status()
        }
        bridge.registerMethod("${manifest.id}.status") { MicInjector.status() }
        MicInjector.install()
    }

    stop {
        MicInjector.uninstall()
        log.i("Unloaded ${manifest.name} (${manifest.id})")
    }
}
