import { describe, it, expect, vi } from "vitest";
import {
  Identity,
  identityKey,
  avatarById,
  avatarCatalog,
  unlockedFace,
} from "../src/core/identity";
import { Incentives, playVideo } from "../src/platform/rewarded";

function memory() {
  const data = new Map<string, string>();
  return {
    readStore: (k: string) => data.get(k) ?? null,
    writeStore: (k: string, v: string) => {
      data.set(k, v);
    },
  };
}
describe("本机身份", () => {
  it("首登保存随机编号，只有确认合法的新名字才消耗一次", () => {
    const store = memory(),
      u = new Identity(store);
    expect(u.name).toMatch(/^球友\d{6}$/);
    expect(new Identity(store).name).toEqual(u.name);
    for (const bad of ["", "球", u.name, "   ", "<昵称>", "123456789"])
      expect(u.rename(bad)).toBe(false);
    expect(u.rename("  海岛Ace  ")).toBe(true);
    const loaded = new Identity(store);
    expect(loaded.name).toBe("海岛Ace");
    expect(loaded.rename("再次改名")).toBe(false);
  });
  it("通岛解锁，头像须主动选用并独立保留", () => {
    const store = memory(),
      u = new Identity(store),
      cleared = [9, 0, 0, 0, 0];
    expect(u.equip(1, cleared)).toBe(false);
    cleared[0] = 10;
    expect(u.avatar).toBe(0);
    expect(u.equip(1, cleared)).toBe(true);
    for (const invalid of [0.1, -1, 2, 6, 18, 99])
      expect(u.equip(invalid, cleared)).toBe(false);
    expect(new Identity(store).avatar).toBe(1);
  });
  it("旧头像切换到人物画风后沿用存档和通岛条件，展示顺序不参与解锁", () => {
    const store = memory();
    expect(new Set(avatarCatalog.map((p) => p.id)).size).toBe(
      avatarCatalog.length,
    );
    for (let i = 0; i < 6; i++) {
      store.writeStore(
        identityKey,
        JSON.stringify({ name: "原球友", renamed: true, avatar: i }),
      );
      const u = new Identity(store);
      expect([u.name, u.renamed, u.avatar]).toEqual(["原球友", true, i]);
      expect(avatarById(i)).toMatchObject({ id: i, gym: i - 1, tile: i });
      expect(unlockedFace(i, [])).toBe(i === 0);
      expect(unlockedFace(i, Array(i).fill(10))).toBe(true);
    }
    store.writeStore(
      identityKey,
      JSON.stringify({ name: "原球友", renamed: true, avatar: "5" }),
    );
    expect(new Identity(store).avatar).toBe(0);
  });
  it("每位球员三款头像，旧款按原条件开放，表情图各不重复", () => {
    expect(avatarCatalog).toHaveLength(18);
    for (let hero = 0; hero < 6; hero++) {
      const faces = avatarCatalog.filter((a) => a.tile === hero);
      expect(faces.map((a) => a.id)).toEqual([hero, hero + 6, hero + 12]);
      expect(faces.map((a) => a.expression)).toEqual([undefined, 6 + hero, 42 + hero]);
      const xp = Array(6).fill(0);
      xp[hero] = 100;
      expect(unlockedFace(hero, [], xp)).toBe(true);
    }
    expect(avatarCatalog.filter((a) => unlockedFace(a.id, [], []))).toHaveLength(1);
  });
  it.each([30, 250])("新增头像需已有该球员原款并达到熟练度 %i，旧进度可直接使用", (goal) => {
    const store = memory(), user = new Identity(store);
    const cleared = Array(10).fill(10);
    for (let hero = 0; hero < 6; hero++) {
      const face = (goal === 30 ? 6 : 12) + hero;
      const xp = Array(6).fill(500);
      xp[hero] = goal - 1;
      expect(user.equip(face, cleared, xp)).toBe(false);
      xp[hero] = goal;
      expect(user.equip(face, [], xp)).toBe(hero === 0 || goal >= 100);
      expect(user.equip(face, cleared, xp)).toBe(true);
      expect(new Identity(store).avatar).toBe(face);
    }
  });
  it("未通岛时先解锁基础头像，30 点不会跳档，达到 100 后可同时使用主力款", () => {
    const xp = [0,30,0,0,0,0];
    expect(unlockedFace(7, [], xp)).toBe(false);
    expect(unlockedFace(7, [10], xp)).toBe(true);
    xp[1] = 100;
    expect(unlockedFace(1, [], xp)).toBe(true);
    expect(unlockedFace(7, [], xp)).toBe(true);
    expect(unlockedFace(13, [], xp)).toBe(false);
  });
  it("损坏档回退并且写入失败时保留改名次数", () => {
    const store = memory();
    store.writeStore(identityKey, "{");
    const u = new Identity(store),
      old = u.name;
    store.writeStore = () => {
      throw Error("storage full");
    };
    expect(u.rename("岛主")).toBe(false);
    expect(u.name).toBe(old);
    expect(u.renamed).toBe(false);
    expect(u.equip(1, [10])).toBe(false);
    expect(u.avatar).toBe(0);
  });
});
describe("玩家主动领取", () => {
  it("取消、掉线、重复点按及状态变化都不消耗机会", async () => {
    const store = memory(),
      r = new Incentives(() => 20261227),
      apply = vi.fn(() => true);
    let finish!: (value: "cancel" | "error" | "complete") => void;
    r.init(
      store,
      () => {},
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    expect(r.label("opener")).toBe("看视频助阵");
    for (const status of ["error", "cancel"] as const) {
      const pending = r.run("opener", apply);
      expect(await r.run("opener", apply)).toBe(false);
      finish(status);
      expect(await pending).toBe(false);
    }
    expect(apply).not.toHaveBeenCalled();
    const changed = r.run("opener", () => false);
    finish("complete");
    expect(await changed).toBe(false);
    r.init(store);
    expect(r.openerLeft).toBe(2);
  });
  it("两次助阵后同日重载不恢复，次日恢复，切换档案不继承次数", async () => {
    let day = 20261227;
    const r = new Incentives(() => day),
      s = memory(),
      ok = () => true;
    r.init(s);
    expect(r.label("opener")).toBe("免费助阵");
    expect(await r.run("opener", ok)).toBe(true);
    expect(await r.run("opener", ok)).toBe(true);
    r.init(s);
    expect(r.label("opener")).toBe("");
    expect(await r.run("opener", ok)).toBe(false);
    r.init(memory());
    expect(r.openerLeft).toBe(2);
    day--;
    r.init(s);
    expect(r.openerLeft).toBe(0);
    day += 2;
    expect(await r.run("opener", ok)).toBe(true);
    expect(r.openerLeft).toBe(1);
  });
  it("拒绝模糊回调，只接受第一次结果，解绑两类监听", async () => {
    for (const event of [undefined, { isEnded: false }, { isEnded: true }]) {
      let close!: (event?: { isEnded?: boolean }) => void;
      const offClose = vi.fn(),
        offError = vi.fn();
      const result = playVideo({
        load: async () => {},
        show: async () => {
          close(event);
          close({ isEnded: true });
        },
        onClose: (f) => {
          close = f;
        },
        onError: () => {},
        offClose,
        offError,
      });
      expect(await result).toBe(event?.isEnded ? "complete" : "cancel");
      expect(offClose).toHaveBeenCalledTimes(1);
      expect(offError).toHaveBeenCalledTimes(1);
    }
  });
  it("加载失败或超时后不发奖", async () => {
    const stub = {
      show: async () => {},
      onClose: () => {},
      onError: () => {},
      offClose: () => {},
      offError: () => {},
    };
    expect(
      await playVideo({
        ...stub,
        load: async () => {
          throw Error("offline");
        },
      }),
    ).toBe("error");
    vi.useFakeTimers();
    try {
      const pending = playVideo({ ...stub, load: async () => {} });
      await vi.advanceTimersByTimeAsync(125001);
      expect(await pending).toBe("error");
    } finally {
      vi.useRealTimers();
    }
  });
});
