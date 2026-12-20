package com.lirune.reader.volume

import android.os.SystemClock
import android.view.KeyEvent
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.lang.ref.WeakReference

/**
 * Intercepts hardware volume key presses on Android when an active reader view
 * explicitly opts into volume-key page turning.
 */
class LiruneVolumeKeysModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "LiruneVolumeKeys"

    override fun initialize() {
        super.initialize()
        activeReactContext = WeakReference(reactContext)
    }

    override fun invalidate() {
        captureEnabled = false
        if (activeReactContext?.get() === reactContext) {
            activeReactContext = null
        }
        super.invalidate()
    }

    @ReactMethod
    fun setCaptureVolumeKeys(enabled: Boolean, promise: Promise) {
        captureEnabled = enabled
        if (enabled) {
            activeReactContext = WeakReference(reactContext)
        }
        promise.resolve(enabled)
    }

    @ReactMethod
    fun addListener(@Suppress("UNUSED_PARAMETER") eventName: String) {
        // Required by React Native NativeEventEmitter
    }

    @ReactMethod
    fun removeListeners(@Suppress("UNUSED_PARAMETER") count: Int) {
        // Required by React Native NativeEventEmitter
    }

    companion object {
        const val EVENT_NAME = "liruneVolumeKey"
        private const val REPEAT_THROTTLE_MS = 220L

        @Volatile
        var captureEnabled: Boolean = false

        @Volatile
        private var activeReactContext: WeakReference<ReactApplicationContext>? = null

        @Volatile
        private var lastDispatchedAtMs: Long = 0L

        fun handleKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
            if (!captureEnabled) return false
            if (keyCode != KeyEvent.KEYCODE_VOLUME_UP && keyCode != KeyEvent.KEYCODE_VOLUME_DOWN) {
                return false
            }
            val now = SystemClock.uptimeMillis()
            val repeatCount = event?.repeatCount ?: 0
            if (repeatCount > 0 && now - lastDispatchedAtMs < REPEAT_THROTTLE_MS) {
                return true
            }
            lastDispatchedAtMs = now
            val ctx = activeReactContext?.get() ?: return true
            if (!ctx.hasActiveReactInstance()) return true
            val payload = Arguments.createMap().apply {
                putString("key", if (keyCode == KeyEvent.KEYCODE_VOLUME_UP) "up" else "down")
                putInt("repeatCount", repeatCount)
            }
            ctx
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit(EVENT_NAME, payload)
            return true
        }

        fun handleKeyUp(keyCode: Int, @Suppress("UNUSED_PARAMETER") event: KeyEvent?): Boolean {
            return captureEnabled &&
                (keyCode == KeyEvent.KEYCODE_VOLUME_UP || keyCode == KeyEvent.KEYCODE_VOLUME_DOWN)
        }
    }
}
