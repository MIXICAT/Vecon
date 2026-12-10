@file:JvmName("SoundboardPlugin")

package com.mixicat.vecon.soundboard

import app.valenced.plugins.plugin

/** Native entry point for Vecon Soundboard. */
@Suppress("UNUSED")
val soundboardPlugin = plugin {
    start {
        log.i("Loaded ${manifest.name} (${manifest.id}) in ${appInfo.packageName}")
        bridge.registerAsyncMethod("${manifest.id}.probe") { AudioProbe.run(appInfo) }
    }

    stop {
        log.i("Unloaded ${manifest.name} (${manifest.id})")
    }
}
