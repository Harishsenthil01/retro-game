// Cricket Cards, as Retro Game sees it. It is played at the table of WWE Cards: the same rules, clocks and rooms
// (games/wwe/), with cricketers and their real figures. See docs/cricket-cards-plan.md.

import express from 'express';
import { createGameStore } from '../../platform/gameStore.js';
import { LIMITS, ROOM_RULES, defaultConfig } from '../wwe/config.js';
import { WweRooms } from '../wwe/rooms.js';
import { numbers } from '../wwe/record.js';
import { tableOf } from '../wwe/play.js';
import { photoRoute, tableEvents, tableRoutes, tableSummary } from '../wwe/table.js';
import { COUNTRIES, FORMATS, ROLES, TEAMS, formatOf } from './formats.js';
import { SET_LIMITS, createSetStore } from './sets.js';
import { PLAYER_LIMITS, createPlayerStore } from './store.js';

export const play = tableOf('cricket');

export const cricket = {
  id: 'cricket',
  name: 'Cricket Cards',
  play,

  async create({ store, emitToUser, timing, onAccountGone }) {
    const admins = (process.env.ADMIN_USERS ?? '').split(',').map((n) => n.trim()).filter(Boolean);
    const players = await createPlayerStore(store, { admins });
    const sets = await createSetStore(store, players);
    const saved = createGameStore(store.sql, 'cricket');
    await saved.takeOver(saved.oldMatches(numbers));
    // What a match can be dealt from: one of the two formats, or a set of the host's own.
    const from = (id) => (formatOf(id) ? players : sets);
    const cards = { builtInId: players.builtInId, deck: (id, by) => from(id).deck(id, by), summary: (id, by) => from(id).summary(id, by) };
    const rooms = new WweRooms({ game: 'cricket', rules: play, store, saved, cards, emitToUser, timing });
    rooms.onAccountGone = onAccountGone;

    return {
      rooms,
      players,
      sets,
      meta: {
        minPlayers: LIMITS.minPlayers, maxPlayers: LIMITS.maxPlayers, rules: ROOM_RULES, limits: LIMITS, defaultConfig: { ...defaultConfig(), setId: FORMATS[0].id },
        formats: FORMATS, cardLimits: { ...PLAYER_LIMITS, ...SET_LIMITS }, roles: ROLES, countries: COUNTRIES, teams: TEAMS,
      },

      publicRoutes: (api, wrap) => photoRoute(api, wrap, players.photo),

      routes(api, wrap) {
        api.get('/formats', wrap(async (req, res) => res.json({ sets: [...await players.formats(), ...await sets.list(req.user.id)] })));
        api.get('/players', wrap(async (req, res) => res.json({ players: await players.list(), admin: players.isAdmin(req.user.id), most: PLAYER_LIMITS.players })));
        api.post('/players', wrap(async (req, res) => res.status(201).json({ player: await players.add(req.user.id, req.body) })));
        api.get('/players/:id', wrap(async (req, res) => res.json({ player: await players.read(req.params.id), admin: players.isAdmin(req.user.id) })));
        api.put('/players/:id', wrap(async (req, res) => res.json({ player: await players.update(req.params.id, req.user.id, req.body) })));
        api.delete('/players/:id', wrap(async (req, res) => { await players.remove(req.params.id, req.user.id); res.json({ ok: true }); }));
        api.put('/players/:id/photo', express.raw({ type: 'image/*', limit: PLAYER_LIMITS.photoBytes }), wrap(async (req, res) => res.json({ player: await players.setPhoto(req.params.id, req.user.id, req.body) })));
        api.delete('/players/:id/photo', wrap(async (req, res) => res.json({ player: await players.removePhoto(req.params.id, req.user.id) })));
        const photo = express.raw({ type: 'image/*', limit: PLAYER_LIMITS.photoBytes });
        api.post('/sets', wrap(async (req, res) => res.status(201).json({ set: await sets.create(req.user.id, req.body) })));
        api.get('/sets/:id', wrap(async (req, res) => res.json({ set: await sets.get(req.params.id, req.user.id) })));
        api.put('/sets/:id', wrap(async (req, res) => res.json({ set: await sets.update(req.params.id, req.user.id, req.body) })));
        api.delete('/sets/:id', wrap(async (req, res) => { await sets.remove(req.params.id, req.user.id); res.json({ ok: true }); }));
        api.post('/sets/:id/cards', wrap(async (req, res) => res.status(201).json({ card: await sets.addCard(req.params.id, req.user.id, req.body) })));
        api.put('/cards/:id', wrap(async (req, res) => res.json({ card: await sets.updateCard(req.params.id, req.user.id, req.body) })));
        api.delete('/cards/:id', wrap(async (req, res) => { await sets.deleteCard(req.params.id, req.user.id); res.json({ ok: true }); }));
        api.put('/cards/:id/photo', photo, wrap(async (req, res) => res.json({ card: await sets.setPhoto(req.params.id, req.user.id, req.body) })));
        api.delete('/cards/:id/photo', wrap(async (req, res) => res.json({ card: await sets.removePhoto(req.params.id, req.user.id) })));
        tableRoutes(api, wrap, { rooms });
      },

      events: (user) => tableEvents('cricket', rooms, user),
      summary: (userId) => tableSummary(saved, userId),
      /** Somebody deletes their account: their sets, the players they added and the photos go too. */
      forget: (userId) => sets.forget(userId),
      sweep: () => sets.sweepPhotos(),
    };
  },
};
