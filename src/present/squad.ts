// IDs 6..11 belong to retired replica skins. Keep the arena's player IDs
// and existing animal saves stable when new chibis join in any order.
export const playerStems = ['Ember', 'Volt', 'Frost', 'Mint', 'Vesper', 'Nova'] as const;
export const playerIds = playerStems.map((_, id) => id);
export const humanLook = (id: number) => 12 + id;
export const humanStem = (id: number) => playerStems[id] + 'Human';
export const isHuman = (look: number) => look >= 12 && look < 18;
