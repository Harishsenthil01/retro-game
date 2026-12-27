package com.rajarani.voicerelay

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** See Relay and Sound. */
class VoiceRelayModule : Module() {
  private var sound: Sound? = null

  override fun definition() = ModuleDefinition {
    Name("VoiceRelay")

    /** Opens the way to one player and returns the port on this phone that leads to them. */
    AsyncFunction("open") { url: String, token: String, peer: Int, line: Int -> Relay.open(url, token, peer, line) }

    Function("close") { peer: Int, line: Int -> Relay.close(peer, line) }

    /** Where voices come out, and how loud: 'start' with a room, 'keep' when somebody talks, 'rest' when it is quiet again, 'stop' at the end. */
    Function("sound") { what: String ->
      val it = sound ?: appContext.reactContext?.let { context -> Sound(context.applicationContext) }?.also { made -> sound = made }
      when (what) {
        "start" -> it?.start()
        "keep" -> it?.keep()
        "rest" -> it?.rest()
        "stop" -> it?.stop()
      }
      Unit
    }

    /** { volume: 0 to 1, out: 'speaker' | 'headset' | 'earpiece' } */
    Function("loudness") { sound?.let { mapOf("volume" to it.volume(), "out" to it.out()) } }

    Function("setLoudness") { volume: Double -> sound?.louder(volume) ?: Unit }

    OnDestroy {
      sound?.stop()
      Relay.closeAll()
    }
  }
}
