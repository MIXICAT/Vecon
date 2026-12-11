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
        Settings.load(storageDir)

        fun state() = mapOf(
            "sounds" to SoundLibrary.list(),
            "icons" to SoundLibrary.list().mapNotNull { name -> SoundLibrary.icon(name)?.let { name to it } }.toMap(),
            "buttonIcon" to SoundLibrary.icon(""),
            "progress" to MicInjector.progress(),
            "playing" to MicInjector.status(),
            "replaceMic" to MicInjector.replaceMic,
            "volume" to MicInjector.volume.toDouble(),
            "hearSelf" to Settings.hearSelf,
            "myVolume" to Settings.myVolume.toDouble(),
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
            val clip = Clip.decode(SoundLibrary.file(name))
            MicInjector.play(clip)
            if (Settings.hearSelf) Monitor.play(clip, Settings.myVolume) else Monitor.stop()
        }
        bridge.registerMethod("${manifest.id}.stop") {
            MicInjector.stop()
            Monitor.stop()
        }
        bridge.registerMethod("${manifest.id}.delete") { args -> SoundLibrary.delete(args[0] as String) }
        bridge.registerMethod("${manifest.id}.replaceMic") { args -> Settings.setReplaceMic(args[0] as Boolean) }
        bridge.registerMethod("${manifest.id}.volume") { args -> Settings.setVolume((args[0] as Number).toFloat()) }
        bridge.registerMethod("${manifest.id}.hearSelf") { args -> Settings.setHearSelf(args[0] as Boolean) }
        bridge.registerMethod("${manifest.id}.myVolume") { args -> Settings.setMyVolume((args[0] as Number).toFloat()) }
    }

    stop {
        Monitor.stop()
        MicInjector.uninstall()
        SoundLibrary.uninstall()
        JavaRecorder.restore()
        // The voice engine keeps its choice of recorder until the app restarts.
        requireReload()
        log.i("Unloaded ${manifest.name} (${manifest.id})")
    }
}
