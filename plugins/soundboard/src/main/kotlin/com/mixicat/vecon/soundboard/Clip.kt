package com.mixicat.vecon.soundboard

import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import java.io.File
import java.nio.ByteOrder

/** A decoded sound: mono samples between -1 and 1. */
internal class Clip(val name: String, val samples: FloatArray, val sampleRate: Int) {
    companion object {
        /** Longer files are cut off, to keep memory use small. */
        private const val MAX_SECONDS = 120

        fun decode(file: File): Clip {
            val extractor = MediaExtractor()
            var codec: MediaCodec? = null
            try {
                extractor.setDataSource(file.path)
                val track = (0 until extractor.trackCount).firstOrNull {
                    extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
                } ?: error("no audio in this file")
                extractor.selectTrack(track)
                val input = extractor.getTrackFormat(track)
                var rate = input.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                var channels = input.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
                var isFloat = false

                val decoder = MediaCodec.createDecoderByType(input.getString(MediaFormat.KEY_MIME)!!)
                codec = decoder
                decoder.configure(input, null, null, 0)
                decoder.start()

                var samples = FloatArray(1 shl 16)
                var size = 0
                val info = MediaCodec.BufferInfo()
                var inputDone = false
                var idle = 0

                while (true) {
                    if (!inputDone) {
                        val index = decoder.dequeueInputBuffer(10_000)
                        if (index >= 0) {
                            val read = extractor.readSampleData(decoder.getInputBuffer(index)!!, 0)
                            if (read < 0) {
                                decoder.queueInputBuffer(index, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                                inputDone = true
                            } else {
                                decoder.queueInputBuffer(index, 0, read, extractor.sampleTime, 0)
                                extractor.advance()
                            }
                        }
                    }

                    val index = decoder.dequeueOutputBuffer(info, 10_000)
                    if (index == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                        val output = decoder.outputFormat
                        rate = output.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                        channels = output.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
                        isFloat = output.containsKey(MediaFormat.KEY_PCM_ENCODING) &&
                            output.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_FLOAT
                    } else if (index >= 0) {
                        idle = 0
                        val buffer = decoder.getOutputBuffer(index)!!
                        buffer.position(info.offset)
                        buffer.limit(info.offset + info.size)
                        val data = buffer.slice().order(ByteOrder.nativeOrder())
                        val frames = info.size / ((if (isFloat) 4 else 2) * channels)
                        for (frame in 0 until frames) {
                            var sum = 0f
                            for (channel in 0 until channels) {
                                sum += if (isFloat) data.getFloat() else data.getShort() / 32768f
                            }
                            if (size == samples.size) samples = samples.copyOf(size * 2)
                            samples[size++] = sum / channels
                        }
                        decoder.releaseOutputBuffer(index, false)
                        if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) break
                        if (size >= rate * MAX_SECONDS) break
                    } else if (inputDone && ++idle > 200) {
                        break
                    }
                }

                check(size > 0) { "could not decode this file" }
                return Clip(file.name, samples.copyOf(size), rate)
            } finally {
                codec?.release()
                extractor.release()
            }
        }
    }
}
