package com.mixicat.vecon.soundboard

import de.robv.android.xposed.XC_MethodHook
import de.robv.android.xposed.XC_MethodReplacement
import de.robv.android.xposed.XposedBridge

/**
 * Asks WebRTC to record through Java's `AudioRecord` instead of native OpenSL ES, so that
 * [MicInjector] can see the microphone audio. This has to run before the voice engine starts.
 */
internal object JavaRecorder {
    private const val MANAGER = "org.webrtc.voiceengine.WebRtcAudioManager"

    private val hooks = mutableListOf<XC_MethodHook.Unhook>()

    var report = "not run"
        private set

    fun force(classLoader: ClassLoader) {
        report = try {
            val manager = classLoader.loadClass(MANAGER)

            val switched = runCatching {
                manager.getMethod("setBlacklistDeviceForOpenSLESUsage", Boolean::class.javaPrimitiveType)
                    .invoke(null, true)
            }.isSuccess

            // The same decision seen from the other side, in case the switch was removed or ignored.
            hooks += XposedBridge.hookAllMethods(
                manager,
                "isLowLatencyInputSupported",
                XC_MethodReplacement.returnConstant(false),
            )

            "switch=$switched inputHooks=${hooks.size}"
        } catch (t: Throwable) {
            "failed: $t"
        }
    }

    fun restore() {
        hooks.forEach { it.unhook() }
        hooks.clear()
    }
}
