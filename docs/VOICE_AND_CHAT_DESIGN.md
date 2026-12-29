# Voices and messages

## Voices

WebRTC, encrypted from phone to phone. Three ways, tried in this order:

1. **Directly** between the phones.
2. **Over Cloudflare's service** (TURN), if its two keys are set.
3. **Over our server** (`/voice`): it passes the encrypted packets on and can't listen. At most `VOICE_GB` a month.

Socket.IO only introduces the phones to each other. The server lets two phones talk only if both sit in the same room; a private talk goes to that one phone and to nobody else. For the way over the server the app gets a token of its own that is good for nothing else. Nothing is recorded.

**LiveKit isn't used.** Its free plan ends after about 16 hours of play a month for all players together, and it can't run on Render. The numbers: [TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md#3-voices-why-not-livekit). It becomes interesting with many listeners, such as spectators. Then the server would hand out tokens at `/api/voice/ways`, with `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` only on the server, and `mobile/src/platform/voice/` would get a second line next to the present one.

## Private messages

Between friends, in `server/src/chat/` and `mobile/src/app/(app)/chat/`.

- **Kept for 24 hours**, then nobody is shown them any more, and shortly after they are out of the database as well.
- Up to 500 characters. Every message has a number from the phone, so one sent twice over a bad line is there once.
- What couldn't be sent stays on the screen, with "Not sent. Tap to try again."
- Whoever isn't in the app gets a notification without the words themselves (when notifications are set up).
- Only friends. Blocked, no longer friends, or messages switched off in the settings: refused, and the app says why.
- Rude words are covered (`words.js`; more with `BLOCKED_WORDS`). A long press reports a message; the people in charge get exactly that one.
- Encrypted on the way, but not end to end: the server can read them. The privacy page says so.

## Table talk

At the table of every online room: eight ready-made sentences that everybody reads in their own language, or up to 200 characters. A message shows for a moment beside the button. The last 60 are kept with the room and go with it. Whoever has blocked somebody doesn't see what they write.
