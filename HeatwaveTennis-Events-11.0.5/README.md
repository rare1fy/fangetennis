# 热浪网球 · 海岛版 11.0.5-Events

[七日航线开发计划与验收记录](七日航线-迭代与验收.md)列出最新寻宝关卡、单件装备、两条奖杯路线、音效和联机复测结果。

[M3 与 M4 进度和复测入口](M3-M4-迭代记录.md)涵盖球员入队、荣誉、回访、擂台和可选激励。

本地 M2 续做先看[海岛赛场与航海挑战](M2-海岛赛场与航海挑战.md)，内含当前分支、操作与美术规范、复测方法及待验收项。

当前工程位于仓库的 `HeatwaveTennis-Events-11.0.5/`，以下所有命令均在该子目录执行。仓库根目录保留另一版可独立开发的工程。

一款竖屏 3D 网球游戏。玩家单手移动球员接球，利用球拍、融合技能和球场事件赢得对局。游戏包含单打、练习、海岛征服的 10 座道馆与 100 个关卡，以及可选的联机房间。

游戏以 TypeScript 编写比赛模拟，使用 **Three.js 0.162.0（r162）** 和 WebGL 渲染球场与球员，Canvas 2D 绘制界面。网页、Android WebView 和微信小游戏共用 `src/main.ts` 入口。直接用代码编辑器打开项目根目录即可开发。

## 剧情短局与奖励

剧情前四关先得 2 分获胜，之后先得 3 分获胜。顶分打平时下一球定胜负。单打和联机保持原赛制。首次遇到每种事件会暂停发球，确认名片后才记录。旧版倒计时提示不算已读。

- 熔岩岛只教跑位、装备和场地规则。雷霆岛每场打完第一分后导师入席，回击攒满三格自动释放融合球。从雷霆岛第 5 关起，打完两分后合体。
- 获得非初始装备后，首次引导可直达对应部位。之后从大厅「换人」进入装备页。碎片工坊可抽取宝箱贴纸、兑换彩虹庆典，集齐宝箱贴纸后可兑换极光球场。
- 商店「击球赢奖」每天首球免费，普通区奖励 5 球，金区 15 球。海上奇遇三档胜奖为 8、12、16 球，第三档另给贴纸抽取券，没有可抽贴纸时改为共 30 球。
- 在项目目录运行 `node qa/story17.mjs`、`node qa/shard-workshop.mjs`、`node qa/rewards17.mjs` 和 `node qa/m2-court.mjs ballfeel-final` 可复测引导、装备、奖励和场地反馈。脚本使用隔离的浏览器存档。

## 在另一台电脑上运行

1. 执行 `git clone -b main https://github.com/rare1fy/fangetennis.git`，随后执行 `cd fangetennis/HeatwaveTennis-Events-11.0.5`。可以在 VS Code 等编辑器中直接打开此目录。
2. 安装 **Node.js 24.x** 和随附的 npm，准备支持 WebGL 的现代浏览器。微信和服务端构建工具会直接加载 TypeScript 模块，推荐统一使用 Node.js 24。渲染优先使用 WebGL 2，回退到 WebGL 1 时需要实例绘制扩展。
3. 在工程根目录打开终端，依次执行以下命令。

```sh
node --version
npm --version
npm ci
npm run dev
```

打开终端显示的本地地址，通常是 `http://localhost:5173/`。浏览器开发者工具可切换到触摸设备，建议检查 360×640 和 360×800 两种竖屏。按 Ctrl+C 停止开发服务。单机玩法无需账号、后端或平台配置。

依赖由锁文件固定，主要工具为 TypeScript 5.6.3、Vite 5.4.21 和 Vitest 2.1.9。换电脑或系统架构后重新执行 `npm ci`，让 sharp 和 esbuild 安装对应平台的原生组件。保留锁文件，避免跨机复制 `node_modules/`。

## 工程目录

| 路径 | 用途 |
| --- | --- |
| `index.html`、`src/main.ts` | 网页启动、资源加载、主循环与输入 |
| `src/core/` | 比赛、击球、移动、AI、关卡进度与结算 |
| `src/present/`、`src/effects/` | 三维球场、角色、球拍、动作与特效 |
| `src/ui/` | 大厅、海图、战报、商店、界面绘制和触控区域 |
| `src/islands/`、`src/chests/`、`src/equipment/` | 海岛、宝箱与装备 |
| `src/assets/`、`src/audio/` | 运行时模型、图片、球衣、音频素材与播放逻辑 |
| `TennisV8/models/` | 六位球员的源模型，动作、细节和角色测试直接读取 |
| `src/platform/`、`src/net/` | 屏幕适配、读写存档、激励视频与联机客户端 |
| `server/` | Node.js 房间、天梯与存档服务 |
| `Android/` | WebView 容器、应用清单、图标资源与构建脚本 |
| `tools/`、`tests/` | 资源处理、各平台构建工具与自动化测试 |

**资源维护。** 日常启动和打包直接使用 `src/assets/cast.txt`、球衣贴图、PNG 图集和 `src/assets/sounds/` 下的 WAV，无需重新导出角色。请保留 `TennisV8/models/` 中的六个 `*Human.glb`。替换图集时同步检查 `src/platform/images.ts` 中的导入、界面裁切坐标和微信端加载结果。微信打包按文件名收集 PNG，避免不同目录使用相同文件名。

**角色和美术工具**　模型室入口是 `studio.html`，设计参考在 `TennisV8/art/`。装备和排位的 7 张透明原稿在 [art-source](art-source/README.md)，可以用 `node tools/pack-gear.mjs --check` 和 `node tools/pack-ranks.mjs --check` 核对成品。部分历史工具涉及外部建模输入、旧版美术工作目录或本地音频生成模型，仅在重制原素材时需要。音效制作见[音效来源](src/assets/sounds/音效来源.md)。常规开发、构建和测试直接使用仓库内资源。

## 日常验证和网页构建

| 命令 | 结果 |
| --- | --- |
| `npm run typecheck` | 用 TypeScript 检查类型 |
| `npm test` | 执行 Vitest 测试 |
| `npm test -- tests/eventTriggers.test.ts` | 只跑球场事件测试 |
| `npm run build` | 生成内嵌资源的网页单文件 `dist/index.html` |
| `npm run studio` | 生成模型室 `dist-studio/studio.html` |
| `npm run verify` | 构建网页后执行，检查离线触控、音效、返回逻辑，输出到 `review-release/`。需安装 Playwright Chromium 或系统 Edge |
| `npm run check` | 顺序执行类型检查、测试、网页构建和联机服务构建 |

本地试玩构建结果可直接打开 `dist/index.html`。开发时请用 `npm run dev` 打开源工程。建议从大厅完成一次海岛首胜，确认奖励入库、战报详情和下一关入口，再刷新页面检查进度。开发地址与本地文件的浏览器存储相互独立。

## 可选平台

### Android 预览包

使用 Windows、PowerShell 7.4 或更高版本、JDK 11、Android SDK Platform 33 和 Build Tools 32.0.0。将 `java`、`javac`、`keytool` 加入 PATH，并将 `ANDROID_HOME` 或 `ANDROID_SDK_ROOT` 指向本机 SDK 根目录。构建脚本直接调用 Android 工具链，最低系统版本为 Android 8.0（API 26）。

```powershell
npm run build
pwsh -File ./Android/build.ps1 -CompileOnly
pwsh -File ./Android/build.ps1
```

第二行仅检查容器、图标和清单，可单独执行。完整构建要求 `dist/` 中只有 `index.html`。当前版本在根目录输出 `HeatwaveTennis-Events-11.0.5.apk`，校验记录写入 `Android/verification.txt`。设备需支持 OpenGL ES 3.0，并启用系统 WebView。

新电脑首次完整构建会在本机生成预览签名。签名不同的 APK 无法覆盖已有安装。发布更新请使用受控的原签名流程，保留 `Android/signing/` 在仓库之外。

### 微信小游戏

本地可选轻量包用 `npm run wx:lite` 构建到 `dist-wx-lite/`，用 `npm run test:wx:lite` 做 WebGL 1 和 2 的模拟启动验证。这两个命令也可直接用 `node tools/build-wx.mjs --lite` 与 `node tools/wx-smoke.cjs --lite` 执行。保留默认构建和源图。轻量包压缩不透明背景，对透明图保留同尺寸 alpha，六张大杯缩到 720 像素，部分角色渐变可见色阶。分包实测约 29.76 MiB，离项目预警线较近，新增资源后请复测。见[轻量包复核](qa-output/m3/wx-preview/验收.md)。


```sh
npm run wx
npx playwright install chromium
npm run test:wx
```

在微信开发者工具中按小游戏导入 `dist-wx/`。可在构建前通过环境变量设置 `WX_APPID`。首次未配置时使用游客标识。可选的 `VITE_WX_REWARDED_ID` 从构建环境或本地 `.env.production.local` 读取，商店礼包、额外击球、空仓木箱、宝箱跳过等待和奇遇加奖需要可用的广告位及平台接口。开发环境可模拟，未配置时正式包隐藏这些入口，保留每日首球和正常通关奖励。

`test:wx` 在 Chromium 中模拟宿主接口，仍需在开发者工具和真机检验触控、音频、存档和广告回调。当前资源量较大，分包合计超过构建脚本的 30 MiB 提示线。此导出用于本地验证，发布前须核对项目实际额度并处理资源拆分与远程加载。

### 联机服务

执行 `npm run lan` 构建并启动本地服务，默认访问 `http://127.0.0.1:8787/`。也可以分开运行 `npm run build:server` 和 `node dist-server/tennis.cjs`。部署时将 `tennis.cjs`、`index.html.gz`、`assets.pack` 放在同一目录。

服务默认监听所有网卡，限本机调试可设置 `TENNIS_LOOPBACK=1`。端口由 `PORT` 控制。自建联机服务时，在构建客户端前设置 `TENNIS_ROOM_URL` 指向自己的房间地址。对外部署时使用反向代理处理 HTTPS/WSS，另行设置 `PUBLIC_URL` 和可写的 `STATE_DIRECTORY`，将存档和天梯数据放在工程目录之外。

## 提交前检查

提交源码、所需素材和锁文件。将本机环境配置、签名材料、平台私有配置、服务端存档、依赖目录和构建产物留在仓库之外。客户端会内嵌 `VITE_` 前缀的构建变量，请勿在其中放置密钥。


## 道馆难度回归

工程的 `qa/` 保留本轮浏览器复核脚本与百关模拟脚本。部分截图脚本需要系统 Edge，输出在本地 `review-tests/`。运行下列命令可生成首战与连败辅助的同种子样本，每组 4,800 场。它们反映模拟输入下的胜率，不等同于真实用户胜率。

```sh
npx esbuild qa/tour1104.ts --bundle --platform=node --outfile=review-tests/tour.cjs
node review-tests/tour.cjs review-tests/first.csv 0 full 2
node review-tests/tour.cjs review-tests/retry.csv 5 full 2
```
