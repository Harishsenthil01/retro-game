// Who is there right now. A person is online while at least one phone of theirs has the app open and in front: not because the
// app is installed, and not because a phone in a pocket still has a connection. The app says which it is ('presence'); its
// connection has a heartbeat of 12 seconds (app.js), so a phone that vanishes without a word is noticed as well.
const CALM = 6000; // a short break of the internet, or a glance at another app, isn't announced

/**
 * phones (userId) → what each connected phone of a player says: { active, at }
 * playing (userId) → the id of the game they are in a running match of, or null
 * onChange (userId, now, before) : { online, playing }
 */
export class Presence {
  constructor({ phones, playing, onChange, calmMs = CALM }) {
    Object.assign(this, { phones, playing, onChange, calmMs });
    this.known = new Map(); // userId -> { online, playing }, as the others were told
    this.timers = new Map();
  }

  /** As it is at this moment. An app from before 2.4.0 doesn't say whether it is in front, so it counts as long as it is connected. */
  look(userId) {
    const online = this.phones(userId).some((p) => p.active !== false);
    return { online, playing: online ? this.playing(userId) : null };
  }

  /** As the others know it. */
  of(userId) {
    return this.known.get(userId) ?? { online: false, playing: null };
  }

  /** Something may have changed. Coming is told at once, going only when it lasts. */
  check(userId) {
    const now = this.look(userId);
    const was = this.of(userId);
    clearTimeout(this.timers.get(userId));
    this.timers.delete(userId);
    if (now.online === was.online && now.playing === was.playing) return;
    if (was.online && !now.online) {
      const timer = setTimeout(() => { this.timers.delete(userId); this.tell(userId); }, this.calmMs);
      timer.unref?.();
      this.timers.set(userId, timer);
    } else this.tell(userId);
  }

  tell(userId) {
    const now = this.look(userId);
    const was = this.of(userId);
    if (now.online === was.online && now.playing === was.playing) return;
    if (now.online) this.known.set(userId, now);
    else this.known.delete(userId);
    this.onChange(userId, now, was);
  }

  close() {
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
  }
}
