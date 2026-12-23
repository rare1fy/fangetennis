# 热浪网球 · 开发交接

**下一件事是修「已经到位，想挪半步，结果被锁了击球方向」。** 先按下面的步骤复现，再改输入判定。保留自动挥拍和主动选线两种打法。完成这件事后，优先看真人第一局的操作体验，再处理极限动作和弱网。

交接基线为 2026-12-23 发布的 **11.0.0**，游戏代码 [`9b96b39`](https://github.com/rare1fy/fangetennis/commit/9b96b39276ca0dcf52f952077c0991a524f73b0a)，当时的[正式服](https://save.sanplay.asia/fangetennis/)版本为 `f76c3c5d3fc2f2ed`。后续接手时先看 `git log -3 --oneline` 和 `git status -sb`，保留新提交及本机改动。以下待办按建议优先级排列。

## 1. 新电脑先跑起来

开发环境用 **Git、Node.js 24、npm、桌面 Chrome**。已提交运行所需的球员、球场、图集与音频。日常开发不需要先装 Java、Blender、Python，也不用先连 Colab 或云服务器。

首次拉取在父目录执行以下命令。已有仓库且已同步到最新版本时，在仓库根目录从 `node --version` 开始。

```powershell
git clone https://github.com/rare1fy/fangetennis.git
Set-Location fangetennis
node --version
npm ci
npm run dev
```

打开终端打印的 Vite 地址。**先用空白浏览器配置体验一次新手流程，保留原有玩家存档。** 老存档可以从大厅右侧的分数按钮进入「五球教学」。同一地址加 `/studio.html` 可以进模型室，按 P 暂停，用逗号和句号逐帧检查。

| 想做什么 | 从哪里开始 | 通过时应该看到什么 |
| --- | --- | --- |
| 先打第一局 | 五球教学 → 标准难度、闪电单打 | 漏球重试，教学不计分，结束后从 0∶0 开始，4 平下一球决胜 |
| 查主动选线 | 大厅 → 俱乐部 → 十球挑战 → 定点反击 | 按指定侧选线才记命中，纯前压或挑高不能靠系统自动选边过关 |
| 查进度 | 俱乐部 → 六站巡回赛、海岛杯、球场与收藏 | 重开页面后，星级、晋级阶段、熟练度和已装备外观仍在 |
| 查本地联机 | 另开终端运行 `npm run lan`，两端都访问 `http://127.0.0.1:8787/` | 普通窗口和无痕窗口各持一个游客身份。好友房抢 11 分，排位抢 5 分，双方比分镜像一致 |

**先辨认连接目标。** Vite 开发页默认连接同主机 8787 端口。直接打开 `dist/index.html` 和默认微信包时，点击联机会连接正式服。本机测试账号和排位用上表的回环地址。手机通过局域网 HTTP 可测好友房，云档和排位要求 WSS 或本机回环。构建时可用 `TENNIS_ROOM_URL` 指向自己的测试服。两个普通标签页会共享游客身份。

## 2. 第一张任务卡 · 修到位后的误选线

**已在 11.0.0 的实际输入和对局逻辑中复现。** 下表是脚本重放的结果。真人触屏误触频率尚未测量。

参照 [firstCourt.test.ts](tests/firstCourt.test.ts) 中 `keeps a planted flick` 的初始条件，每组都新开一局单打。第一球进入 `live` 后，设置 `game.x = game.ball.tx`、`game.z = game.ball.tz` 和 `game.ball.age = 0.35`，确认 `game.contactZone().ready`。用 900 × 1600 设计坐标在空白区 `(330, 970)` 按下，记作 0 ms。用同一指针，先推进 6 帧再推进 8 帧，每帧调用 `game.frame(1 / 60, 0, 0)`。

| 100 ms | 233 ms | 当前结果 |
| --- | --- | --- |
| 到 `(265, 970)` 抬手 | 无 | 正常打左线 |
| 移到 `(265, 970)` | 继续拖到 `(235, 970)` | 摇杆已接管，仍保留左线 |
| 移到 `(265, 970)` | 收到 `cancel` | 仍保留左线 |
| 只移到 `(320, 970)` | 继续拖到 `(235, 970)` | 摇杆接管，自动回击 |

[controls.ts](src/core/controls.ts) 在 195 ms 内移动超过 28 个设计像素时就发送选线。长拖转跑位或取消时，之前发送的意图仍在。第二、三组在触球前都留下了 `aim[0] ≈ [-0.684, 0]`。记录 `game.joy`、`game.aim[0]` 和发送次数。为排除后续跑位影响，在测试里设 `game.joy = null` 并推进至回击，检查新球的 `ball.tactic`。只看落点正负会把自动打向左侧也算作主动选线。

**建议做法与验收**

1. 在 [firstCourt.test.ts](tests/firstCourt.test.ts) 先写能复现的用例。跟踪本次手势产生的意图，转为长拖或取消时撤销它。保留玩家之前通过方向盘或键盘明确选好的线路。避免等抬手才反馈，尤其要测触球前最后几帧。
2. 依次看 [主输入分发](src/main.ts)、[手势判定](src/core/controls.ts)、[Match.queueAim](src/core/match.ts)、[击球结算](src/core/aim.ts)、[联机发送](src/net/client.ts) 和 [房间接收](server/rooms.ts)。注意客户端有合并发送，旧拍的撤销不能清掉下一拍。
3. 短划、方向盘、WASD 均可选线，中心键可取消。长拖能继续跑位，取消不残留意图。双指同时移动和选线、网络快照替换球对象、切后台再回来都要测。两端分别当接球方，核对本地箭头、服务器确认和实际出球。
4. 用相同来球重放修改前后的四组输入。再在手机上各打一局自动回击和主动选线，记录误选、漏接、滑步和下一拍残留。只做过模拟时明确写「真机待测」。

## 3. 后续优先级

| 顺序 | 要解决的问题 | 具体做法和判断依据 |
| --- | --- | --- |
| P0 · 真人手感 | 第一局是否看得懂、接得住、愿意再来 | 让首次接触游戏的人独立完成教学和一局抢五。记录每球重试、首个成功回合、误触、输分原因和是否主动再开。先改误导玩家的反馈，再决定是否改速度、接球半径或 AI |
| P1 · 角色动作 | 极限发球时肩部仍有局部拉伸，霜月和星璃裙摆存在历史共边问题 | 同一姿势看正侧背，逐帧比较抛球、过顶、击球、落地。六人都要过冲刺、横移、急停、贴身正反手、扑救和扣杀。检查肩尖、膝踝、鞋底、持拍手与球的相对位置。对照 [动作测试](tests/jointGuard.test.ts) 和 [脚步测试](tests/footwork.test.ts) |
| P1 · 真机与弱网 | 微信只做过模拟，真实公网双端测过好友房，排位和云档换机主要在本机验证 | 分别用两台手机、Wi-Fi 和移动网络检查冷启动、连续换人、低帧率、真机音频、首分、切后台、短断线和超过 16 秒的断线。排位只结算一次，好友局不改排位，回前台能继续候场。记录设备、实际延迟和重连时间 |
| P2 · 重玩与运营 | 体验完第一局后，下一步是否足够明确 | 观察玩家能否找到下一站、知道如何拿星和装备尾迹。复测每日首胜只奖一次、杯赛跨会话续打、存档冲突与恢复。扩大开放前，在隔离环境压测房间并做存档备份恢复演练 |

### 继续沿用的设计决定

- 单指跑位、靠近自动挥拍，主动选线提供额外收益。普通来球轨迹要清楚，曲线、分身等特殊效果按技能出现。保留完美回击、留大招和短暂慢放。
- 保留原版海岛球场构图，晴昼、日落、星夜是可切换的氛围。沿用现有蓝金卡通 UI、铺满屏幕的循环球拍背景。做新界面时先用 OpenGame Game UI Database 查参考，再看实际竖屏画面。
- 保留 A 版 Q 人形和六只动物。赤焰的识别点是黄发带、两簇火焰头。新角色先确认三视图，再在 Colab 上用混元 3D 制作。装备和宝箱仍关闭。
- 技术栈为 TypeScript、Three.js、Canvas、Web Audio、Node.js 和 WebSocket。单人与服务器共用比赛逻辑，客户端预测只影响呈现。排位只认服务端结果，单人云档不能改榜。

## 4. 改哪里、怎么测

| 改动 | 主要入口 | 快速验证 |
| --- | --- | --- |
| 选线、教学、落点、击球、AI | `src/core/{controls,coach,aim,movement,shot,match,flight}.ts` | `npm test -- tests/firstCourt.test.ts tests/aim.test.ts tests/pace.test.ts tests/feel.test.ts` |
| 人物、击球姿态、场地 | `src/present/{animalMotion,tennisStroke,rallyPose,limbIK,court,arena}.ts` | `npm test -- tests/cast.test.ts tests/jointGuard.test.ts tests/footwork.test.ts tests/strokes.test.ts tests/rallyPose.test.ts tests/detail.test.ts` |
| 大厅、赛制、俱乐部、积分、声音 | `src/ui/`、`src/core/{circuit,progress}.ts`、`src/audio/`、`src/effects/` | `npm test -- tests/ui.test.ts tests/circuit.test.ts tests/progress.test.ts tests/audio.test.ts` |
| 预测、好友房、排位、云档 | `src/net/`、`server/{rooms,ladder,accounts}.ts` | `npm test -- tests/prediction.test.ts tests/rooms.test.ts tests/ranked.test.ts tests/profile.test.ts` |

**换机验证已通过。** 在 Windows 上从 GitHub 重新拉取 `9b96b39`，使用 Node.js 24.19.0 和 npm 11.17.0 按锁文件全新安装。`npm run check` 通过了类型检查、34 个文件的 231 项测试、离线网页和联机服务构建。Vite 首页和模型室入口都能访问，离线 Chrome 实测通过了选角、开赛、暂停和返回大厅。

**11.0.0 的平衡数据来自模拟对局。** 共跑过 720 场双端换边和 540 场单人模拟。主动选线时六角色得分率在 45%～54%。同一组有反应延迟和落点误差的输入，对标准 AI 自动回击得分率为 71%，主动选线为 84%。这些数值用于发现回归，不能代替真人胜率或主观手感。

改玩法或平衡时，在 PowerShell 跑完整对照。默认测试使用较小样本。

```powershell
$env:TENNIS_LEAGUE = 'full'
try { npm test -- tests/aimLeague.test.ts }
finally { Remove-Item Env:TENNIS_LEAGUE -ErrorAction SilentlyContinue }
```

提交前按改动范围验证。

- **基础检查**先跑 `npm run check`，再跑 `npm run verify` 验证离线 Chrome。
- **联机检查**先用 `npm run lan` 启动当前版本，另开终端跑 `npm run verify:online -- http://127.0.0.1:8787/`。代码变动后先停掉旧进程，重新运行 `npm run lan`。验证脚本会比对本地构建和服务返回的网页，旧进程仍在提供上次启动时的版本。
- **微信检查**依次跑 `npm run wx` 和 `npm run test:wx`，再用开发者工具导入 `dist-wx` 真机调试。新工程默认用游客 AppID。真机联机前用自己的 `WX_APPID` 构建，在微信后台配置 socket 合法域名 `wss://save.sanplay.asia`。

## 5. 角色制作换机注意事项

[模型目录](TennisV8/models/) 有 12 套现役 GLB，动物编号 0–5、人形 12–17。每套含 23 段动画。动物 27 骨、人形 29 骨，保留独立权重。设定三视图在 [TennisV8/art](TennisV8/art/)，`*HumanModel.png` 是实际模型渲染图。运行时还会读取 `src/assets/cast.txt`、图集和高清贴图。

**关节脚本有防重复处理标记。** 当前六个人形已写入 `legVersion` 和 `hingeVersion`。[导出器](tools/export.mjs) 会跳过已做过的拓扑处理。只改 [fit-hinges.mjs](tools/fit-hinges.mjs) 后直接跑 `npm run models`，新关节算法不会应用到这批成品。

需要重新处理关节时，可以在完整 Git 历史中提取 `5020c61` 的已修腿、未修膝肘版。连腿部一起重做时改用 `ac60ab5`。浅克隆需先运行 `git fetch --unshallow origin`。以下 PowerShell 示例把输入输出都放到临时目录，当前分支保持不变。

```powershell
$work = Join-Path $env:TEMP ("tennis-rig-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work | Out-Null
git archive --format=zip -o "$work/source.zip" 5020c61 TennisV8/models
Expand-Archive -LiteralPath "$work/source.zip" -DestinationPath "$work/source"
npm run models -- --humans "$work/source/TennisV8/models" --out "$work/result"
```

交接时用 `5020c61` 实测能在临时目录导出 12 个 GLB，每个包含 23 段动画。临时输出不会自动接入游戏。只修改实战姿态时先查运行时代码。确定要更新烘焙动作或网格后，用相同输入去掉 `--out` 导出正式资源，执行 `npm run portraits`，在模型室与实战中检查。`npm run studio` 只生成 `dist-studio/studio.html`，开发时可直接用 Vite 的 `/studio.html`。更新 Blender 工程时用 Blender 5.2 在 `TennisV8` 目录执行 `blender --background --python team.py`，会覆盖 `TennisTeam.blend`。保留正式产物，清理本次试验目录。

仓库内可用成品重烘动作。完整重做投射贴图前还需找回原始白模和绑定前投射坐标等输入，不能只靠现有 GLB 还原整条生成流程。音频来源及重制方法见 [音效说明](src/assets/sounds/音效来源.md)。

## 6. 发布和交班

- 拉工程不会同步旧电脑的玩家进度。需要保留进度时，在原设备「联机对战 → 云存档」先上传，再生成三分钟有效的一次性连接码。新设备输入后确认读取。不要把连接码、游客密钥、SSH 私钥或微信私有配置写入仓库。
- [构建与部署说明](README.md#服务器) 列出了六个发布文件和校验清单。线上必须带 `assets.pack`，离线单文件不能替代线上分片包。云端的 `/var/lib/fangetennis` 独立保存排位与单人备份，发布时保留。新电脑如需部署，另行配置服务器访问权限。
- Git 推送和正式服切换是两个步骤。需要上线时先核对当前版本、活动连接和回退版本，再使用仓库安装脚本。上线后核对 [健康检查](https://save.sanplay.asia/fangetennis/health)，跑 `npm run verify:online -- https://save.sanplay.asia/fangetennis/`。该命令会创建真实好友房，并校验公网 HTML 与本地服务器构建一致。
- 下次交班按实际情况更新本文顶部的首要任务、基线提交、线上版本、已测设备和未解决问题。区分本地完成、Git 已推、正式服已生效和微信真机已验证。
