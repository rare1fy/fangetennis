// Touch the actual game. One old account is seeded with a first cup, gear shards and a sealed chest.
import { createServer } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const height = Number(
  process.argv.find((s) => s.startsWith("--review="))?.slice(9) || 0,
);
const out =
  "review-tests/" +
  (height ? "商店装备宝箱/" + height : "球场") +
  "/";
await mkdir(out, { recursive: true });
const server = await createServer({
  cacheDir: "node_modules/.vite-court1105" + height,
  server: {
    host: "127.0.0.1",
    port: 5557,
    strictPort: false,
    hmr: false,
    watch: null,
  },
  plugins: [
    {
      name: "court-looks-touch",
      enforce: "pre",
      transform(text, id) {
        // Pause at an actual rendered shot for a deterministic screenshot.
        if (id.endsWith("/src/effects/m1Skins.ts"))
          return text
            .replace(
              "const id = cosmeticTrail(s);",
              `const id = cosmeticTrail(s);
            if(window.trailToCapture==='none' && s.phase==='live' && s.ball.to && !s.ball.split && !s.ball.hidden &&
               s.ball.element<0 && s.ball.finisher<0 && s.ball.mix<0 && !s.ball.bounced && s.ball.age>=.26 && s.trail.length>5){
              if(id) throw new Error('Unexpected cosmetic on a bare shot');
              window.gotShot = true;
            }`,
            )
            .replace(
              "if (len < 6) return;",
              "if (len < 6) return; if(len>=145 && id===window.trailToCapture) window.gotShot=true;",
            );
        if (!id.endsWith("/src/main.ts")) return;
        return (
          text.replace(
            "if (!active || !ui) return;",
            "if (!active || !ui || window.gotShot) return;",
          ) +
          `
     let latest,words=[];
     for(const name of ['ink','actionText','text','button']){
       const old=Paint.prototype[name];
       Paint.prototype[name]=function(...a){
         if (latest!==this){latest=this;words=[]}
         const label=name==='button'?a[4]:String(a[0]);
         const x=name==='button'?a[0]+a[2]/2:a[1], y=name==='button'?a[1]+a[3]/2:a[2];
         if(label)words.push({text:label,x,y:y+this.hitOffset});
         return old.apply(this,a);
       };
     }
     window.qaE=()=>({words,page:ui?.page,ready:reveal<0 && !!ui,view,shards:game.gear.shards,party:game.islands.m1.party,
        lights:game.courtId,boxes:game.islands.boxes,balls:game.islands.m1.balls,aurora:game.islands.m1.aurora,stickers:game.islands.m1.stickers,wear:game.islands.m1.wear,phase:game.phase,mode:game.mode,
        gear:game.gear.owned,claimed:game.islands.m1.claimed[0],first:game.islands.m1.firstPick[0],owned:game.islands.m1.owned,
        silverUsed:game.islands.silverUsed,silverDay:game.islands.silverDay});
   `
        );
      },
    },
  ],
});
let b, p;
const errors = [];
try {
  await server.listen();
  b = await chromium.launch({
    channel: "msedge",
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
  });
  p = await b.newPage({
    viewport: { width: 360, height: height || 800 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  p.setDefaultTimeout(50000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 240));
  });
  await p.addInitScript((height) => {
    if (localStorage.getItem("tennis.island-tour.1")) return;
    localStorage.setItem(
      "tennis.circuit.1",
      JSON.stringify({ xp: [72], colors: [2] }),
    );
    localStorage.setItem(
      "tennis.island-tour.1",
      JSON.stringify({
        cleared: [10],
        gear: { shards: 72 },
        m1: {
          stars: Array(10).fill(3),
          chestSeq: 12,
          balls: 350,
          owned: height
            ? ["trail-star"]
            : ["trail-star", "ball-ice", "skin-0", "bonus-0"],
          wear: { trail: "trail-star" },
        },
        boxes: height
          ? [
              { seq: 10, items: [7], cup: 1, party: true },
              { seq: 11, items: [3, 31], cup: 1 },
              { seq: 12, items: [0, 42, 43], cup: 1, party: true, sticker: 61 },
            ]
          : [{ seq: 12, items: [7], cup: 1 }],
      }),
    );
  }, height);
  const state = () => p.evaluate(() => window.qaE());
  const wait = (n) => p.waitForTimeout(n);
  const view = async (page, ms = 400) => {
    await p.waitForFunction(
      (expected) => window.qaE?.().ready && window.qaE().page === expected,
      page,
    );
    await wait(ms);
  };
  const tap = async (x, y, ms = 310) => {
    const { view } = await state();
    const { width, height } = p.viewportSize();
    await p.touchscreen.tap(
      Math.round(((x - view.left) * width) / view.width),
      Math.round(((y - view.top) * height) / view.height),
    );
    await wait(ms);
  };
  const button = async (name, ms = 315) => {
    const s = await state(),
      hit = s.words.find((w) => w.text === name);
    assert(hit, name + ": " + s.words.map((w) => w.text).join(","));
    await tap(hit.x, hit.y, ms);
  };
  const shot = async (name) => {
    await p.screenshot({ path: out + name + ".png", scale: "css" });
    assert.deepEqual(errors, []);
    console.log(name);
  };
  await p.goto(server.resolvedUrls.local[0], {
    waitUntil: "domcontentloaded",
    timeout: 90000,
  });
  await view("base", 880);
  const goBack = async () => tap(85, 80 - (await state()).view.edge);
  if (height) {
    const matchButton = async (pattern, ms) => {
      const name = (await state()).words.find((w) =>
        pattern.test(w.text),
      )?.text;
      assert(name, pattern.toString());
      await button(name, ms);
    };
    await button("球场");
    await view("collection", 600);
    await button("花瓣残影", 480);
    await button("球拍", 470);
    await button("四叶草幸运球拍", 485);
    await button("网球", 530);
    await shot("00a-未拥有外观试搭");
    assert.deepEqual((await state()).wear, { trail: "trail-star" });
    await button("去商店", 560);
    await view("shop");
    await button("返回球场");
    await view("collection", 560);
    await shot("00b-商店返回原搭配");
    assert.deepEqual((await state()).wear, { trail: "trail-star" });
    assert.ok((await state()).words.some((w) => w.text === "去商店"));
    await goBack();
    await view("base", 570);
    await button("商店");
    await view("shop", 580);
    await shot("01-冠军商店");
    await button("海岛限定", 660);
    await shot("02-海岛限定");
    await button("下一页", 580);
    await shot("03-限定翻页");
    await button("贴纸", 580);
    await shot("04-商店贴纸");
    await button("精选", 550);
    await button("冰晶网球", 580);
    await shot("05-商品详情");
    await matchButton(/^购买\s+120/, 800);
    await shot("06-购买成功");
    await button("立即使用", 520);
    assert.equal((await state()).wear.ball, "ball-ice");
    await goBack();
    await view("base", 640);
    await tap(450, 710, 530);
    await view("pick");
    await tap(518, 1010, 470);
    await view("gear0");
    await shot("07-装备页");
    await tap(312, 918 + 0.2 * (await state()).view.edge);
    await tap(764, 1043 + 0.2 * (await state()).view.edge);
    await shot("08-稀有装备");
    await button("设为心愿");
    await shot("09-心愿");
    await button("兑换心愿", 420);
    await shot("10-兑换提示");
    await button("确认兑换", 875);
    await shot("11-兑换成功");
    await button("稍后");
    await goBack();
    await view("pick");
    await goBack();
    await view("base", 540);
    await button("宝箱");
    await view("boxes", 850);
    await shot("12-木箱");
    await tap(354, 1282 + (await state()).view.edge * 0.55, 680);
    await shot("13-银箱");
    await tap(549, 1282 + (await state()).view.edge * 0.55, 680);
    await shot("14-金箱");
    await button("立即开启", 2840);
    await shot("15-开箱奖励");
    await button("收下奖励");
    await view("base", 540);
    await p.evaluate(() => {
      const key = "tennis.island-tour.1";
      const save = JSON.parse(localStorage.getItem(key));
      save.boxes = [];
      localStorage.setItem(key, JSON.stringify(save));
    });
    await p.reload();
    await view("base", 850);
    await button("宝箱");
    await view("boxes", 850);
    await shot("16-空宝箱");
    await button("返回");
    await view("base");
    await button("球场");
    await view("collection");
    await button("网球");
    await button("极光网球");
    assert.deepEqual((await state()).wear, {
      trail: "trail-star",
      ball: "ball-ice",
    });
    await button("特效拖尾");
    await button("花瓣残影");
    await button("球拍");
    await button("火山之怒球拍");
    await button("光照");
    await button("星夜");
    await button("立即使用");
    assert.equal((await state()).lights, 2);
    assert.deepEqual((await state()).wear, {
      trail: "trail-star",
      ball: "ball-ice",
    });
    await button("网球", 590);
    await shot("17-跨四类保留试搭");
    await goBack();
    await view("base");
    await courtEdgePurchase();
    async function courtEdgePurchase() {
      await p.evaluate(() => {
        const key = "tennis.island-tour.1";
        const save = JSON.parse(localStorage.getItem(key));
        save.m1.owned = save.m1.owned.filter((id) => id !== "trail-star");
        delete save.m1.wear.trail;
        localStorage.setItem(key, JSON.stringify(save));
      });
      await p.reload();
      await view("base", 760);
      await button("球场");
      await view("collection", 580);
      await button("流星拖尾");
      await button("去商店");
      await view("shop", 520);
      await matchButton(/^购买\s+180/, 820);
      await shot("18-球场直购");
      const paid = (await state()).balls;
      await button("立即使用", 600);
      await view("collection");
      assert.equal((await state()).balls, paid);
      assert.equal((await state()).wear.trail, "trail-star");
      assert.equal(
        (await state()).owned.filter((id) => id === "trail-star").length,
        1,
      );
      await shot("19-购买穿用返回球场");
      await goBack();
      await view("base");
    }
    assert.deepEqual(errors, []);
    console.log("QA passed at 360×" + height);
  } else {
    await shot("00-大厅球场入口");
    const court = async () => {
      assert.ok(
        !(await state()).words.some((w) => /俱乐部|球场与收藏/.test(w.text)),
      );
      await button("球场");
      await view("collection");
    };
    await court();
    await shot("01-球场与碎片");
    await button("光照");
    await button("日落", 590);
    await shot("01b-日落");
    await button("星夜", 530);
    await button("立即使用");
    assert.equal((await state()).lights, 2);
    await button("特效拖尾");
    const shows = async (pattern) =>
      (await state()).words.some((w) => pattern.test(w.text));
    assert(await shows(/恢复默认/));
    await button("熔岩拖尾");
    assert(await shows(/熔岩岛精英通关/));
    assert.equal((await state()).wear.trail, "trail-star");
    assert(!(await shows(/立即使用/)));
    await shot("02-未解锁来源");
    await button("›");
    assert(await shows(/2 \/ 2/));
    await shot("03-翻页预览");
    await button("‹");
    await button("浪花拖尾");
    await shot("04-浪花特效");
    await button("立即使用");
    assert.equal((await state()).wear.trail, "trail-surf");
    await button("网球");
    await button("立即使用");
    assert.equal((await state()).wear.ball, "ball-ice");
    await shot("05-网球");
    await button("球拍");
    await button("立即使用");
    assert.equal((await state()).wear.racket, "skin-0");
    await shot("06-球拍");
    await button("光照");
    await wait(340);
    assert(await shows(/碎片兑换/));
    await shot("07-球场使用中");
    await goBack();
    await view("base");
    await p.reload();
    await view("base", 780);
    assert.deepEqual((await state()).wear, {
      trail: "trail-surf",
      ball: "ball-ice",
      racket: "skin-0",
    });
    await button("商店");
    await view("shop", 590);
    await button("流星拖尾", 540);
    await button("立即使用", 490);
    assert.equal((await state()).wear.trail, "trail-star");
    await goBack();
    await view("base", 580);
    await court();
    await button("特效拖尾");
    assert(await shows(/恢复默认/));
    await button("恢复默认");
    assert(!("trail" in (await state()).wear));
    await button("浪花拖尾");
    await button("立即使用");

    assert.equal((await state()).wear.trail, "trail-surf");
    await goBack();
    const match = async (effect, name) => {
      await view("base");
      await button("开始挑战");
      await view("islands", 680);
      await button("进入道馆");
      await view("stages", 660);
      await p.evaluate((id) => (window.trailToCapture = id), effect);
      await button("开始挑战");
      await p.waitForFunction(() => window.gotShot);
      await shot(name);
      await p.reload();
      await view("base", 780);
    };
    await match("trail-surf", "08-实战浪花拖尾");
    await court();
    await button("恢复默认");
    assert.equal((await state()).wear.trail, undefined);
    await goBack();
    await match("none", "08b-无拖尾实战");
    await court();
    await button("浪花拖尾");
    await button("立即使用");
    assert.equal((await state()).wear.trail, "trail-surf");
    await goBack();
    await view("base", 640);
    await court();
    await button("碎片兑换");
    await button("12 碎片");
    await button("取消");
    assert.equal((await state()).shards, 72);
    await button("12 碎片");
    await button("确认兑换");
    assert.equal((await state()).shards, 60);
    await button("6 碎片");
    await button("确认兑换");
    assert.equal((await state()).shards, 54);
    assert.equal((await state()).party, 3);
    await p.evaluate(() => {
      const key = "tennis.island-tour.1";
      const save = JSON.parse(localStorage.getItem(key));
      save.m1.stickers.push(61, 62, 63, 64, 65);
      localStorage.setItem(key, JSON.stringify(save));
    });
    await p.reload();
    await view("base", 770);
    await court();
    await button("碎片兑换");
    await button("24 碎片");
    await button("确认兑换");
    assert.equal((await state()).balls, 200);
    assert.equal((await state()).shards, 30);
    assert.equal((await state()).aurora, 3);
    await wait(1850);
    await shot("09-极光与庆典");
    await button("返回球场");
    await button("特效拖尾");
    assert(await shows(/彩虹庆典优先/));

    await goBack();
    await match("party", "10-优先庆典");
    assert.equal((await state()).wear.trail, "trail-surf");
    await p.setViewportSize({ width: 360, height: 640 });
    await wait(550);
    await court();
    await button("光照");
    await shot("11-常规屏");
    await button("特效拖尾");
    await shot("12-常规屏拖尾");
    await button("网球");
    await button("恢复默认");
    await button("球拍");
    await button("恢复默认");
    await button("特效拖尾");
    await button("恢复默认");
    await p.reload();
    await view("base", 800);
    assert.deepEqual((await state()).wear, {});
    assert.equal(
      (await state()).owned.filter((id) => id === "trail-surf").length,
      1,
    );
    assert.deepEqual(errors, []);
    console.log("Court look touch checks passed");
  }
} catch (error) {
  if (p) {
    console.log(
      await p.evaluate(() => window.qaE?.()?.words.map((w) => w.text)),
    );
    await p.screenshot({ path: out + "failure.png" });
  }
  console.error(errors);
  throw error;
} finally {
  await b?.close();
  await server.close();
}
