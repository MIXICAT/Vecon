package com.mixicat.vecon.soundboard

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import kotlin.concurrent.thread

/** Plays the sound on this device too, so the user hears what is being sent. */
internal object Monitor {
    private val lock = Any()

    // Raised for every new play or stop; a player thread quits once it is out of date.
    private var generation = 0
    private var track: AudioTrack? = null

    fun play(clip: Clip, volume: Float) {
        val mine = synchronized(lock) { ++generation }
        thread {
            // Hearing it yourself is optional, so a failure here must not affect what is sent.
            runCatching { stream(clip, volume, mine) }
        }
    }

    fun stop() {
        synchronized(lock) { generation++ }
    }

    fun setVolume(volume: Float) {
        synchronized(lock) { track?.setVolume(volume) }
    }

    private fun current(mine: Int) = synchronized(lock) { generation == mine }

    private fun stream(clip: Clip, volume: Float, mine: Int) {
        val format = AudioFormat.Builder()
            .setSampleRate(clip.sampleRate)
            .setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
            .build()
        val minimum = AudioTrack.getMinBufferSize(clip.sampleRate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_FLOAT)
        val player = AudioTrack.Builder()
            // Voice call routing: it comes out wherever the call does.
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build(),
            )
            .setAudioFormat(format)
            .setTransferMode(AudioTrack.MODE_STREAM)
            .setBufferSizeInBytes(maxOf(minimum, clip.sampleRate / 10 * 4))
            .build()

        try {
            synchronized(lock) {
                if (generation != mine) return
                track = player
                player.setVolume(volume)
            }
            player.play()

            var offset = 0
            val chunk = clip.sampleRate / 20
            while (offset < clip.samples.size && current(mine)) {
                val written = player.write(clip.samples, offset, minOf(chunk, clip.samples.size - offset), AudioTrack.WRITE_BLOCKING)
                if (written <= 0) break
                offset += written
            }

            // `stop` plays out what is buffered; wait for it unless something newer took over.
            player.stop()
            var waited = 0
            while (current(mine) && player.playbackHeadPosition < offset && waited < 1000) {
                Thread.sleep(20)
                waited += 20
            }
        } finally {
            synchronized(lock) { if (track === player) track = null }
            player.release()
        }
    }
}
