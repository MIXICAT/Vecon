package com.mixicat.vecon.soundboard

import android.media.AudioFormat
import android.media.AudioRecord
import de.robv.android.xposed.XC_MethodHook
import de.robv.android.xposed.XposedBridge
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Puts a playing [Clip] into whatever the app reads from [AudioRecord].
 * Microphone audio is left untouched while nothing is playing, unless [soundboardOnly] is on.
 */
internal object MicInjector {
    private var hooks: Set<XC_MethodHook.Unhook> = emptySet()

    // Some `read` overloads call each other, so only the outermost call may mix.
    private val depth = ThreadLocal<Int>()

    private val lock = Any()
    private var clip: Clip? = null
    private var position = 0.0
    private var error: String? = null
    private val queue = ArrayDeque<Clip>()
    private const val MAX_QUEUE = 10

    /** Called each time a sound starts, including ones started from the queue. */
    var onStart: (Clip) -> Unit = {}

    /** When true the sound is sent instead of the microphone, otherwise on top of it. */
    @Volatile
    var replaceMic = false

    /** When true the microphone is never sent, not even while nothing is playing. */
    @Volatile
    var soundboardOnly = false

    @Volatile
    var volume = 1f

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
                        synchronized(lock) {
                            error = t.toString()
                            clip = null
                            queue.clear()
                        }
                    }
                }
            },
        )
    }

    fun uninstall() {
        stop()
        hooks.forEach { it.unhook() }
        hooks = emptySet()
    }

    /** Plays now, in place of the current sound. Queued sounds still follow it. */
    fun play(next: Clip) = synchronized(lock) { start(next) }

    /** Plays after what is already playing or waiting. */
    fun enqueue(next: Clip) = synchronized(lock) {
        if (clip == null) {
            start(next)
        } else {
            check(queue.size < MAX_QUEUE) { "the queue is full" }
            queue.addLast(next)
        }
    }

    fun skip() = synchronized(lock) { advance() }

    fun stop() = synchronized(lock) {
        queue.clear()
        clip = null
    }

    fun queued(): List<String> = synchronized(lock) { queue.map { it.name } }

    private fun start(next: Clip) {
        clip = next
        position = 0.0
        error = null
        onStart(next)
    }

    private fun advance() {
        val next = queue.removeFirstOrNull()
        if (next == null) clip = null else start(next)
    }

    /** Name of the playing sound, or an error from the last one, or an empty string. */
    fun status(): String = synchronized(lock) {
        error?.let { "Error: $it" } ?: clip?.name.orEmpty()
    }

    /** How much of the playing sound has been sent, from 0 to 1. */
    fun progress(): Double = synchronized(lock) {
        clip?.let { (position / it.samples.size).coerceIn(0.0, 1.0) } ?: 0.0
    }

    /** [count] is in bytes for byte buffers and in samples for short and float arrays. */
    private fun mix(record: AudioRecord, target: Any?, args: Array<Any?>, count: Int) = synchronized(lock) {
        val sound = clip
        if (sound == null && !soundboardOnly) return@synchronized
        val channels = record.channelCount
        val encoding = record.audioFormat
        val step = (sound?.sampleRate ?: record.sampleRate).toDouble() / record.sampleRate
        val gain = volume
        val keep = if (replaceMic || soundboardOnly) 0f else 1f

        // The clip is mono, so every channel of a frame gets the same value.
        fun soundAt(sample: Int): Float {
            if (sound == null) return 0f
            val at = position + (sample / channels) * step
            val index = at.toInt()
            if (index >= sound.samples.size) return 0f
            val next = sound.samples[minOf(index + 1, sound.samples.size - 1)]
            val current = sound.samples[index]
            return (current + (next - current) * (at - index).toFloat()) * gain
        }

        fun mix16(value: Short, sample: Int): Short =
            (value * keep + soundAt(sample) * Short.MAX_VALUE).toInt()
                .coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt())
                .toShort()

        fun mixFloat(value: Float, sample: Int): Float = (value * keep + soundAt(sample)).coerceIn(-1f, 1f)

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
                error = "unsupported microphone format $encoding"
                clip = null
                return@synchronized
            }
        }

        if (sound != null) {
            position += (samples / channels) * step
            if (position >= sound.samples.size) advance()
        }
    }
}
