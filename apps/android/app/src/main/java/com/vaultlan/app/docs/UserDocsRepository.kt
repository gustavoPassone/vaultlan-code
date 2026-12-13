package com.vaultlan.app.docs

import android.content.Context
import org.json.JSONObject

internal data class UserDocSection(
    val id: String,
    val heading: String,
    val body: String,
)

internal data class UserDocGuide(
    val slug: String,
    val category: String,
    val icon: String,
    val caution: Boolean,
    val title: String,
    val description: String,
    val sections: List<UserDocSection>,
    val tip: String,
)

internal object UserDocsRepository {
    @Volatile
    private var cachedRaw: String? = null

    fun loadGuides(context: Context, language: String): List<UserDocGuide> {
        val raw = cachedRaw ?: runCatching {
            context.assets.open("user_docs.json").bufferedReader(Charsets.UTF_8).use { it.readText() }
        }.getOrNull()?.also { cachedRaw = it } ?: return emptyList()

        return parseGuides(raw, language)
    }

    internal fun parseGuides(rawJson: String, language: String): List<UserDocGuide> = runCatching {
        val lang = when (language.lowercase()) {
            "pt", "pt-br", "pt_br" -> "pt"
            "es" -> "es"
            else -> "en"
        }
        val root = JSONObject(rawJson)
        val guidesArray = root.optJSONArray("guides") ?: return emptyList()
        buildList(guidesArray.length()) {
            for (index in 0 until guidesArray.length()) {
                val obj = guidesArray.optJSONObject(index) ?: continue
                val locales = obj.optJSONObject("locales") ?: continue
                val localized = locales.optJSONObject(lang) ?: locales.optJSONObject("en") ?: continue
                val sectionsArray = localized.optJSONArray("sections")
                val sections = buildList {
                    if (sectionsArray != null) {
                        for (sIdx in 0 until sectionsArray.length()) {
                            val sec = sectionsArray.optJSONObject(sIdx) ?: continue
                            add(
                                UserDocSection(
                                    id = sec.optString("id"),
                                    heading = sec.optString("heading"),
                                    body = sec.optString("body"),
                                ),
                            )
                        }
                    }
                }
                add(
                    UserDocGuide(
                        slug = obj.optString("slug"),
                        category = obj.optString("category"),
                        icon = obj.optString("icon"),
                        caution = obj.optBoolean("caution", false),
                        title = localized.optString("title"),
                        description = localized.optString("description"),
                        sections = sections,
                        tip = localized.optString("tip"),
                    ),
                )
            }
        }
    }.getOrDefault(emptyList())
}
