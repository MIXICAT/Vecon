package com.mixicat.vecon.soundboard

import de.robv.android.xposed.XC_MethodHook
import de.robv.android.xposed.XposedBridge

/**
 * WebRTC records through native OpenSL ES only when the device reports low-latency input.
 * Reporting that it does not should make it record through Java's `AudioRecord`, which
 * [MicInjector] can see. Playback is left alone. This has to run before the voice engine starts.
 */
internal object JavaRecorder {
    private const val MANAGER = "org.webrtc.audio.WebRtcAudioManager"
    private const val METHOD = "isLowLatencyInputSupported"

    private var hooks: Set<XC_MethodHook.Unhook> = emptySet()
    private var setup = "not run"

    @Volatile
    private var asked = 0

    /** `asked` above 0 means the voice engine really consulted the hooked method. */
    val report get() = "$setup asked=$asked"

    fun force(classLoader: ClassLoader) {
        setup = try {
            val manager = classLoader.loadClass(MANAGER)
            hooks = XposedBridge.hookAllMethods(
                manager,
                METHOD,
                object : XC_MethodHook() {
                    override fun beforeHookedMethod(param: MethodHookParam) {
                        asked++
                        param.result = false
                    }
                },
            )

            // If the method is missing, list what the class does have.
            if (hooks.isEmpty()) "methods=${manager.declaredMethods.joinToString(",") { it.name }}"
            else "hooked=${hooks.size}"
        } catch (t: Throwable) {
            "failed: ${t.javaClass.simpleName}"
        }
    }

    fun restore() {
        hooks.forEach { it.unhook() }
        hooks = emptySet()
    }
}
