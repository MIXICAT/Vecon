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
        SoundLibrary.install(storageDir)

        fun state() = mapOf(
            "sounds" to SoundLibrary.list(),
            "icons" to SoundLibrary.list().mapNotNull { name -> SoundLibrary.icon(name)?.let { name to it } }.toMap(),
            "buttonIcon" to SoundLibrary.icon(""),
            "progress" to MicInjector.progress(),
            "playing" to MicInjector.status(),
            "replaceMic" to MicInjector.replaceMic,
            "volume" to MicInjector.volume.toDouble(),
            "recorder" to JavaRecorder.report,
        )

        bridge.registerMethod("${manifest.id}.state") { state() }
        bridge.registerMethod("${manifest.id}.import") {
            withAppActivity { SoundLibrary.openPicker(it) }
        }
        bridge.registerMethod("${manifest.id}.setIcon") { args ->
            val name = args[0] as String
            withAppActivity { SoundLibrary.openIconPicker(it, name) }
        }
        bridge.registerMethod("${manifest.id}.removeIcon") { args -> SoundLibrary.removeIcon(args[0] as String) }
        bridge.registerAsyncMethod("${manifest.id}.play") { args ->
            val name = args[0] as String
            MicInjector.play(Clip.decode(SoundLibrary.file(name)))
        }
        bridge.registerMethod("${manifest.id}.stop") { MicInjector.stop() }
        bridge.registerMethod("${manifest.id}.delete") { args -> SoundLibrary.delete(args[0] as String) }
        bridge.registerMethod("${manifest.id}.replaceMic") { args -> MicInjector.replaceMic = args[0] as Boolean }
        bridge.registerMethod("${manifest.id}.volume") { args ->
            MicInjector.volume = (args[0] as Number).toFloat().coerceIn(0f, 2f)
        }
    }

    stop {
        MicInjector.uninstall()
        SoundLibrary.uninstall()
        JavaRecorder.restore()
        // The voice engine keeps its choice of recorder until the app restarts.
        requireReload()
        log.i("Unloaded ${manifest.name} (${manifest.id})")
    }
}
