// The pictures a player can choose for themselves: five of a kind for children, teenagers, adults and older people, women and
// men. The app draws them (mobile/art/avatars) and has the same list (mobile/src/platform/social/avatars.js).
export const GROUPS = ['child', 'teen', 'adult', 'elder'];
export const EACH = 5;
export const AVATARS = GROUPS.flatMap((g) => ['f', 'm'].flatMap((x) => Array.from({ length: EACH }, (_, i) => `${g}-${x}${i + 1}`)));
export const isAvatar = (id) => AVATARS.includes(id);
