import { breakTile, gatherGem, startTreasure, type TreasureCourse } from './treasure';
import { canField, selectedHeroKey } from './m3Career';
import {Identity} from './identity';
import {
  make10,
  events,
  names,
  boxes10,
  ranks10,
  itemName,
  mins10,
  clamp,
  pairs,
  choice,
  tracks,
  upgrades,
  rows,
  diveBase,
} from './data';

import {
  circuitKey,
  progressFrom,
  feedDrill,
  settleFeed,
  settleCircuit,
  circuitConfig,
  hasVenue,
  type Activity,
} from './circuit';
import {
  islandKey,
  chestTier,
  stageInfo as islandConfigForEvent,
  tourFrom,
  finishIsland,
  openIslandChest,
  type Chest,
} from './islandTour';
import { tourProfile, type TourAI } from './tourAI';
import { soloRank, settleSolo, rollSoloSeason, creditIsland } from './progress';
import * as catalog from './data';
import { fire } from './shot';
import { crowdTurns, inWave, peelFall, slipTime, tideBoost } from './courtRules';
import { feedLesson, gradeLesson, lessons, missHint, lengths } from './coach';
import { advance, contactZone } from './movement';
import { tempo } from './tempo';
import { bookFrom, playerBookKey, recordPlayer } from './playerBook';
import { islandKit, type GearPlay } from '../equipment/effects';
import { gearFrom, wearGear, craftGear } from '../equipment/gear';
import {redeemPrize,type M1Result} from './m1';
import { courtKinds, createCourt, courtShot, finishCourtPoint, resetCourtPoint, type CourtState } from './m2Court';
import type { VoyageCard } from './m2Voyage';
import { ArenaPlay, closeArena, startArena } from './m3Arena';
import { StickerSequence, restoreStickers, type StickerBubble } from './stickers';
import type {
  Ball,
  Growth,
  SaveStore,
  AudioBus,
  RoomStatus,
  Grade,
  Callout,
  Spark,
  Impact,
  SwingState,
  Tour,
} from './types';

// A match owns all mutable simulation state. A server creates a separate instance per room.
export class Match {
  readonly names = catalog.names;
  readonly colors = catalog.colors;
  readonly role = catalog.role;
  readonly playStyles = catalog.playStyles;
  readonly stats97 = catalog.stats97;
  readonly gifts97 = catalog.gifts97;
  readonly kit = catalog.kit;
  readonly upgrades = catalog.upgrades;
  readonly quick97 = catalog.quick97;
  readonly ult = catalog.ult;
  readonly netArts = catalog.netArts;
  readonly diveRules = catalog.diveRules;
  readonly rows = catalog.rows;
  readonly events = catalog.events;
  readonly levels10 = catalog.levels10;
  readonly pairs = catalog.pairs;
  readonly mentorEffects = catalog.mentorEffects;
  readonly awakenNames = catalog.awakenNames;
  readonly diveBase = catalog.diveBase;
  readonly palette = catalog.palette;
  readonly fxColors = catalog.fxColors;
  training = -1;
  private practiceRival: { previous: number; kind: 'lesson' | 'slow' | 'normal' } | null = null;
  get fusionPractice() {
    return this.practiceRival !== null && !this.lessonPractice;
  }
  get slowPractice() {
    return this.practiceRival?.kind === 'slow';
  }
  get lessonPractice() {
    return this.practiceRival?.kind === 'lesson';
  }
  startFusionPractice(pair: number, slow = false) {
    const hero = Math.floor(pair / 10), partner = pair % 10;
    if (
      this.mode !== 'home' || this.net || this.versus || !Number.isInteger(pair) ||
      hero < 0 || hero > 5 || partner < 0 || partner > 5 || hero === partner
    ) return false;
    // Reserve a separate range above the old single-shot drills. Neither the
    // lobby selection nor the next ordinary opponent is consumed by practice.
    this.practiceRival = { previous: this.soloRival, kind: slow ? 'slow' : 'normal' };
    this.soloRival = hero;
    this.training = 100 + partner;
    this.lesson = this.demo10 = -1;
    this.activity = 'solo';
    this.play();
    return true;
  }
  circuit = progressFrom();
  islands = tourFrom();
  tourAI: TourAI | null = null;
  court: CourtState | null = null;
  treasure: TreasureCourse = null;
  doubleTreasure = -1;
  chooseTreasure(slot: number, double: boolean) {
    if (this.mode === 'home' || this.mode === 'end') this.doubleTreasure = double ? slot : -1;
  }
  special: VoyageCard | null = null;
  arena: ArenaPlay | null = null;
  islandTrial = false;
  islandSkipDrop = false;
  islandAward: Chest | null = null;
  m1Result:M1Result|null=null;
  m1Deficit=0; m1LastFused=false;
  islandDirty=false;
  claimPrize(gym:number,stars:number,part?:number,equip=false){return redeemPrize(this,gym,stars,part,equip)}
  private writeIsland() {
    try {
      this.store?.writeStore(islandKey, JSON.stringify({ ...this.islands, gear: this.gear }));
      this.islandDirty = false;
      return true;
    } catch {
      this.disk10 = false;
      this.islandDirty = true;
      return false;
    }
  }
  saveIsland() {
    if (!this.writeIsland()) return false;
    // The primary transaction has committed. A deferred score must never roll back a purchase or chest.
    this.settleIslandScores();
    return true;
  }
  private settleIslandScores() {
    const m = this.islands.m1;
    if (!m.pendingScores.length) return;
    this.season10();
    const paid = new Set(this.tour.islandCredits);
    const previousCount = paid.size;
    const next = { ...this.tour, elo: this.tour.elo.slice() };
    let label = '';
    for (const { slot, hero } of m.pendingScores) {
      if (paid.has(slot)) continue;
      const score = creditIsland(next, hero, chestTier(slot));
      paid.add(slot);
      if (this.activity === 'island' && this.m1Result?.slot === slot && !(this.m1Result.before & 1))
        label = score;
    }
    if (paid.size > previousCount) {
      next.islandCredits = [...paid];
      if (!this.save10(next)) {
        this.islandDirty = true;
        return;
      }
      Object.assign(this.tour, next);
      if (label) this.reward = this.m1Result.scoreLabel = label;
    }
    // A crash here leaves the durable pending record and its receipt. Reload will only clear it.
    m.pendingScores = [];
    this.writeIsland();
  }
  takeChest(index: number) {
    return openIslandChest(this, index);
  }
  activity: Activity = 'solo';
  activitySlot = 0;
  rallyGoals = { wings: 0, press: 0, lob: 0, perfect: 0 };
  feedHistory: boolean[] = [];
  activityDay = 0;
  activityTitle = '';
  milestone = '';
  get drilling() {
    return this.activity === 'drill';
  }
  loadCircuit() {
    try {
      this.circuit = progressFrom(JSON.parse(this.store?.readStore(circuitKey) || '{}'), this.islands.cleared[0]);
      this.courtId = this.circuit.venue;
    } catch {
      this.disk10 = false;
    }
  }
  saveCircuit() {
    try {
      this.store?.writeStore(circuitKey, JSON.stringify(this.circuit));
    } catch {
      this.disk10 = false;
    }
  }
  equip(kind: 'venue', id: number) {
    if (this.mode !== 'home' || !Number.isInteger(id) || id < 0) return;
    if (kind === 'venue' && hasVenue(this.circuit, id, this.islands.cleared[0])) this.courtId = this.circuit.venue = id;
    else return;
    this.saveCircuit();
    this.playCue('pick', this.hero);
  }
  beginActivity(kind: Activity, slot = 0, trial = false, skipDrop = false) {
    if (this.net || (this.mode !== 'home' && this.mode !== 'end')) return;
    const stage: ReturnType<typeof circuitConfig> =
      kind === 'arena' ? startArena(this, slot) : circuitConfig(this, kind, slot, skipDrop);
    if (!stage) return;
    this.islandSkipDrop = kind === 'island' && skipDrop && this.islands.boxes.length === 4;
    this.special = 'kinds' in stage ? stage as VoyageCard : null;
    if (kind === 'island') this.islands.m1.introSeen = true;
    this.islandTrial =
      kind === 'island' && trial && this.islands.losses[slot] >= 5 && !this.islands.tried[slot];
    if (this.islandTrial) {
      this.islands.tried[slot] = true;
      this.saveIsland();
    }
    if (kind === 'cup' && this.circuit.stage) this.hero = this.circuit.captain;
    this.activity = kind;
    this.activitySlot = stage.slot;
    this.activityDay = stage.day;
    this.activityTitle = stage.title;
    this.soloRival = stage.rival;
    this.versus = false;
    this.lesson = this.training = this.demo10 = -1;
    this.target = stage.length;
    this.difficulty = stage.level;
    this.eventId = stage.event;
    this.play();
  }
  replay() {
    if (this.activity === 'solo') this.play();
    else this.beginActivity(this.activity, this.activitySlot);
  }
  // Stage-based so replaying the first island always teaches unaided play.
  get mentorStage() {
    if (this.activity === 'island') return this.activitySlot < 10 ? 0 : this.activitySlot < 14 ? 1 : 2;
    // Early sea encounters branch off the route before the player has met a mentor.
    if (this.activity === 'encounter') return this.islands.cleared[0] < 10 ? 0 : this.islands.cleared[1] < 5 ? 1 : 2;
    return 2;
  }
  get islandOpenerPartner() {
    const next = (this.hero + 1) % 6;
    return next === this.soloRival ? (next + 1) % 6 : next;
  }
  grantIslandOpener() {
    if (
      this.mode !== 'play' || this.activity !== 'island' || !this.tourAI || this.net || this.versus ||
      this.mentorStage < 2 || this.phase !== 'ready' || this.round !== 0 || this.growth[0].opener != null
    ) return false;
    // A single guest on the first successful return. Leave the mentor draw,
    // meter and progression alone even if the player misses several feeds.
    this.growth[0].opener = this.islandOpenerPartner;
    this.energy[0] = 4;
    return true;
  }
  target = 11;
  difficulty = 1;
  get quick() {
    return this.target <= 5;
  }
  holdPower = [false, false];
  aim: number[][] = [
    [0, 0],
    [0, 0],
  ];
  lesson = -1;
  lessonMisses = 0;
  guided = false;
  selectedTarget = 11;
  selectedDifficulty = 1;
  private saveRules() {
    try {
      this.store?.writeStore(
        'tennis.rules.classic',
        JSON.stringify([this.selectedTarget, this.selectedDifficulty, this.guided]),
      );
    } catch {
      this.disk10 = false;
    }
  }
  selectRules(target: number, level: number) {
    if (lengths.includes(target) && [0, 1, 2].includes(level)) {
      this.selectedTarget = target;
      this.selectedDifficulty = level;
      this.saveRules();
    }
  }
  startSolo(lessonOnly = false) {
    this.activity = 'solo';
    this.activityTitle = '';
    this.versus = this.net = false;
    this.training = this.demo10 = -1;
    this.target = this.selectedTarget;
    this.difficulty = this.selectedDifficulty;
    if (lessonOnly) {
      this.practiceRival = { previous: this.soloRival, kind: 'lesson' };
      this.soloRival = (this.hero + 1) % 6;
    }
    this.lesson = lessonOnly || !this.guided ? 0 : -1;
    this.lessonMisses = 0;
    this.play();
  }
  finishLesson() {
    if (this.lesson < 0) return;
    this.lesson = -1;
    this.guided = true;
    this.saveRules();
    if (this.lessonPractice) this.home();
    else this.startSolo();
  }
  // Older clients may still send directional commands. Classic strokes are automatic.
  queueAim(_x: number, _z: number, _side = 0) {
    return false;
  }
  lessonReason = '';
  coachHint = '';
  get stages() {
    return this.target === 5 ? [4, 6, 8] : this.target === 7 ? [7, 10, 12] : [12, 18, 20];
  }
  get finishLine() {
    return this.target - 1;
  }
  get courtName() {
    return this.activityTitle || this.singleName;
  }
  get singleName() {
    return this.target === 5 ? '闪电单打' : this.target === 7 ? '标准单打' : '海岛单打';
  }
  hero = 0;
  selectHero(id: number) {
    if (!canField(this, id)) return false;
    this.hero = id;
    try {
      this.store?.writeStore(selectedHeroKey, String(id));
    } catch {
      this.disk10 = false;
    }
    return true;
  }
  mode: string = '';
  follow = false;
  x = 0;
  z = 9;
  cx = 0;
  cz = 0;
  joy: number[] = null;
  time = 0;
  lock = false;
  tour: Tour = this.fresh10();
  disk10 = true;
  demo10 = -1;
  part10 = 0;
  sel10 = 0;
  eq10: { r: number; two: number; three: number; p: number[] } = null;
  iceWall = [false, false];
  plan: number[];
  aiZ = 9;
  wards = [false, false];
  used = [0, 0];
  courtId = 0;
  music = true;
  sound = true;
  forms = ['Drive', 'Drive'];
  sparks: Spark[] = [];
  aiSpeed = 0;
  netTime = 0;
  netRush = false;
  danger = false;
  energy = [0, 0];
  chain = [0, 0];
  fusionTurn = [0, 0];
  hitstop = 0;
  focus: {
    time: number;
    elapsed: number;
    banner: number;
    px: number;
    pz: number;
    id: number;
    [key: string]: any;
  } = null;
  ace = false;
  stat: {
    perfect: number;
    net: number;
    lobs: number;
    ult: number;
    fused: number;
    longest: number;
  };
  lastDrop = -100;
  streak = [0, 0];
  aiIntent = '';
  extraFX: Impact[] = [];
  movingX = 0;
  lastMark: {
    x: number;
    z: number;
    color: string;
    kind: number;
    pair: string;
  } = null;
  score: number[];
  stage: number;
  phase: string;
  finalPoint = false;
  delay: number;
  ball: Ball;
  ai: number;
  turns: number;
  hits: number[];
  mods: number[][];
  round: number;
  notice: string;
  flash: { t: number; text: string; x?: number; z?: number; perfect?: boolean };
  strokes: number[];
  trail: number[][] = [];
  eventId = -1;
  private nextEvent = Infinity;
  private eventPool() {
    return [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12].filter((i) => !this.tour.recent.includes(i));
  }
  growth: Growth[] = [];
  versus = false;
  rival = 0;
  secondInput = [0, 0];
  stagger = [0, 0];
  nearTime = 0;
  otherGrade: Grade = null;
  firstServe = 0;
  soloRival = 1;
  draws: Record<string, { pool: number[]; last?: number }> = {};
  lastCut = -10;
  rating: number[];
  dive: number[];
  fall: number[];
  grade: Grade;
  lastWin: number;
  tries: boolean[];
  qualityMode = '自动';
  rescue = [0, 0];
  calls: Callout[][] = [[], []];
  swings: SwingState[] = [null, null];
  keys: Record<string, number> = {};
  readonly stickRadius = 94;
  net: boolean = false;
  motionOK = true;
  private motionOverride?: boolean;
  GEAR_CHESTS_ENABLED = false;
  reward = '';
  records = [0, 0, 0];
  playerBook = bookFrom();
  get recordsBest() {
    const best = (row: { longest: number }) => row.longest;
    return Math.max(this.tour.best, ...this.playerBook.solo.map(best), ...this.playerBook.island.map(best));
  }
  lan: RoomStatus = { status: 'menu' };
  audio: AudioBus;
  identity: Identity;
  store: SaveStore;
  gear = gearFrom();
  islandGear: GearPlay | null = null;
  equipItem(id: number) {return this.changeKit(()=>wearGear(this,this.hero,id))}
  redeemItem(id: number) {return this.changeKit(()=>craftGear(this,id))}
  private changeKit(change:()=>boolean){
    if(this.mode!=='home')return false;
    const old=this.gear,wish=this.islands.m1.wish;
    this.gear=gearFrom(old);
    if(change()&&this.saveIsland())return true;
    this.gear=old; this.islands.m1.wish=wish;return false;
  }
  stickerSlots = Array<number>(5).fill(-1);
  stickerWins = 0;
  hideRivalStickers = false;
  rivalStickers: number[] | null = null;
  rivalWins = 0;
  stickerBubbles: StickerBubble[] = [];
  stickerSequence = new StickerSequence();
  constructor(store?: SaveStore, audio?: AudioBus, enableEquipment = false) {
    this.store = store;
    this.identity = new Identity(store);

    try {
      const save = JSON.parse(store?.readStore(islandKey) || '{}');
      this.gear = gearFrom(save?.gear);
      let oldQuota;
        if (save?.offers == null || save?.silverDay == null) {
        try {
          oldQuota = JSON.parse(store?.readStore('tennis.rewarded.v1') || 'null');
        } catch {
          // An unreadable legacy counter must never discard the island save.
        }
      }
      this.islands = tourFrom(save, oldQuota);
    } catch {
      this.disk10 = false;
    }
    restoreStickers(this);
    this.loadCircuit();
    this.audio = audio;
    this.GEAR_CHESTS_ENABLED = enableEquipment;
    if (store) {
      try {
        this.playerBook = bookFrom(JSON.parse(store.readStore(playerBookKey) || '{}'));
      } catch {
        this.disk10 = false;
      }
      try {
        const old = JSON.parse(store.readStore('tour10') || 'null');
        if (
          old?.bag?.length === 48 &&
          ['elo', 'mp', 'wins', 'games', 'slots'].every((k) => Array.isArray(old[k]) && old[k].length === 6)
        ) {
          // Either mastery copy may survive an interrupted write. Restore the
          // receipts alongside the higher XP, even if the island clear was lost.
          const { xpReceipts, ...savedTour } = old;
          Object.assign(this.tour, savedTour);
          if (Number.isSafeInteger(xpReceipts?.daily) && xpReceipts.daily <= 999999)
            this.circuit.daily = Math.max(this.circuit.daily, xpReceipts.daily);
          if (Number.isInteger(xpReceipts?.bossXp) && xpReceipts.bossXp >= 0 && xpReceipts.bossXp <= 0x3ff)
            this.circuit.bossXp |= xpReceipts.bossXp;
          const paid: number[] = Array.isArray(old.islandCredits) ? old.islandCredits : [];
          this.tour.islandCredits = [
            ...new Set(paid.filter((slot) => Number.isInteger(slot) && slot >= 0 && slot < 100)),
          ];
          // Old saves only kept seasonal games and lifetime wins. Migrate before a season rolls over.
          const counter = (n: number) => (Number.isSafeInteger(n) && n >= 0 ? n : 0);
          this.tour.appearances = old.games.map((n, i) =>
            Math.max(counter(n), counter(old.wins[i]), counter(old.appearances?.[i])),
          );
          this.tour.perfect = old.games.map((_, i) => counter(old.perfect?.[i]));
        }
        const records = JSON.parse(store.readStore('sun8') || 'null');
        if (Array.isArray(records) && records.length === 3 && records.every(Number.isFinite))
          this.records = records;
        const prefs = JSON.parse(store.readStore('heat95') || '{}');
        if (typeof prefs.sound === 'boolean') this.sound = prefs.sound;
        this.music = typeof prefs.music === 'boolean' ? prefs.music : this.sound;
        if (typeof prefs.follow === 'boolean') this.follow = prefs.follow;
        if (typeof prefs.motion === 'boolean') this.motionOK = this.motionOverride = prefs.motion;
        if (['自动', '流畅', '高清'].includes(prefs.quality)) this.qualityMode = prefs.quality;
      } catch {
        this.disk10 = false;
      }
    }
    try {
      const rules = JSON.parse(store?.readStore('tennis.rules.classic') || '[]');
      if (lengths.includes(rules[0])) this.selectedTarget = rules[0];
      if ([0, 1, 2].includes(rules[1])) this.selectedDifficulty = rules[1];
      this.guided =
        rules[2] === true ||
        this.records[0] > 0 ||
        JSON.parse(store?.readStore('tennis.rules.2') || '[]')[2] === true;
    } catch {
      this.disk10 = false;
    }
    const xp = this.circuit.xp.map((v, i) =>
      Math.max(v, Number.isSafeInteger(this.tour.mp[i]) ? this.tour.mp[i] : 0),
    );
    this.circuit.xp = xp;
    this.tour.mp = xp.slice();
    // Restore only after reconciling old careers, without granting a locked player.
    try {
      const saved = store?.readStore(selectedHeroKey);
      if (saved && /^[0-5]$/.test(saved) && canField(this, Number(saved))) this.hero = Number(saved);
    } catch {
      this.disk10 = false;
    }
    this.syncMix();
    this.home();
    this.settleIslandScores();
  }
  fire(who: number, quality: number, offset: number, serve = false) {
    const old = this.ball;
    fire(this, who, quality, offset, serve);
    this.arena?.shot(this, who, serve, old);
    if (this.court) courtShot(this, who, serve);
    if (this.treasure && !who) {
      this.treasure.shot = !serve ? this.ball : null;
    }
    if (!who && !serve) {
      if (quality === 2) this.rallyGoals.perfect++;
      if (this.x < -0.9) this.rallyGoals.wings |= 1;
      if (this.x > 0.9) this.rallyGoals.wings |= 2;
      if (this.z < 5.4) this.rallyGoals.press++;
    }
    if (this.drilling && serve) feedDrill(this);
    if (this.lesson >= 0) {
      if (serve) feedLesson(this);
    }
  }
  advance(dt: number, dx: number, dz: number) {
    if (this.drilling) {
      if (this.phase === 'point') {
        this.delay -= dt;
        if (this.delay <= 0) {
          if (this.finalPoint) {
            this.lastWin = this.score[0] >= 7 ? 0 : 1;
            this.showResult(this.lastWin);
          } else this.ready();
        }
        return;
      }
      if (this.phase === 'live' && this.ball.to === 1 && this.ball.age > 0.41) {
        settleFeed(this, true);
        return;
      }
    }
    if (this.lesson >= 0) {
      if (this.phase === 'point') {
        this.delay -= dt;
        if (this.delay <= 0) {
          if (this.lastWin === 0) {
            this.lesson++;
            this.lessonMisses = 0;
          } else this.lessonMisses++;
          if (this.lesson >= lessons.length) this.finishLesson();
          else this.ready();
        }
        return;
      }
      if (this.phase === 'live' && this.ball.to === 1 && this.ball.age > 0.44) {
        gradeLesson(this, true);
        return;
      }
    }
    if (this.audio && this.sound) {
      if (this.phase === 'ready') this.serveSounds(this.delay, this.delay - dt, this.ball.to);
      if (this.phase === 'live') this.landingSounds(this.time - dt, this);
    }
    advance(this, dt, dx, dz);
    // A first-bounce return can already be replaced by the rival's swing.
    const course = this.treasure;
    if (course?.gem && this.phase === 'live' && gatherGem(course, this.x, this.z, this.time))
      this.playCue('gem', course.x);
    if (course?.shot?.bounced && breakTile(course, course.shot, this.time))
      this.playCue('breakTile', course.x);
  }
  contactZone(side = 0) {
    return contactZone(this, side);
  }
  fresh10() {
    return {
      cash: 1000,
      mat: 24,
      bag: make10(48, (i) => ({
        q: (i < 24 && i % 4 === 0) || (i >= 24 && i < 27) ? 0 : -1,
        l: 1,
        f: 0,
      })),
      slots: make10(6, (i) => [4 * i, 24, 25, 26]),
      box: [],
      elo: Array(6).fill(1000),
      games: Array(6).fill(0),
      appearances: Array(6).fill(0),
      perfect: Array(6).fill(0),
      mp: Array(6).fill(0),
      wins: Array(6).fill(0),
      best: 0,
      pity: 0,
      ads: 0,
      day: 0,
      wish: 1,
      set: 1,
      history: [],
      recent: [],
      start: Date.now(),
      tickets: 8,
    };
  }
  save10(tour: Tour = this.tour) {
    try {
      const { daily, bossXp } = this.circuit;
      this.store?.writeStore('tour10', JSON.stringify({ ...tour, xpReceipts: { daily, bossXp } }));
      return true;
    } catch {
      this.disk10 = false;
      return false;
    }
  }
  rank10 = () => soloRank(this.tour);
  season10() {
    const now = Date.now(),
      day = Math.floor(now / 86400000);
    if (day !== this.tour.day) {
      this.tour.day = day;
      this.tour.ads = 0;
      this.tour.bonus = 0;
      this.tour.free = 0;
      this.tour.boost = 0;
      this.tour.refresh = 0;
    }
    if (rollSoloSeason(this.tour, now)) this.save10();
  }
  rand10(weights) {
    let v = Math.random() * weights.reduce((a, b) => a + b);
    return weights.findIndex((w) => (v -= w) < 0);
  }
  award10(win) {
    if (this.lesson >= 0 || this.training >= 0 || this.versus || this.net) return '';
    if (this.demo10 >= 0) return '事件试玩 · ' + events[this.demo10][0] + ' · 本场不计分';
    if (this.activity !== 'solo') {
      let bonus = '';
      if (this.activity === 'island') {
        if (this.m1Result) return '';
        finishIsland(this, win);
        if (!this.m1Result) return '';
        bonus = this.m1Result.scoreLabel ?? '';
      }
      settleCircuit(this, win);
      return bonus || this.activityTitle + ' · ' + (win ? '胜利' : '惜败');
    }
    this.season10();
    const { label, xp } = settleSolo(this.tour, this.hero, win, this.stat, this.difficulty, this.target);
    settleCircuit(this, win, xp);
    if (!this.GEAR_CHESTS_ENABLED) {
      this.save10();
      return label;
    }
    const coins = win ? 120 : 50;
    this.tour.cash += coins;
    this.tour.tickets += win ? 2 : 1;
    let loot = '再接再厉';
    if (win) {
      if (this.tour.box.length === 4) {
        this.tour.cash += 60;
        loot = '满箱 +60 金币';
      } else {
        const type = this.rand10([45, 32, 17, 5, 1]);
        this.tour.box.push({ type, end: 0 });
        loot = boxes10[type] + '宝箱';
      }
    }
    this.save10();
    return label + ' · 金币 +' + coins + '　' + loot;
  }
  get10(i, q) {
    if (!this.GEAR_CHESTS_ENABLED) return;
    const b = this.tour.bag[i],
      dup = b.q >= q;
    if (dup) b.f += [2, 6, 16, 40][q];
    else b.q = q;
    return ranks10[q] + ' ' + itemName(i) + (dup ? ' 碎片 +' + [2, 6, 16, 40][q] : ' NEW');
  }
  box10(i, skip = false) {
    if (!this.GEAR_CHESTS_ENABLED) return;
    const b = this.tour.box[i],
      t = b.type,
      now = Date.now();
    if (!b.end) {
      if (this.tour.box.some((x) => x.end > now)) return '已有宝箱正在开启';
      b.end = now + mins10[t] * 60000;
    } else if (b.end > now) {
      this.season10();
      if (!skip || this.tour.ads >= 8) return '今日加速次数已用完';
      this.tour.ads++;
      b.end -= 1800000;
    } else {
      const cash = [80, 180, 350, 800, 1800][t] + Math.floor(Math.random() * [41, 81, 251, 401, 701][t]);
      this.tour.cash += cash;
      this.tour.mat += 3 * (t + 1);
      this.tour.box.splice(i, 1);
      this.tour.pity++;
      let html = '金币 +' + cash + '　材料 +' + 3 * (t + 1),
        top = -1;
      for (let j = 0; j <= t; j++) {
        let q = this.rand10(
          [
            [88, 11, 1, 0],
            [65, 30, 4.8, 0.2],
            [35, 48, 16, 1],
            [10, 50, 35, 5],
            [0, 25, 60, 15],
          ][t],
        );
        if (j === t && top < Math.max(t - 1, this.tour.pity >= 40 ? 3 : 0))
          q = Math.max(q, t - 1, this.tour.pity >= 40 ? 3 : 0);
        top = Math.max(top, q);
        const id =
          Math.random() < 0.35
            ? Math.random() < 0.25
              ? this.tour.wish
              : Math.floor(Math.random() * 24)
            : 24 +
              (Math.random() < 0.25 ? this.tour.set : Math.floor(Math.random() * 8)) * 3 +
              Math.floor(Math.random() * 3);
        html += this.get10(id, q);
      }
      if (top === 3) this.tour.pity = 0;
      this.save10();
      return html;
    }
    this.save10();
  }
  inspect10(p, id = this.tour.slots[this.hero][p]) {
    if (!this.GEAR_CHESTS_ENABLED) return;
    this.part10 = p;
    this.sel10 = id;
  }
  cost10(b) {
    const n = Math.floor(b.l / 5);
    return [[100, 250, 500, 900][n], [2, 4, 7, 12][n]];
  }
  act10(a) {
    if (!this.GEAR_CHESTS_ENABLED) return;
    const i = this.sel10,
      b = this.tour.bag[i],
      u = this.tour.slots[this.hero],
      need = [10, 30, 80][b.q],
      cap = 5 * (1 + b.q),
      [c, m] = this.cost10(b);
    let msg = '';
    if (a === 'wish') {
      if (i < 24) this.tour.wish = i;
      else this.tour.set = Math.floor((i - 24) / 3);
      msg = '心愿已更新';
    } else if (a === 'buy' && b.q < 0) {
      if (this.tour.tickets < 8) msg = '需要 8 张兑换券，胜利 +2，落败 +1';
      else {
        this.tour.tickets -= 8;
        b.q = 0;
      }
    } else if (b.q < 0) return;
    else if (a === 'equip') {
      u[this.part10] = i;
      msg = '已装备 · ' + itemName(i);
    } else if (a === 'up' && b.l < cap) {
      if (this.tour.cash < c || this.tour.mat < m) msg = '金币或材料不足';
      else {
        this.tour.cash -= c;
        this.tour.mat -= m;
        b.l++;
        this.playCue('upgrade');
        msg = '强化成功　Lv.' + b.l;
      }
    } else if (a === 'grade' && b.q < 3) {
      if (b.f < need) msg = '重复装备转为碎片';
      else {
        b.f -= need;
        b.q++;
        msg = '升品成功';
      }
    } else if (a === 'reset' && b.l > 1) {
      while (b.l > 1) {
        b.l--;
        let [v, w] = this.cost10(b);
        this.tour.cash += v * 0.9;
        this.tour.mat += w;
      }
      msg = '返还 90% 金币及全部材料';
    }
    this.save10();
    return msg;
  }
  power10(i) {
    const b = this.tour.bag[i];
    return 0.28 + 0.024 * b.l + 0.08 * b.q;
  }
  equip10() {
    const u = this.tour.slots[this.hero],
      a = u.slice(1).map((i) => Math.floor((i - 24) / 3)),
      s = a.find((i) => a.filter((j) => j === i).length >= 2);
    return {
      r: u[0],
      two: s,
      three: a.every((i) => i === s) ? s : -1,
      p: u.map((i) => this.power10(i)),
    };
  }
  strike10(k, q, d, p, old, guard, mirror) {
    const e = k ? null : this.eq10,
      t = e?.three,
      r = e?.r;
    d.combo10 = q === 2 ? (d.combo10 || 0) + 1 : 0;
    const n = d.combo10,
      enemy = this.growth[1 - k],
      side = Math.sign(p.tx || 1),
      save = this.time === this.dive[k];
    if (d.slide10 > this.time && q === 2) {
      p.slipCounter = true;
      p.jet10 = 0.16;
      this.energy[k] = Math.min(4, this.energy[k] + 0.25);
      this.callout(k, '滑铲反击', '加速', 1);
    }
    if (this.eventId === 11 && this.turns >= crowdTurns && p.finisher < 0) {
      p.jet10 = 0.12;
      if (this.turns === crowdTurns) this.playCue('rush');
    }

    if (!e) {
      return;
    }
    if (p.finisher < 0) p.duration = Math.max(Math.min(p.duration, 0.42), p.duration / (1 + 0.02 * e.p[0]));
    p.r10 = r;
    p.t10 = t;
    p.boostPush = Math.min(0.15, (e.two === 0 ? 0.05 : 0) + (r === 0 ? 0.12 : 0));
    if (t === 0 && q === 2 && d.arm10 && this.time > (d.cd10 || 0)) {
      p.smash10 = true;
      d.arm10 = false;
      d.cd10 = this.time + 8;
    }
    if (t === 1 && n === 2 && this.time > (d.cd10 || 0)) {
      d.next10 = true;
      d.cd10 = this.time + 6;
    } else if (d.next10) {
      p.jet10 = 0.16;
      d.next10 = false;
      d.dashBack = this.time + 0.45;
    }
    if (t === 2 && save) {
      p.sliceX = side * 0.45;
      d.dashBack = this.time + 0.45;
    }
    if (t === 3 && Math.abs(this.ai - (d.pos10 ?? this.ai)) > 6) p.s10 = true;
    d.pos10 = this.ai;
    if ((t === 5 && n === 3) || r === 20) d.read10 = this.time + 1.5;
    if ((t === 7 && this.ignition() && n === 3) || (r === 21 && mirror))
      this.energy[k] = Math.min(4, this.energy[k] + 0.5);
    if (
      r === 4 ||
      (r === 6 && n === 3) ||
      (r === 7 && old.finisher >= 0 && q === 2) ||
      (r === 11 && old.speed >= 16 && q === 2)
    )
      p.jet10 = Math.max(p.jet10 || 0, r === 4 ? 0.1 : 0.2);
    if (r === 5 && save) d.dashBack = this.time + 0.68;
    if (r === 8 && p.iceCut) p.iceCut = p.iceFast ? 0.29 : 0.64;
    if (r === 9 || r === 15) p.sliceX = clamp((p.sliceX || 0) + (r === 9 ? 0.35 : -0.4) * side, -1.25, 1.25);
    if (r === 10 && save) d.save10 = this.time + 4;
    p.spin *= Math.min(1.15, 1 + (r === 12 ? 0.12 : 0) + (e.two === 3 ? 0.06 : 0));
    if (r === 13 && q === 2) p.s10 = true;
    if (r === 17) p.fakeDepth = Math.sign(p.tz) * (Math.abs(p.tz) < 6 ? 10 : 3);
    if (r === 19 && p.dest)
      p.cutLane = [0, 1, 2]
        .filter((i) => i !== p.lane)
        .sort((i, j) => Math.abs(p.dest[j] - this.ai) - Math.abs(p.dest[i] - this.ai))[0];
    if (e.two === 4 && p.reveal && p.duration > 0.5) p.reveal = Math.min(0.78, p.reveal + 0.03 / p.duration);
    if (
      p.finisher < 0 &&
      !p.dest &&
      !p.fakeTarget &&
      ((r === 22 && q === 2) || (r === 23 && side * this.ai < 0 && this.turns > 4))
    )
      p.tx = side * Math.min(5.6, Math.abs(p.tx) + 0.28);
  }
  pace10(k, d) {
    if (this.arena && k && this.ball.arenaIce) return 0.92;
    let v = 1;
    if (this.eventId === 7 && inWave(this.time, k ? this.ai : this.x)) v += tideBoost;
    if (!k && this.eq10) {
      const e = this.eq10;
      v += Math.min(0.05, (e.r === 14 ? 0 : e.p[2] * 0.02) + (e.two === 7 && this.turns >= 10 ? 0.03 : 0));
      if (this.ball.age < 0.22) v += Math.min(0.08, (e.r === 5 ? 0.06 : 0) + (e.two === 1 ? 0.04 : 0));
      if (e.r === 3 && this.growth[1].scars >= 0.15 && this.ball.to === 1) v += 0.06;
    }
    return v;
  }
  zone10() {
    if (this.arena?.has(11)) return 1.08;
    if (this.islandGear) return this.islandGear.window;
    const e = this.eq10;
    return e
      ? 1 +
          Math.min(
            0.06,
            e.p[3] * 0.02 +
              (e.two === 5 ? 0.03 : 0) +
              (e.three === 6 && this.score[1] - this.score[0] >= 3 ? 0.03 : 0),
          )
      : 1;
  }
  eventStep10(dt) {
    if (this.eventId !== 5) return;
    for (let k = 0; k < 2; k++) {
      const d = this.growth[k],
        px = k ? this.ai : this.x,
        pz = k ? this.aiZ : this.z;
      if (
        !d.peel &&
        this.time >= d.wait10 &&
        this.ball.finisher < 0 &&
        this.time - this.dive[k] > 1 &&
        this.time - this.fall[k] > 1
      ) {
        d.peel = {
          x: (px > 0 ? -1 : 1) * (1.25 + Math.random() * 1.5),
          z: 6.9 + Math.random() * 2.2,
          at: this.time + peelFall,
        };
        this.playCue('peel');
      }
      const b = d.peel;
      if (b && this.time > b.at) {
        const hit =
          this.time <= b.at + 5 &&
          this.time - this.dive[k] > 1 &&
          this.time - this.fall[k] > 1 &&
          Math.hypot(px - b.x, pz - b.z) < 1 &&
          this.ball.finisher < 0 &&
          d.push <= 0;
        if (hit || this.time > b.at + 5) {
          d.peel = null;
          d.wait10 = this.time + (this.round >= 18 ? 8 : 4);
        }
        if (hit) {
          d.slide10 = this.time + slipTime;
          d.dir10 = Math.sign(d.vx || -px || 1);
          this.playCue('slip');
          this.callout(k, '香蕉滑步', '完美可反击', 3);
        }
      }
      if (this.time < d.slide10) {
        // Integrate a decelerating 2.1 m skid. Input stays live, so counter-steering helps.
        const left = (d.slide10 - this.time) / slipTime;
        const shift = 2.1 * (left ** 2 - Math.max(0, left - dt / slipTime) ** 2);
        const next = clamp(px + d.dir10 * shift, -7.2, 7.2);
        if (k) this.ai = next;
        else this.x = next;
      }
    }
  }

  burst(a, b, h, col, size) {
    this.sparks.push({ a, b, h, col, size, time: this.time });
  }
  matchPoint() {
    return this.training < 0 && Math.max(...this.score) >= this.finishLine && this.score[0] !== this.score[1];
  }
  // Both hosts consume the same wall-clock slice. Only portrait timing and
  // hitstop run during contact. After release the clock stays at real speed.
  matchDelta(dt: number) {
    if (this.phase !== 'live') return dt;
    const p = this.ball;
    const realAge = p.realAge ?? 0;
    p.realAge = realAge + dt;
    if (this.focus) this.focus.elapsed += dt;
    if (this.hitstop > 0) {
      const held = Math.min(dt, this.hitstop);
      this.hitstop -= held;
      if (this.hitstop < 1e-10) this.hitstop = 0;
      dt -= held;
    }
    return dt;
  }
  impact(who, type, col) {
    this.extraFX.push({
      time: this.time,
      x: this.ball.x,
      z: this.ball.z,
      h: this.ball.h,
      col,
      r: type === 2 ? 2 : 1.06,
    });
  }
  record() {
    if (!recordPlayer(this)) return;
    this.records[0]++;
    this.records[1] += Number(this.score[0] > this.score[1]);
    this.records[2] += this.stat.perfect;
    try {
      this.store?.writeStore('sun8', JSON.stringify(this.records));
      this.store?.writeStore(playerBookKey, JSON.stringify(this.playerBook));
    } catch {
      this.disk10 = false;
    }
  }
  duoKey = (k, d = this.growth[k]) => '' + (k ? this.opponent() : this.hero) + d.perks[0];
  settleMentor(k, winner) {
    const d = this.growth[k],
      count = this.round + 1;
    if (this.training >= 0 || this.lesson >= 0 || d.level >= this.mentorStage) return;
    const [entry, unite] = (this.activity === 'island' || this.activity === 'encounter') ? [1, 2] : this.quick ? [2, 4] : this.target === 7 ? [3, 5] : [5, 8];
    this.rating[k] = Math.min(
      150,
      this.rating[k] + Math.min(22, 15 + 3 * Number(k === winner) + d.earned + 2 * Number(this.hot())),
    );
    if (count >= entry && this.target < 11)
      this.rating[k] = Math.max(this.rating[k], count >= unite ? 150 : 90);
    if (count >= entry + 1) this.rating[k] = Math.max(90, this.rating[k]);
    if (count >= unite + 1) this.rating[k] = 150;
    if (count >= entry && !d.level && this.rating[k] >= 90) {
      const id = this.drawBag('mentor' + k, k ? this.opponent() : this.hero);
      d.perks = [id];
      d.joined = [this.time];
      d.level = 1;
    } else if (count >= unite && d.level === 1 && this.rating[k] >= 150) d.level = 2;
    else return;
    d.promoted = this.time;
    d.pulse = this.time;
    const mentor = d.perks[0];
    this.callout(
      k,
      pairs[this.duoKey(k)][d.level - 1],
      names[mentor] + (d.level === 2 ? ' · 合体' : ' · 入席'),
      mentor,
      true,
    );
    if (!k) this.playCue('mentor');
  }

  startGrowth() {
    this.arena = this.activity === 'arena' && !this.net && !this.versus && this.training < 0
      ? new ArenaPlay(this.islands.arena.skills) : null;
    this.tourAI = null;
    if (this.special?.kind !== this.activity) this.special = null;
    if (this.activity === 'island' && !this.net && !this.versus) {
      const slot = this.activitySlot;
      const firstClear = this.islands.cleared[Math.floor(slot / 10)] === slot % 10;
      this.tourAI = tourProfile(slot, firstClear ? this.islands.losses[slot] : 0);
    }
    this.court = this.training < 0 && this.lesson < 0 && this.demo10 < 0 && !this.versus && !this.net
      ? createCourt(this.tourAI ? courtKinds(this.activitySlot) : this.special?.kinds ?? [])
      : null;
    this.islandGear = islandKit(this);
    this.eq10 =
      !this.arena && !this.special && !this.islandGear && this.GEAR_CHESTS_ENABLED && this.training < 0 && !this.versus
        ? this.equip10()
        : null;
    const pool10 = this.eventPool();
    this.nextEvent = Infinity;
    if (this.activity === 'solo') this.eventId = this.training < 0 ? choice(pool10) : -1;
    if (this.lesson >= 0) this.eventId = -1;
    else if (this.training < 0 && !this.versus && this.demo10 >= 0) this.eventId = this.demo10;
    else if (this.training < 0 && !this.versus && this.activity === 'solo') {
      this.nextEvent = 2 + Math.floor(Math.random() * 2);
      this.tour.recent = [this.eventId, ...this.tour.recent.slice(0, 2)];
      this.save10();
    }
    this.growth = [0, 1].map(() => ({
      meter: 0,
      cd: 0,
      burn: 0,
      scars: 0,
      addedHeat: 0,
      joined: [],
      level: 0,
      perks: [],
      weights: Array(6).fill(0),
      perfect: 0,
      flow: 0,
      timer: 0,
      flows: 0,
      fused: 0,
    }));
  }
  hasGift = (k, n) => this.growth[k].perks.includes([0, 1, 2, 5][[0, 2, 5, 6].indexOf(n)]);
  buildMomentum(k, quality, front, p) {
    if (this.training >= 0) return;
    let d = this.growth[k],
      w = d.weights,
      behind = this.score[1 - k] > this.score[k];
    w[0] += p.h > 1.8 ? 4 : quality === 2 ? 1.7 : 0.38;
    w[1] += Math.min(4, (p.travel || 0) * 0.72);
    w[2] += this.time === this.dive[k] ? 7 : quality === 0 ? 3 : this.turns >= 5 ? 2 : 1;
    w[5] += quality === 2 ? (p.loaded ? 6 : 3) : 0;
    w[4] += front ? 6 : 0;
    w[3] += Math.abs((d.prev || 0) - p.x);
    d.prev = p.x;

    d.perfect = quality === 2 ? d.perfect + 1 : 0;
    if (d.perfect >= 3) {
      d.flow = 6;
      d.perfect = 0;
      d.flows++;
      d.timer = 0;
      this.callout(k, '心流', '连续完美 ×3', 5, true);
      if (!k) this.playCue('flow');
    }
    d.earned = Math.min(7, d.earned + (quality === 2 ? 2 : 0) + (this.dive[k] === this.time ? 3 : 0));
  }
  opponent = () => (this.versus ? this.rival : this.soloRival);
  drawBag(role, own) {
    if (this.arena && role.startsWith('mentor')) return (own + 1 + this.activitySlot % 5) % 6;
    // Voyage rematches keep their mentors without advancing a regular bag.
    if (this.special && role.startsWith('mentor'))
      return (own + 1 + (this.special.slot + this.special.day) % 5) % 6;
    const key = 'tennis91:' + role + own;
    let b = this.draws[key];
    if (!b && !this.versus)
      try {
        b = JSON.parse(this.store?.readStore(key));
      } catch {}
    if (
      !Array.isArray(b?.pool) ||
      !b.pool.length ||
      b.pool.some((i) => !Number.isInteger(i) || i === own || i < 0 || i > 5)
    ) {
      const pool = [0, 1, 2, 3, 4, 5].filter((i) => i !== own);
      for (let i = 4; i; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      if (pool[4] === b?.last) [pool[4], pool[0]] = [pool[0], pool[4]];
      b = { pool };
    }
    b.last = b.pool.pop();
    this.draws[key] = b;
    if (!this.versus)
      try {
        this.store?.writeStore(key, JSON.stringify(b));
      } catch {}
    return b.last;
  }
  play(start = true) {
    if (start) {
      this.treasure = this.activity === 'island' && !this.net && !this.versus && this.training < 0 && this.lesson < 0
        ? startTreasure(this.activitySlot, this.islands.m1.treasure, this.doubleTreasure === this.activitySlot) : null;
      this.islandAward = null;this.m1Result=null;this.m1Deficit=0;this.m1LastFused=false;
      this.stickerSequence = new StickerSequence();
      this.stickerBubbles = [];
      this.holdPower = [false, false];
      this.lastCut = -10;
      this.reward = '';
      this.milestone = '';
      this.rallyGoals = { wings: 0, press: 0, lob: 0, perfect: 0 };
      this.feedHistory = [];
      this.muteStage();
      this.unmuteStage();
      this.playCue('entry');
    } else {
      this.unmuteStage();
      this.playCue('resume');
      if (this.sound && this.ball?.force === 4 && this.hitstop > 0)
        this.audio?.strike(4, this.turns, this.hitstop, this.ball);
    }
    this.reset('play');
    if (start) {
      if (!this.versus && this.activity === 'solo' && !this.practiceRival)
        this.soloRival = this.drawBag('rival', this.hero);
      this.startGrowth();
      this.rating = [0, 0];
      this.streak = [0, 0];
      this.lastWin = -1;
      this.energy = [0, 0];
      this.fusionTurn = [0, 0];
      this.stat = { perfect: 0, net: 0, lobs: 0, ult: 0, fused: 0, longest: 0 };
      this.plan = choice(tracks);
      this.used = [0, 0];
      this.score = [0, 0];
      this.stage = 0;
      this.hits = [0, 0];
      this.mods = [[], []];
      this.time = 0;
      this.cx = this.cz = 0;
      this.ready();
    }
  }
  ignition() {
    const [a, b, c] = this.stages;
    return this.training >= 0 || this.lesson >= 0 || this.drilling || this.round < a
      ? 0
      : this.round >= c
        ? 3
        : this.round >= b
          ? 2
          : 1;
  }
  ready() {
    if (this.court) resetCourtPoint(this.court);
    this.aim = [
      [0, 0],
      [0, 0],
    ];
    this.coachHint = '';
    for (const d of this.growth)
      Object.assign(d, {
        links: 0,
        primed: false,
        relay: false,
        spent: false,
        trace: [],
        starUntil: 0,
        phantomUntil: 0,
        centerRead: false,
        recoverUntil: 0,
        precisionUntil: 0,
        precisionGain: 0,
        vz: 0,
        sidePush: 0,
        cutNext: false,
        dashBack: 0,
        returnStart: -1,
        returnSpan: 0,
        insight: false,
        burn: 0,
        addedHeat: 0,
        push: 0,
        recoil: null,
        vx: 0,
        earned: 0,
        cd: 0,
        hotAt: -10,
        prev: 0,
      });
    this.stagger = [-1, -1];
    this.otherGrade = null;
    this.nearTime = 0;
    this.rescue = [0, 0];
    this.calls = [[], []];
    this.swings = [null, null];
    this.dive = [-10, -10];
    this.fall = [-10, -10];
    this.tries = [false, false];
    this.grade = null;
    this.netTime = 0;
    this.netRush = false;
    this.danger = false;
    this.lastDrop = -100;
    this.lastMark = null;
    this.extraFX = [];
    this.chain = [0, 0];
    this.focus = null;
    this.hitstop = 0;
    this.ace = this.matchPoint();
    this.aiIntent = '';
    this.aiZ = 9;
    this.wards = this.mods.map((m) => m.includes(4));
    this.iceWall = [false, false];
    this.m1LastFused=false;
    this.round = this.score[0] + this.score[1];
    this.x = this.ai = 0;
    this.z = 9;
    this.turns = 0;
    this.phase = 'ready';
    this.finalPoint = false;
    this.delay = this.round === 0 ? tempo.opening : tempo.serve;
    this.trail = [];
    this.strokes = [-10, -10];
    this.flash = null;
    this.sparks = [];
    this.aiSpeed = 0;
    if (this.tourAI) {
      const a = this.tourAI;
      const base = islandConfigForEvent(a.slot).event;
      this.eventId =
        a.slot === 99
          ? [0, 8, 2, 3, 9, 12][this.round % 6]
          : a.secondary >= 0 && this.round % 2
            ? a.secondary
            : base;
    }
    // Preserve the gym mechanic even at deuce. Scheduled extreme rounds also grant starting charge.
    if (this.ignition() === 3 || this.eventId === 4) {
      this.energy = [1, 1];
      if (!this.tourAI && !this.special) this.eventId = 4;
    }
    if (this.tourAI && this.growth[0].opener != null) this.energy[0] = 4;
    this.arena?.ready(this);
    if (
      !this.versus &&
      this.activity === 'solo' &&
      this.demo10 < 0 &&
      this.training < 0 &&
      this.lesson < 0 &&
      this.ignition() < 3 &&
      this.round >= this.nextEvent
    ) {
      this.eventId = choice(this.eventPool());
      this.tour.recent = [this.eventId, ...this.tour.recent.slice(0, 2)];
      this.nextEvent = this.round + 2 + Math.floor(Math.random() * 2);
      this.save10();
    }
    this.growth.forEach((d, i) =>
      Object.assign(d, {
        target10: (this.round % 2 ? 1 : -1) * (i ? -3 : 3),
        peel: null,
        wait10: this.time + (this.eventId === 5 ? 1 + Math.random() * 0.85 : 4),
        slide10: 0,
        combo10: 0,
        arm10: false,
        next10: false,
        pos10: null,
        read10: 0,
        save10: 0,
      }),
    );
    let side = this.round >= this.stages[2] ? this.round % 2 : Math.floor(this.round / 2) % 2;
    if (this.versus) side ^= this.firstServe;
    if (this.training >= 9) {
      side = 1;
      this.delay = tempo.practice;
      if (this.fusionPractice) {
        const d = this.growth[1];
        d.perks = [this.training - 100];
        d.joined = [0];
        d.level = 2;
        d.meter = 3;
        this.energy = [0, 4];
      }
    }
    if (this.drilling) {
      side = 1;
      this.ace = false;
      this.delay = this.round === 0 ? 2.65 : 0.92;
      this.energy = [0, 0];
      this.lessonReason = '';
    }
    if (this.lesson >= 0) {
      side = 1;
      this.round = this.lesson === 0 && this.lessonMisses === 0 ? 0 : this.lesson + 1;
      this.delay = this.round === 0 ? tempo.countdown : 1.05;
      this.energy = [0, 0];
      this.tries = [true, true];
      this.lessonReason = '';
    }
    this.ball = {
      x: side ? 0.66 : -0.66,
      z: side ? -9 : 9,
      h: 1.02,
      to: 1 - side,
      tx: 0,
      tz: 0,
    };
    if (this.training >= 9) {
      this.say(this.fusionPractice ? '接住对手的' + pairs[this.duoKey(1)][1] : upgrades[this.training][1]);
      return;
    }
    this.say((side ? '对方' : '我方') + '发球 · 拖动或按方向键移动');
  }
  callout(side, name, detail = '', kind = -1, ultimate = false, guest = -1) {
    const list = this.calls[side];
    let icon = upgrades.findIndex((u) => u[0] === name);
    if (icon < 0 && kind >= 0) icon = rows[kind][ultimate ? 5 : 0];
    list.push({ name, detail, t: this.time, kind, ultimate, icon, guest });
  }
  // Heat is stored on the receiver for one match. Point resets only clear the gain budget.
  takeHeat(d, p, quality, guard) {
    if (this.training >= 0 || quality === 2 || p.emberServe) return;
    const mentor = p.mix === 0;
    if (!mentor && (p.reflected || (p.finisher !== 0 && p.element !== 0 && !p.heat))) return;
    const amount = mentor
      ? p.united
        ? 0.025 + (p.baitHeat || p.reflected || p.combo === '30' ? 0.005 : 0)
        : 0.015
      : p.finisher === 0
        ? 0.03
        : p.heat
          ? 0.007
          : 0.015;
    const pointCap = mentor ? 0.025 : 0.0225,
      matchCap = mentor ? 0.125 : 0.25;
    const gain = Math.max(
      0,
      Math.min(
        pointCap - d.addedHeat,
        matchCap - d.scars,
        amount * (p.r10 === 1 ? 1.15 : 1) * (guard ? 0.5 : 1),
      ),
    );
    if (!gain) return;
    d.addedHeat += gain;
    d.scars = Math.min(matchCap, Math.round((d.scars + gain) * 10000) / 10000);
  }
  rallyLoad(n) {
    return this.training >= 0 ? 0 : clamp((n - 5) / 15, 0, 1);
  }
  won(side) {
    if (this.phase === 'point') return;
    if (this.drilling) {
      settleFeed(this, side === 0);
      return;
    }
    if (this.lesson >= 0) {
      gradeLesson(this, side === 0);
      return;
    }
    if (side === 1) this.coachHint = missHint(this);
    if (this.court) finishCourtPoint(this);
    this.lastWin = side;
    this.streak[side]++;
    this.streak[1 - side] = 0;
    this.growth[1 - side].perfect = 0;
    this.growth[side].weights[0] += Number(this.ball.speed >= 16) * 2;
    this.growth[side].weights[5] += this.score[side] < this.score[1 - side] ? 4 : 0;
    for (let k = 0; k < 2; k++) this.settleMentor(k, side);
    this.score[side]++;this.m1Deficit=Math.max(this.m1Deficit,this.score[1]-this.score[0]);
    this.phase = 'point';
    this.finalPoint =
      this.training < 9 &&
      Math.max(...this.score) >= this.target &&
      (this.quick || Math.abs(this.score[0] - this.score[1]) >= 2);
    this.delay = this.fusionPractice ? tempo.practice : this.finalPoint ? tempo.finalPoint : tempo.point;
    this.focus = null;
    this.hitstop = 0;
    this.trail = [];
    this.notice = side ? '对手得分' : '你得分了！';
    if (this.finalPoint) {
      // Save the deciding point even if the player closes during its celebration.
      this.record();
      this.reward = this.award10(!side);
      this.arena = null;
    }
    this.pointSound(side, this.ball);
    if (!this.versus) this.stickerSequence.observe(this);
  }
  rescueChance(side, id) {
    const d = this.growth[side],
      behind = Math.max(0, this.score[1 - side] - this.score[side]);
    const bonus = [
      Math.min(28, behind * 7),
      this.ball.dashed ? 16 : 0,
      this.ball.chill ? 10 : this.ball.bounced ? 4 : 0,
      this.ball.travel >= 3 ? 15 : 0,
      this.time < d.phantomUntil ? 21 : 0,
      d.insight ? 18 : 0,
    ][id];
    const comeback = id === 0 ? 0 : Math.min(20, behind * 5);
    return Math.min(
      0.75,
      (diveBase(id) +
        (!side ? (this.islandGear?.rescueDelta ?? 0) : 0) +
        (!side && this.eq10
          ? Math.min(6, (this.eq10.two === 2 ? 3 : 0) + (d.save10 > this.time ? 4 : 0))
          : 0) +
        bonus +
        comeback +
        (this.hot() ? 16 - 8 * this.rallyLoad(this.turns) : 0) +
        this.rescue[side] * 8 +
        (this.hasGift(side, 5) ? 15 : 0)) /
        100,
    );
  }
  // Remember the rim only until the thumb starts pulling straight back.
  private rim: { stick: number[]; x: number; y: number; dx: number; dy: number } | null = null;
  steer(a: number, b: number) {
    const joy = this.joy;
    if (!joy) return;
    const radius = this.stickRadius,
      dead = 14;
    const rim = this.rim;
    if (rim?.stick === joy) {
      const back = (rim.x - a) * rim.dx + (rim.y - b) * rim.dy;
      const across = (rim.x - a) * rim.dy - (rim.y - b) * rim.dx;
      // Shorten the return throw by at most 10 design pixels. The old centre
      // stays inside the dead zone, so returning to it never triggers a reversal.
      if (Math.abs(across) > 18) this.rim = null;
      else if (back > 0) {
        const pull = Math.min(10, back * 0.5);
        joy[0] = rim.x - rim.dx * (radius - pull);
        joy[1] = rim.y - rim.dy * (radius - pull);
        if (pull === 10) this.rim = null;
      }
    }
    let x = a - joy[0],
      y = b - joy[1];
    const len = Math.hypot(x, y);
    if (len <= dead) {
      joy[2] = joy[3] = 0;
      return;
    }
    if (len >= radius) {
      const dx = x / len,
        dy = y / len;
      joy[0] = a - dx * radius;
      joy[1] = b - dy * radius;
      this.rim = { stick: joy, x: a, y: b, dx, dy };
    }
    // Keep small horizontal corrections on the baseline. Blend back into
    // full analogue steering outside a narrow cone, retaining diagonal speed.
    const offAxis = Math.min(Math.abs(x), Math.abs(y)) / len;
    const t = clamp((offAxis - 0.1) / 0.16, 0, 1);
    const blend = t * t * (3 - 2 * t);
    if (Math.abs(x) > Math.abs(y)) y = blend ? y * blend : 0;
    else x = blend ? x * blend : 0;
    const s = clamp((len - dead) / (radius - dead), 0, 1);
    const speed = s * (0.25 + 0.75 * s * (3 - 2 * s));
    const gain = speed / Math.hypot(x, y);
    joy[2] = x * gain;
    joy[3] = y * gain;
  }

  home() {
    closeArena(this);
    this.arena = null;
    this.special = null;
    this.court = null;
    if (this.growth[0]?.opener != null) this.growth[0].opener = undefined;
    if (this.practiceRival) {
      this.soloRival = this.practiceRival.previous;
      this.practiceRival = null;
    }
    this.stickerBubbles = [];
    if (this.mode === 'end' || this.mode === 'pause') {
      this.muteStage();
      this.unmuteStage();
      this.playCue('load');
    }
    if (this.net) {
      this.versus = false;
      this.net = false;
    }
    this.tourAI = null;
    this.islandGear = null;
    this.islandTrial = false;
    this.islandSkipDrop = false;
    this.lesson = -1;
    this.activity = 'solo';
    this.activityTitle = '';
    this.milestone = '';
    this.target = 11;
    this.difficulty = 1;
    this.reset('home');
    this.training = -1;
    this.demo10 = -1;
    this.reward = '';
    this.season10();
  }
  pauseGame() {
    if (this.mode === 'play' && !this.net) {
      this.reset('pause');
      this.muteStage();
      this.unmuteStage();
      this.playCue('pause');
    }
  }
  showResult(side) {
    this.reset('end');
    const r = this.activity === 'island' ? this.m1Result : null;
    const line = !r ? 0 : side
      ? (this.score[1]-this.score[0]<=2 && this.score[0]>0 ? 2 : 1)
      : r.boss && r.slot < 60 ? 4
      : r.earned === 7 && r.before !== 7 ? 3
      : r.slot % 2 ? 2 : 1;
    this.playCue(side ? 'loss' : 'win', line);
  }
  reset(m, keepControls = false) {
    this.mode = m;
    this.lock = false;
    // During a network hold the platform still delivers key-up and touch-end.
    // Clearing a held direction here would require a second press on resume.
    if (!keepControls) {
      this.joy = null;
      this.keys = {};
    }
  }
  say(n) {
    this.notice = n;
  }
  muteStage() {
    this.audio?.clear();
  }
  unmuteStage() {
    this.audio?.enable();
  }
  playCue(key, arg?) {
    if (this.sound) this.audio?.cue(key, arg);
  }
  private serveSounds(previous: number, remaining: number, to: number) {
    // Don't play a stale whistle or wind-up if a late snapshot skips the toss.
    if (previous > tempo.toss && remaining <= tempo.toss && remaining > 0.28) this.playCue('serve');
    if (previous > 0.12 && remaining <= 0.12 && remaining > 0.035) this.playCue('serveSwing', to);
  }
  private landingSounds(previous: number, frame: Pick<Match, 'dive' | 'fall' | 'time' | 'x' | 'ai'>) {
    // Ground contacts in rescuePose are in simulated seconds. A scheduled
    // wall-time thud would play mid-air during an ultimate or after pausing.
    for (let side = 0; side < 2; side++) {
      const diving = frame.dive[side] > frame.fall[side];
      const at = diving ? frame.dive[side] + 0.222 : frame.fall[side] + 0.278;
      if (previous < at && frame.time >= at && frame.time - at < 0.08)
        this.playCue(diving ? 'land' : 'down', side ? frame.ai : frame.x);
    }
  }
  private pointSound(winner: number, ball: Ball) {
    if (ball.bounced && ball.h === 0 && ball.age > ball.touchAge)
      this.bounceSound({ ...ball, tx: ball.x, tz: ball.z, secondBounce: true });
    if (this.training < 9) this.playCue('point', winner);
    else if (winner === 0) this.playCue('save');
  }
  strikeSound(p: Ball, rally: number, hold: number, frame: Pick<Match, 'dive' | 'time'> = this) {
    if (!this.sound || !this.audio) return;
    this.audio.strike(p.force || 0, rally, hold, p);
    const side = 1 - p.to;
    if (frame.time - frame.dive[side] < 0.1) this.playCue('dive', p.sx);
  }
  bounceSound(p) {
    if (this.sound) this.audio?.bounce(p);
  }
  hot() {
    return this.training < 0 && this.turns >= 4;
  }
  applySystemMotion(reduced: boolean) {
    this.motionOK = this.motionOverride ?? !reduced;
  }
  private syncMix() {
    if (this.audio?.setChannels) this.audio.setChannels(this.sound, this.music);
    else this.audio?.setEnabled(this.sound);
  }
  changePref(key: 'sound' | 'music' | 'follow' | 'quality' | 'motion') {
    if (key === 'sound') {
      this.sound = !this.sound;
      this.syncMix();
      if (this.sound) this.playCue('tap');
    }
    if (key === 'music') {
      this.music = !this.music;
      this.syncMix();
    }
    if (key === 'follow') this.follow = !this.follow;
    if (key === 'motion') this.motionOK = this.motionOverride = !this.motionOK;
    if (key === 'quality') this.qualityMode = { 自动: '流畅', 流畅: '高清', 高清: '自动' }[this.qualityMode];
    try {
      this.store?.writeStore(
        'heat95',
        JSON.stringify({
          sound: this.sound,
          music: this.music,
          follow: this.follow,
          motion: this.motionOverride,
          quality: this.qualityMode,
        }),
      );
    } catch {
      this.disk10 = false;
    }
  }
  frame(dt: number, dx: number, dz: number, camera: Pick<Match, 'x' | 'z' | 'ball'> = this) {
    if (this.mode !== 'play') return;
    this.movingX = dx;
    // Preserve active play down to 8 fps. Bound long stalls to eight physics slices.
    dt = clamp(dt, 0, 0.125);
    if (!this.net && dt > 0) {
      // Short substeps keep the contact window intact on a slow display.
      const count = Math.max(1, Math.ceil(dt * 60 - 0.02)),
        slice = dt / count;
      dt = 0;
      for (let n = 0; n < count && this.mode === 'play'; n++) {
        const delta = this.matchDelta(slice);
        if (delta > 0) {
          dt += delta;
          this.time += delta;
          this.advance(delta, dx, dz);
        }
      }
    }
    // Settle the follow camera as the feet stop. A long camera tail otherwise
    // looks like a slide even when the court position has stopped changing.
    const k = 1 - Math.exp(-dt * (dx || dz ? 11 : 18));
    this.cx +=
      ((this.follow
        ? camera.x * 0.56 +
          (camera.ball.split && camera.ball.dest
            ? 0
            : camera.ball.split
              ? (camera.ball.x + camera.ball.ghost) / 2
              : camera.ball.x) *
            0.045
        : 0) -
        this.cx) *
      k;
    this.cz += ((this.follow ? (camera.z - 9) * 0.42 : 0) - this.cz) * k;
  }

  receiveLan(
    q: ReturnType<ReturnType<Match['roomEngine']>['state']>,
    c: { started: boolean; done: boolean },
  ) {
    if (c.done && q.done) {
      // A reconnect can replay the final packet.
      if (this.mode !== 'end') this.reset('end');
      return;
    }
    const fresh = !c.started || c.done;
    if (fresh) {
      this.versus = true;
      this.lesson = -1;
      this.target = 11;
      this.training = -1;
      this.hero = q.hero;
      this.rival = q.rival;
      this.play();
      c.started = true;
      c.done = false;
      this.trail = [];
    }
    if (this.mode !== 'play') this.reset('play', !fresh && this.lan.status === 'hold');
    if (q.phase === 'ready')
      this.serveSounds(!fresh && this.round === q.round ? this.delay : Infinity, q.delay, q.ball.to);
    if (!fresh && q.phase === 'live') this.landingSounds(this.time, q);
    const hit =
      fresh ||
      this.turns !== q.turns ||
      this.round !== q.round ||
      (this.phase === 'ready' && q.phase === 'live');
    if (!fresh && q.lastDrop > this.lastDrop && q.time - q.lastDrop < 0.12) {
      // A first-bounce return may replace the ball within one server tick.
      // Its outgoing target is on the wrong side of the net for the bounce.
      const landing = hit ? this.ball : q.ball;
      this.bounceSound(q.lastMark ? { ...landing, tx: q.lastMark.x, tz: q.lastMark.z } : landing);
    }
    if (hit) {
      this.trail = [];
      if (q.phase === 'live' && (q.ball.realAge ?? q.ball.age) < 0.15)
        this.strikeSound(q.ball, q.turns, q.hitstop, q);
    } else if (this.sound && this.audio && q.phase === 'live') {
      // Online movement runs on the server. Play each replicated transition once.
      const p = q.ball,
        last = this.ball;
      if (p.chill && !last.chill) this.playCue('skate');
      if ((p.zap && !last.zap) || (p.netJet && !last.netJet && !p.zap)) this.playCue('boost');
      if (p.locked != null && last.locked == null) this.playCue('lock');
      if (p.decoy && !last.decoy) this.playCue('decoy');
      if (last.split && !p.split) this.playCue('reveal', p.element);
      if (p.trimmed && !last.trimmed) this.playCue('trim');
      if (p.clip && !last.clip) this.playCue('net');
      if (p.strike && !last.strike) this.playCue('lightning');
      if (p.frostBeat && !last.frostBeat) this.playCue('frost', Number(p.iceFast));
      if (p.crack && !last.crack) this.playCue('crack');
      if (p.shatter && !last.shatter) this.playCue('shatter');
    }
    if (!fresh && !q.done && q.phase === 'point' && this.phase !== 'point')
      this.pointSound(q.lastWin, q.ball);
    const arrived = !hit && this.ball.arrived;
    ({
      time: this.time,
      phase: this.phase,
      finalPoint: this.finalPoint,
      delay: this.delay,
      hitstop: this.hitstop,
      eventId: this.eventId,
      ace: this.ace,
      round: this.round,
      turns: this.turns,
      lastDrop: this.lastDrop,
      hero: this.hero,
      rival: this.rival,
      x: this.x,
      z: this.z,
      ai: this.ai,
      aiZ: this.aiZ,
      score: this.score,
      lastWin: this.lastWin,
      ball: this.ball,
      grade: this.grade,
      wards: this.wards,
      rating: this.rating,
      growth: this.growth,
      rescue: this.rescue,
      energy: this.energy,
      strokes: this.strokes,
      forms: this.forms,
      swings: this.swings,
      dive: this.dive,
      fall: this.fall,
      stagger: this.stagger,
      calls: this.calls,
      focus: this.focus,
      lastMark: this.lastMark,
      sparks: this.sparks,
      extraFX: this.extraFX,
    } = q);
    if (q.view10 === -1) this.ball.viewer106 = -1;
    if (q.view10 === -1)
      this.growth = this.growth.map((d) => ({
        ...d,
        target10: -d.target10,
        dir10: -(d.dir10 || 0),
        recoil: d.recoil ? { ...d.recoil, skid: -(d.recoil.skid || 0) } : undefined,
        peel: d.peel ? { ...d.peel, x: -d.peel.x } : null,
      }));
    this.target = q.target ?? 11;
    this.stickerSequence.observe(this, q.done);
    if (q.aim) this.aim[0] = q.aim;
    if (typeof q.holdPower === 'boolean') this.holdPower[0] = q.holdPower;
    this.ball.arrived = arrived;
    this.stat.perfect = q.perfect;
    this.stat.longest = q.longest ?? Math.max(this.stat.longest, q.turns);
    if (this.phase === 'live') {
      const newest = this.trail[0]?.[4] ?? -1;
      this.trail = q.path
        .filter((pt) => pt[4] > newest)
        .concat(this.trail)
        .slice(0, 96);
    } else this.trail = [];

    if (q.done) {
      c.done = true;
      this.showResult(this.lastWin);
    }
  }
  // One fixed-step game per room. Clients submit movement, shot intent and skill preferences only.
  roomEngine(players: number[], first: number, target = 11) {
    this.target = lengths.includes(target) ? target : 11;
    this.versus = true;
    this.hero = players[0];
    this.rival = players[1];
    this.firstServe = first;
    this.training = -1;
    this.play();
    const perfect = [0, 0];
    let frame = 0;
    const step = (inputs: number[][]) => {
      if (this.mode !== 'play') return;
      frame++;
      const dt = this.matchDelta(1 / 60);
      if (!dt) return;
      this.time += dt;
      this.secondInput = inputs[1];
      this.movingX = inputs[0][0];
      const before = this.ball;
      this.advance(dt, inputs[0][0], inputs[0][1]);
      if (before !== this.ball && this.phase === 'live') {
        const k = 1 - this.ball.to;
        if (
          (k ? this.otherGrade : this.grade)?.time === this.time &&
          (k ? this.otherGrade : this.grade)?.quality === 2
        )
          perfect[k]++;
      }
      this.sparks = this.sparks.filter((e) => this.time - e.time < 0.28);
      this.extraFX = this.extraFX.filter((e) => this.time - e.time < 0.45);
      this.calls = this.calls.map((list) => list.filter((e) => this.time - e.t < 1.5));
    };
    const state = (side: number) => {
      const sign = side ? -1 : 1,
        order = (a) => (side ? [a[1], a[0]] : a);
      const flip = (o, ...keys) => {
        if (!o || !side) return o;
        const out = { ...o };
        for (let name of keys) if (typeof out[name] === 'number') out[name] = -out[name];
        return out;
      };
      const p = {
        ...flip(
          this.ball,
          'x',
          'z',
          'tx',
          'tz',
          'sx',
          'sz',
          'spin',
          'ghost',
          'third',
          'forecast',
          'fakeX',
          'netX',
          'clipX',
          'ghostZ',
          'fakeTarget',
          'fakeDepth',
          'sliceX',
        ),
        to: side ^ this.ball.to,
      };
      if (side && this.ball.dest) p.dest = this.ball.dest.map((n) => -n);
      return {
        frame,
        target: this.target,
        aim: this.aim[side],
        holdPower: this.holdPower[side],
        time: this.time,
        phase: this.phase,
        finalPoint: this.finalPoint,
        delay: this.delay,
        hitstop: this.hitstop,
        done: this.mode === 'end',
        eventId: this.eventId,
        ace: this.ace,
        round: this.round,
        turns: this.turns,
        lastDrop: this.lastDrop,
        hero: players[side],
        rival: players[1 - side],
        x: side ? -this.ai : this.x,
        z: side ? this.aiZ : this.z,
        ai: side ? -this.x : this.ai,
        aiZ: side ? this.z : this.aiZ,
        score: order(this.score),
        lastWin: this.lastWin < 0 ? -1 : this.lastWin ^ side,
        perfect: perfect[side],
        longest: this.stat.longest,
        ball: p,
        grade: side ? this.otherGrade : this.grade,
        wards: order(this.wards),
        rating: order(this.rating),
        growth: order(this.growth),
        view10: sign,
        rescue: order(this.rescue),
        energy: order(this.energy),
        strokes: order(this.strokes),
        forms: order(this.forms),
        swings: order(this.swings).map((o) => flip(o, 'partnerSide')),
        dive: order(this.dive),
        fall: order(this.fall),
        stagger: order(this.stagger),
        calls: order(this.calls),
        focus: this.focus
          ? {
              ...flip(this.focus, 'sx', 'sz', 'px', 'pz'),
              who: side ^ this.focus.who,
            }
          : null,
        lastMark: flip(this.lastMark, 'x', 'z'),
        sparks: this.sparks.map((o) => flip(o, 'a', 'b')),
        extraFX: this.extraFX.map((o) => flip(o, 'x', 'z')),
        path: this.trail
          .slice(0, 3)
          .map((q) => [
            q[0] * sign,
            q[1] * sign,
            q[2],
            q[3] == null ? null : q[3] * sign,
            q[4],
            q[5] == null ? null : q[5] * sign,
            q[6] == null ? null : q[6] * sign,
          ]),
      };
    };
    const aim = (side: number, x: number, z: number, round: number, turn: number) => {
      if (this.round === round && this.turns === turn) return this.queueAim(x, z, side);
      return false;
    };
    const reserve = (side: number, hold: boolean) => {
      // Ignore reserve packets from legacy clients.
    };
    const forfeit = (loser: number) => {
      if (this.mode !== 'play' || !(loser === 0 || loser === 1)) return;
      if (this.finalPoint) {
        this.showResult(this.lastWin);
        return;
      }
      const winner = 1 - loser;
      this.lastWin = winner;
      this.finalPoint = true;
      this.phase = 'point';
      this.delay = 0;
      this.hitstop = 0;
      this.showResult(winner);
    };
    return { step, state, aim, reserve, forfeit };
  }
}
