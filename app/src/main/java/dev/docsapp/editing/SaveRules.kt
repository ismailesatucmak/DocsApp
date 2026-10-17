package dev.docsapp.editing

private val COPY_SUFFIX = Regex(""" \(kopya(?: \d+)?\)$""")

/**
 * "rapor.docx" → "rapor (kopya).docx", then "rapor (kopya 2).docx", … skipping names [exists] reports as taken.
 * Copying a copy reuses the original base name instead of stacking suffixes.
 */
fun copyName(fileName: String, exists: (String) -> Boolean): String {
    val dot = fileName.lastIndexOf('.')
    val base = (if (dot > 0) fileName.substring(0, dot) else fileName).replace(COPY_SUFFIX, "")
    val extension = if (dot > 0) fileName.substring(dot) else ""
    var counter = 1
    while (true) {
        val candidate = if (counter == 1) "$base (kopya)$extension" else "$base (kopya $counter)$extension"
        if (!exists(candidate)) return candidate
        counter++
    }
}

/**
 * Overwriting needs real write access: a MediaStore file while "All files access" is granted,
 * or an explicit write grant from the app that shared the file / the system picker.
 */
fun canOverwrite(isMediaStore: Boolean, hasAllFilesAccess: Boolean, hasWriteGrant: Boolean): Boolean =
    hasWriteGrant || (isMediaStore && hasAllFilesAccess)
