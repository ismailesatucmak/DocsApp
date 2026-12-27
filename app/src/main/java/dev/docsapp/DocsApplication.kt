package dev.docsapp

import android.app.Application
import dev.docsapp.library.LibraryStore
import dev.docsapp.library.ReadingStore
import dev.docsapp.update.UpdateStore

class DocsApplication : Application() {
    /** Single DataStore owner for the process; DataStore forbids two instances on one file. */
    val libraryStore: LibraryStore by lazy { LibraryStore(this) }
    val readingStore: ReadingStore by lazy { ReadingStore(this) }
    val updateStore: UpdateStore by lazy { UpdateStore(this) }
}

val Application.libraryStore: LibraryStore get() = (this as DocsApplication).libraryStore
val Application.readingStore: ReadingStore get() = (this as DocsApplication).readingStore
val Application.updateStore: UpdateStore get() = (this as DocsApplication).updateStore
