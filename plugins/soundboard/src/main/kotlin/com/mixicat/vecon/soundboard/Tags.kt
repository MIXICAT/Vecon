package com.mixicat.vecon.soundboard

import java.io.File
import java.util.Properties

/** Favorites and categories. A sound can be a favorite and belong to one category. */
internal object Tags {
    private const val CATEGORIES = "categories"
    private const val FAVORITE = "favorite:"
    private const val CATEGORY = "category:"
    private const val MAX_NAME = 20

    private lateinit var file: File
    private val values = Properties()

    fun load(directory: File) {
        file = File(directory, "tags.properties")
        values.clear()
        runCatching { file.inputStream().use(values::load) }
    }

    fun categories(): List<String> = values.getProperty(CATEGORIES).orEmpty().split('\n').filter { it.isNotEmpty() }

    fun isFavorite(sound: String) = values.getProperty(FAVORITE + sound) != null

    fun category(sound: String): String? = values.getProperty(CATEGORY + sound)

    fun setFavorite(sound: String, favorite: Boolean) {
        if (favorite) values.setProperty(FAVORITE + sound, "true") else values.remove(FAVORITE + sound)
        save()
    }

    /** An empty category takes the sound out of its current one. */
    fun setCategory(sound: String, category: String) {
        if (category.isEmpty()) {
            values.remove(CATEGORY + sound)
        } else {
            require(category in categories()) { "no category called $category" }
            values.setProperty(CATEGORY + sound, category)
        }
        save()
    }

    fun addCategory(name: String) {
        val clean = name.replace('\n', ' ').trim().take(MAX_NAME)
        if (clean.isEmpty() || clean in categories()) return
        values.setProperty(CATEGORIES, (categories() + clean).joinToString("\n"))
        save()
    }

    /** The sounds stay; they just lose this category. */
    fun removeCategory(name: String) {
        values.setProperty(CATEGORIES, (categories() - name).joinToString("\n"))
        values.stringPropertyNames()
            .filter { it.startsWith(CATEGORY) && values.getProperty(it) == name }
            .forEach { values.remove(it) }
        save()
    }

    fun forget(sound: String) {
        values.remove(FAVORITE + sound)
        values.remove(CATEGORY + sound)
        save()
    }

    private fun save() {
        file.outputStream().use { values.store(it, null) }
    }
}
