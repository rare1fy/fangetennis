import type { SaveStore } from "./types";
export const identityKey = "tennis.local.identity.v1";
// IDs are persisted across versions. Display order and unlocks are independent.
export const avatarCatalog: readonly {
  id: number;
  name: string;
  tile: number;
  gym: number;
}[] = [
  { id: 0, name: "热血赤焰", tile: 0, gym: -1 },
  { id: 1, name: "自信雷影", tile: 1, gym: 0 },
  { id: 2, name: "傲娇霜月", tile: 2, gym: 1 },
  { id: 3, name: "元气风铃", tile: 3, gym: 2 },
  { id: 4, name: "神秘夜瞳", tile: 4, gym: 3 },
  { id: 5, name: "闪耀星璃", tile: 5, gym: 4 },
];
const portraits = new Map(avatarCatalog.map((a) => [a.id, a]));
export const avatarById = (id: number) => portraits.get(id);
export const unlockedFace = (id: number, cleared: readonly number[]) => {
  const face = avatarById(id);
  return !!face && (face.gym < 0 || cleared[face.gym] >= 10);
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
  equip(face: number, cleared: readonly number[]) {
    return (
      unlockedFace(face, cleared) && this.persist(this.name, this.renamed, face)
    );
  }
}
