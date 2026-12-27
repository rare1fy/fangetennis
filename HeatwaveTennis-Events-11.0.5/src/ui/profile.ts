import {
  avatarCatalog,
  avatarById,
  unlockedFace,
  validNick,
} from "../core/identity";
import { gymTitle } from "../core/islandTour";
import { enterNickname } from "../platform/nickname";
import { icon, frameArt } from "./m1Style";
import { playerFace } from "./profileArt";
import { mark } from "./bookArt";
import type { Paint } from "./paint";
import type { ScreenState } from "./types";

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
      Math.floor(avatarCatalog.findIndex((a) => a.id === this.selected) / 6),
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
    const can = unlockedFace(chosen, c);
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
      playerFace(p, chosen, 187 - preview / 2, 348 - preview / 2, preview);
      frameArt(p, s.islands.m1.wear.frame, 187, 348, preview, true);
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
      const pages = Math.ceil(avatarCatalog.length / 6);
      if (pages > 1) {
        p.button(
          85,
          635,
          104,
          87,
          "‹",
          () => {
            this.pageIndex = (this.pageIndex + pages - 1) % pages;
          },
          "blue",
          48,
        );
        p.button(
          711,
          635,
          104,
          87,
          "›",
          () => {
            this.pageIndex = (this.pageIndex + 1) % pages;
          },
          "blue",
          48,
        );
        p.text(
          this.pageIndex + 1 + " / " + pages,
          633,
          677,
          32,
          "#c3efff",
          105,
        );
      }
      avatarCatalog
        .slice(this.pageIndex * 6, this.pageIndex * 6 + 6)
        .forEach(({ name, id: face }, i) => {
          const x = 196 + (i % 3) * 254,
            y = 840 + Math.floor(i / 3) * 273,
            locked = !unlockedFace(face, c);
          const press = p.hit(x - 111, y - 112, 222, 250, () => {
            this.selected = face;
            this.changedAt = p.now;
            this.error = "";
          });
          p.g.save();
          p.g.translate(x, y + (press ? 5 : 0));
          const enter = p.motion
            ? Math.min(1, Math.max(0, (p.elapsed - 20 * i) / 218))
            : 1;
          const scale =
            1 - 0.12 * (1 - enter) ** 3 + (chosen === face ? 0.04 * pop : 0);
          p.g.scale(scale, scale);
          if (chosen === face)
            p.panel(-99, -99, 198, 198, 36, "#ffec46", "#fff9b0", 3);
          playerFace(p, face, -91, -91, 182);
          if (locked) {
            p.panel(-91, -91, 182, 182, 28, "#071b4d63");
            icon(p, "sys", 8, 71, 70, 61);
          }
          if (face === id.avatar) icon(p, "sys", 7, 73, 70, 67);
          p.text(
            name,
            0,
            128,
            33,
            chosen === face ? "#ffea54" : locked ? "#c5daf8" : "#fff",
            226,
          );
          p.g.restore();
        });
      p.text(
        can
          ? chosen === id.avatar
            ? "换球员不影响大厅头像"
            : "仅更换大厅头像"
          : "通关" + gymTitle(avatarById(chosen)!.gym) + "解锁",
        450,
        1305,
        34,
        "#c3efff",
        699,
      );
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
          if (change && !id.equip(chosen, c)) {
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
