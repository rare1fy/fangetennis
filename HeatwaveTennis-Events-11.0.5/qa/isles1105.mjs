import { createServer } from "vite";
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const baseline = process.argv.includes("--baseline");
const boxesOnly = process.argv.includes("--boxes-only");
const out = baseline
  ? "review-tests/tmp/isles1105/"
  : "review-tests/海岛界面/";
const server = await createServer({
  server: {
    host: "127.0.0.1",
    port: boxesOnly ? 5498 : 5496,
    strictPort: true,
    hmr: false,
    watch: null,
  },
  plugins: [
    {
      name: "isles-qa",
      enforce: "pre",
      transform(text, id) {
        if (id.endsWith("/src/main.ts"))
          return (
            text +
            "\nwindow.islesReady=()=>!!ui && reveal<0; window.mapView=()=>view;"
          );
        if (id.endsWith("/src/ui/index.ts"))
          return text.replace(
            "const voyage = new Voyage(renderIslands);",
            "$& window.mapQA={voyage, open, get page(){return page}, get buttons(){return buttons},get time(){return clock}};",
          );
      },
    },
  ],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({
    channel: "msedge",
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
  });
  const p = await browser.newPage({
    viewport: { width: 360, height: 640 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 125));
  });
  p.on("pageerror", (err) => {
    console.error(err.message);
    errors.push(err.message);
  });
  await p.goto(server.resolvedUrls.local[0]);
  await p.waitForFunction(() => window.islesReady?.() && window.mapQA, null, {
    timeout: 50000,
  });
  await p.evaluate(async () => {
    const { tourFrom } = await import("/src/core/islandTour.ts");
    const { gearFrom } = await import("/src/equipment/gear.ts");
    window.seedIsles = ({
      cleared,
      stars,
      slot = 0,
      page = "islands",
      claimed = [],
      first = false,
      full = false,
      ceremony,
    }) => {
      const g = window.tennis,
        ui = window.mapQA;
      const m1 = { stars, claimed, firstPick: [first] };
      g.islands = tourFrom({ cleared, m1 });
      g.gear = gearFrom();
      if (full)
        g.islands.boxes = [1, 2, 3, 1].map((n) => ({
          items: Array(n).fill(0),
        }));
      ui.open("base");
      ui.open("islands");
      ui.voyage.init(g, slot);
      if (page === "stages") ui.open("stages");
      if (ceremony)
        ui.voyage.celebrate(Math.floor(slot / 10), ceremony === "master");
    };
  });
  for (const h of [640, 800]) {
    const dir = out + (h === 640 ? "常规/" : "长屏/");
    await mkdir(dir, { recursive: true });
    await p.setViewportSize({ width: 360, height: h });
    await p.waitForTimeout(400);
    const view = await p.evaluate(() => window.mapView());
    const edge = view.edge || 0;
    const logs = [];
    console.log({ h, view });
    const tap = async (x, y) => {
      await p.touchscreen.tap(
        ((x - view.left) * 360) / view.width,
        ((y - view.top) * h) / view.height,
      );
      await p.waitForTimeout(210);
    };
    const seed = async (o) => p.evaluate((o) => window.seedIsles(o), o);
    const shot = async (name, mode, wait = 930) => {
      await p.waitForTimeout(wait);
      const s = await p.evaluate(() => {
        const u = window.mapQA,
          v = u.voyage;
        return {
          state: v.sheets.mode || u.page,
          gym: v.gym,
          node: v.node,
          n: u.buttons.length,
          targets: u.buttons.map(({ x, y, w, h }) => [x, y, w, h]),
          owned: window.tennis.islands.m1.owned,
          balls: window.tennis.islands.m1.balls,
        };
      });
      console.log(name, s.state, s.gym, s.node);
      assert.deepEqual(errors, []);
      assert.equal(s.state, mode);
      if (!["islands", "stages"].includes(mode)) {
        for (const [x, y, w, height] of s.targets) {
          assert(
            w > 0 &&
              height > 0 &&
              x >= view.left &&
              y >= view.top &&
              x + w <= view.left + view.width &&
              y + height <= view.top + view.height,
            name + " touch target outside view " + [x, y, w, height],
          );
        }
      }
      await p.screenshot({ path: dir + name + ".png", scale: "device" });
      logs.push({ name, ...s });
    };
    const filled = (n, k = 7) => Array(n).fill(k);
    const initial = { cleared: [4], stars: [7, 7, 7, 3] };
    const victory = {
      cleared: [10],
      stars: filled(10, 3),
      slot: 9,
      ceremony: "victory",
    };
    if (!boxesOnly) {
      await seed(initial);
      await shot("01-海图", "islands");
      await tap(634, 1485 + edge);
      await shot("02-道馆", "stages");
      await tap(510, 210 - edge);
      await shot("03-星级奖励", "road");
      await tap(745, 607 - 0.42 * edge);
      await shot("04-精良自选", "choice");
      await tap(710, 1165);
      await tap(616, 1476 + edge);
      await shot("05-装备入库", "received", 1200);
    }
    await seed({ ...initial, page: "stages", full: true });
    await p.waitForTimeout(600);
    await tap(446, 1476 + edge);
    await shot("06-满箱", "full");
    if (!baseline) {
      await tap(238, 1094);
      assert.equal(await p.evaluate(() => window.mapQA.voyage.overlay), false);
      await tap(446, 1476 + edge);
      await p.waitForTimeout(390);
      await tap(660, 1098);
      await shot("06b-海图开箱指引", "islands");
      await tap(809, 90 - edge);
      await p.waitForTimeout(640);
      assert.equal(await p.evaluate(() => window.mapQA.page), "boxes");
      await p.keyboard.press("Escape");
      await p.waitForTimeout(430);
      assert.equal(await p.evaluate(() => window.mapQA.page), "islands");
      await tap(809, 90 - edge);
      await p.waitForTimeout(680);
      await tap(632, 1494 + edge);
      await p.waitForTimeout(2480);
      assert.equal(
        await p.evaluate(() => window.tennis.islands.boxes.length),
        3,
      );
      await tap(237, 1494 + edge);
      await p.waitForTimeout(490);
      assert.equal(await p.evaluate(() => window.mapQA.page), "islands");
      await shot("06c-腾出一格", "islands");
      await tap(637, 1486 + edge);
      await p.waitForTimeout(520);
      assert.deepEqual(
        await p.evaluate(() => [window.mapQA.page, window.mapQA.voyage.node]),
        ["stages", 4],
      );
      await shot("06d-回原关卡", "stages");
      await writeFile(
        dir + "满箱触控.json",
        JSON.stringify(
          logs.filter((s) => s.name.startsWith("06")),
          null,
          2,
        ),
      );
    }
    if (boxesOnly) continue;
    await seed(victory);
    await shot("07-首通", "victory", 1300);
    if (!baseline) {
      await tap(257, 1226 + 0.54 * edge);
      assert.equal(
        await p.evaluate(() => window.mapQA.voyage.sheets.mode),
        "choice",
      );
      await p.waitForTimeout(410);
      await tap(204, 1476 + edge * 0.77);
      await p.waitForTimeout(890);
      assert.equal(
        await p.evaluate(() => window.tennis.islands.m1.firstPick[0]),
        false,
      );
      await tap(627, 1496 + edge * 0.77);
    } else await tap(258, 1226);
    await shot("08-首通稀有自选", "choice");
    await tap(627, 1475 + edge);
    await shot("09-首通入库", "received");
    await tap(466, 1475 + edge);
    await shot("10-领取后首通", "victory", 1100);
    await tap(457, 1490 + edge);
    await shot("11-启航", "sail");
    await tap(460, 1478 + edge);
    await shot("12-下一岛", "stages");
    await seed({ ...victory, ceremony: null });
    await p.waitForTimeout(360);
    await tap(111, 200 - edge);
    await shot("13-奖杯柜", "album");
    await tap(263, 479);
    await shot("14-首通待领", "road");
    await tap(760, 775 - 0.14 * edge);
    await shot("15-冠军球入账", "received", 1300);
    const all = {
      cleared: filled(10, 10),
      stars: filled(100),
      slot: 99,
      first: true,
    };
    await seed({ ...all, ceremony: "victory" });
    await shot("16-精英通关", "victory");
    await tap(450, 1495 + edge);
    await shot("17-精英大师", "master");
    await tap(614, 1495 + edge);
    await shot("18-巡回通关", "grand", 1200);
    await tap(604, 1496 + edge);
    await shot("19-精英柜", "album");
    await tap(356, 274 - edge);
    await shot("20-满星柜", "album");
    await tap(273, 484);
    await shot("21-星级全开", "road");
    await tap(752, 1279 + edge * 0.7);
    await shot("22-主岛大师", "master");
    await seed({ ...all, page: "stages", slot: 9 });
    await shot("23-三星达成", "stages");
    await seed({ ...victory, ceremony: null, page: "stages" });
    await shot("24-补星", "stages");
    await seed({ cleared: [], stars: [], page: "stages" });
    await shot("25-首关", "stages");
    if (!baseline) {
      await seed({ ...all, page: "stages" });
      await shot("26-精英关卡", "stages");
      await tap(529, 210 - edge);
      await shot("27-精英星级奖励", "road");
      await seed({ ...all, slot: 9, claimed: [15], first: false });
      await p.waitForTimeout(450);
      await tap(540, 201 - edge);
      await shot("28-拖尾待领", "road");
      await tap(390, 1111 + 0.42 * edge);
      await shot("29-拖尾入库", "received");
      await seed({ ...all, slot: 9, first: false, ceremony: "victory" });
      await shot("30-首通满星", "victory");
      await tap(201, 1496 + 0.77 * edge);
      await p.waitForTimeout(500);
      assert.equal(
        await p.evaluate(() => window.mapQA.voyage.sheets.mode),
        "master",
      );
      assert.equal(
        await p.evaluate(() => window.tennis.islands.m1.firstPick[0]),
        false,
      );
      await seed({ ...all, slot: 9, first: true, claimed: [63] });
      await p.waitForTimeout(490);
      await tap(460, 201 - edge);
      await shot("31-星级全领", "road");
      await seed({
        ...all,
        slot: 99,
        stars: [3, ...filled(99)],
        ceremony: "victory",
      });
      await p.waitForTimeout(740);
      await tap(439, 1496 + 0.77 * edge);
      await p.waitForTimeout(530);
      await tap(650, 1496 + 0.77 * edge);
      await shot("32-追星入口", "grand", 1200);
      await tap(627, 1496 + 0.77 * edge);
      await p.waitForTimeout(530);
      assert.deepEqual(
        await p.evaluate(() => [
          window.mapQA.page,
          window.mapQA.voyage.gym,
          window.mapQA.voyage.node,
        ]),
        ["stages", 0, 0],
      );
    }
    await writeFile(dir + "状态.json", JSON.stringify(logs, null, 2));
  }
} finally {
  await browser?.close();
  await server.close();
}
