import { thresholds } from "./m3Career";
import type { SaveStore } from "./types";
export const identityKey = "tennis.local.identity.v1";
// IDs are stored in tennis.local.identity.v1. Never derive them from display order.
// The base portraits keep their original IDs and island-or-XP unlock paths.
type Avatar = {
  id: number;
  name: string;
  tile: number;
  gym?: number;
  xp: number;
  tier?: "主力" | "王牌";
  expression?: number;
};
export const avatarCatalog: readonly Avatar[] = [
  { id: 0, name: "热血赤焰", tile: 0, gym: -1, xp: 0 },
  { id: 1, name: "自信雷影", tile: 1, gym: 0, xp: thresholds[2] },
  { id: 2, name: "傲娇霜月", tile: 2, gym: 1, xp: thresholds[2] },
  { id: 3, name: "元气风铃", tile: 3, gym: 2, xp: thresholds[2] },
  { id: 4, name: "神秘夜瞳", tile: 4, gym: 3, xp: thresholds[2] },
  { id: 5, name: "闪耀星璃", tile: 5, gym: 4, xp: thresholds[2] },
  { id: 6, name: "主力赤焰", tile: 0, expression: 6, tier: "主力", xp: thresholds[1] },
  { id: 7, name: "主力雷影", tile: 1, expression: 7, tier: "主力", xp: thresholds[1] },
  { id: 8, name: "主力霜月", tile: 2, expression: 8, tier: "主力", xp: thresholds[1] },
  { id: 9, name: "主力风铃", tile: 3, expression: 9, tier: "主力", xp: thresholds[1] },
  { id: 10, name: "主力夜瞳", tile: 4, expression: 10, tier: "主力", xp: thresholds[1] },
  { id: 11, name: "主力星璃", tile: 5, expression: 11, tier: "主力", xp: thresholds[1] },
  { id: 12, name: "王牌赤焰", tile: 0, expression: 42, tier: "王牌", xp: thresholds[3] },
  { id: 13, name: "王牌雷影", tile: 1, expression: 43, tier: "王牌", xp: thresholds[3] },
  { id: 14, name: "王牌霜月", tile: 2, expression: 44, tier: "王牌", xp: thresholds[3] },
  { id: 15, name: "王牌风铃", tile: 3, expression: 45, tier: "王牌", xp: thresholds[3] },
  { id: 16, name: "王牌夜瞳", tile: 4, expression: 46, tier: "王牌", xp: thresholds[3] },
  { id: 17, name: "王牌星璃", tile: 5, expression: 47, tier: "王牌", xp: thresholds[3] },
];
const portraits = new Map(avatarCatalog.map((a) => [a.id, a]));
export const avatarById = (id: number) => portraits.get(id);
export const unlockedFace = (id: number, cleared: readonly number[], xp?: readonly number[]): boolean => {
  const face = avatarById(id);
  if (!face) return false;
  // An ace has already crossed both earlier XP thresholds. A newly recruited
  // player can reach the main tier before clearing the base portrait's island.
  const points = xp?.[face.tile] ?? 0;
  if (face.tier) return points >= face.xp && unlockedFace(face.tile, cleared, xp);
  return face.gym < 0 || cleared[face.gym] >= 10 || points >= face.xp;
};
export const validNick = (name: string) =>
  /^[a-zA-Z0-9_\u3400-\u9fff]{2,8}$/.test(name);
export class Identity {
  name: string;
  avatar = 0;
  renamed = false;
  constructor(private store?: SaveStore) {
    try {
      const old = JSON.parse(store?.readStore(identityKey) || "{}");
      if (typeof old?.name === "string" && validNick(old.name)) {
        this.name = old.name;
        this.renamed = old.renamed === true;
        if (avatarById(old.avatar)) this.avatar = old.avatar;
        return;
      }
    } catch {}
    // A new account must not advance the rally, chest or rival random sequence.
    const seed =
      typeof crypto !== "undefined" && crypto.getRandomValues
        ? crypto.getRandomValues(new Uint32Array(1))[0]
        : Date.now();
    this.name = "球友" + (100000 + (seed % 900000));
    this.persist(this.name, false, 0);
  }
  private persist(name: string, renamed: boolean, avatar: number) {
    try {
      this.store?.writeStore(
        identityKey,
        JSON.stringify({ name, renamed, avatar }),
      );
    } catch {
      return false;
    }
    Object.assign(this, { name, renamed, avatar });
    return true;
  }
  rename(raw: string) {
    const name = raw.trim();
    return (
      !this.renamed &&
      name !== this.name &&
      validNick(name) &&
      this.persist(name, true, this.avatar)
    );
  }
  equip(face: number, cleared: readonly number[], xp?: readonly number[]) {
    return (
      unlockedFace(face, cleared, xp) && this.persist(this.name, this.renamed, face)
    );
  }
}
