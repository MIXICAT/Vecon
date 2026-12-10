package com.mixicat.vecon.soundboard

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import de.robv.android.xposed.XC_MethodHook
import de.robv.android.xposed.XposedBridge
import java.io.File
import kotlin.concurrent.thread

/** The imported sound files, kept in the plugin's own storage. */
internal object SoundLibrary {
    private const val REQUEST = 0x5BD1

    private var hooks: Set<XC_MethodHook.Unhook> = emptySet()
    private lateinit var folder: File

    fun install(directory: File) {
        folder = File(directory, "sounds").apply { mkdirs() }
        if (hooks.isNotEmpty()) return
        // Every activity result passes through here, whichever activity class the app uses.
        hooks = XposedBridge.hookAllMethods(
            Activity::class.java,
            "dispatchActivityResult",
            object : XC_MethodHook() {
                override fun afterHookedMethod(param: MethodHookParam) {
                    val numbers = param.args.filterIsInstance<Int>()
                    if (numbers.firstOrNull() != REQUEST || numbers.getOrNull(1) != Activity.RESULT_OK) return
                    val data = param.args.filterIsInstance<Intent>().firstOrNull() ?: return
                    val clipData = data.clipData
                    val picked = if (clipData != null) {
                        (0 until clipData.itemCount).map { clipData.getItemAt(it).uri }
                    } else {
                        listOfNotNull(data.data)
                    }
                    val context = (param.thisObject as Activity).applicationContext
                    thread { picked.forEach { runCatching { copy(context, it) } } }
                }
            },
        )
    }

    fun uninstall() {
        hooks.forEach { it.unhook() }
        hooks = emptySet()
    }

    fun openPicker(activity: Activity) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("audio/*")
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
        activity.runOnUiThread { activity.startActivityForResult(intent, REQUEST) }
    }

    fun list(): List<String> =
        folder.list().orEmpty().filterNot { it.endsWith(".part") }.sortedBy { it.lowercase() }

    /** Returns the file for a listed name, never a path outside the sound folder. */
    fun file(name: String): File {
        require(name in list()) { "no sound called $name" }
        return File(folder, name)
    }

    fun delete(name: String) {
        file(name).delete()
    }

    private fun copy(context: Context, uri: Uri) {
        val shown = context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
            ?.use { if (it.moveToFirst()) it.getString(0) else null }
        val name = (shown ?: "sound-${System.currentTimeMillis()}").replace(Regex("[/\\\\]"), "_").trimStart('.')

        // Copy under a temporary name so a half-copied file is never listed.
        val part = File(folder, "$name.part")
        context.contentResolver.openInputStream(uri)?.use { input ->
            part.outputStream().use { input.copyTo(it) }
        } ?: return
        part.renameTo(File(folder, name))
    }
}
