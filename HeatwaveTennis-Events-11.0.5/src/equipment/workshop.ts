import { type Paint, white, yellow } from "../ui/paint";
import type { Command, ScreenState } from "../ui/types";
import {
  auroraBalls,
  auroraPrice,
  shardPrice,
  type ShardDeal,
  nextChestSticker,
  partyBalls,
  partyPrice,
  partyWins,
  spendShards,
  stickerPrice,
} from "../core/islandTour";
import { paintContrail } from "../effects/m1Skins";
import { icon, stickerCase } from "../ui/m1Style";

const sky = "#9be9ff";
const auroraLooks = [
  { name: "蓝绿", left: "#4bfdee", right: "#a886ff" },
  { name: "粉紫", left: "#fc498d", right: "#784dff" },
  { name: "金橙", left: "#ffdf37", right: "#ff5c32" },
];
function auroraPreview(
  p: Paint,
  cx: number,
  cy: number,
  w: number,
  index: number,
) {
  const look = auroraLooks[index];
  const g = p.g,
    t = p.motion ? p.now * 0.001 : 0;
  g.save();
  g.translate(cx, cy);
  g.scale(w / 120, w / 120);
  p.panel(
    -60,
    -52,
    120,
    104,
    17,
    p.grad(0, -52, 0, 52, "#140c43", "#533390", "#073f81"),
    "#81e7ff",
    3,
  );
  for (let i = 0; i < 35; i++) {
    const y = -24 + 12 * Math.sin(i * 0.22 + t) + 5 * Math.cos(i * 0.45 - t);
    p.rect(
      -51 + i * 3,
      y - 11,
      3,
      38,
      p.grad(
        0,
        y - 11,
        0,
        y + 27,
        look.right + "00",
        i < 20 ? look.left : look.right,
        look.left + "00",
      ),
    );
  }
  p.shape(
    [
      [-29, 5],
      [29, 5],
      [53, 43],
      [-53, 43],
    ],
    "#062873",
    look.left,
    3,
  );
  p.rect(-41, 19, 82, 2, "#faff80");
  p.rect(-1, 5, 2, 37, "#a3efff");
  for (let j = 1; j < 12; j++)
    p.circle(
      -46 + ((j * 43) % 92),
      -46 + ((j * 37) % 42),
      1 + (j % 3) * 0.5,
      "#ffffff",
    );
  g.restore();
}
export class ShardWorkshop {
  private confirm?: ShardDeal;
  private visible = false;
  private until = 0;
  private message = "";
  open() {
    this.reset();
    this.visible = true;
  }
  reset() {
    this.visible = false;
    this.confirm = undefined;
    this.until = 0;
  }
  back() {
    if (!this.visible) return false;
    if (this.confirm !== undefined) this.confirm = undefined;
    else this.reset();
    return true;
  }
  draw(
    p: Paint,
    s: ScreenState,
    act: Command,
    back: () => void,
    returnLabel: string,
  ) {
    if (!this.visible) return;
    const m = s.islands.m1;
    const notify = (text: string) => {
      this.message = text;
      this.until = p.now + 1840;
    };
    const owned = m.stickers.filter((id) => id >= 60 && id < 66).length;
    const light = m.aurora ? partyWins - m.aurora : 0;
    p.targets.length = 0;
    p.fillScreen("#041733c9");
    p.hit(0, -p.edge, 900, 1600 + 2 * p.edge, back);
    p.hit(32, 420, 836, 580, () => {});
    p.box(38, 420, 824, 560, "#103e8c", "#071b4b", 33);
    p.ink("碎片工坊", 72, 487, 50, white, 348, "left");
    p.text("重复装备自动转为碎片", 450, 565, 35, sky, 715);
    {
      icon(p, "sys", 3, 639, 484, 73);
      p.ink(s.gear.shards, 745, 487, 42, yellow, 141);
      const missing = nextChestSticker(s.islands);
      const offer = (
        deal: ShardDeal,
        y: number,
        title: string,
        note: string,
        price: number,
        disabled: string,
      ) => {
        p.panel(62, y, 776, 160, 24, "#19549a", "#3883cc", 3);
        if (deal === "party") {
          paintContrail(
            p.g,
            "party",
            Array.from({ length: 17 }, (_, i): [number, number] => [
              195 - i * 7,
              y + 60 + i * i * 0.2,
            ]),
            20,
            p.motion ? p.now / 1000 : 0,
            p.motion,
          );
          p.circle(188, y + 60, 19, "#cfff24", "#103969", 3);
        } else if (deal === "aurora") auroraPreview(p, 140, y + 80, 118, light);
        else if (deal) stickerCase(p, 140, y + 80, 120);
        else icon(p, "sys", 7, 140, y + 80, 120);
        p.ink(title, 217, y + 52, 39, white, 341, "left");
        p.text(note, 217, y + 110, 29, sky, 353, "left");
        p.button(
          580,
          y + 27,
          236,
          115,
          disabled || price + " 碎片",
          () => {
            if (disabled) {
              notify(
                deal
                  ? "海岛挑战已生效 · 到期后可再次兑换"
                  : "去大厅开箱收取贴纸",
              );
              return;
            }
            if (deal === "aurora" && m.balls < auroraBalls) {
              notify(
                "还差 " + (auroraBalls - m.balls) + " 个冠军网球 · 开箱获得",
              );
              return;
            }
            if (s.gear.shards < price) {
              notify(
                "还差 " + (price - s.gear.shards) + " 碎片 · 重复装备可转化",
              );
              return;
            }
            this.confirm = deal;
          },
          disabled
            ? "dark"
            : s.gear.shards >= price &&
                (deal !== "aurora" || m.balls >= auroraBalls)
              ? "gold"
              : "blue",
          36,
        );
      };
      if (owned === 6) {
        icon(p, "sys", 0, 424, 484, 72);
        p.ink(m.balls, 527, 487, 40, yellow, 128);
        offer(
          "aurora",
          609,
          "极光球场",
          m.aurora
            ? "本轮生效 · 落败不扣次数"
            : "另需 " + auroraBalls + " 球 · 3 胜 3 色",
          auroraPrice,
          m.aurora ? "剩 " + m.aurora + " 胜" : "",
        );
      } else
        offer(
          missing,
          609,
          "抽贴纸 " + owned + "/6",
          missing ? "集齐 6 张可兑换极光球场" : "剩余贴纸已在宝箱中",
          stickerPrice,
          missing ? "" : "待开箱",
        );
      offer(
        "party",
        786,
        "彩虹庆典",
        "海岛 " + partyWins + " 胜 · 每箱多 " + partyBalls + " 球",
        partyPrice,
        m.party ? "剩 " + m.party + " 胜" : "",
      );
    }
    if (this.until > p.now) p.ink(this.message, 450, 1040, 34, yellow, 779);
    p.button(204, 1105, 492, 111, returnLabel, back, "blue", 46);
    if (this.confirm !== undefined) {
      p.targets.length = 0;
      const deal = this.confirm,
        party = deal === "party",
        aurora = deal === "aurora",
        price = shardPrice(deal);
      p.fillScreen("#03112acb");
      p.hit(0, -p.edge, 900, 1600 + 2 * p.edge, () => this.back());
      p.box(56, 426, 788, 717, "#2062b3", "#061a4b", 42);
      p.hit(56, 426, 788, 717, () => {});
      p.actionText(
        party ? "开启彩虹庆典" : aurora ? "点亮极光球场" : "抽取宝箱贴纸",
        450,
        518,
        58,
        649,
      );
      if (party) {
        paintContrail(
          p.g,
          "party",
          Array.from({ length: 29 }, (_, i): [number, number] => [
            649 - i * 14,
            610 + i * i * 0.17,
          ]),
          44,
          p.motion ? p.now / 1000 : 0,
          p.motion,
        );
        p.circle(647, 610, 47, "#e3ff27", "#062346", 5);
        p.circle(633, 594, 13, "#ffffc5");
      } else if (aurora) {
        auroraLooks.forEach((look, i) => {
          const x = 247 + 203 * i;
          auroraPreview(p, x, 651, 171, i);
          p.ink(look.name, x, 757, 32, look.left, 161);
        });
      } else stickerCase(p, 450, 679, 218);
      p.text(
        party
          ? "普通回球带彩虹尾迹，海岛落败不扣次数"
          : aurora
            ? "海岛每胜换色 · 3 胜结束 · 败场不扣"
            : owned === 5
              ? "集齐后回到本页可兑换极光球场"
              : "随机抽取一张未拥有的宝箱贴纸",
        450,
        821,
        34,
        white,
        690,
      );
      const bill = "碎片 " + s.gear.shards + " → " + (s.gear.shards - price);
      p.ink(
        aurora
          ? bill + "   冠军球 " + m.balls + " → " + (m.balls - auroraBalls)
          : bill,
        450,
        907,
        aurora ? 36 : 43,
        yellow,
        693,
      );
      p.button(94, 988, 314, 115, "取消", () => this.back(), "blue", 44);
      p.button(
        431,
        988,
        372,
        115,
        typeof deal === "number" ? "确认抽取" : "确认兑换",
        () => {
          if (this.confirm !== deal) return;
          this.back();
          if (spendShards(s, deal)) {
            act("cue", "upgrade");
            notify(
              party
                ? "彩虹庆典已开启 · 赢球领加成"
                : aurora
                  ? "极光球场已点亮 · 海岛 3 胜"
                  : owned === 5
                    ? "贴纸已集齐 · 可兑换极光球场"
                    : "贴纸已到账 · 可在大厅装备",
            );
          } else notify("兑换未完成 · 资源未扣除");
        },
        "gold",
        44,
      );
    }
  }
}
