package com.mixicat.vecon.soundboard

import android.media.AudioFormat
import android.media.AudioRecord
import de.robv.android.xposed.XC_MethodHook
import de.robv.android.xposed.XposedBridge
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.sin

/**
 * Prototype: mixes a short test tone into whatever the app reads from [AudioRecord].
 *
 * Microphone audio is left untouched unless a beep was requested. If [status] reports no reads
 * during a call, the app captures audio some other way (for example natively) and this hook
 * cannot work.
 */
internal object MicInjector {
    private const val FREQUENCY = 880.0
    private const val AMPLITUDE = 0.3
    private const val SECONDS = 1.5

    private var hooks: Set<XC_MethodHook.Unhook> = emptySet()

    // Some `read` overloads call each other, so only the outermost call may mix.
    private val depth = ThreadLocal<Int>()

    private val lock = Any()
    private var reads = 0L
    private var mixedFrames = 0L
    private var framesLeft = 0
    private var beepRequested = false
    private var position = 0L
    private var format = "unknown"
    private var error: String? = null

    fun install() {
        if (hooks.isNotEmpty()) return
        hooks = XposedBridge.hookAllMethods(
            AudioRecord::class.java,
            "read",
            object : XC_MethodHook() {
                override fun beforeHookedMethod(param: MethodHookParam) {
                    depth.set((depth.get() ?: 0) + 1)
                }

                override fun afterHookedMethod(param: MethodHookParam) {
                    val level = (depth.get() ?: 1) - 1
                    depth.set(level)
                    if (level > 0) return

                    val count = param.result as? Int ?: return
                    if (count <= 0) return

                    // Never let a failure here break the microphone.
                    try {
                        mix(param.thisObject as AudioRecord, param.args[0], param.args, count)
                    } catch (t: Throwable) {
                        synchronized(lock) { error = t.toString() }
                    }
                }
            },
        )
    }

    fun uninstall() {
        hooks.forEach { it.unhook() }
        hooks = emptySet()
    }

    fun beep() = synchronized(lock) {
        beepRequested = true
        mixedFrames = 0
        error = null
    }

    fun status(): String = synchronized(lock) {
        "hooks=${hooks.size} reads=$reads format=$format mixedFrames=$mixedFrames error=${error ?: "none"}"
    }

    /** [count] is in bytes for byte buffers and in samples for short and float arrays. */
    private fun mix(record: AudioRecord, target: Any?, args: Array<Any?>, count: Int) = synchronized(lock) {
        reads++
        val rate = record.sampleRate
        val channels = record.channelCount
        val encoding = record.audioFormat
        val type = target?.javaClass?.simpleName
        format = "${rate}Hz/${channels}ch/encoding=$encoding/$type"

        if (beepRequested) {
            beepRequested = false
            framesLeft = (rate * SECONDS).toInt()
            position = 0
        }
        if (framesLeft <= 0) return@synchronized

        fun tone(sample: Int): Double =
            if (sample / channels >= framesLeft) 0.0
            else AMPLITUDE * sin(2 * PI * FREQUENCY * (position + sample / channels) / rate)

        fun mix16(value: Short, sample: Int): Short =
            (value + tone(sample) * Short.MAX_VALUE).toInt()
                .coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt())
                .toShort()

        fun mixFloat(value: Float, sample: Int): Float = (value + tone(sample)).toFloat().coerceIn(-1f, 1f)

        val is16 = encoding == AudioFormat.ENCODING_PCM_16BIT
        val isFloat = encoding == AudioFormat.ENCODING_PCM_FLOAT
        val offset = args[1] as? Int ?: 0
        val samples: Int

        when {
            target is ShortArray -> {
                samples = count
                for (i in 0 until samples) target[offset + i] = mix16(target[offset + i], i)
            }
            target is FloatArray -> {
                samples = count
                for (i in 0 until samples) target[offset + i] = mixFloat(target[offset + i], i)
            }
            target is ByteBuffer && (is16 || isFloat) -> {
                // Native reads fill a direct buffer from its start, regardless of its position.
                val view = target.duplicate().order(ByteOrder.nativeOrder())
                samples = count / if (is16) 2 else 4
                for (i in 0 until samples) {
                    if (is16) view.putShort(i * 2, mix16(view.getShort(i * 2), i))
                    else view.putFloat(i * 4, mixFloat(view.getFloat(i * 4), i))
                }
            }
            target is ByteArray && is16 -> {
                val view = ByteBuffer.wrap(target).order(ByteOrder.nativeOrder())
                samples = count / 2
                for (i in 0 until samples) {
                    val index = offset + i * 2
                    view.putShort(index, mix16(view.getShort(index), i))
                }
            }
            else -> {
                error = "unsupported buffer $type with encoding $encoding"
                framesLeft = 0
                return@synchronized
            }
        }

        val frames = minOf(samples / channels, framesLeft)
        position += frames
        mixedFrames += frames
        framesLeft -= frames
    }
}
