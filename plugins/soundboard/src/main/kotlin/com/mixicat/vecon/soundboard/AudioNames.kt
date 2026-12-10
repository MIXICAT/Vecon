package com.mixicat.vecon.soundboard

import android.content.pm.ApplicationInfo
import java.io.File
import java.io.InputStream
import java.util.zip.ZipFile

/**
 * Read-only listing of audio-related names inside the app's code and voice library, to find out
 * how it chooses a microphone recorder.
 */
internal object AudioNames {
    private val KEYWORDS = listOf(
        "webrtcaudio", "audiorecordjni", "audiodevicemodule", "audiolayer",
        "audiosubsystem", "audio_subsystem", "opensles", "androidaudio",
    )
    private const val LIMIT = 150

    fun run(appInfo: ApplicationInfo): String {
        // LSPatch keeps the original app, with the real classes, in the cache folder.
        val originals = File(appInfo.dataDir, "cache/lspatch/origin").listFiles().orEmpty().map { it.path }
        val apks = (originals + appInfo.sourceDir + appInfo.splitSourceDirs.orEmpty()).distinct()

        val code = sortedSetOf<String>()
        val native = sortedSetOf<String>()
        var files = 0

        for (path in apks) {
            try {
                ZipFile(path).use { zip ->
                    for (entry in zip.entries()) {
                        val target = when {
                            entry.name.endsWith(".dex") -> code
                            entry.name.endsWith("/libdiscord.so") -> native
                            else -> continue
                        }
                        zip.getInputStream(entry).use { collect(it, target) }
                        files++
                    }
                }
            } catch (t: Throwable) {
                native += "could not read $path: $t"
            }
        }

        File(appInfo.nativeLibraryDir, "libdiscord.so").takeIf { it.exists() }?.let { file ->
            file.inputStream().use { collect(it, native) }
            files++
        }

        return buildString {
            appendLine("files=$files code=${code.size} native=${native.size}")
            appendLine("--- code ---")
            code.take(LIMIT).forEach { appendLine(it) }
            appendLine("--- libdiscord ---")
            native.take(LIMIT).forEach { appendLine(it) }
        }
    }

    /** Adds every run of printable text that mentions a keyword. */
    private fun collect(input: InputStream, into: MutableSet<String>) {
        val buffer = ByteArray(1 shl 16)
        val text = StringBuilder()

        fun finish() {
            if (text.length >= 6) {
                val value = text.toString()
                if (KEYWORDS.any { value.contains(it, ignoreCase = true) }) into += value.take(160)
            }
            text.setLength(0)
        }

        while (true) {
            val read = input.read(buffer)
            if (read < 0) break
            for (i in 0 until read) {
                val byte = buffer[i].toInt()
                if (byte in 32..126) {
                    if (text.length < 512) text.append(byte.toChar())
                } else {
                    finish()
                }
            }
        }
        finish()
    }
}
