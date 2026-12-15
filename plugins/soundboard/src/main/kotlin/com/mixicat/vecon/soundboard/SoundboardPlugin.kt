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
        Tags.load(storageDir)
        MicInjector.onStart = { clip ->
            if (Settings.hearSelf) Monitor.play(clip, Settings.myVolume) else Monitor.stop()
        }

        fun state() = mapOf(
            "sounds" to SoundLibrary.list(),
            "icons" to SoundLibrary.list().mapNotNull { name -> SoundLibrary.icon(name)?.let { name to it } }.toMap(),
            "buttonIcon" to SoundLibrary.icon(""),
            "progress" to MicInjector.progress(),
            "playing" to MicInjector.status(),
            "queue" to MicInjector.queued(),
            "categories" to Tags.categories(),
            "favorites" to SoundLibrary.list().filter(Tags::isFavorite),
            "soundCategories" to SoundLibrary.list().mapNotNull { name -> Tags.category(name)?.let { name to it } }.toMap(),
            "replaceMic" to MicInjector.replaceMic,
            "soundboardOnly" to MicInjector.soundboardOnly,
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
            MicInjector.play(Clip.decode(SoundLibrary.file(name)))
        }
        bridge.registerAsyncMethod("${manifest.id}.enqueue") { args ->
            MicInjector.enqueue(Clip.decode(SoundLibrary.file(args[0] as String)))
        }
        bridge.registerMethod("${manifest.id}.skip") {
            Monitor.stop()
            MicInjector.skip()
        }
        bridge.registerMethod("${manifest.id}.favorite") { args ->
            Tags.setFavorite(args[0] as String, args[1] as Boolean)
        }
        bridge.registerMethod("${manifest.id}.setCategory") { args ->
            Tags.setCategory(args[0] as String, args[1] as String)
        }
        bridge.registerMethod("${manifest.id}.addCategory") { args -> Tags.addCategory(args[0] as String) }
        bridge.registerMethod("${manifest.id}.removeCategory") { args -> Tags.removeCategory(args[0] as String) }
        bridge.registerMethod("${manifest.id}.stop") {
            MicInjector.stop()
            Monitor.stop()
        }
        bridge.registerMethod("${manifest.id}.delete") { args -> SoundLibrary.delete(args[0] as String) }
        bridge.registerMethod("${manifest.id}.replaceMic") { args -> Settings.setReplaceMic(args[0] as Boolean) }
        bridge.registerMethod("${manifest.id}.soundboardOnly") { args -> Settings.setSoundboardOnly(args[0] as Boolean) }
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
