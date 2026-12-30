package com.lirune.reader.storage

import android.Manifest
import android.app.Activity
import android.content.Intent
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.ActivityResultRegistryOwner
import androidx.activity.result.contract.ActivityResultContracts
import android.content.pm.PackageManager
import android.database.Cursor
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.ParcelFileDescriptor
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import android.provider.Settings
import android.speech.tts.TextToSpeech
import android.util.Base64
import android.webkit.MimeTypeMap
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule
import kotlinx.coroutines.*
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean

class LiruneStorageModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "LiruneStorage"

    private val moduleScope = CoroutineScope(Dispatchers.Main + SupervisorJob())
    private val sourceManager by lazy { SourceManager(reactContext) }
    private val sessionManager by lazy { BookSessionManager(reactContext) }
    private val scanner by lazy { Scanner(reactContext, ::emitEventMap) }
    private val scanEngine by lazy { StorageScanEngine(reactContext, sourceManager, moduleScope, scanCancelled) }
    private val ingestor by lazy {
        val booksDir = File(reactContext.filesDir, "books")
        Ingestor(reactContext, booksDir, ::emitEventMap)
    }
    private val archiveBrowser by lazy { ArchiveBrowser(reactContext, ingestor) }

    private val activeListings = ConcurrentHashMap<String, Job>()
    private val scanCancelled = AtomicBoolean(false)
    private var activeDocumentsLauncher: ActivityResultLauncher<Intent>? = null
    private var pendingDocumentsPromise: Promise? = null

    private fun resolvePickedDocuments(data: Intent?): WritableArray {
        val pickedUris = ArrayList<Uri>()
        val clipData = data?.clipData
        if (clipData != null && clipData.itemCount > 0) {
            for (i in 0 until clipData.itemCount) {
                clipData.getItemAt(i)?.uri?.let { pickedUris.add(it) }
            }
        } else {
            data?.data?.let { pickedUris.add(it) }
        }

        val results = Arguments.createArray()
        val cr = reactContext.contentResolver
        for (uri in pickedUris) {
            if ("content" == uri.scheme) {
                try {
                    cr.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
                } catch (_: SecurityException) {
                    // Provider may grant transient read permission only; still usable in session
                } catch (_: Exception) {
                }
            }
            var displayName = uri.lastPathSegment?.substringAfterLast('/') ?: "document"
            var fileSize = 0L
            var mimeType: String? = null
            try {
                mimeType = cr.getType(uri)
                cr.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { cursor ->
                    if (cursor.moveToFirst()) {
                        val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                        if (nameIdx >= 0) {
                            val queried = cursor.getString(nameIdx)
                            if (!queried.isNullOrBlank()) displayName = queried
                        }
                        val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
                        if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) {
                            fileSize = cursor.getLong(sizeIdx)
                        }
                    }
                }
            } catch (_: Exception) {
            }
            val ext = getExt(displayName)
            val map = Arguments.createMap().apply {
                putString("uri", uri.toString())
                putString("name", displayName)
                putDouble("size", fileSize.toDouble())
                putDouble("mtime", System.currentTimeMillis().toDouble())
                if (mimeType != null) putString("mimeType", mimeType) else putNull("mimeType")
                if (ext.isNotBlank()) putString("format", ext) else putNull("format")
            }
            results.pushMap(map)
        }
        return results
    }

    override fun invalidate() {
        try {
            activeDocumentsLauncher?.unregister()
        } catch (_: Exception) {
        }
        activeDocumentsLauncher = null
        pendingDocumentsPromise?.resolve(Arguments.createArray())
        pendingDocumentsPromise = null
        super.invalidate()
    }

    private fun emitEventMap(eventName: String, params: Map<String, Any?>) {
        try {
            val map = Arguments.createMap()
            for ((key, value) in params) {
                when (value) {
                    null -> map.putNull(key)
                    is String -> map.putString(key, value)
                    is Int -> map.putInt(key, value)
                    is Long -> map.putDouble(key, value.toDouble())
                    is Double -> map.putDouble(key, value)
                    is Float -> map.putDouble(key, value.toDouble())
                    is Boolean -> map.putBoolean(key, value)
                    is List<*> -> {
                        val arr = Arguments.createArray()
                        for (item in value) {
                            if (item is Map<*, *>) {
                                val itemMap = Arguments.createMap()
                                @Suppress("UNCHECKED_CAST")
                                for ((k, v) in item as Map<String, Any?>) {
                                    when (v) {
                                        null -> itemMap.putNull(k)
                                        is String -> itemMap.putString(k, v)
                                        is Int -> itemMap.putInt(k, v)
                                        is Long -> itemMap.putDouble(k, v.toDouble())
                                        is Double -> itemMap.putDouble(k, v)
                                        is Boolean -> itemMap.putBoolean(k, v)
                                        else -> itemMap.putString(k, v.toString())
                                    }
                                }
                                arr.pushMap(itemMap)
                            } else if (item is String) {
                                arr.pushString(item)
                            }
                        }
                        map.putArray(key, arr)
                    }
                }
            }
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit(eventName, map)
        } catch (_: Exception) {}
    }

    // ==========================================
    // SAF Grants & Source Management
    // ==========================================

    @ReactMethod
    fun validatePersistedGrants(knownUris: ReadableArray, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val list = ArrayList<String>()
                for (i in 0 until knownUris.size()) {
                    knownUris.getString(i)?.let { list.add(it) }
                }
                val result = sourceManager.validatePersistedGrants(list)
                val map = Arguments.createMap().apply {
                    val validArr = Arguments.createArray()
                    val revokedArr = Arguments.createArray()
                    result.validUris.forEach { validArr.pushString(it) }
                    result.revokedUris.forEach { revokedArr.pushString(it) }
                    putArray("validUris", validArr)
                    putArray("revokedUris", revokedArr)
                }
                promise.resolve(map)
            } catch (e: Exception) {
                promise.reject("VALIDATE_GRANTS_ERROR", e.message, e)
            }
        }
    }

    @ReactMethod
    fun takePersistableGrant(treeUriString: String, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val success = sourceManager.takePersistableGrant(Uri.parse(treeUriString))
                promise.resolve(success)
            } catch (e: Exception) {
                promise.reject("TAKE_GRANT_ERROR", e.message, e)
            }
        }
    }

    @ReactMethod
    fun releasePersistableGrant(treeUriString: String, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val success = sourceManager.releasePersistableGrant(Uri.parse(treeUriString))
                promise.resolve(success)
            } catch (e: Exception) {
                promise.reject("RELEASE_GRANT_ERROR", e.message, e)
            }
        }
    }

    @ReactMethod
    fun pruneGrantsIfNeeded(lruUris: ReadableArray, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val list = ArrayList<String>()
                for (i in 0 until lruUris.size()) {
                    lruUris.getString(i)?.let { list.add(it) }
                }
                sourceManager.pruneIfApproachingLimit(list)
                promise.resolve(true)
            } catch (e: Exception) {
                promise.reject("PRUNE_GRANTS_ERROR", e.message, e)
            }
        }
    }

    @ReactMethod
    fun getStorageVolumes(promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val volumes = sourceManager.getStorageVolumes()
                val arr = Arguments.createArray()
                for (v in volumes) {
                    val map = Arguments.createMap().apply {
                        putString("id", v.id)
                        putString("label", v.label)
                        putBoolean("isRemovable", v.isRemovable)
                        putDouble("freeBytes", v.freeBytes.toDouble())
                        putDouble("totalBytes", v.totalBytes.toDouble())
                        putBoolean("isPrimary", v.isPrimary)
                        putString("path", v.path)
                    }
                    arr.pushMap(map)
                }
                promise.resolve(arr)
            } catch (e: Exception) {
                promise.reject("VOLUMES_ERROR", e.message, e)
            }
        }
    }

    @ReactMethod
    fun buildInitialPickerIntent(volumeId: String?, hint: String?, promise: Promise) {
        try {
            val intent = sourceManager.buildInitialPickerIntent(volumeId, hint)
            promise.resolve(intent.toUri(0))
        } catch (e: Exception) {
            promise.reject("PICKER_INTENT_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun observeDirectory(treeUri: String, docId: String?, promise: Promise) {
        try {
            val uri = if (docId != null) {
                DocumentsContract.buildDocumentUriUsingTree(Uri.parse(treeUri), docId).toString()
            } else {
                treeUri
            }
            sourceManager.observeDirectory(uri) {
                emitEventMap("onDirectoryChanged", mapOf("treeUri" to treeUri, "docId" to docId))
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("OBSERVE_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun stopObserving(treeUri: String, promise: Promise) {
        try {
            sourceManager.stopObserving(treeUri)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("STOP_OBSERVE_ERROR", e.message, e)
        }
    }

    // ==========================================
    // Streaming Scanner
    // ==========================================

    @ReactMethod
    fun startScan(options: ReadableMap, promise: Promise) {
        try {
            val treeUri = if (options.hasKey("treeUri")) options.getString("treeUri") else null
            val localPath = if (options.hasKey("localPath")) options.getString("localPath") else null
            val maxDepth = if (options.hasKey("maxDepth")) options.getInt("maxDepth") else 10

            scanner.startScan(treeUri, localPath, maxDepth, moduleScope)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("START_SCAN_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun cancelScan(promise: Promise) {
        try {
            scanner.cancelScan()
            scanCancelled.set(true)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("CANCEL_SCAN_ERROR", e.message, e)
        }
    }

    // ==========================================
    // Content-Based Format Sniffer
    // ==========================================

    @ReactMethod
    fun sniffFile(uriOrPath: String, fallbackFilename: String?, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val result = if (uriOrPath.startsWith("file://") || uriOrPath.startsWith("/")) {
                    val path = if (uriOrPath.startsWith("file://")) Uri.parse(uriOrPath).path ?: uriOrPath.removePrefix("file://") else uriOrPath
                    FormatRegistry.sniffFile(File(path), fallbackFilename)
                } else {
                    FormatRegistry.sniff(reactContext, Uri.parse(uriOrPath), fallbackFilename)
                }

                val map = Arguments.createMap().apply {
                    putString("format", result.format)
                    putDouble("confidence", result.confidence.toDouble())
                    putString("reason", result.reason)
                    putBoolean("isDrm", result.isDrm)
                    putString("drmReason", result.drmReason)
                    putString("quickFp", result.quickFp)
                }
                promise.resolve(map)
            } catch (e: Exception) {
                promise.reject("SNIFF_ERROR", e.message, e)
            }
        }
    }

    // ==========================================
    // Ingestor
    // ==========================================

    @ReactMethod
    fun ingestFile(options: ReadableMap, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val uri = options.getString("uri") ?: throw IllegalArgumentException("Missing uri")
                val mode = if (options.hasKey("mode")) options.getString("mode") ?: "managed" else "managed"
                val name = options.getString("name") ?: "book"
                val format = if (options.hasKey("format")) options.getString("format") ?: "epub" else "epub"
                val jobId = if (options.hasKey("jobId")) options.getDouble("jobId").toLong() else 0L

                val existingShaList = HashSet<String>()
                if (options.hasKey("existingSha256List")) {
                    val arr = options.getArray("existingSha256List")
                    if (arr != null) {
                        for (i in 0 until arr.size()) {
                            arr.getString(i)?.let { existingShaList.add(it) }
                        }
                    }
                }

                val res = ingestor.ingest(uri, mode, name, format, existingShaList, jobId)
                val map = Arguments.createMap().apply {
                    putString("bookId", res.bookId)
                    putString("sha256", res.sha256)
                    putDouble("size", res.size.toDouble())
                    putString("mode", res.mode)
                    putString("pathOrUri", res.pathOrUri)
                    putString("title", res.title)
                    if (res.author != null) putString("author", res.author) else putNull("author")
                    putString("format", res.format)
                    putBoolean("isDuplicate", res.isDuplicate)
                }
                promise.resolve(map)
            } catch (e: Exception) {
                promise.reject("INGEST_ERROR", e.message, e)
            }
        }
    }

    // ==========================================
    // BookSession & ResourceServer
    // ==========================================

    @ReactMethod
    fun openBookSession(pathOrUri: String, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val session = sessionManager.openSession(pathOrUri)
                val map = Arguments.createMap().apply {
                    putString("handleId", session.handleId)
                    putDouble("size", session.size.toDouble())
                    putBoolean("seekable", session.seekable)
                }
                promise.resolve(map)
            } catch (e: Exception) {
                promise.reject("OPEN_SESSION_ERROR", e.message, e)
            }
        }
    }

    @ReactMethod
    fun readBookSession(handleId: String, offset: Double, length: Double, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val bytes = sessionManager.readBytes(handleId, offset.toLong(), length.toInt())
                val base64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
                promise.resolve(base64)
            } catch (e: Exception) {
                promise.reject("READ_SESSION_ERROR", e.message, e)
            }
        }
    }

    @ReactMethod
    fun closeBookSession(handleId: String, promise: Promise) {
        try {
            sessionManager.closeSession(handleId)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("CLOSE_SESSION_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun getResourceServerUrl(handleId: String, promise: Promise) {
        promise.resolve(null)
    }

    // ==========================================
    // Custom In-App Directory Listing (Workstream C)
    // ==========================================

    @ReactMethod
    fun listDirectory(treeUri: String, docId: String?, options: ReadableMap, promise: Promise) {
        val requestId = java.util.UUID.randomUUID().toString()
        val batchSize = if (options.hasKey("batchSize")) options.getInt("batchSize") else 100
        val isAllFiles = options.hasKey("backend") && options.getString("backend") == "allFiles"

        val backend: StorageBackend = if (isAllFiles) AllFilesStorageBackend() else SafStorageBackend(reactContext)

        val job = moduleScope.launch(Dispatchers.IO) {
            try {
                val total = backend.listDirectory(treeUri, docId, batchSize) { batch ->
                    val arr = Arguments.createArray()
                    for (entry in batch) {
                        val item = Arguments.createMap().apply {
                            putString("docId", entry.docId)
                            putString("name", entry.name)
                            putBoolean("isDirectory", entry.isDirectory)
                            putDouble("size", entry.size.toDouble())
                            putDouble("mtime", entry.mtime.toDouble())
                            putString("mimeType", entry.mimeType)
                            putString("format", entry.format)
                            putString("uri", entry.uri)
                        }
                        arr.pushMap(item)
                    }
                    val payload = Arguments.createMap().apply {
                        putString("requestId", requestId)
                        putArray("entries", arr)
                    }
                    reactContext
                        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                        .emit("onDirBatch", payload)
                }

                val donePayload = Arguments.createMap().apply {
                    putString("requestId", requestId)
                    putInt("total", total)
                }
                reactContext
                    .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                    .emit("onDirDone", donePayload)
            } catch (e: CancellationException) {
                // Cancelled
            } catch (e: Exception) {
                val errPayload = Arguments.createMap().apply {
                    putString("requestId", requestId)
                    putString("error", e.message ?: "Listing failed")
                }
                reactContext
                    .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                    .emit("onDirError", errPayload)
            } finally {
                activeListings.remove(requestId)
            }
        }

        activeListings[requestId] = job
        val map = Arguments.createMap().apply {
            putString("requestId", requestId)
        }
        promise.resolve(map)
    }

    @ReactMethod
    fun cancelListing(requestId: String, promise: Promise) {
        activeListings.remove(requestId)?.cancel()
        promise.resolve(true)
    }

    @ReactMethod
    fun getDocumentInfo(treeUri: String, docId: String?, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val backend = SafStorageBackend(reactContext)
                val entry = backend.stat(treeUri, docId)
                if (entry != null) {
                    val map = Arguments.createMap().apply {
                        putString("docId", entry.docId)
                        putString("name", entry.name)
                        putBoolean("isDirectory", entry.isDirectory)
                        putDouble("size", entry.size.toDouble())
                        putDouble("mtime", entry.mtime.toDouble())
                        putString("mimeType", entry.mimeType)
                        putString("format", entry.format)
                        putString("uri", entry.uri)
                    }
                    promise.resolve(map)
                } else {
                    promise.resolve(null)
                }
            } catch (e: Exception) {
                promise.reject("DOC_INFO_ERROR", e.message, e)
            }
        }
    }

    @ReactMethod
    fun getParentChain(treeUri: String, docId: String?, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val backend = SafStorageBackend(reactContext)
                val chain = backend.getParentChain(treeUri, docId)
                val arr = Arguments.createArray()
                for (p in chain) {
                    val map = Arguments.createMap().apply {
                        putString("docId", p.first)
                        putString("name", p.second)
                    }
                    arr.pushMap(map)
                }
                promise.resolve(arr)
            } catch (e: Exception) {
                promise.reject("PARENT_CHAIN_ERROR", e.message, e)
            }
        }
    }

    // ==========================================
    // Backward Compatibility Bridge Methods
    // ==========================================

    @ReactMethod
    fun hasAllFilesAccess(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                promise.resolve(Environment.isExternalStorageManager())
            } else {
                val granted = ContextCompat.checkSelfPermission(
                    reactContext,
                    Manifest.permission.READ_EXTERNAL_STORAGE
                ) == PackageManager.PERMISSION_GRANTED
                promise.resolve(granted)
            }
        } catch (e: Exception) {
            promise.reject("CHECK_PERMISSION_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun requestAllFilesAccess(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                if (Environment.isExternalStorageManager()) {
                    promise.resolve(true)
                    return
                }
                try {
                    val intent = Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION).apply {
                        data = Uri.parse("package:" + reactContext.packageName)
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    reactContext.startActivity(intent)
                    promise.resolve(false)
                } catch (e: Exception) {
                    val fallbackIntent = Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    reactContext.startActivity(fallbackIntent)
                    promise.resolve(false)
                }
            } else {
                promise.resolve(true)
            }
        } catch (e: Exception) {
            promise.reject("REQUEST_PERMISSION_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun hasStoragePermission(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && Environment.isExternalStorageManager()) {
                promise.resolve(true)
                return
            }
            val readGranted = ContextCompat.checkSelfPermission(
                reactContext,
                Manifest.permission.READ_EXTERNAL_STORAGE
            ) == PackageManager.PERMISSION_GRANTED
            promise.resolve(readGranted)
        } catch (e: Exception) {
            promise.reject("STORAGE_PERMISSION_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun scanMediaStore(promise: Promise) = scanEngine.scanMediaStore(promise)

    @ReactMethod
    fun scanDirectories(paths: ReadableArray, maxDepth: Int, promise: Promise) =
        scanEngine.scanDirectories(paths, maxDepth, promise)

    @ReactMethod
    fun scanSafTree(treeUriString: String, maxDepth: Int, promise: Promise) =
        scanEngine.scanSafTree(treeUriString, maxDepth, promise)

    @ReactMethod
    fun scanAllStorage(options: ReadableMap, promise: Promise) =
        scanEngine.scanAllStorage(promise)

    private fun resolveSafeAppStorageTarget(rawDestPath: String): File {
        val trimmed = rawDestPath.trim()
        if (trimmed.isEmpty() || trimmed.contains('\u0000')) {
            throw SecurityException("Invalid storage destination path")
        }
        val normalizedPath = if (trimmed.startsWith("file://")) {
            Uri.parse(trimmed).path ?: throw SecurityException("Invalid file URI destination")
        } else {
            trimmed
        }
        val rawFile = File(normalizedPath)
        if (!rawFile.isAbsolute) {
            throw SecurityException("Destination path must be absolute within app storage")
        }
        // Canonicalize to defeat '..' traversal segments and symlink escapes outside filesDir/cacheDir.
        val canonicalTarget = rawFile.canonicalFile
        val allowedRoots = listOfNotNull(
            runCatching { reactContext.filesDir.canonicalFile }.getOrNull(),
            runCatching { reactContext.cacheDir.canonicalFile }.getOrNull()
        )
        val inAllowedRoot = allowedRoots.any { root ->
            val rootPath = root.path
            val targetPath = canonicalTarget.path
            targetPath == rootPath || targetPath.startsWith(rootPath + File.separator)
        }
        if (!inAllowedRoot || allowedRoots.any { it.path == canonicalTarget.path }) {
            throw SecurityException("Destination path escapes app-private storage boundaries")
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && java.nio.file.Files.isSymbolicLink(rawFile.toPath())) {
            throw SecurityException("Refusing to write through symbolic link")
        }
        return canonicalTarget
    }

    @ReactMethod
    fun copyContentUriToStorage(sourceUriString: String, destPath: String, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val sourceUri = Uri.parse(sourceUriString)
                val destFile = resolveSafeAppStorageTarget(destPath)
                destFile.parentFile?.mkdirs()

                val inputStream = if (sourceUriString.startsWith("file://") || sourceUriString.startsWith("/")) {
                    val rawPath = if (sourceUriString.startsWith("file://")) sourceUri.path ?: sourceUriString.removePrefix("file://") else sourceUriString
                    File(rawPath).inputStream()
                } else {
                    reactContext.contentResolver.openInputStream(sourceUri)
                        ?: throw IOException("Cannot open input stream for $sourceUriString")
                }

                val outputStream = FileOutputStream(destFile)
                var copiedBytes: Long = 0

                inputStream.use { input ->
                    outputStream.use { output ->
                        val buffer = ByteArray(65536)
                        var bytesRead: Int
                        while (input.read(buffer).also { bytesRead = it } != -1) {
                            output.write(buffer, 0, bytesRead)
                            copiedBytes += bytesRead
                        }
                        output.flush()
                    }
                }

                if (!destFile.exists() || destFile.length() == 0L) {
                    destFile.delete()
                    promise.reject("COPY_ERROR", "Copied file is empty or missing")
                    return@launch
                }
                promise.resolve(copiedBytes.toDouble())
            } catch (e: Exception) {
                promise.reject("COPY_STREAM_ERROR", e.message, e)
            }
        }
    }

    @ReactMethod
    fun readZipEntryText(path: String, entryPath: String, maxBytes: Double, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val file = File(path)
                if (!file.isFile) {
                    promise.resolve(null)
                    return@launch
                }
                val limit = if (maxBytes > 0 && maxBytes < Int.MAX_VALUE) maxBytes.toInt() else 1024 * 1024
                java.util.zip.ZipFile(file).use { zip ->
                    val entry = zip.getEntry(entryPath)
                        ?: zip.getEntry(entryPath.removePrefix("/"))
                        ?: return@use promise.resolve(null)
                    if (entry.size > Int.MAX_VALUE) {
                        promise.resolve(null)
                        return@use
                    }
                    zip.getInputStream(entry).use { stream ->
                        val buffer = ByteArray(minOf(limit.coerceAtLeast(1), 1024 * 1024))
                        var read = 0
                        while (read < buffer.size) {
                            val count = stream.read(buffer, read, buffer.size - read)
                            if (count <= 0) break
                            read += count
                        }
                        promise.resolve(String(buffer, 0, read, Charsets.UTF_8))
                    }
                }
            } catch (_: Exception) {
                promise.resolve(null)
            }
        }
    }

    @ReactMethod
    fun getFileName(uriString: String, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val uri = Uri.parse(uriString)
                var name: String? = null
                if ("content" == uri.scheme) {
                    reactContext.contentResolver.query(
                        uri,
                        arrayOf(OpenableColumns.DISPLAY_NAME),
                        null, null, null
                    )?.use { cursor ->
                        if (cursor.moveToFirst()) {
                            val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                            if (idx >= 0) name = cursor.getString(idx)
                        }
                    }
                }
                if (name == null) {
                    name = uri.lastPathSegment ?: uri.path?.substringAfterLast('/') ?: ""
                }
                promise.resolve(name)
            } catch (e: Exception) {
                promise.resolve("") // non-fatal; caller will fall back to path parse
            }
        }
    }

    @ReactMethod
    fun sniff(uriString: String, fileName: String?, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val uri = Uri.parse(uriString)
                val sniff = FormatRegistry.sniff(reactContext, uri, fileName)
                val map = Arguments.createMap().apply {
                    putString("format", sniff.format)
                    putDouble("confidence", sniff.confidence.toDouble())
                    putString("reason", sniff.reason)
                    putBoolean("isDrm", sniff.isDrm)
                    if (sniff.drmReason != null) putString("drmReason", sniff.drmReason)
                    if (sniff.quickFp != null) putString("quickFp", sniff.quickFp)
                    putString("kind", sniff.kind)
                    putBoolean("needsPassword", sniff.needsPassword)
                }
                promise.resolve(map)
            } catch (e: Exception) {
                promise.reject("SNIFF_ERROR", e.message, e)
            }
        }
    }

    @ReactMethod
    fun clearCurrentIntent(promise: Promise) {
        try {
            val activity = reactContext.currentActivity
            if (activity != null) {
                val freshIntent = Intent(Intent.ACTION_MAIN).apply {
                    addCategory(Intent.CATEGORY_LAUNCHER)
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED
                }
                activity.setIntent(freshIntent)
            }
            promise.resolve(true)
        } catch (_: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun openArchive(uriString: String, password: String?, encoding: String?, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val info = archiveBrowser.openArchive(uriString, password, encoding)
                val map = Arguments.createMap().apply {
                    putString("handleId", info.handleId)
                    putInt("entryCount", info.entryCount)
                    putBoolean("needsPassword", info.needsPassword)
                    putString("encoding", info.encoding)
                }
                promise.resolve(map)
            } catch (e: Exception) {
                promise.reject("ARCHIVE_OPEN_ERROR", e.message, e)
            }
        }
    }

    @ReactMethod
    fun listArchive(handleId: String, path: String, offset: Int, limit: Int, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val entries = archiveBrowser.listArchive(handleId, path, offset, limit)
                val arr = Arguments.createArray()
                for (entry in entries) {
                    val map = Arguments.createMap().apply {
                        putString("path", entry.path)
                        putString("name", entry.name)
                        putBoolean("isDirectory", entry.isDirectory)
                        putDouble("size", entry.size.toDouble())
                        putDouble("compressedSize", entry.compressedSize.toDouble())
                        putDouble("mtime", entry.mtime.toDouble())
                        if (entry.sniffFormat != null) putString("sniffFormat", entry.sniffFormat) else putNull("sniffFormat")
                        putString("kind", entry.kind)
                        putBoolean("encrypted", entry.encrypted)
                        putBoolean("isNestedArchive", entry.isNestedArchive)
                    }
                    arr.pushMap(map)
                }
                promise.resolve(arr)
            } catch (e: Exception) {
                promise.reject("ARCHIVE_LIST_ERROR", e.message, e)
            }
        }
    }

    @ReactMethod
    fun sniffArchiveEntry(handleId: String, entryPath: String, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val sniff = archiveBrowser.sniffArchiveEntry(handleId, entryPath)
                val map = Arguments.createMap().apply {
                    putString("format", sniff.format)
                    putDouble("confidence", sniff.confidence.toDouble())
                    putString("reason", sniff.reason)
                    putBoolean("isDrm", sniff.isDrm)
                    if (sniff.drmReason != null) putString("drmReason", sniff.drmReason) else putNull("drmReason")
                    if (sniff.quickFp != null) putString("quickFp", sniff.quickFp) else putNull("quickFp")
                    putString("kind", sniff.kind)
                    putBoolean("needsPassword", sniff.needsPassword)
                }
                promise.resolve(map)
            } catch (e: Exception) {
                promise.reject("ARCHIVE_SNIFF_ERROR", e.message, e)
            }
        }
    }

    @ReactMethod
    fun extractEntryToImport(handleId: String, entryPath: String, jobIdDouble: Double, existingShaList: ReadableArray?, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val shaSet = HashSet<String>()
                if (existingShaList != null) {
                    for (i in 0 until existingShaList.size()) {
                        existingShaList.getString(i)?.let { shaSet.add(it) }
                    }
                }
                val res = archiveBrowser.extractEntryToImport(
                    handleId = handleId,
                    entryPath = entryPath,
                    jobId = jobIdDouble.toLong(),
                    existingSha256List = shaSet
                )
                val map = Arguments.createMap().apply {
                    putString("bookId", res.bookId)
                    putString("sha256", res.sha256)
                    putDouble("size", res.size.toDouble())
                    putString("mode", res.mode)
                    putString("pathOrUri", res.pathOrUri)
                    putString("title", res.title)
                    if (res.author != null) putString("author", res.author) else putNull("author")
                    putString("format", res.format)
                    putBoolean("isDuplicate", res.isDuplicate)
                }
                promise.resolve(map)
            } catch (e: Exception) {
                promise.reject("ARCHIVE_EXTRACT_ERROR", e.message, e)
            }
        }
    }

    @ReactMethod
    fun extractEntryToTemp(handleId: String, entryPath: String, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val res = archiveBrowser.extractEntryToTemp(handleId, entryPath)
                val map = Arguments.createMap().apply {
                    putString("tempPath", res.tempPath)
                    putDouble("size", res.size.toDouble())
                    putString("format", res.format)
                    putString("name", res.name)
                }
                promise.resolve(map)
            } catch (e: Exception) {
                promise.reject("ARCHIVE_TEMP_ERROR", e.message, e)
            }
        }
    }

    @ReactMethod
    fun cleanupArchiveTemp(tempPath: String, promise: Promise) {
        try {
            promise.resolve(archiveBrowser.cleanupTempFile(tempPath))
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun closeArchive(handleId: String, promise: Promise) {
        try {
            val closed = archiveBrowser.closeArchive(handleId)
            promise.resolve(closed)
        } catch (e: Exception) {
            promise.reject("ARCHIVE_CLOSE_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun extractComicArchiveImages(uriString: String, cacheKey: String, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val uris = archiveBrowser.extractComicArchiveImages(uriString, cacheKey)
                val arr = Arguments.createArray()
                for (u in uris) {
                    arr.pushString(u)
                }
                promise.resolve(arr)
            } catch (e: Exception) {
                promise.reject("COMIC_ARCHIVE_EXTRACT_ERROR", e.message ?: "Failed to extract comic archive.", e)
            }
        }
    }

    @ReactMethod
    fun createThumbnail(sourcePath: String, targetPath: String, targetWidth: Int, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            try {
                val cleanSource = if (sourcePath.startsWith("file://")) sourcePath.substring(7) else sourcePath
                val srcFile = File(cleanSource)
                if (!srcFile.exists()) {
                    promise.resolve(false)
                    return@launch
                }

                val outFile = resolveSafeAppStorageTarget(targetPath)
                val options = BitmapFactory.Options().apply {
                    inJustDecodeBounds = true
                }
                BitmapFactory.decodeFile(srcFile.absolutePath, options)
                val srcWidth = options.outWidth
                val srcHeight = options.outHeight
                if (srcWidth <= 0 || srcHeight <= 0) {
                    promise.resolve(false)
                    return@launch
                }

                var sampleSize = 1
                val targetW = if (targetWidth > 0) targetWidth else 400
                while ((srcWidth / (sampleSize * 2)) >= targetW) {
                    sampleSize *= 2
                }

                val decodeOptions = BitmapFactory.Options().apply {
                    inSampleSize = sampleSize
                    inPreferredConfig = Bitmap.Config.RGB_565
                }
                val sampled = BitmapFactory.decodeFile(srcFile.absolutePath, decodeOptions)
                if (sampled == null) {
                    promise.resolve(false)
                    return@launch
                }

                val finalBitmap = if (sampled.width > targetW) {
                    val targetH = (sampled.height * (targetW.toFloat() / sampled.width.toFloat())).toInt()
                    val scaled = Bitmap.createScaledBitmap(sampled, targetW, targetH, true)
                    if (scaled != sampled) sampled.recycle()
                    scaled
                } else {
                    sampled
                }

                outFile.parentFile?.mkdirs()
                FileOutputStream(outFile).use { fos ->
                    finalBitmap.compress(Bitmap.CompressFormat.JPEG, 85, fos)
                    fos.flush()
                }
                finalBitmap.recycle()
                promise.resolve(true)
            } catch (_: Exception) {
                promise.resolve(false)
            }
        }
    }

    @ReactMethod
    fun renderPdfThumbnail(sourcePath: String, targetPath: String, targetWidth: Int, promise: Promise) {
        moduleScope.launch(Dispatchers.IO) {
            var pfd: ParcelFileDescriptor? = null
            var renderer: PdfRenderer? = null
            var page: PdfRenderer.Page? = null
            try {
                val cleanSource = if (sourcePath.startsWith("file://")) sourcePath.substring(7) else sourcePath
                val outFile = resolveSafeAppStorageTarget(targetPath)
                pfd = if (sourcePath.startsWith("content://")) {
                    reactContext.contentResolver.openFileDescriptor(Uri.parse(sourcePath), "r")
                } else {
                    val srcFile = File(cleanSource)
                    if (!srcFile.exists()) {
                        promise.resolve(false)
                        return@launch
                    }
                    ParcelFileDescriptor.open(srcFile, ParcelFileDescriptor.MODE_READ_ONLY)
                }
                if (pfd == null) {
                    promise.resolve(false)
                    return@launch
                }
                renderer = PdfRenderer(pfd)
                if (renderer.pageCount <= 0) {
                    promise.resolve(false)
                    return@launch
                }
                page = renderer.openPage(0)
                val targetW = if (targetWidth > 0) targetWidth else 420
                val ratio = page.height.toFloat() / maxOf(1, page.width).toFloat()
                val targetH = maxOf(1, minOf((targetW * 2.2f).toInt(), (targetW * ratio).toInt()))
                val bitmap = Bitmap.createBitmap(targetW, targetH, Bitmap.Config.ARGB_8888)
                bitmap.eraseColor(Color.WHITE)
                page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)

                outFile.parentFile?.mkdirs()
                FileOutputStream(outFile).use { fos ->
                    bitmap.compress(Bitmap.CompressFormat.JPEG, 85, fos)
                    fos.flush()
                }
                bitmap.recycle()
                promise.resolve(true)
            } catch (_: Exception) {
                promise.resolve(false)
            } finally {
                try { page?.close() } catch (_: Exception) {}
                try { renderer?.close() } catch (_: Exception) {}
                try { pfd?.close() } catch (_: Exception) {}
            }
        }
    }

    @ReactMethod
    fun getTtsVoiceNetworkStatuses(promise: Promise) {
        val settled = AtomicBoolean(false)
        val engineRef = arrayOfNulls<TextToSpeech>(1)
        try {
            engineRef[0] = TextToSpeech(reactContext) { status ->
                if (!settled.compareAndSet(false, true)) {
                    engineRef[0]?.shutdown()
                    return@TextToSpeech
                }
                val engine = engineRef[0]
                try {
                    if (status != TextToSpeech.SUCCESS) {
                        promise.resolve(Arguments.createArray())
                        return@TextToSpeech
                    }
                    val voices = Arguments.createArray()
                    for (voice in (engine?.voices ?: emptySet())) {
                        val item = Arguments.createMap().apply {
                            putString("name", voice.name)
                            putString("language", voice.locale.toLanguageTag())
                            putBoolean("networkRequired", voice.isNetworkConnectionRequired)
                        }
                        voices.pushMap(item)
                    }
                    promise.resolve(voices)
                } catch (error: Exception) {
                    promise.reject("TTS_VOICE_STATUS_ERROR", error.message, error)
                } finally {
                    engine?.shutdown()
                    engineRef[0] = null
                }
            }
        } catch (error: Exception) {
            if (settled.compareAndSet(false, true)) {
                promise.reject("TTS_ENGINE_UNAVAILABLE", error.message, error)
            }
            engineRef[0]?.shutdown()
            engineRef[0] = null
        }
    }

    @ReactMethod
    fun openDocumentsPicker(initialHint: String?, promise: Promise) {
        val owner = reactContext.currentActivity as? ActivityResultRegistryOwner
        if (owner == null) {
            promise.reject("NO_ACTIVITY", "No active Android window is available to open file picker.")
            return
        }
        UiThreadUtil.runOnUiThread {
            try {
                try {
                    activeDocumentsLauncher?.unregister()
                } catch (_: Exception) {
                }
                pendingDocumentsPromise?.resolve(Arguments.createArray())
                pendingDocumentsPromise = promise

                val launcherKey = "lirune_open_docs_${System.nanoTime()}"
                val launcher = owner.activityResultRegistry.register(
                    launcherKey,
                    ActivityResultContracts.StartActivityForResult()
                ) { result ->
                    val settled = pendingDocumentsPromise
                    pendingDocumentsPromise = null
                    try {
                        activeDocumentsLauncher?.unregister()
                    } catch (_: Exception) {
                    }
                    activeDocumentsLauncher = null
                    if (settled == null) return@register
                    if (result.resultCode != Activity.RESULT_OK || result.data == null) {
                        settled.resolve(Arguments.createArray())
                        return@register
                    }
                    settled.resolve(resolvePickedDocuments(result.data))
                }
                activeDocumentsLauncher = launcher

                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    addFlags(
                        Intent.FLAG_GRANT_READ_URI_PERMISSION or
                            Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                    )
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && initialHint == "downloads") {
                        putExtra(
                            DocumentsContract.EXTRA_INITIAL_URI,
                            Uri.parse("content://com.android.externalstorage.documents/document/primary%3ADownload")
                        )
                    }
                }
                launcher.launch(intent)
            } catch (err: Exception) {
                pendingDocumentsPromise = null
                try {
                    activeDocumentsLauncher?.unregister()
                } catch (_: Exception) {
                }
                activeDocumentsLauncher = null
                promise.reject("PICKER_ERROR", err.message ?: "Unable to launch system document picker.", err)
            }
        }
    }

    private fun getExt(name: String): String {
        val idx = name.lastIndexOf('.')
        return if (idx >= 0 && idx < name.length - 1) name.substring(idx + 1).lowercase(Locale.ROOT) else ""
    }
}
