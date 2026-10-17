package dev.docsapp

import android.app.Application
import dev.docsapp.library.LibraryStore

class DocsApplication : Application() {
    /** Single DataStore owner for the process; DataStore forbids two instances on one file. */
    val libraryStore: LibraryStore by lazy { LibraryStore(this) }
}

val Application.libraryStore: LibraryStore get() = (this as DocsApplication).libraryStore
