# 热浪网球 · 热浪巡回赛 10.0.6

竖屏卡通网球游戏，包含六名角色、导师融合、十二种场地事件、决燃与极限对决。可单机游玩，也可以在同一局域网内对战。角色榜和存档保存在设备本地。装备和宝箱代码保留，当前版本通过 GEAR_CHESTS_ENABLED 关闭。没有在线账号、付费服务或全服排名依赖。

## 快速启动

安装 Git 和 Node.js 24（验证版本 24.22.3）。在终端运行以下命令。

```sh
git clone https://github.com/rare1fy/fangetennis.git
cd fangetennis/TennisV8
node build.cjs
```

用开启 WebGL 的 Edge 或 Chrome 打开生成的 index.html。所有运行资源已内嵌，可离线使用。请编辑 source.html，然后重新构建。index.html 和 tools/preview.html 会被覆盖。使用 Node 内置模块与随仓库提供的 Three.js，无需 npm install，也无需 Git LFS。

要使用网页局域网模式，在 TennisV8 目录执行 `node build.cjs --lan`。用浏览器访问终端输出的地址。其他设备接入同一可信网络，使用局域网地址，允许防火墙放行 TCP 8787。只在本机调试可设置环境变量 TENNIS_LOOPBACK=1。Ctrl+C 停止服务。

## 技术和目录

渲染使用 Three.js r160（WebGL），游戏逻辑、场景和动画由 JavaScript 驱动，界面使用 HTML、CSS 和 Canvas 2D。安卓使用 Java WebView。无需额外游戏编辑器。

|路径|用途|
|---|---|
|TennisV8/source.html|界面、数值表、技能、事件、比赛循环、局域网和本机存档|
|TennisV8/athletes.js、court.js、stage.js|角色、动作、场景、程序材质与着色器、模型预览|
|TennisV8/audio.js、sounds/|程序音效、原始 PCM 音色库、生成脚本及来源说明|
|TennisV8/art/、根目录的 PNG 图集|角色参考图、头像、背景和图标|
|TennisV8/models/、TennisTeam.blend|六个 GLB 模型与已打包参考图的 Blender 4.0 工程|
|TennisV8/tools/|Three.js、GLTFExporter、许可及开发工具|
|TennisV8/studio.html、export.cjs、team.py|模型展示、导出和 Blender 场景生成|
|TennisV8/build.cjs、各测试脚本、qa/|构建、联机服务、自动测试和事件模拟|
|Android/|清单、Java 源码、安卓资源、打包脚本|
|docs/|版本报告与历史记录，以本 README 和当前源码为准|

## Android 体验包

在 Windows 上使用 PowerShell 7.3 或更新版本、Node.js 24、JDK 11（验证版本 11.0.16.1）及 Android SDK。将 java、javac、keytool 加入 PATH，安装 platforms;android-33 与 build-tools;32.0.0。将 ANDROID_HOME 指向 SDK 根目录。工程直接调用 Android 构建工具，无需 Gradle。在仓库根目录执行以下命令。

```powershell
pwsh -NoProfile -File ./Android/build.ps1
```

输出 HeatwaveTennis-10.0.6.apk，最低 Android 8.0，需系统 WebView 支持 WebGL。首次构建会在当前用户的 LocalAppData 下的 HeatwaveTennis/signing 新建预览签名及加密凭据，凭据仅适用于对应的 Windows 用户环境。不要提交或分享签名目录。其他电脑可以构建独立体验包，但新密钥无法覆盖安装原签名版本。需要保留旧存档时应先保留原安装，使用另一台设备或模拟器验证。两端联机请使用相同版本。

## 验证与资源再生成

在 TennisV8 目录运行以下命令。

```sh
node test.cjs
node balance.cjs
node heat-test.cjs
node ignition-test.cjs
node skills-test.cjs
node motion-test.cjs
node tour-test.cjs
node lan-test.cjs
```

联机测试需要本机 8787 端口空闲。tour-test 在内存中临时开启储备系统。可选的事件模拟在 TennisV8/qa 下运行 `node league.cjs ../source events 12`，并行运行 17,280 场，结果写入本地 JSON。详情见 [10.0.6 事件报告](docs/10.0.6.md)。

可直接打开 studio.html 查看角色。重新导出模型可在 TennisV8 运行 `node export.cjs`，再用 Blender 4.0 的后台模式执行 `blender --background --python team.py`。上述命令会覆盖模型或场景，建议在工作分支操作。现有 blend 内嵌六张图，若另存渲染请检查输出路径。游戏实际运行从脚本创建模型。

构建无需重新生成音频。仅重做音色时需 Python 3、numpy、scipy、soundfile 以及两份外部采样，见 [音效来源](TennisV8/sounds/音效来源.md)。Three.js 许可见 [LICENSE](TennisV8/tools/LICENSE.txt)。仓库不含真实广告、支付密钥或本机签名材料。

