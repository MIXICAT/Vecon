package com.mixicat.vecon.soundboard

import android.content.pm.ApplicationInfo
import java.io.File
import java.io.InputStream
import java.util.zip.ZipFile

/**
 * Read-only check of which native audio APIs the app's libraries refer to, to decide where a
 * microphone hook would have to go. It changes nothing in the app.
 */
internal object AudioProbe {
    private val NEEDLES = mapOf(
        "libaaudio.so" to "aaudio-lib",
        "AAudioStreamBuilder_openStream" to "aaudio-open",
        "libOpenSLES.so" to "opensl-lib",
        "slCreateEngine" to "opensl-create",
        "WebRtcAudioRecord" to "java-recorder",
    )

    fun run(appInfo: ApplicationInfo): String {
        val lines = mutableListOf<String>()

        // System audio libraries currently mapped into this process.
        val loaded = File("/proc/self/maps").readLines()
            .map { it.substringAfterLast('/') }
            .filter { it == "libaaudio.so" || it == "libOpenSLES.so" || it == "libwilhelm.so" }
            .toSortedSet()
        lines += "loaded: ${loaded.joinToString().ifEmpty { "none" }}"

        var scanned = 0
        fun check(name: String, open: () -> InputStream) {
            try {
                val found = open().use(::search)
                scanned++
                if (found.isNotEmpty()) lines += "$name: ${found.joinToString()}"
            } catch (t: Throwable) {
                lines += "$name: could not read ($t)"
            }
        }

        // Libraries are either extracted to a folder or left inside the APKs.
        File(appInfo.nativeLibraryDir).listFiles().orEmpty()
            .filter { it.name.endsWith(".so") }
            .forEach { file -> check(file.name) { file.inputStream() } }

        for (path in listOf(appInfo.sourceDir) + appInfo.splitSourceDirs.orEmpty()) {
            ZipFile(path).use { zip ->
                zip.entries().asSequence()
                    .filter { it.name.startsWith("lib/") && it.name.endsWith(".so") }
                    .forEach { entry -> check(entry.name) { zip.getInputStream(entry) } }
            }
        }

        lines += "scanned $scanned libraries"
        return lines.joinToString("\n")
    }

    private fun search(input: InputStream): List<String> {
        val found = sortedSetOf<String>()
        val buffer = ByteArray(1 shl 16)
        var tail = ""
        while (true) {
            val read = input.read(buffer)
            if (read < 0) break
            // Keep the end of the previous chunk so a name split across two chunks still matches.
            val text = tail + String(buffer, 0, read, Charsets.ISO_8859_1)
            for ((needle, label) in NEEDLES) if (needle in text) found += label
            tail = text.takeLast(64)
        }
        return found.toList()
    }
}
