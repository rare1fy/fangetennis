# 装备与排位图标

这七张透明 PNG 是本作制作图集时使用的原稿。游戏正常运行和打包直接读取 `src/assets/` 里的成品。原稿只用于美术维护。

| 原稿 | 内容 | 对应图集 |
| --- | --- | --- |
| `gear/0.png` 至 `gear/4.png` | 每张两套装备，逐行排列球拍、护腕、球鞋，共 30 件 | `gear.png`，1536×1280 |
| `ranks/0.png` | 金、银、铜牌 | `ranks.png` 第一行 |
| `ranks/1.png` | 青铜新秀至热浪传奇六枚段位图标 | `ranks.png` 第二、三行，整张 768×768 |

从项目根目录使用 Node.js 24 和 `npm ci` 安装的依赖。先运行只读检查，重新生成图集并逐像素对比现有成品的颜色与透明度。球拍会额外检查网孔透明度。

```sh
node tools/pack-gear.mjs --check
node tools/pack-ranks.mjs --check
```

需要导出时运行下列命令。默认输出到项目的 `review-art/`，重复执行会更新该目录里的同名文件。也可以加 `--out 路径` 指定独立输出目录，相对路径按运行命令的目录解析。

```sh
node tools/pack-gear.mjs
node tools/pack-ranks.mjs
```

输出目录根部是 `gear.png` 和 `ranks.png`。子目录 `gear/`、`ranks/` 保存 512×512 的单件图标，`review/` 包含两张总览图和装备透明度记录。替换原稿时保留顺序和透明背景，确保相邻图标轮廓分开。验收导出的图集后，再将所需成品复制到 `src/assets/`。
