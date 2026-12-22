# 热浪网球 Android 9.9.2 体验版

## V9.9.2 当前版本

调整融合收益和跟随角色的提示，测试数据见 V9.9.2-融合与技能提示.md。手机安装 HeatwaveTennis-9.9.2.apk。联机双方请用同一版本。

## V9.9.1

融合球路与过网节奏更新。详情见 V9.9.1-融合复测.md。安装 HeatwaveTennis-9.9.1.apk，联机双方请使用同一版本。

## V9.9.0

球员外观和步法更新。打开 TennisV8/studio.html 可旋转、慢放和下载七段动作的 GLB。使用 node export.cjs 后通过 Blender 4.0.2 后台运行 team.py 生成球员工程。实战移动由游戏控制，动作保留重心、腾空和随动。Android 安装包 HeatwaveTennis-9.9.0.apk。

## V9.8.1

单机电脑优化首跳预判与开局回位，保留超级弹跳 +45% 弹高。见 V9.8.1-回合复测.md 和 TennisV8/rally.cjs。安卓安装包 HeatwaveTennis-9.8.1.apk。

## V9.8 原有功能

本轮完成六人专属网前截击、步幅和跑姿混合、霜月基础扑救降至 18%。普通截击不加顿帧。最新规则、动作和 17,280 场统计见 V9.8-截击与步法.md。关键文件 TennisV8/source.html、athletes.js、court.js、audio.js、balance.cjs 和 audit98.cjs。下一步在安卓真机体验抢点手感和不同速度的步幅，检查同网对战。旧版数值以本轮报告为准。

## 安装与联机

安卓体验包 HeatwaveTennis-9.9.0.apk 单独发布。两部同版本安卓手机接入同一 Wi-Fi，双方选择局域网对战。一方创建房间，另一方粘贴完整的 IP 和六位房间号，格式如 192.168.1.8:123456。房主在本机模拟比赛，使用内网 TCP 28787，不需要电脑。只在信任的内网使用，路由器客户端隔离、VPN 或系统网络权限可能阻止连接。对战请保持前台，任一方退出会结束该局。电脑版仍使用 node build.cjs --lan 的独立房间服务，手机直连与电脑房间不互通。

安卓大厅左上角可一步关闭应用，单机局内右上角退出回大厅。点击五维图切换解释。局内点击底部导师进度看加成和各组融合，单机暂停，联机继续。五维和 60 招改动见 V9.7-五维与融合实测.md，截图见 V9.7-界面对比.html。未做双安卓真机互联，下一步先验证两部手机的房间连接、横向移动跟随、切后台和重赛。留意雷影对星璃在部分样本的胜率和霜月闪切触发率。


从 PowerShell 7 执行 Android/build.ps1，使用 JDK 11、Node.js、Android SDK platform 33、build-tools 32.0.0，最低 Android 8.0。项目包括 TennisLink.java，构建时与 TennisActivity.java 一起编译。签名保存在本机 %LOCALAPPDATA%/HeatwaveTennis/signing，不随开发包分发。更换安装密钥将无法直接覆盖旧版本。