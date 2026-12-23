# 热浪网球 · 热浪巡回赛

[直接开打](https://save.sanplay.asia/fangetennis/) · 6 位球员、动物与 Q 版人形两种造型、12 种常规场地事件、导师融合、决燃和极限对决。单打可离线进行，战绩与角色榜保存在当前设备。装备与宝箱沿用 10.0.6 的关闭状态，保留数值逻辑和回归测试。

## 球员造型与动作

赤焰是小熊猫，雷影是狐狸，霜月是白兔，风铃是垂耳犬，夜瞳是猫，星璃是蜜糖熊。首次进入默认使用 Q 版人形。在「换人」页可切换动物和 Q 版，也可用 Q、E 键切换。此前选过的动物造型继续保留。旧立绘人形的存档自动对应同一球员的 Q 版人形，模型尚未接入时仅显示动物，保存其他球员不会丢失这项偏好。每个球员独立记住本机选择，外观不随联机房间同步。球员编号、属性、技能和存档沿用原有规则。大厅、选人和结算使用实时骨骼动画。技能特写、对阵卡和模型三视图由同一套模型渲染。六张动物设定三视图在模型完成后补绘，单独放在 `TennisV8/art/design`。六张 Q 版三视图在生成模型前完成，位于 `TennisV8/art/*Human.png`。模型室可对照设定图和从实际网格渲染的 `*HumanModel.png`，也能下载含动作的 GLB。

动物 GLB 内嵌 4096×2048 的前后投影纹理，Q 版人形各自内嵌一张 2048×2048 的 RGB PNG 贴图。游戏中每套造型使用独立的 2048 宽贴图，缓存最近使用的两套高清纹理，加载期间使用小图集。立绘按 768 像素、头像按 384 像素渲染。

每套造型有 23 段动画。冲刺和后撤时手脚交替，空手摆幅大于持拍手。横移时双手保持接球准备姿势，追球转身后随身体朝向逐渐切换到跑步。动物使用原来的 27 根骨骼，六个人形各自拟合肩宽、髋宽和四肢骨长，另加左右三角肌辅助骨，共 29 根。人形以自然展臂、微屈肘膝为绑定参考姿势，抬臂时肩部辅助骨跟随上臂相对参考姿态的一半旋转。手臂、腿、躯干、耳尖和尾巴使用渐变蒙皮，球拍固定在右腕。实战根据移动方向、速度、触球时机和球路混合姿势，接触时用双段手臂逆运动学校正拍面。球路和得分仍由比赛逻辑决定。支撑脚根据实际移动距离和方向锁定，鞋底按蒙皮网格定位。模型室可翻页查看所有动作、拖动旋转、慢放及下载 GLB。选定动作后，拖动帧条暂停定位。键盘 P 播放或暂停，逗号和句号逐帧查看，方向键切换球员或动作。

开场对阵与倒计时共 4.35 秒，镜头在抛球前回到比赛视角。常规得分展示 1.20 秒，下一分发球准备 1.35 秒，决胜分庆祝 1.45 秒后进入结算。必杀横幅最长显示 1.12 秒，速度在前 0.54 秒由 22% 平滑恢复。反弹和快速连发缩短到 0.72 秒横幅、0.32 秒慢放。下一次回击会提前收起横幅。设置中有完整和精简两档动效。精简档保留球路和比赛时钟，关闭开场运镜、镜头冲击等效果。

六只动物和 Q 版人形的身体网格由 Colab L4 上的混元 3D 2.1 生成。Q 版六人的网格根据各自三视图的正面生成，再用正面、侧面和背面进行贴图投射。用 tools/skin-human.py 的 --rig 参数指定同名动物 GLB，加 --projection 保留绑定前坐标，再由 tools/project-squad.py 的 --sheet 参数读取对应的 *Human.png，完成 UV 展开和贴图烘焙。在原始投射版上用 tools/refit-human.py 重定位关节并刷权重。tools/bake-outfit.py 按身体分区重烘服装、手臂和鞋袜，--fitted 可读取同拓扑展臂模型精修袖孔。tools/bake-heads.mjs 从投射版重建头部并合并身体贴图。执行 npm run models -- --humans 绑定目录 --albedos 合并贴图目录 写入新模型。人形导出时先按 UV 岛共享的顶点平滑一次，保留鞋底接触面。tools/fit-legs.mjs 在伸腿坐标系下重建从鞋口到膝下的环形网格，补齐膝盖弯曲分段，把鞋帮绑定到鞋骨，并将鞋袜颜色烘焙到原贴图的空白区域。转换后重新计算法线。网格上的 body.surfaceVersion 和 body.legVersion 分别标记平滑与腿部重绑，后续运行 npm run models 只更新动作，不会重复细分。修改腿部轮廓时需用 --humans 传入重绑前的模型。六张脸的眉眼、嘴和头饰按各自的模型坐标定位。修改 tools/bake-heads.mjs 或 tools/refine-jerseys.mjs 后，可用 node tools/bake-heads.mjs --out 新目录 重烘，再用 npm run models -- --albedos 新目录 写入模型。最后运行 npm run portraits 刷新图集。模型元数据里的 geometrySHA256 对应传入绑定工具的原始网格文件。

动物的配色、服装和五官取自原球员的正反面图。背面不可见的三条短尾或长尾沿用原来带骨骼的配件，另外三条按推理结果修形。球拍仍由项目构建，跟随右腕挂点。

首次点击解锁声音后，大厅和选人页会循环播放八小节配乐，入场后淡出。近场和远场分别轮换三种回击声，脚步跟随落脚，设置中的声音开关同时控制配乐和音效。音源由本机 Stable Audio 3 Medium 生成。

## 操作与球场

- 大厅点「换人」或左右滑动切换六位球员。选择页点击五维图可查看数值，技能页展示当前球员的七项能力。
- 单打点「开始比赛」。在屏幕空白处拖动或用方向键跑位，琥珀色落点环转绿并出现「已到位」时可以停下蓄力。普通球不再左右摆动，特殊球保留各自的弧线、假动作和落地变化。
- 设置里可切换固定和跟随镜头、画质与音效。新存档默认固定镜头，原存档沿用上次设置。系统启用减少动态效果时，额外的镜头震动与大招特写会关闭。
- 「练习」可单独练 23 种球路，「事件」可试玩 12 种场地效果。这两项和好友联机都不改动单打积分。旧存档保留全局数据，分球员历史出场按现存赛季场次与累计胜场中的较大值初始化，分球员完美回击从升级后开始累计。
- [界面设计](docs/游戏UI设计/界面演示.html) 记录了 40 个设计状态。房间在双方连接后自动开赛，断线会自动重连，双方同意重赛后自动进入下一场。

## 好友对战

1. 双方打开游戏，选择球员。房主点「联机对战」和「创建房间」。
2. 房主复制邀请链接给好友，也可直接分享六位房间号。
3. 好友打开链接后可换球员，点「加入房间」。也可以在联机页手动输入房间号。
4. 拖动屏幕或用方向键跑位，接近落点会自动挥拍。先得 11 分并领先两分获胜。双方在结算页选择「再来一场」后重赛。

房间由 Node.js 在内存中维护，浏览器与微信通过 WebSocket 连接。服务器以 60 Hz 推进，通常每秒发送约 30 帧状态。客户端仅上报方向和会话操作。切到后台时比赛等待，短时断线会自动尝试恢复。连续离开或失联约 16 秒后关闭对局。关闭页面、刷新或重启服务可能结束比赛。联机赛不计入本地单打积分。

## 开发与构建

建议使用 Node.js 24，在仓库根目录执行。

~~~sh
npm ci
npm run dev
~~~

| 命令 | 结果 |
| --- | --- |
| npm run check | TypeScript 检查、Vitest、Vite 网页和 Node 房间服务构建 |
| npm run build | 生成 dist/index.html，单文件可直接离线打开，构建时通过 Sharp 将网页图集编码为同分辨率 WebP，微信界面分包仍用原 PNG |
| npm run lan | 构建后在本机 8787 端口提供游戏和局域网房间，按终端输出的地址访问 |
| npm run wx | 打包 dist-wx，可直接导入微信开发者工具 |
| npm run test:wx | 用无 DOM Worker 测试已构建的微信包，含 WebGL 1/2、触控、音频与模拟微信接口 |
| npm run verify | 用 Chrome 验证单文件网页在断网条件下可进入对战 |
| npm run verify:online -- https://save.sanplay.asia/fangetennis/ | 两个独立 Chrome 会话核对线上包及建房、加入、镜像计分和退出 |
| npm run balance | 12 种常规事件轮换的固定种子对战模拟，可用 ROUNDS 和 SEED 调整轮次与种子 |
| npm run portraits | 用本机 Chrome 离线渲染角色图集、启动图和三视图 |
| npm run studio | 生成 dist-studio/studio.html，开发时也可访问 /studio.html |
| npm run models -- --out 路径 | 从现有 GLB 读取已接入的蒙皮，重新烘焙每套 23 组动作，打包游戏网格与贴图。省略参数时更新 TennisV8/models 和 src/assets |

浏览器验证使用本机 Chrome。开发服务器默认连接同一主机 8787 端口；需要本地联机时另开终端执行 npm run lan。只在本机运行可设置 TENNIS_LOOPBACK=1。本地单文件和微信包默认连接正式房间服务，网站版默认连页面所在目录下的 room。构建前设置 TENNIS_ROOM_URL 可覆盖为其他完整的 WebSocket 地址。

人形按球员独立接入。文件名依次为 EmberHuman、VoltHuman、FrostHuman、MintHuman、VesperHuman、NovaHuman。把同名三视图 PNG 放入 TennisV8/art，绑定完成并嵌入贴图的 GLB 放入 TennisV8/models。执行 npm run models 后再执行 npm run portraits。模型清单由实际 GLB 决定，动物编号为 0–5，人形编号为 12–17。6–11 保留给旧存档迁移。微信和网页构建时，对超过 1.35 MiB 的球员贴图使用原尺寸 JPEG 4:4:4 编码。微信把网格分配到不同分包中，按球员编号装载。

微信包默认使用游客 AppID，支持 WX_APPID 或沿用已有工程配置。发布自己的微信版本时在对应小游戏后台配置 socket 合法域名 wss://save.sanplay.asia。开发版上传、提审和真机验证独立进行。

## 代码与资源

- src/core 包含独立 Match 实例、飞行曲线、击球、AI、判分、成长和数值表，房间服务直接复用。
- src/present 用 Three.js r162 绘制场地与混元蒙皮球员，src/effects 绘制特效，src/ui 自绘大厅和比赛操作。界面纹理在 WebGL 主画布合成。
- src/platform 处理画布、输入、安全区、存档和生命周期，src/audio 处理 Web Audio 与 38 个由本机 Stable Audio 3 生成的采样，src/net 维护联机客户端。
- src/assets 存放运行图集与音效。[音效来源及重制](src/assets/sounds/音效来源.md)。
- TennisV8 保留角色参考图、模型、Blender 5.2 LTS 工程与生成工具。先运行 npm run models 和 npm run portraits，再在该目录运行 blender --background --python team.py，命令会覆盖 TennisTeam.blend。
- docs 下的旧版报告、球员手册和 Android 记录供历史对照。旧 Java 外壳、网页实现和历代实验脚本可查 Git 初始版本 04b76c2，当前工程不依赖 Java、Android SDK 或 WebView。

## 服务器

公网游戏和房间使用同一 HTTPS 站点的 /fangetennis/ 路径。健康检查位于 /fangetennis/health，WebSocket 位于 /fangetennis/room。服务进程由 systemd 管理，只监听 127.0.0.1:18867。Caddy 负责 TLS 和路径转发。房间数默认最多 32 个，此为保护上限，未做容量压测。

npm run check 生成 dist-server/tennis.cjs 和压缩网页 dist-server/index.html.gz。服务端需 Node.js 22 或更高版本，无需在服务器安装 npm 包。部署使用 server/install.sh、server/fangetennis.service 和 server/Caddyfile.fragment，脚本针对现有站点布局。将这三个文件和两个构建产物放入独立暂存目录，生成包含五个文件的 SHA256SUMS，核对目标站点配置后以 sudo bash install.sh 安装。脚本在 /opt/fangetennis/releases 保留版本并切换 current，首次添加路由前备份、验证 Caddy 配置。更新服务会中断进行中的房间。
