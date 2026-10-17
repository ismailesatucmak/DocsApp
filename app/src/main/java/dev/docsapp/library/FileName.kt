package dev.docsapp.library

private const val MAX_NAME_LENGTH = 255
private val ILLEGAL = Regex("[/\\\\:*?\"<>|\\p{Cntrl}]")

enum class RenameError { Empty, IllegalCharacters, TooLong, Unchanged }

sealed interface RenameResult {
    data class Valid(val fileName: String) : RenameResult
    data class Invalid(val error: RenameError) : RenameResult
}

fun baseName(fileName: String): String = fileName.substringBeforeLast('.', fileName)

/** Validates user input for a rename; the original extension is always kept. */
fun validateRename(input: String, currentName: String): RenameResult {
    val extension = currentName.substringAfterLast('.', missingDelimiterValue = "")
    val suffix = if (extension.isEmpty()) "" else ".$extension"
    val trimmed = input.trim().removeSuffix(suffix).trim()
    val error = when {
        trimmed.isEmpty() -> RenameError.Empty
        ILLEGAL.containsMatchIn(trimmed) || trimmed.startsWith('.') -> RenameError.IllegalCharacters
        trimmed.length + suffix.length > MAX_NAME_LENGTH -> RenameError.TooLong
        trimmed + suffix == currentName -> RenameError.Unchanged
        else -> null
    }
    return if (error != null) RenameResult.Invalid(error) else RenameResult.Valid(trimmed + suffix)
}
