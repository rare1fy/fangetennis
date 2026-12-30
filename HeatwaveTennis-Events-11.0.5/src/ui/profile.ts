import {
  avatarCatalog,
  avatarById,
  unlockedFace,
  validNick,
} from "../core/identity";
import { gymTitle } from "../core/islandTour";
import { enterNickname } from "../platform/nickname";
import { icon, accountPortrait } from "./m1Style";
import { playerFace } from "./profileArt";
import { mark } from "./bookArt";
import type { Paint } from "./paint";
import type { ScreenState } from "./types";

const columns = 6;
const pageSize = columns * 3;

export class PlayerProfile {
  private selected = 0;
  private pageIndex = 0;
  private changedAt = -1000;
  private error = "";
  private pending = "";
  private cancel?: () => void;
  begin(s: ScreenState) {
    this.selected = s.identity.avatar;
    this.changedAt = -1000;
    this.pageIndex = Math.max(
      0,
      Math.floor(avatarCatalog.findIndex((a) => a.id === this.selected) / pageSize),
    );
    this.error = this.pending = "";
  }
  back() {
    if (this.cancel) {
      this.cancel();
      return true;
    }
    if (this.pending) {
      this.pending = "";
      return true;
    }
    return false;
  }
  private edit(s: ScreenState) {
    if (this.cancel || s.identity.renamed) return;
    this.error = "";
    let finished = false;
    const dismiss = enterNickname(s.identity.name, (v) => {
      finished = true;
      this.cancel = undefined;
      if (v == null || v.trim() === s.identity.name) return;
      if (validNick(v.trim())) this.pending = v.trim();
      else this.error = "请输入 2～8 个汉字、字母、数字或下划线";
    });
    if (!finished) this.cancel = dismiss;
  }
  draw(p: Paint, s: ScreenState, back: () => void, stats: () => void) {
    const id = s.identity,
      c = s.islands.cleared,
      chosen = this.selected;
    const can = unlockedFace(chosen, c, s.circuit.xp);
    const change = can && chosen !== id.avatar;
    const pop = p.motion
      ? Math.sin(
          Math.PI * Math.min(1, Math.max(0, p.now - this.changedAt) / 245),
        )
      : 0;
    p.title("个人资料", back);
    p.shiftY(-p.edge * 0.46, () => {
      p.veil(-125, 198, 1150, 307);
      const preview = 194 + 10 * pop;
      accountPortrait(p, chosen, s.islands.m1.wear.frame, 187, 348, preview);
      p.text(
        chosen === id.avatar ? "玩家昵称" : "头像预览",
        338,
        269,
        32,
        "#ceefff",
        255,
        "left",
      );
      p.ink(id.name, 335, 343, 54, "#fff", 480, "left");
      mark(p, 1, 362, 423, 53);
      p.text(s.rank10() + " 分", 404, 425, 40, "#fff085", 200, "left");
      if (!id.renamed)
        p.button(627, 383, 183, 78, "改名", () => this.edit(s), "blue", 36);
      else p.text("已改名", 722, 420, 30, "#c6e4ff", 148);
      if (this.error || !id.renamed)
        p.ink(
          this.error || "可免费改名一次",
          450,
          552,
          32,
          this.error ? "#fff490" : "#e2f8ff",
          770,
        );
    });
    p.shiftY(p.edge * 0.19, () => {
      p.box(49, 610, 802, 756, "#204992", "#081d45", 36);
      p.ink("海岛头像", 450, 678, 50, "#fff", 493);
      const pages = Math.ceil(avatarCatalog.length / pageSize);
      if (pages > 1) {
        for (const dir of [-1, 1]) {
          p.button(dir < 0 ? 82 : 721, 630, 98, 85, dir < 0 ? "‹" : "›", () => {
            this.pageIndex = (this.pageIndex + pages + dir) % pages;
            this.selected = avatarCatalog[this.pageIndex * pageSize].id;
            this.changedAt = p.now;
            this.error = "";
          }, "blue", 46);
        }
        p.text(this.pageIndex + 1 + " / " + pages, 638, 677, 31, "#c3efff", 105);
      } else {
        let owned = 0;
        for (const face of avatarCatalog) if (unlockedFace(face.id, c, s.circuit.xp)) owned++;
        p.text(owned + " / " + avatarCatalog.length, 739, 678, 32, "#c3efff", 138);
      }
      const first = this.pageIndex * pageSize;
      const end = Math.min(avatarCatalog.length, first + pageSize);
      for (let idx = first; idx < end; idx++) {
        const { name, id: face, tier } = avatarCatalog[idx];
        const i = idx - first,
          x = 135 + (i % columns) * 126,
          y = 790 + Math.floor(i / columns) * 169,
          locked = !unlockedFace(face, c, s.circuit.xp);
        const press = p.hit(x - 61, y - 65, 122, 159, () => {
          this.selected = face;
          this.changedAt = p.now;
          this.error = "";
        });
        p.g.save();
        p.g.translate(x, y + (press ? 4 : 0));
        const enter = p.motion ? Math.min(1, Math.max(0, (p.elapsed - 10 * i) / 195)) : 1;
        const scale = 1 - 0.12 * (1 - enter) ** 3 + (chosen === face ? 0.035 * pop : 0);
        p.g.scale(scale, scale);
        p.panel(-57, -57, 114, 114, 22, chosen === face ? "#ffec46" : "#051637");
        playerFace(p, face, -51, -51, 102);
        if (locked) {
          p.panel(-51, -51, 102, 102, 18, "#071b4d66");
          icon(p, "sys", 8, 36, 38, 43);
        }
        if (face === id.avatar) icon(p, "sys", 7, 36, 38, 46);
        const tint = tier === "王牌" ? "#ffd071" : tier === "主力" ? "#71eaff" : "#e0edff";
        p.text(name, 0, 78, 26, chosen === face ? "#fffa69" : tint, 115);
        p.g.restore();
      }
      const face = avatarById(chosen);
      const xp = s.circuit.xp[face.tile] ?? 0;
      const base = avatarById(face.tile);
      let condition = s.names[face.tile] + "熟练度达 " + face.xp + " 解锁 · 还差 " + (face.xp - xp);
      if (!face.tier && face.gym >= 0) {
        condition = "通关" + gymTitle(face.gym) + "或" + condition;
      } else if (face.tier && !unlockedFace(base.id, c, s.circuit.xp)) {
        condition = "先解锁" + base.name + " · " + (xp < face.xp
          ? "再将" + s.names[face.tile] + "熟练度升到 " + face.xp
          : "通关" + gymTitle(base.gym) + "或熟练度达 " + base.xp);
      }
      p.rect(97, 1248, 706, 3, p.grad(97, 0, 803, 0, "#75baff00", "#75baffaa", "#75baff00"));
      p.text(can ? chosen === id.avatar ? "换球员不影响大厅头像" : "仅更换大厅头像" : condition,
        450, 1303, 33, can ? "#c3efff" : "#ffed81", 749);
    });
    p.shiftY(p.edge * 0.49, () => {
      p.button(51, 1435, 326, 118, "我的战绩", stats, "blue", 44);
      p.button(
        394,
        1435,
        456,
        118,
        change ? "使用头像" : "返回大厅",
        () => {
          if (change && !id.equip(chosen, c, s.circuit.xp)) {
            this.error = "保存失败，请重试";
            return;
          }
          back();
        },
        change ? "gold" : "blue",
        50,
      );
    });
    if (this.pending) {
      p.targets.length = 0;
      p.fillScreen("#031134bc");
      p.box(69, 521, 762, 500, "#215fc6", "#071c47", 44);
      p.ink("确认改名？", 450, 597, 58, "#fff", 601);
      p.ink(this.pending, 450, 705, 66, "#fff272", 637);
      p.text("确认后将用掉唯一一次改名机会", 450, 799, 34, "#caeaff", 674);
      p.button(
        117,
        862,
        292,
        98,
        "取消",
        () => {
          this.pending = "";
        },
        "blue",
        41,
      );
      p.button(
        430,
        862,
        357,
        98,
        "确认改名",
        () => {
          if (!id.rename(this.pending)) this.error = "未能保存，请重试";
          this.pending = "";
        },
        "gold",
        44,
      );
    }
  }
}
