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
    private const val ICON_REQUEST = 0x5BD2

    private var hooks: Set<XC_MethodHook.Unhook> = emptySet()
    private lateinit var folder: File
    private lateinit var icons: File
    private lateinit var buttonIcons: File

    /** Which sound the next picked image belongs to; an empty name means the round button. */
    private var iconTarget: String? = null

    fun install(directory: File) {
        folder = File(directory, "sounds").apply { mkdirs() }
        icons = File(directory, "icons")
        buttonIcons = File(directory, "button-icon")
        if (hooks.isNotEmpty()) return
        // Every activity result passes through here, whichever activity class the app uses.
        hooks = XposedBridge.hookAllMethods(
            Activity::class.java,
            "dispatchActivityResult",
            object : XC_MethodHook() {
                override fun afterHookedMethod(param: MethodHookParam) {
                    val numbers = param.args.filterIsInstance<Int>()
                    val request = numbers.firstOrNull()
                    if (request != REQUEST && request != ICON_REQUEST) return
                    if (numbers.getOrNull(1) != Activity.RESULT_OK) return
                    val data = param.args.filterIsInstance<Intent>().firstOrNull() ?: return
                    val clipData = data.clipData
                    val picked = if (clipData != null) {
                        (0 until clipData.itemCount).map { clipData.getItemAt(it).uri }
                    } else {
                        listOfNotNull(data.data)
                    }
                    val context = (param.thisObject as Activity).applicationContext
                    if (request == ICON_REQUEST) {
                        val target = iconTarget ?: return
                        val image = picked.firstOrNull() ?: return
                        thread { runCatching { saveIcon(context, image, target) } }
                    } else {
                        thread { picked.forEach { runCatching { copy(context, it) } } }
                    }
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

    fun openIconPicker(activity: Activity, name: String) {
        if (name.isNotEmpty()) file(name)
        iconTarget = name
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("image/*")
        activity.runOnUiThread { activity.startActivityForResult(intent, ICON_REQUEST) }
    }

    /** Image address for a sound, or for the round button when [name] is empty. */
    fun icon(name: String): String? =
        iconFolder(name).listFiles()
            ?.filterNot { it.name.endsWith(".part") }
            ?.maxByOrNull { it.name }
            ?.let { Uri.fromFile(it).toString() }

    fun removeIcon(name: String) {
        if (name.isNotEmpty()) file(name)
        iconFolder(name).deleteRecursively()
    }

    private fun iconFolder(name: String) = if (name.isEmpty()) buttonIcons else File(icons, name)

    private fun saveIcon(context: Context, uri: Uri, name: String) {
        val target = iconFolder(name).apply { mkdirs() }
        // A new file name each time, so the app does not keep showing a cached old image.
        val saved = File(target, System.currentTimeMillis().toString())
        val part = File(target, "${saved.name}.part")
        context.contentResolver.openInputStream(uri)?.use { input ->
            part.outputStream().use { input.copyTo(it) }
        } ?: return
        if (part.renameTo(saved)) target.listFiles()?.filter { it != saved }?.forEach { it.delete() }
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
        iconFolder(name).deleteRecursively()
        Tags.forget(name)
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
