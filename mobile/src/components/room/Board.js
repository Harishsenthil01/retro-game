import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient as SvgGrad, Path, Polygon, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowRight, Check, Crown, Eye, EyeOff, Hourglass, Shuffle, WifiOff, X } from 'lucide-react-native';
import Text from '../../lib/Text';
import RoleCard, { CardLight, RoleChip, cardSize } from '../RoleCard';
import { Btn, TimerRing } from '../ui';
import Face from '../../platform/social/Face';
import { MissingPill } from '../../platform/missing/Missing';
import { MicButton, TalkBadge } from '../Voice';
import { Robot } from '../../platform/computer/Robot';
import { tr } from '../../platform/language';
import { ARROW_MS, MOVE_MS } from '../../games/raja-rani/moves';
import Fit from '../../lib/Fit';
import { shortName } from '../../platform/computer/AIPlayerFactory';
import { paletteOf, roleName } from '../../lib/roles';
import { hueFor, money } from '../../lib/format';
import { C, F } from '../../lib/theme';
import { bump, card, fail, success } from '../../lib/haptics';

export const MOVE_KINDS = new Set(['correct', 'forced', 'wrong', 'giveup', 'timeout']);
/** Nobody pointed at anybody: the clock ran out, or after too many wrong guesses the role shows itself. */
const NO_ARROW = new Set(['late', 'giveup']);
export const keyOf = (e) => `${e.at}-${e.kind}-${e.seekerId}-${e.accusedId}`;

/** Others sit from middle-left, over the top, to middle-right — clockwise from you at the bottom. */
function seatAngles(n) {
  if (n === 1) return [270];
  if (n === 2) return [205, 335];
  return Array.from({ length: n }, (_, i) => 165 + (i * 210) / (n - 1));
}

const STRIP = 27; // the name strip under a card
const LAP = 2; // and how far it lies over the card's lower edge: the amount above it stays free

/**
 * A phone turned sideways: the court stands in a curve round you, half of it left and half right of the panel with what is
 * happening, clockwise from you. Whoever is further out stands nearer to you, and the cards fan out like a hand. More than
 * three on a side stand in two rows.
 */
function sideways(n, w, h, meH) {
  const side = Math.ceil(n / 2);
  const rows = side > 3 ? 2 : 1;
  const cols = Math.ceil(side / rows);
  const pw = clamp(w * 0.31, 210, 270);
  const col = Math.min(124, (w - pw - 20) / 2 / cols);
  const high = rows === 1 ? Math.min(h - meH - 34, 190) : h - 86;
  const seatH = high / rows - (rows - 1) * 3;
  const bow = rows === 1 && cols > 1 ? Math.min(20, high * 0.12) : rows === 2 ? 5 : 0; // how much lower the next one out stands
  const cardH = Math.min(seatH - STRIP + LAP - 8 - bow * (cols - 1), (col - 14) * 1.406, 146);
  const seatW = col - 6;
  const full = cardH + STRIP - LAP;
  const at = (k, right) => { // k: 0 is the nearest to you, going clockwise on the left
    const row = rows - 1 - Math.floor(k / cols);
    const inRow = Math.min(cols, side - Math.floor(k / cols) * cols);
    const i = row === rows - 1 ? k % cols : k - cols;
    const spare = ((w - pw) / 2 - 10 - col * cols) / 2; // in the middle of their side
    const x = 6 + spare + col * (i + 0.5 + (cols - inRow) / 2);
    const out = cols - 1 - i;
    const lean = 2.5 + out * 3;
    return { x: right ? w - x : x, y: 8 + full / 2 + row * (full + 6) + out * bow, lean: right ? lean : -lean };
  };
  const right = n - side;
  return { pw, cardH, seatW, seatH: full, bottom: 8 + rows * (full + 6) + bow * (cols - 1), seats: [...Array.from({ length: side }, (_, k) => at(k, false)), ...Array.from({ length: right }, (_, k) => at(right - 1 - k, true))] };
}

/** On a phone turned sideways an arrow runs under the cards and the panel, so it never crosses what there is to read. */
function under(a, b, floor) {
  const cross = Math.abs(a.x - b.x) > 230;
  return curve(a, { x: (a.x + b.x) / 2, y: a.up || b.up ? Math.min(a.y, b.y) + 26 : cross ? floor * 2 - (a.y + b.y) / 2 : Math.max(a.y, b.y) + 30 }, b);
}

/** A curved arrow between two points, bowed outward so it goes around the centre panel. */
function arc(a, b, c, inset) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const s = { x: a.x + (dx / len) * inset, y: a.y + (dy / len) * inset };
  const e = { x: b.x - (dx / len) * inset, y: b.y - (dy / len) * inset };
  const mid = { x: (s.x + e.x) / 2, y: (s.y + e.y) / 2 };
  let ox = mid.x - c.x;
  let oy = mid.y - c.y;
  let ol = Math.hypot(ox, oy);
  if (ol < 30) {
    ox = -dy / len; // straight across the middle: bow to one side
    oy = dx / len;
    ol = 1;
  }
  const bow = Math.min(len * 0.32, 110);
  return curve(s, { x: mid.x + (ox / ol) * bow, y: mid.y + (oy / ol) * bow }, e);
}

function curve(s, q, e) {
  let length = 0;
  let prev = s;
  for (let i = 1; i <= 16; i++) {
    const t = i / 16;
    const p = { x: (1 - t) ** 2 * s.x + 2 * (1 - t) * t * q.x + t * t * e.x, y: (1 - t) ** 2 * s.y + 2 * (1 - t) * t * q.y + t * t * e.y };
    length += Math.hypot(p.x - prev.x, p.y - prev.y);
    prev = p;
  }
  const ang = Math.atan2(e.y - q.y, e.x - q.x);
  const h = 11;
  const head = [
    [e.x + Math.cos(ang) * 4, e.y + Math.sin(ang) * 4],
    [e.x - Math.cos(ang - 0.45) * h, e.y - Math.sin(ang - 0.45) * h],
    [e.x - Math.cos(ang + 0.45) * h, e.y - Math.sin(ang + 0.45) * h],
  ].map((p) => p.join(',')).join(' ');
  return { d: `M ${s.x} ${s.y} Q ${q.x} ${q.y} ${e.x} ${e.y}`, length, head };
}

const TONE = { gold: C.gold2, good: C.good, bad: C.bad };

const SIZES = {
  compact: { seatW: 100, seatH: 106, me: 90, meH: 118 },
  tall: { seatW: 104, seatH: 122, me: 122, meH: 156 },
  wide: { seatW: 150, seatH: 168, me: 140, meH: 172 },
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** A card of this height, in the unit cards are drawn in. */
const emOf = (height) => height / 9;

export default function Board({ room, onPick, aimId, serverNow, hideMine, onToggleHide, onAnimating, onPlayed, onItsMe, corner, local = false }) {
  const r = room.round;
  const deck = r.deck;
  const byId = useMemo(() => new Map(room.players.map((p) => [p.userId, p])), [room.players]);
  const done = r.phase === 'done';
  // Pass & Play (local): one shared phone, so whoever's turn it is plays; nobody's hidden card is shown.
  const unknown = local && r.secret; // the turn is with somebody who hasn't said yet that it's them
  const amSeeker = !done && r.phase === 'seeking' && (local ? !unknown : r.seekerId === room.me);
  const [size, setSize] = useState(null);
  const [anim, setAnim] = useState(null);
  const queue = useRef([]);
  const playing = useRef(false);
  const seen = useRef(null);
  const timers = useRef([]);
  const draw = useRef(new Animated.Value(0)).current;
  const fly = useRef(new Animated.Value(0)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const needle = useRef(new Animated.Value(0)).current;
  const needleXY = useRef(new Animated.ValueXY()).current;
  const needleAt = useRef(null);
  const [drawn, setDrawn] = useState(0); // arrow progress, mirrored into state so it works on every platform
  useEffect(() => {
    const id = draw.addListener(({ value }) => setDrawn(value));
    return () => draw.removeListener(id);
  }, [draw]);

  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 750, useNativeDriver: true, easing: Easing.inOut(Easing.quad) }),
      Animated.timing(pulse, { toValue: 0, duration: 750, useNativeDriver: true, easing: Easing.inOut(Easing.quad) }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  useEffect(() => { if (amSeeker) bump(); }, [amSeeker]);

  // ---- geometry
  const w = size?.w ?? 0;
  const h = size?.h ?? 0;
  const land = w > h * 1.3 && h < 600; // a phone turned sideways
  const iAmSeated = !local && r.seats.includes(room.me);
  const startAt = Math.max(0, r.seats.indexOf(room.me));
  const ordered = [...r.seats.slice(startAt), ...r.seats.slice(0, startAt)];
  const others = iAmSeated ? ordered.slice(1) : ordered;
  const S = w >= 600 ? SIZES.wide : h >= 600 ? SIZES.tall : SIZES.compact;
  const meH = local || !iAmSeated ? 0 : land ? clamp(h * 0.36, 102, 136) : S.meH;
  const flat = land ? sideways(others.length, w, h, meH) : null;
  const seatW = flat?.seatW ?? S.seatW;
  const seatH = flat?.seatH ?? S.seatH;
  const cardH = flat?.cardH ?? Math.min(S.seatH - STRIP + LAP, (S.seatW - 12) * 1.406);
  const meCardH = land ? meH - 8 : S.me;
  // the panel in the middle: what is happening, and the clock
  const pw = flat?.pw ?? clamp(w - 2 * S.seatW - 6, 160, 300);
  const ph = land ? clamp(h - meH - 46, 128, 176) : clamp((h - meH) * 0.42, 150, 196);
  const small = ph < 142 || pw < 190; // only what matters now
  const center = land ? { x: w / 2, y: 6 + ph / 2 } : local ? { x: w / 2, y: h / 2 } : { x: w / 2, y: Math.max(S.seatH, (h - meH) * 0.56) };
  const rx = Math.max(60, w / 2 - S.seatW / 2 - 2);
  const ry = Math.max(60, (local ? h / 2 : center.y) - S.seatH / 2 - 2);
  const angles = local ? others.map((_, i) => 90 + (i * 360) / others.length) : seatAngles(others.length);
  const layout = others.map((uid, i) => {
    if (flat) return { uid, ...flat.seats[i] };
    const a = (angles[i] * Math.PI) / 180;
    return { uid, x: center.x + rx * Math.cos(a), y: center.y + ry * Math.sin(a) };
  });
  if (iAmSeated) layout.unshift({ uid: room.me, x: w / 2, y: h - meH / 2, me: true });
  const pos = new Map(layout.map((s) => [s.uid, s]));
  const point = useCallback((uid) => pos.get(uid) ?? center, [pos, center]);

  // ---- move animations: play each new move in order, one at a time
  const playNext = useCallback(() => {
    const ev = queue.current.shift();
    if (!ev) {
      playing.current = false;
      setAnim(null);
      return;
    }
    playing.current = true;
    if (NO_ARROW.has(ev.kind)) {
      setAnim({ ev, stage: 'result' });
      onPlayed?.([keyOf(ev)]);
      if (ev.kind === 'late' && ev.seekerId === room.me) fail();
      if (ev.kind === 'giveup' && ev.accusedId === room.me) success();
      timers.current.push(setTimeout(playNext, MOVE_MS[ev.kind]));
      return;
    }
    setAnim({ ev, stage: 'arrow' });
    draw.setValue(0);
    fly.setValue(0);
    Animated.timing(draw, { toValue: 1, duration: ARROW_MS, useNativeDriver: false, easing: Easing.out(Easing.cubic) }).start();
    timers.current.push(setTimeout(() => {
      setAnim((a) => (a && a.ev === ev ? { ...a, stage: 'result' } : a));
      onPlayed?.([keyOf(ev)]); // the message strip may now tell everyone how it went
      const involved = ev.seekerId === room.me || ev.accusedId === room.me;
      if (ev.kind === 'wrong') {
        if (involved) fail();
        shake.setValue(0);
        Animated.sequence([0, 1, -1, 1, -1, 0].map((v) => Animated.timing(shake, { toValue: v, duration: 60, useNativeDriver: true }))).start();
        if (ev.rule === 'swap') card();
        if (ev.rule === 'swap') Animated.timing(fly, { toValue: 1, duration: 760, useNativeDriver: true, easing: Easing.inOut(Easing.cubic) }).start();
      } else if (involved) success();
    }, ARROW_MS));
    timers.current.push(setTimeout(playNext, MOVE_MS[ev.kind] ?? 1600));
  }, [draw, fly, shake, room.me, onPlayed]);

  // Before the new state is painted: the arrow comes first, and only then what it has led to.
  useLayoutEffect(() => {
    if (!seen.current || seen.current.round !== r.number) {
      seen.current = { round: r.number, keys: new Set(r.log.map(keyOf)) }; // never replay history on load
      onPlayed?.(r.log.map(keyOf));
      return;
    }
    const fresh = r.log.filter((e) => !seen.current.keys.has(keyOf(e)));
    fresh.forEach((e) => seen.current.keys.add(keyOf(e)));
    const moves = fresh.filter((e) => (MOVE_KINDS.has(e.kind) && e.accusedId != null) || e.kind === 'late');
    const rest = fresh.filter((e) => !moves.includes(e));
    if (rest.length) onPlayed?.(rest.map(keyOf));
    if (!moves.length) return;
    queue.current.push(...moves);
    // Far behind (skipped ahead, or back from another app): only the latest move is still worth an arrow.
    if (queue.current.length > 2) onPlayed?.(queue.current.splice(0, queue.current.length - 1).map(keyOf));
    if (!playing.current) playNext();
  }, [r.log, r.number, playNext, onPlayed]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => { onAnimating?.(!!anim); }, [anim, onAnimating]);

  const ev = anim?.ev;
  const isSwap = ev?.kind === 'wrong' && ev.rule === 'swap';
  const hideCard = (uid) => isSwap && anim.stage === 'result' && (uid === ev.seekerId || uid === ev.accusedId);
  // Until the arrow lands, keep the old look: accused face down, swapped cards hidden from view.
  const holdDown = (uid) => ev && anim.stage === 'arrow' && (uid === ev.accusedId || (isSwap && uid === ev.seekerId));
  const shuffling = ev?.kind === 'wrong' && ev.rule === 'reshuffle' && anim.stage === 'result';
  const evTone = !ev ? 'gold' : ev.kind === 'wrong' || ev.kind === 'late' ? 'bad' : 'good';
  const arrowTone = anim?.stage === 'arrow' ? 'gold' : evTone; // keep the suspense until the arrow lands
  const shownSeeker = anim?.stage === 'arrow' ? ev.seekerId : r.seekerId;

  // The pointer on the panel moves round to whoever's turn it is (the accused while a move plays).
  const pointAt = anim ? ev.accusedId ?? ev.seekerId : shownSeeker;
  const pointTo = pos.get(pointAt);
  const targetDeg = size && pointTo ? (Math.atan2(pointTo.y - center.y, pointTo.x - center.x) * 180) / Math.PI : null;
  const rad = ((targetDeg ?? 0) * Math.PI) / 180;
  const reach = Math.min((pw / 2 + 10) / Math.max(0.001, Math.abs(Math.cos(rad))), (ph / 2 + 10) / Math.max(0.001, Math.abs(Math.sin(rad))));
  const tip = { x: Math.cos(rad) * reach, y: Math.sin(rad) * reach };
  useEffect(() => {
    if (targetDeg === null) return;
    const first = needleAt.current === null;
    let next = targetDeg;
    while (!first && next - needleAt.current > 180) next -= 360; // take the short way round
    while (!first && next - needleAt.current < -180) next += 360;
    needleAt.current = next;
    if (first) { needle.setValue(next); needleXY.setValue(tip); return; }
    Animated.parallel([Animated.spring(needle, { toValue: next, useNativeDriver: true, friction: 7, tension: 50 }), Animated.spring(needleXY, { toValue: tip, useNativeDriver: true, friction: 7, tension: 50 })]).start();
  }, [targetDeg, tip.x, tip.y, needle]); // eslint-disable-line react-hooks/exhaustive-deps
  const inset = cardH * 0.5;
  const foot = (uid) => { // where an arrow touches somebody when the phone lies sideways
    const q = point(uid);
    return q.me ? { x: q.x, y: q.y - meCardH / 2 - 5, up: true } : { x: q.x, y: q.y + seatH / 2 + 3 };
  };
  const arrow = (a, b) => (flat ? under(foot(a), foot(b), Math.max(flat.bottom, center.y + ph / 2) + 12) : arc(point(a), point(b), center, inset));
  const aim = amSeeker && !anim && aimId && pos.has(aimId) ? arrow(local ? r.seekerId : room.me, aimId) : null;
  const evArc = anim && size && !NO_ARROW.has(ev.kind) && ev.accusedId != null ? arrow(ev.seekerId, ev.accusedId) : null;

  // ---- centre panel
  const seekerRole = deck[done ? deck.length - 1 : r.step];
  const target = r.targetRole !== null ? deck[r.targetRole] : null;
  const seeker = byId.get(r.seekerId);
  const name = (id) => (id === room.me && !local ? tr('common.you') : byId.get(id)?.username ?? tr('common.someone'));
  const longName = (local || !amSeeker) && seeker?.username.length > 10;
  const gone = seeker?.missing ?? null; // the table waits for them
  const cfg = room.game.config;
  const centreRole = anim ? deck[ev.kind === 'late' ? ev.seekerRole : ev.targetRole] : target ?? seekerRole;
  const tone = anim?.stage === 'result' ? TONE[evTone] : paletteOf(centreRole).main;

  const seekerName = seeker?.username ?? tr('raja.board.seeker');
  const thinks = room.thinking != null && room.thinking === seeker?.userId; // a computer's turn
  let stage;
  if (anim && anim.stage === 'result') stage = <Outcome ev={ev} deck={deck} name={name} small={small} over={done} />;
  else if (anim) {
    stage = (
      <View style={st.stage}>
        <Fit style={[st.big, name(ev.seekerId).length > 12 && { fontFamily: F.uiX }]} min={0.5}>{name(ev.seekerId)}</Fit>
        <Text style={st.small}>{tr('raja.board.points', { you: ev.seekerId === room.me })}</Text>
        <Fit style={[st.big, name(ev.accusedId).length > 12 && { fontFamily: F.uiX }]} min={0.5}>{name(ev.accusedId)}</Fit>
      </View>
    );
  } else if (done) {
    stage = (
      <View style={st.stage}>
        <Crown size={24} color={C.gold2} />
        <Text style={st.big}>{tr('raja.board.over')}</Text>
        <Text style={st.small}>{tr('raja.board.over.text')}</Text>
      </View>
    );
  } else if (r.phase === 'seeking' && target) {
    stage = (
      <View style={st.stage}>
        <View style={st.hunt}>
          {!small && <RoleChip role={seekerRole} small />}
          {!small && <ArrowRight size={16} color={C.gold2} strokeWidth={2.6} />}
          <RoleChip role={target} small mark="?" />
        </View>
        {unknown ? (
          <>
            <Text style={[st.who, { color: C.gold2 }]} numberOfLines={2}>{tr('raja.board.take', { role: roleName(seekerRole) })}</Text>
            <Btn size="sm" title={tr('raja.board.itsMe', { role: roleName(seekerRole) })} onPress={onItsMe} />
          </>
        ) : r.secret ? (
          <View style={{ alignItems: 'center', maxWidth: '100%' }}>
            <Text style={[st.who, amSeeker && { color: C.gold2 }]} numberOfLines={2}>{amSeeker ? (small ? tr('common.yourTurn') : tr('raja.board.yourTurn', { role: roleName(target) })) : tr('raja.board.secret', { role: roleName(seekerRole) })}</Text>
            {!small && <Text style={st.small} numberOfLines={2}>{tr(amSeeker ? 'raja.board.secret.me' : 'raja.board.secret.text')}</Text>}
          </View>
        ) : gone && !amSeeker ? (
          <View style={{ alignItems: 'center', maxWidth: '100%' }}>
            <Text style={st.who} numberOfLines={2}>{tr('common.missing.wait', { name: seekerName })}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><WifiOff size={11} color={C.muted} /><Text style={st.small}>{tr(`common.missing.${gone.why}`)}</Text></View>
          </View>
        ) : longName ? ( // it gets a line of its own
          <View style={{ alignItems: 'center', maxWidth: '100%' }}>
            <Fit style={[st.who, amSeeker && { color: C.gold2 }]}>{seeker.username}</Fit>
            {!small && <Text style={[st.who, amSeeker && { color: C.gold2 }]}>{amSeeker ? tr('raja.board.tapThe', { role: roleName(target) }) : thinks ? tr('computer.thinking') : tr('raja.board.isHunting')}</Text>}
          </View>
        ) : <Text style={[st.who, amSeeker && { color: C.gold2 }]} numberOfLines={small ? 1 : 2}>
          {amSeeker
            ? (local ? (small ? seekerName : tr('raja.board.localTurn', { name: seekerName, role: roleName(target) })) : small ? tr('common.yourTurn') : tr('raja.board.yourTurn', { role: roleName(target) }))
            : small ? seekerName : thinks ? tr('computer.thinking.who', { name: seekerName }) : tr('raja.board.hunting', { name: seekerName })}
        </Text>}
        {cfg.turnSeconds > 0 && <TimerRing deadline={r.turnDeadline} total={cfg.turnSeconds} serverNow={serverNow} size={small ? 32 : 40} />}
      </View>
    );
  } else stage = <View style={st.stage}><Text style={st.small}>{tr('raja.board.dealing')}</Text></View>;

  return (
    <View style={{ flex: 1 }} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setSize((o) => (o && Math.abs(o.w - width) < 1 && Math.abs(o.h - height) < 1 ? o : { w: width, h: height })); }}>
      {size && (
        <>
          {/* the panel in the middle, with a pointer to whose turn it is */}
          {targetDeg !== null && (
            <Animated.View pointerEvents="none" style={[st.needleBox, { left: center.x - 13, top: center.y - 13, transform: [{ translateX: needleXY.x }, { translateY: needleXY.y }, { rotate: needle.interpolate({ inputRange: [-720, 720], outputRange: ['-720deg', '720deg'] }) }] }]}>
              <View style={[st.needle, { borderLeftColor: anim ? TONE[arrowTone] : C.gold2 }]} />
            </Animated.View>
          )}
          <Animated.View
            style={[st.center, { width: pw, height: ph, left: center.x - pw / 2, top: center.y - ph / 2, shadowColor: tone },
              { transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, amSeeker && !anim ? 1.02 : 1] }) }] }]}
          >
            <LinearGradient colors={['#fff3c4', '#e0a02c', '#8d560f', '#f0c04c', '#a96a14']} locations={[0, 0.22, 0.5, 0.74, 1]} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={st.gilt}>
              <LinearGradient colors={['#4a1f92', '#2a1060', '#170733']} style={st.centerFill}>
                <View style={[st.trim, { borderColor: tone }]} pointerEvents="none" />
                {STUDS.map((at, i) => <View key={i} pointerEvents="none" style={[st.stud, at]} />)}
                {stage}
              </LinearGradient>
            </LinearGradient>
          </Animated.View>

          {/* arrows between seats */}
          <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Defs>
              <SvgGrad id="aimg" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor="#fff0b8" />
                <Stop offset="1" stopColor="#e9b949" />
              </SvgGrad>
            </Defs>
            {aim && (
              <>
                <Path d={aim.d} stroke="url(#aimg)" strokeWidth={3.5} strokeDasharray="2 9" strokeLinecap="round" fill="none" />
                <Polygon points={aim.head} fill={C.gold2} />
              </>
            )}
            {evArc && (
              <>
                <Path
                  d={evArc.d}
                  stroke={TONE[arrowTone]}
                  strokeWidth={5}
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={`${evArc.length} ${evArc.length}`}
                  strokeDashoffset={evArc.length * (1 - drawn)}
                />
                {anim.stage === 'result' && <Polygon points={evArc.head} fill={TONE[arrowTone]} />}
              </>
            )}
          </Svg>

          {/* seats */}
          {layout.map((s) => {
            const p = byId.get(s.uid);
            if (!p) return null;
            const revealedIdx = r.revealed[s.uid];
            let revealed = revealedIdx !== undefined;
            if (holdDown(s.uid)) revealed = false;
            const isMe = s.uid === room.me;
            const masked = isMe && isSwap && holdDown(s.uid);
            const role = revealed ? deck[revealedIdx] : isMe && r.myRole !== null ? deck[r.myRole] : null;
            const faceDown = !revealed && (masked || !(isMe && !hideMine));
            const pickable = amSeeker && !anim && r.candidates.includes(s.uid);
            const isSeeker = !done && s.uid === shownSeeker;
            const cleared = r.cleared.includes(s.uid);
            const away = !p.online || p.left;
            const hit = ev && s.uid === ev.accusedId && anim.stage === 'result';
            const ring = hit ? TONE[evTone] : isSeeker ? C.gold2 : aimId === s.uid && amSeeker ? C.gold2 : revealed ? paletteOf(deck[revealedIdx]).main : 'rgba(233,185,73,0.45)';
            const penalty = ev?.kind === 'wrong' && ev.rule === 'penalty' && s.uid === ev.seekerId && anim.stage === 'result';
            const shuffle = shuffling && !revealed && !isSeeker;

            const lit = isSeeker && !hit;
            const strip = (
              <Animated.View style={[st.strip, { maxWidth: isMe ? 118 : seatW + 5, borderColor: ring }, !isMe && seatW < 108 && { paddingRight: 6, gap: 4 }, lit && st.stripLit, hit && { backgroundColor: evTone === 'bad' ? '#7a1f35' : '#14633f' }, hit && { transform: [{ translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-6, 6] }) }] }]}>
                <View style={{ width: FACE, height: FACE }}>
                  {p.computer ? <View style={{ opacity: away ? 0.55 : 1 }}><Robot hue={p.hue} size={FACE} /></View> : (
                    <LinearGradient colors={[`hsl(${hueFor(p.username)},70%,62%)`, `hsl(${(hueFor(p.username) + 40) % 360},65%,38%)`]} style={[st.face, { borderRadius: FACE, opacity: away ? 0.55 : 1 }]}>
                      <Text style={[st.initial, { fontSize: FACE * 0.5 }]}>{p.username.slice(0, 1).toUpperCase()}</Text>
                      <Face name={p.username} size={FACE} />
                    </LinearGradient>
                  )}
                  {!p.computer && (p.missing ? <MissingPill missing={p.missing} size={FACE} /> : <View style={[st.dot, { backgroundColor: away ? '#6b6284' : C.good }]} />)}
                </View>
                <View style={{ flexShrink: 1, minWidth: 0 }}><Fit style={[st.name, lit && { color: C.goldInk }, cleared && { color: C.faint, textDecorationLine: 'line-through' }]} min={0.62}>{isMe ? tr('common.you') : seatW < 108 ? shortName(p.username) : p.username}</Fit></View>
              </Animated.View>
            );
            const tall = isMe ? meCardH : cardH;
            const card = (
              <Animated.View style={[{ opacity: hideCard(s.uid) ? 0 : cleared ? 0.5 : 1 }, shuffle && { transform: [{ rotate: shake.interpolate({ inputRange: [-1, 1], outputRange: ['-8deg', '8deg'] }) }] }]}>
                {isSeeker && <Animated.View style={{ position: 'absolute', opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) }}><CardLight h={tall} /></Animated.View>}
                {(isSeeker || pickable) && <Animated.View style={[st.glow, { borderRadius: tall * 0.085, borderColor: isSeeker ? '#ffe9a8' : 'rgba(255,226,150,0.9)', opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }]} />}
                <RoleCard role={role} rank={role ? deck.indexOf(role) + 1 : undefined} size={emOf(tall)} faceDown={faceDown} showAmount={!faceDown} />
              </Animated.View>
            );
            const fine = penalty && <Text style={[st.penalty, !isMe && { position: 'absolute', top: cardH * 0.4, zIndex: 5 }]}>−{money(ev.penalty)}</Text>;

            if (isMe) {
              return (
                <View key={s.uid} style={[st.me, { top: s.y - meH / 2, height: meH, width: w }]} pointerEvents="box-none">
                  <View style={{ alignItems: 'center', gap: 5, width: 118 }}>
                    <TalkBadge userId={s.uid} />
                    {strip}
                    {!revealed && !faceDown && role && <Text style={st.only}>{tr('raja.board.only')}</Text>}
                  </View>
                  <View>
                    {card}
                    {role && !revealed && (
                      <Pressable onPress={onToggleHide} style={st.eye} accessibilityLabel={tr(hideMine ? 'raja.board.show' : 'raja.board.hide')} hitSlop={8}>
                        {hideMine ? <Eye size={15} color={C.text} /> : <EyeOff size={15} color={C.text} />}
                      </Pressable>
                    )}
                  </View>
                  <View style={{ width: 118, alignItems: 'flex-start', paddingLeft: 10, gap: 4 }}>
                    <MicButton room={room} size={S === SIZES.compact ? 46 : 52} />
                    {fine}
                  </View>
                </View>
              );
            }
            return (
              <Pressable
                key={s.uid}
                disabled={!pickable}
                onPress={() => onPick(p)}
                style={[st.seat, { width: seatW, height: seatH, left: s.x - seatW / 2, top: s.y - seatH / 2 }]}
                accessibilityRole="button"
                accessibilityLabel={pickable ? tr('raja.board.accuse', { name: p.username }) : [p.username, revealed && roleName(role)].filter(Boolean).join(', ')}
                accessibilityState={{ disabled: !pickable }}
              >
                <View style={s.lean ? { transform: [{ rotate: `${s.lean}deg` }] } : undefined}>{card}</View>
                <View style={{ marginTop: -LAP, maxWidth: seatW + 5 }}>{strip}</View>
                <TalkBadge userId={s.uid} style={[st.talk, { left: seatW / 2 + cardH * 0.36 - 12 }]} />
                {fine}
              </Pressable>
            );
          })}

          {land && corner ? <View style={[st.corner, { width: clamp(w / 2 - (local ? 150 : 166), 170, 290) }]}>{corner}</View> : null}

          {/* swap: the two cards fly past each other */}
          {isSwap && anim.stage === 'result' && [[ev.seekerId, ev.accusedId], [ev.accusedId, ev.seekerId]].map(([a, b], i) => {
            const pa = point(a);
            const pb = point(b);
            const c = cardSize(emOf(cardH));
            const lift = i ? 36 : -36;
            const ya = pa.y - (pa.me ? 0 : (STRIP - LAP) / 2); // from card to card: the names stay free
            const yb = pb.y - (pb.me ? 0 : (STRIP - LAP) / 2);
            return (
              <Animated.View
                key={i}
                pointerEvents="none"
                style={{
                  position: 'absolute', left: 0, top: 0, zIndex: 20,
                  transform: [
                    { translateX: fly.interpolate({ inputRange: [0, 1], outputRange: [pa.x - c.w / 2, pb.x - c.w / 2] }) },
                    { translateY: fly.interpolate({ inputRange: [0, 0.5, 1], outputRange: [ya - c.h / 2, (ya + yb) / 2 - c.h / 2 + lift, yb - c.h / 2] }) },
                    { rotate: fly.interpolate({ inputRange: [0, 1], outputRange: [`${pa.lean ?? 0}deg`, `${(i ? -360 : 360) + (pb.lean ?? 0)}deg`] }) },
                    { scale: fly.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.35, 1] }) },
                  ],
                }}
              >
                <RoleCard size={emOf(cardH)} faceDown />
              </Animated.View>
            );
          })}
        </>
      )}
    </View>
  );
}

function Outcome({ ev, deck, name, small, over }) {
  if (ev.kind === 'late') {
    return (
      <View style={st.stage}>
        <View style={[st.badge, small && st.badgeSmall, { backgroundColor: C.bad }]}><Hourglass size={small ? 13 : 18} color="#fff" strokeWidth={2.8} /></View>
        <Text style={[st.big, { color: C.bad }]}>{tr('raja.out.late')}</Text>
        <Text style={st.small} numberOfLines={3}>{over ? tr('raja.out.late.over') : tr('raja.out.late.text', { role: roleName(deck[ev.targetRole]) })}</Text>
      </View>
    );
  }
  const target = deck[ev.targetRole];
  const who = { name: name(ev.accusedId), you: name(ev.accusedId) === tr('common.you') };
  if (ev.kind === 'wrong') {
    const Icon = ev.rule === 'reshuffle' ? Shuffle : X;
    return (
      <View style={st.stage}>
        <View style={[st.badge, small && st.badgeSmall, { backgroundColor: C.bad }]}><Icon size={small ? 14 : 20} color="#fff" strokeWidth={3} /></View>
        <Text style={[st.big, { color: C.bad }]}>{tr(ev.cause === 'timeout' ? 'raja.out.wrongLate' : 'raja.out.wrong')}</Text>
        <Text style={st.small} numberOfLines={3}>
          {ev.rule === 'swap' ? tr('raja.out.swap', { ...who, role: roleName(deck[ev.seekerRole]) })
            : ev.rule === 'reshuffle' ? tr('raja.out.reshuffled') : tr('raja.out.pays', { name: name(ev.seekerId), money: money(ev.penalty) })}
        </Text>
      </View>
    );
  }
  return (
    <View style={st.stage}>
      <View style={[st.badge, small && st.badgeSmall, { backgroundColor: C.good }]}><Check size={small ? 14 : 20} color="#fff" strokeWidth={3} /></View>
      <Text style={[st.big, { color: C.good }]}>{tr(ev.kind === 'giveup' || ev.kind === 'timeout' ? 'raja.out.revealed' : ev.kind === 'forced' ? 'raja.out.caught' : 'raja.out.correct')}</Text>
      <Text style={st.small} numberOfLines={2}>{tr('raja.out.is', { ...who, role: roleName(target) })}</Text>
    </View>
  );
}

const FACE = 21; // the picture on a name strip
const STUDS = [{ top: 2.5, left: '50%', marginLeft: -4.5 }, { bottom: 2.5, left: '50%', marginLeft: -4.5 }, { left: 2.5, top: '50%', marginTop: -4.5 }, { right: 2.5, top: '50%', marginTop: -4.5 }];
const st = StyleSheet.create({
  center: { position: 'absolute', borderRadius: 18, shadowOpacity: 0.6, shadowRadius: 18, shadowOffset: { width: 0, height: 0 }, elevation: 10 },
  gilt: { flex: 1, borderRadius: 18, padding: 3.5 },
  centerFill: { flex: 1, borderRadius: 15, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', paddingHorizontal: 15, paddingVertical: 11, borderWidth: 1, borderColor: '#1a0a05' },
  trim: { position: 'absolute', left: 6, right: 6, top: 6, bottom: 6, borderRadius: 10, borderWidth: 1.2, opacity: 0.75 },
  stud: { position: 'absolute', width: 9, height: 9, backgroundColor: '#f3c653', borderWidth: 1, borderColor: '#5e3005', transform: [{ rotate: '45deg' }] },
  needleBox: { position: 'absolute', width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
  needle: { width: 0, height: 0, borderTopWidth: 10, borderBottomWidth: 10, borderLeftWidth: 15, borderTopColor: 'transparent', borderBottomColor: 'transparent' },
  strip: { height: STRIP, flexDirection: 'row', alignItems: 'center', gap: 5, paddingLeft: 3, paddingRight: 9, borderRadius: STRIP / 2, borderWidth: 1.5, backgroundColor: '#231046', shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 9 },
  stripLit: { backgroundColor: C.gold2, borderColor: '#fff6d8' },
  name: { fontFamily: F.uiX, fontSize: 13.5, lineHeight: 18, color: C.text },
  corner: { position: 'absolute', left: 6, bottom: 6 },
  stage: { alignItems: 'center', gap: 7, maxWidth: '100%' },
  hunt: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  who: { fontFamily: F.display, fontSize: 16, lineHeight: 21, color: C.text, textAlign: 'center' },
  big: { fontFamily: F.display, fontSize: 19, lineHeight: 24, color: C.text, textAlign: 'center', maxWidth: '100%' },
  small: { fontFamily: F.uiBold, fontSize: 13.5, lineHeight: 18, color: '#d9ccf5', textAlign: 'center' },
  badge: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  badgeSmall: { width: 26, height: 26 },
  seat: { position: 'absolute', alignItems: 'center' },
  face: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', top: -3, left: -3, right: -3, bottom: -3, borderWidth: 2.5 },
  initial: { fontFamily: F.displayX, color: '#fff', textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: 4 },
  dot: { position: 'absolute', right: -1, bottom: -1, width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: '#1a0838' },
  me: { position: 'absolute', left: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  only: { fontFamily: F.numSemi, fontSize: 11, letterSpacing: 0.8, textTransform: 'uppercase', color: C.gold2 },
  eye: { position: 'absolute', top: -8, right: -14, width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(40,16,84,0.95)', borderWidth: 1, borderColor: C.line2 },
  talk: { position: 'absolute', top: -5 },
  penalty: { fontFamily: F.num, fontSize: 19, color: '#ff9c9c', textShadowColor: 'rgba(0,0,0,0.9)', textShadowRadius: 5 },
});
