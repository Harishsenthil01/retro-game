package com.rajarani.voicerelay

import android.content.Context
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import kotlin.math.ceil

/**
 * Where voices come out of this phone, and how loud.
 *
 * Android treats a voice chat as a phone call. That has three traps, and each of them makes friends "not audible":
 *
 * - The loudspeaker is only lent. Since Android 12 it is taken back from an app that has played no voice for six seconds, as
 *   when somebody waits for friends in the lobby, and the next voice may come out of the small earpiece. A phone call or
 *   another app takes it as well. So it is asked for again whenever somebody starts to talk, and whenever the phone says that
 *   something has changed.
 * - The loudspeaker, once asked for, also wins over headphones. So headphones, by cable or Bluetooth, are looked for first.
 * - Voices have a volume of their own, the one for calls, and hardly anybody knows it. If it is very low, it is turned up once.
 */
internal class Sound(context: Context) {
  private val manager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
  private val main = Handler(Looper.getMainLooper())
  private var on = false
  private var raised = false
  private var needed = false // somebody talks; in a quiet lobby Android may have its loudspeaker back

  private val devices = object : AudioDeviceCallback() {
    override fun onAudioDevicesAdded(added: Array<out AudioDeviceInfo>) = later()
    override fun onAudioDevicesRemoved(removed: Array<out AudioDeviceInfo>) = later()
  }
  private val again = Runnable { route() }
  private var watching: Any? = null // Android 12 and later: tells when another app or the system changes the way of the sound

  private fun later() {
    if (!needed) return
    main.removeCallbacks(again)
    main.postDelayed(again, 250) // a headset announces itself several times
  }

  /** A room with voices is open. */
  fun start() = main.post {
    if (on) return@post
    on = true
    raised = false
    manager.registerAudioDeviceCallback(devices, main)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val listener = AudioManager.OnCommunicationDeviceChangedListener { later() }
      manager.addOnCommunicationDeviceChangedListener({ main.post(it) }, listener)
      watching = listener
    }
    route()
  }

  /** Somebody starts to talk, or the app is back in front: make sure that they are heard. */
  fun keep() = main.post {
    needed = on
    route()
  }

  /** Nobody talks any more. */
  fun rest() = main.post { needed = false }

  fun stop() = main.post {
    if (!on) return@post
    on = false
    needed = false
    main.removeCallbacks(again)
    runCatching { manager.unregisterAudioDeviceCallback(devices) }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      (watching as? AudioManager.OnCommunicationDeviceChangedListener)?.let { runCatching { manager.removeOnCommunicationDeviceChangedListener(it) } }
      watching = null
      runCatching { manager.clearCommunicationDevice() }
    }
  }

  private fun route() {
    if (!on) return
    runCatching {
      if (manager.mode == AudioManager.MODE_IN_CALL || manager.mode == AudioManager.MODE_RINGTONE) return // a real phone call comes first
      if (manager.mode != AudioManager.MODE_IN_COMMUNICATION) manager.mode = AudioManager.MODE_IN_COMMUNICATION
      if (manager.isMicrophoneMute) manager.isMicrophoneMute = false
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val all = manager.availableCommunicationDevices
        val best = all.minByOrNull { rank(it.type) } ?: return
        if (manager.communicationDevice?.id != best.id) manager.setCommunicationDevice(best)
        if (best.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) raise()
      } else {
        @Suppress("DEPRECATION")
        if (manager.getDevices(AudioManager.GET_DEVICES_OUTPUTS).any { rank(it.type) in 0..3 }) {
          manager.isSpeakerphoneOn = false
          if (manager.isBluetoothScoAvailableOffCall && !manager.isBluetoothScoOn && !wired()) manager.startBluetoothSco()
        } else {
          manager.isSpeakerphoneOn = true
          raise()
        }
      }
    }
  }

  private fun wired() = manager.getDevices(AudioManager.GET_DEVICES_OUTPUTS).any { rank(it.type) in 0..1 }

  /** Headphones first, then the loudspeaker (it's a game at a table), and the earpiece only where there is nothing else. */
  private fun rank(type: Int) = when (type) {
    AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_WIRED_HEADPHONES -> 0
    AudioDeviceInfo.TYPE_USB_HEADSET -> 1
    AudioDeviceInfo.TYPE_BLUETOOTH_SCO, BLE_HEADSET -> 2
    HEARING_AID -> 3
    AudioDeviceInfo.TYPE_BUILTIN_SPEAKER -> 4
    AudioDeviceInfo.TYPE_BUILTIN_EARPIECE -> 6
    else -> 5
  }

  /** The volume for voices, if it is so low that nobody would hear them over a game. Once for a room: whoever turns it down again means it. */
  private fun raise() {
    if (raised) return
    raised = true
    val most = manager.getStreamMaxVolume(AudioManager.STREAM_VOICE_CALL)
    val good = ceil(most * GOOD).toInt()
    if (manager.getStreamVolume(AudioManager.STREAM_VOICE_CALL) < good) runCatching { manager.setStreamVolume(AudioManager.STREAM_VOICE_CALL, good, 0) }
  }

  /** From 0 to 1. */
  fun volume(): Double = manager.getStreamVolume(AudioManager.STREAM_VOICE_CALL).toDouble() / manager.getStreamMaxVolume(AudioManager.STREAM_VOICE_CALL)

  fun louder(volume: Double) {
    val most = manager.getStreamMaxVolume(AudioManager.STREAM_VOICE_CALL)
    runCatching { manager.setStreamVolume(AudioManager.STREAM_VOICE_CALL, Math.round(volume.coerceIn(0.0, 1.0) * most).toInt().coerceAtLeast(1), 0) }
  }

  /** 'speaker', 'headset' or 'earpiece'. */
  fun out(): String {
    val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) manager.communicationDevice?.type
    else @Suppress("DEPRECATION") if (manager.isSpeakerphoneOn) AudioDeviceInfo.TYPE_BUILTIN_SPEAKER else if (wired()) AudioDeviceInfo.TYPE_WIRED_HEADSET else null
    return when (type) {
      AudioDeviceInfo.TYPE_BUILTIN_SPEAKER -> "speaker"
      null, AudioDeviceInfo.TYPE_BUILTIN_EARPIECE -> "earpiece"
      else -> "headset"
    }
  }

  private companion object {
    const val GOOD = 0.7
    // Newer than the oldest Android this app runs on, so by number.
    const val HEARING_AID = 23
    const val BLE_HEADSET = 26
  }
}
