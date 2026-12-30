# 冠军擂台试玩手册

首次通关冰晶岛或星辉岛，点「领取荣誉」，再点奖杯页左下角的「三场擂台」或「六场擂台」，确认赛程后开战。想先领满星奖励或前往下一馆，点右边金色按钮。随时也能从海图底部的「挑战」或「奇遇」进入海上挑战，再点右上角奖杯。每场先得 3 分的一方获胜，赛程用金圈标出下一位对手。保留原有单手操作。

1. 先在大厅选好出场球员。开赛后，本轮球员和场数固定。中途换人后须换回原球员才能续赛。
2. 晋级后点亮一张能力卡，再点确认。赛程上点已选图标可查看效果。每张能力一轮最多取得一次。香蕉弧线和幻影双生、巨拍和闪电跑鞋、极限慢球和冰冻脚印、幸运口袋和能量专家各自互斥。终场直接结算。
3. 赛间可离开。返回后从海上挑战右上角继续，原选项和进度保留。局内暂停可原比分恢复。退赛或对局中关闭游戏算负。
4. 失利后先看最后一球的走位建议。返回擂台，可确认「免费重开」从第一场开始，或点右上角「结束本轮」收起提醒。也可自选复活，每轮限一次，保留已选能力并重赛当前对手。取消、播放失败或未成功保存时不扣资格。结束或跨周后清除本轮能力。
5. 每周一北京时间零点更新主题。累计获胜 3 场得 12 个冠军网球，六场夺冠再得 12 个，每周总计最多 24 个。第三岛体验只计累计胜场。已获奖励和历史最佳保留。旧周未结束的对局不计入新周。采用设备离线时间，回拨不重复发奖。
6. 六场夺冠后，回大厅换另一名球员挑战。六人的夺冠记录跨周保留，全员夺冠后显示下周主题。换人夺冠不会重复领取周奖。旧存档只补录能从上轮完整夺冠记录确认的球员。

## 工程复核

测试在项目目录执行。触控脚本自行启动并关闭独立开发端口 5219。已有独立预览时也可指定 QA_URL。

~~~powershell
node node_modules/vitest/vitest.mjs run tests/m3Arena.test.ts
node qa/m3-arena.mjs local
node qa/m3-arena-entry.mjs
node -e "require('esbuild').buildSync({entryPoints:['qa/m3-arena-play.ts'],bundle:true,platform:'node',outfile:'qa-output/m3/arena/sim.cjs'})"
node qa-output/m3/arena/sim.cjs 12 3 verify-3
node qa-output/m3/arena/sim.cjs 12 6 verify-6
node qa-output/m3/arena/sim.cjs 18 3 verify-hold-3 12
node qa-output/m3/arena/sim.cjs 18 6 verify-hold-6 12
~~~

24 项专项测试通过。包括三场体验、同周转完整赛、进程中断、赛间重载、损坏存档、12 张卡、互斥、重复回调、限额、周界、前三场速度、免费重开和球员夺冠记录。两个独立模块用 esbuild 压缩后合计 15,566 字节，合并 gzip 约 6.3 KiB，未计公共文件接线。复用现有立绘、地平线、奖杯和技能图集。

### 两轮美术自检

- 第一轮使用 Edge 移动触控模拟，检查 360×640 和 360×800。短屏体验赛解锁条件挤压退赛提示，头像路线遮住立绘脚部，复活后再败时新轮还显示已复活。截图见 [初版体验赛](../qa-output/m3/arena/pass1/640-trial.png) 和 [初版再败](../qa-output/m3/arena/pass1/640-out.png)。首次运行时开发服务器监听截图目录出现文件占用，长屏已单独补跑。后续用独立服务关闭文件监听。
- 第二轮上移赛程和奖励区、调整立绘高度，修正旧轮提示。两个屏型共 30 张图，包含选卡高亮、点按已选卡、结束确认、复活、终场，见 [第二轮记录](../qa-output/m3/arena/pass2/checks.json)。追加总额用尽与未保存保护后再次复核，两屏共 31 张图，无页面错误。见 [复核记录](../qa-output/m3/arena/final/checks.json)、[体验赛](../qa-output/m3/arena/final/640-trial.png)、[选卡](../qa-output/m3/arena/final/800-choice.png)、[额度用完](../qa-output/m3/arena/final/800-daily-limit.png)、[夺冠](../qa-output/m3/arena/final/640-crown.png)。触控脚本使用预设比分，仅验证界面与结算。

### 分阶段复核

[首通入口实测](../qa-output/m3/arena/entry/checks.json)覆盖两种屏型的[冰晶岛](../qa-output/m3/arena/entry/30-640-trophy.png)和[星辉岛](../qa-output/m3/arena/entry/60-800-trophy.png)。从胜利结算到首战原先沿「领取荣誉」和「启程」需点 7 次，有奇遇时需 6 次。现在只需点 3 次，均在屏幕下方。赛间退出后仍可[领取满星奖励](../qa-output/m3/arena/entry/30-800-master.png)并进入下一馆。若解锁六场时三场体验未结束，[本轮继续，下一轮再进入六场](../qa-output/m3/arena/entry/60-640-carry-schedule.png)。触控脚本用预设决胜分，检查奖杯、赛程、开赛、赛间返回、满箱和奇遇保留，共 42 张截图。

[分档数据和调整依据](../qa-output/m3/arena/阶段复核.md)记录同种子调前 8,083 场、实装 8,284 场。调整后，慢档三场体验通关 180/300，六场夺冠 25/360。前三场对手的合击球横向距离大于 3.5 个场地单位时，分别多留 60、60 和 80 毫秒。后半赛程维持原速。

[两屏复测](../qa-output/m3/arena/polished/checks.json)包括[暂停](../qa-output/m3/arena/polished/640-paused.png)、[重载续选](../qa-output/m3/arena/polished/640-resume-pick.png)、[已选卡恢复](../qa-output/m3/arena/polished/640-resume-ready.png)、[自然失分](../qa-output/m3/arena/polished/640-loss.png)、[免费重开](../qa-output/m3/arena/polished/800-restart-confirm.png)、[冠军决赛](../qa-output/m3/arena/polished/640-final.png)、[首名冠军](../qa-output/m3/arena/polished/640-crown.png)和[全员夺冠预览](../qa-output/m3/arena/polished/640-all-champions.png)。短屏第二场用零走位打至自然失败，其余界面检查使用预设比分，全员夺冠预览设置进度位。真实播放服务仍须在已接入的设备验证。

### 早期零复活模拟

[逐场记录](../qa-output/m3/arena/simulation.json)覆盖 6 名球员、6 种周主题、每组 6 个种子。只给走位输入，不预设比分。每轮首次失败即结束，未使用复活。

| 输入档 | 轮数 | 总场数 | 赢下第三场 | 夺冠 |
|---|---:|---:|---:|---:|
| 慢 | 72 | 269 | 34 | 6 |
| 中 | 72 | 398 | 66 | 34 |
| 快 | 72 | 432 | 72 | 67 |
| 合计 | 216 | 1,099 | 172 | 107 |

模拟按三个档位设置反应时间、走位速度、落点误差，慢速组进入决赛 23 轮，夺冠 6 轮。建议在真机上复测慢输入时的决赛难度。模拟结果不能代表真实玩家胜率、留存或正式广告完成率。
