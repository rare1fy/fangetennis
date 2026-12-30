// Run npm run wx first. This test exercises the generated game in a DOM-free
// worker. Rendering and PNG/JPEG decoding are real. Touch, storage and wx are local.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { parseArgs } = require("node:util");
const { chromium } = require("playwright");
const sharp = require("sharp");

const project = path.resolve(__dirname, "..");
const { values } = parseArgs({
  options: { out: { type: "string" }, lite: { type: "boolean" } },
});
if (values.lite && values.out !== undefined) {
  throw Error("--lite checks dist-wx-lite. Omit --out.");
}
const dir = values.out
  ? path.resolve(values.out)
  : path.join(project, values.lite ? "dist-wx-lite" : "dist-wx");
const out = path.join(project, values.lite ? "review-wx-lite" : "review-wx");
const atlases = ["m1nav05.png", "m1faces05.png"];
const MiB = 1024 * 1024;

async function inspectLite(sheets, files) {
  const report = { jpeg: 0, transparent: 0, scaled: 0, alphaPixels: 0 };
  const used = new Set();
  for (const [name, paths] of Object.entries(sheets)) {
    assert.match(name, /^\w+\.png$/);
    assert.equal(paths.length, 1, "Unexpected split: " + name);
    const [file] = paths;
    assert.match(file, /^art\d+\/\w+\.(png|jpg)$/);
    assert(!used.has(file), "Duplicate art file: " + file);
    used.add(file);
    const asset = path.join(project, "src/assets", name);
    const source = fs.existsSync(asset) ? asset : path.join(project, "src/chests", name);
    const packed = path.join(dir, file);
    const a = await sharp(source).metadata();
    const b = await sharp(packed).metadata();
    const jpeg = b.format === "jpeg";
    assert.equal(b.format, jpeg ? "jpeg" : "png");
    assert.equal(path.basename(file), jpeg ? name.replace(/\.png$/, ".jpg") : name);
    assert.equal(a.hasAlpha, b.hasAlpha, "Changed alpha channel: " + name);
    const expected = sharp(source);
    if (/^m1Cup[0-5]\.png$/.test(name) || name === "stickerCase.png") {
      assert.equal(b.width, Math.min(a.width, name === "stickerCase.png" ? 384 : 720));
      assert.equal(b.height, b.width);
      expected.resize({ width: b.width });
      report.scaled++;
    } else {
      assert.equal(b.width, a.width, name);
      assert.equal(b.height, a.height, name);
    }
    if (jpeg) report.jpeg++;
    if (a.hasAlpha) {
      const alpha = await expected.extractChannel("alpha").raw().toBuffer();
      const result = await sharp(packed).extractChannel("alpha").raw().toBuffer();
      assert(alpha.equals(result), "Changed transparency: " + name);
      report.transparent++;
      report.alphaPixels += result.length;
    }
  }
  for (const file of files.keys()) {
    if (/^art\d+\/.*\.(png|jpg)$/.test(file)) assert(used.has(file), "Stale art: " + file);
  }
  assert(report.jpeg > 0 && report.transparent > 0);
  assert.equal(report.scaled, 7); // Six trophy sheets plus the sticker case.
  return report;
}

async function inspectPack() {
  const file = (name) => path.join(dir, name);
  const read = (name) => fs.readFileSync(file(name), "utf8");
  assert(
    fs.existsSync(file("game.json")),
    "Missing game.json. Build the selected WeChat package first.",
  );
  const files = new Map();
  for (const name of fs.readdirSync(dir, { recursive: true })) {
    const stat = fs.lstatSync(file(name));
    assert(!stat.isSymbolicLink(), "Unexpected symlink in export: " + name);
    if (stat.isFile()) files.set(name.replaceAll("\\", "/"), stat.size);
  }
  const config = JSON.parse(read("game.json"));
  assert.equal(config.deviceOrientation, "portrait");
  const sizes = {},
    packages = [];
  for (const { name, root } of config.subpackages) {
    assert.equal(root, name + "/");
    assert(files.has(root + "game.js"), root + "game.js");
    packages.push(name);
    sizes[name] = [...files].reduce(
      (n, [f, size]) => n + (f.startsWith(root) ? size : 0),
      0,
    );
  }
  const sub = Object.values(sizes).reduce((n, size) => n + size, 0);
  const total = [...files.values()].reduce((n, size) => n + size, 0);
  const main = total - sub;
  assert(
    Math.max(main, ...Object.values(sizes)) < 4 * MiB,
    "Package exceeds project budget",
  );
  if (values.lite) assert(sub <= 30 * MiB, "Lite subpackages exceed 30 MiB");
  if (sub > 30 * MiB) {
    console.warn(
      "Subpackages exceed the 30 MiB project warning threshold. Check your app quota before release.",
    );
  }
  // Source images can be spread across art*/ subpackages. Read the actual
  // exported map instead of assuming a filename or a particular bin number.
  const map = read("club/game.js").match(/GameGlobal\.__tennisImages=(.+);/);
  assert(map, "Missing image manifest in club/game.js");
  const sheets = JSON.parse(map[1]);
  if (values.lite) {
    const club = read("club/game.js");
    const cast = JSON.parse(club.match(/GameGlobal\.__tennisCast=(.+);/)[1]);
    const source = JSON.parse(fs.readFileSync(path.join(project, "src/assets/cast.txt"), "utf8"));
    for (const [id, record] of cast.entries()) {
      if (!record?.detail) continue;
      const packed = record.detail.path;
      assert.match(packed, /^\w+\/\d+\.bin$/);
      assert(fs.readFileSync(file(packed)).equals(Buffer.from(source[id].data, "base64")), packed);
    }
    const music = JSON.parse(club.match(/GameGlobal\.__tennisMusic=(.+);/)[1]);
    for (const [name, packed] of Object.entries(music)) {
      assert.equal(packed, "club/" + name + ".wav");
      const wav = fs.readFileSync(path.join(project, "src/assets/sounds", name + ".wav"));
      assert(fs.readFileSync(file(packed)).equals(wav), packed);
    }
  }
  for (const [name, parts] of Object.entries(sheets)) {
    assert(parts.length, "Empty manifest entry for " + name);
    for (const part of parts)
      assert(files.has(part), "Missing atlas segment: " + part);
  }
  const details = {};
  for (const name of atlases) {
    assert.equal(
      sheets[name]?.length,
      1,
      "Expected one native atlas for " + name,
    );
    const [filename] = sheets[name];
    const source = fs.readFileSync(path.join(project, "src/assets", name));
    assert(
      fs.readFileSync(file(filename)).equals(source),
      "Stale image: " + name,
    );
    const { width, height, hasAlpha } = await sharp(source).metadata();
    assert(hasAlpha, "Expected transparent art: " + name);
    details[name] = { path: filename, width, height, bytes: source.length };
  }
  return {
    files,
    packages,
    sheets,
    report: {
      total,
      main,
      sub,
      subpackages: packages.length,
      sizes,
      manifest: Object.keys(sheets).length,
      lite: values.lite ? await inspectLite(sheets, files) : undefined,
      details,
    },
  };
}

// This function runs entirely inside the browser worker. Keep it self-contained.
async function runGame({ root, packages, legacy }) {
  function check(ok, msg) {
    if (!ok) throw Error(msg);
  }
  check(
    typeof window === "undefined" && typeof document === "undefined",
    "Unexpected browser DOM",
  );
  let screen,
    frame,
    clock = Date.now();
  const loaded = new Set(),
    decoded = [],
    store = new Map(),
    events = {};
  const imageSizes = {},
    binaries = new Set(),
    used = {},
    crops = {},
    labels = new Set();
  const info = {
    windowWidth: 390,
    windowHeight: 844,
    pixelRatio: 1,
    safeArea: { top: 47, bottom: 810 },
  };
  self.GameGlobal = self;
  Date.now = () => clock;
  self.requestAnimationFrame = (callback) => {
    frame = callback;
    return 1;
  };
  self.cancelAnimationFrame = () => {
    frame = undefined;
  };
  if (legacy) {
    self.WebGL2RenderingContext = undefined;
    self.atob = undefined;
    OffscreenCanvasRenderingContext2D.prototype.roundRect = undefined;
    OffscreenCanvasRenderingContext2D.prototype.ellipse = undefined;
  }
  const proto = OffscreenCanvasRenderingContext2D.prototype;
  const draw = proto.drawImage,
    print = proto.fillText;
  proto.fillText = function (text, ...args) {
    labels.add(String(text));
    print.call(this, text, ...args);
  };
  proto.drawImage = function (image, ...args) {
    const name = image._source;
    if (name) {
      used[name] = (used[name] || 0) + 1;
      if (args.length === 8) {
        const [x, y, w, h] = args;
        check(
          x >= 0 && y >= 0 && x + w <= image.width && y + h <= image.height,
          "Crop outside " + name,
        );
        (crops[name] ??= new Set()).add([x, y, w, h].join());
      }
    }
    return draw.call(this, image, ...args);
  };
  const wx = (self.wx = {
    getWindowInfo: () => info,
    getMenuButtonBoundingClientRect: () => ({ bottom: 88 }),
    getStorageSync: (key) => store.get(key) ?? "",
    setStorageSync: (key, value) => store.set(key, value),
    getLaunchOptionsSync: () => ({ query: {} }),
    getFileSystemManager: () => ({
      readFile({ filePath, success, fail }) {
        check(loaded.has(filePath.split("/")[0]), "Reading unloaded package: " + filePath);
        const job = fetch(root + filePath)
          .then((response) => {
            check(response.ok, filePath);
            return response.arrayBuffer();
          })
          .then((data) => {
            binaries.add(filePath);
            success({ data });
          });
        job.catch(fail);
        decoded.push(job);
      },
    }),
    createCanvas() {
      const canvas = new OffscreenCanvas(300, 150);
      screen ??= canvas;
      return canvas;
    },
    loadSubpackage({ name, success }) {
      check(
        packages.includes(name) && !loaded.has(name),
        "Unknown or duplicate package: " + name,
      );
      importScripts(root + name + "/game.js");
      loaded.add(name);
      success();
    },
    createImage() {
      const image = new OffscreenCanvas(1, 1);
      Object.defineProperty(image, "src", {
        set(name) {
          check(
            loaded.has(name.split("/")[0]),
            "Reading image before package load: " + name,
          );
          const job = fetch(root + name)
            .then((response) => {
              check(response.ok, name);
              return response.blob();
            })
            .then((blob) => createImageBitmap(blob))
            .then((bitmap) => {
              image.width = bitmap.width;
              image.height = bitmap.height;
              image.getContext("2d").drawImage(bitmap, 0, 0);
              bitmap.close();
              image._source = name;
              imageSizes[name] = [image.width, image.height];
              image.onload();
            });
          job.catch(() => image.onerror());
          decoded.push(job);
        },
      });
      return image;
    },
  });
  for (const name of [
    "Hide",
    "Show",
    "TouchStart",
    "TouchMove",
    "TouchEnd",
    "TouchCancel",
    "WindowResize",
  ]) {
    events[name] = new Set();
    wx["on" + name] = (listener) => events[name].add(listener);
    wx["off" + name] = (listener) => events[name].delete(listener);
  }
  function tick() {
    const draw = frame;
    frame = undefined;
    clock += 50;
    check(typeof draw === "function", "Game loop stopped");
    draw(clock);
  }
  importScripts(root + "game.js");
  const ready = () =>
    ["球场", "宝箱", "商店"].every((label) => labels.has(label));
  for (let i = 0; i < 1400; i++) {
    await new Promise((resolve) => setTimeout(resolve, 15));
    if (frame) tick();
    if (ready() || labels.has("重新加载")) break;
  }
  await Promise.all(decoded);
  for (const path of Object.values(self.__tennisMusic)) {
    if (path.endsWith(".wav")) check(binaries.has(path), "Missing music: " + path);
  }
  check(ready(), "Lobby did not render: " + [...labels].join(" "));
  for (let i = 0; i < 14; i++) tick();
  const gl = screen.getContext(legacy ? "webgl" : "webgl2");
  check(
    gl && !gl.isContextLost() && gl.getError() === gl.NO_ERROR,
    "WebGL error on first canvas",
  );
  const lobby = await screen.convertToBlob();
  for (const name of ["TouchStart", "TouchEnd"]) {
    for (const listener of events[name]) {
      listener({
        changedTouches: [{ identifier: 0, clientX: 42, clientY: 127 }],
      });
    }
  }
  for (let i = 0; i < 12; i++) tick();
  check(labels.has("海岛头像"), "Profile did not open");
  const profile = await screen.convertToBlob();
  return {
    lobby,
    profile,
    decoded: decoded.length,
    loaded: loaded.size,
    imageSizes,
    used,
    crops: Object.fromEntries(
      Object.entries(crops).map(([key, set]) => [key, [...set]]),
    ),
  };
}

async function probe(page, payload) {
  const source =
    "onmessage=e=>(" +
    runGame.toString() +
    ")(e.data).then(result=>postMessage({result}),e=>postMessage({error:e.stack||String(e)}))";
  return page.evaluate(
    async ({ source, payload }) => {
      const url = URL.createObjectURL(
        new Blob([source], { type: "text/javascript" }),
      );
      const worker = new Worker(url);
      let timeout;
      try {
        const result = await new Promise((resolve, reject) => {
          timeout = setTimeout(() => reject(Error("Worker timeout")), 65000);
          worker.onerror = (event) => reject(Error(event.message));
          worker.onmessage = ({ data }) =>
            data.error ? reject(Error(data.error)) : resolve(data.result);
          worker.postMessage(payload);
        });
        for (const name of ["lobby", "profile"]) {
          const blob = result[name];
          result[name] = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.split(",")[1]);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
          });
        }
        return result;
      } finally {
        clearTimeout(timeout);
        worker.terminate();
        URL.revokeObjectURL(url);
      }
    },
    { source, payload },
  );
}

async function launch() {
  const args = [
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
    "--disable-background-networking",
  ];
  try {
    return await chromium.launch({ headless: true, args });
  } catch (first) {
    try {
      return await chromium.launch({ channel: "msedge", headless: true, args });
    } catch (second) {
      throw new AggregateError(
        [first, second],
        "Install Playwright Chromium (npx playwright install chromium) or Microsoft Edge.",
      );
    }
  }
}

async function main() {
  const { files, packages, sheets, report } = await inspectPack();
  fs.mkdirSync(out, { recursive: true });
  const server = http.createServer((req, res) => {
    const f = req.url.slice(1);
    if (!f) return res.end('<!doctype html><link rel="icon" href="data:,">');
    if (!files.has(f) || !/\.(js|png|jpg|bin|wav)$/.test(f))
      return res.writeHead(404).end();
    res.setHeader(
      "Content-Type",
      f.endsWith(".js")
        ? "text/javascript"
        : f.endsWith(".png")
          ? "image/png"
          : f.endsWith(".jpg") ? "image/jpeg" : "application/octet-stream",
    );
    fs.createReadStream(path.join(dir, f)).pipe(res);
  });
  await new Promise((resolve, reject) =>
    server.once("error", reject).listen(0, "127.0.0.1", resolve),
  );
  const root = "http://127.0.0.1:" + server.address().port + "/";
  let browser;
  try {
    browser = await launch();
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    report.attempts = [];
    await page.goto(root);
    for (const legacy of [false, true]) {
      const result = await probe(page, { root, packages, legacy });
      assert.deepEqual(errors, []);
      const api = legacy ? "WebGL1" : "WebGL2",
        seen = {};
      if (values.lite) {
        for (const name of ["splash.png", "island.png", "m1Art.png", "m1Cup0.png"]) {
          const [file] = sheets[name];
          assert(result.imageSizes[file], "Not decoded: " + file);
          if (name === "island.png") assert(result.used[file] > 0, "Not drawn: " + file);
        }
      }
      for (const [filename, meta] of Object.entries(report.details)) {
        assert.deepEqual(result.imageSizes[meta.path], [
          meta.width,
          meta.height,
        ]);
        assert(result.used[meta.path] > 0, "Not drawn: " + filename);
        seen[filename] = {
          draws: result.used[meta.path],
          distinctCrops: result.crops[meta.path].length,
        };
      }
      // Match the five lobby cells and all six portraits in src/ui/profileArt.ts.
      assert.equal(seen["m1nav05.png"].distinctCrops, 5);
      assert.equal(seen["m1faces05.png"].distinctCrops, 6);
      for (const name of ["lobby", "profile"]) {
        fs.writeFileSync(
          path.join(out, api + "-" + name + ".png"),
          Buffer.from(result[name], "base64"),
        );
      }
      const data = {
        api,
        seen,
        decodes: result.decoded,
        loaded: result.loaded,
      };
      report.attempts.push(data);
      console.log("[wx]", data);
    }
    fs.writeFileSync(
      path.join(out, "report.json"),
      JSON.stringify(report, null, 2) + "\n",
    );
    console.log(
      "[wx] Offline lobby and profile passed. See " + path.join(out, "report.json"),
    );
  } finally {
    await browser?.close();
    server.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
