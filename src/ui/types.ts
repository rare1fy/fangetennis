import type { Match } from '../core/match';

/** Only the values and queries needed to draw a frame. Mutations go through Command. */
export type ScreenState = Readonly<
  Pick<
    Match,
    | 'mode'
    | 'activity'
    | 'drilling'
    | 'activitySlot'
    | 'milestone'
    | 'circuit'
    | 'rallyGoals'
    | 'feedHistory'
    | 'lesson'
    | 'lessonReason'
    | 'coachHint'
    | 'guided'
    | 'courtName'
    | 'selectedTarget'
    | 'selectedDifficulty'
    | 'target'
    | 'difficulty'
    | 'aim'
    | 'ball'
    | 'finishLine'
    | 'round'
    | 'demo10'
    | 'time'
    | 'motionOK'
    | 'hero'
    | 'names'
    | 'colors'
    | 'role'
    | 'playStyles'
    | 'stats97'
    | 'gifts97'
    | 'kit'
    | 'upgrades'
    | 'quick97'
    | 'ult'
    | 'netArts'
    | 'diveRules'
    | 'rows'
    | 'events'
    | 'levels10'
    | 'tour'
    | 'records'
    | 'disk10'
    | 'sound'
    | 'music'
    | 'courtId'
    | 'follow'
    | 'qualityMode'
    | 'training'
    | 'net'
    | 'score'
    | 'energy'
    | 'holdPower'
    | 'growth'
    | 'finalPoint'
    | 'phase'
    | 'lastWin'
    | 'delay'
    | 'eventId'
    | 'rating'
    | 'pairs'
    | 'mentorEffects'
    | 'awakenNames'
    | 'stat'
    | 'reward'
    | 'lan'
    | 'opponent'
    | 'rank10'
    | 'rescueChance'
    | 'diveBase'
  >
>;

export type Command = (name: string, value?: number | string) => void;
export type Images = Record<string, CanvasImageSource>;
export type Vec = [number, number];
export type Button = {
  x: number;
  y: number;
  w: number;
  h: number;
  tap: () => void;
};
export type Page =
  | 'base'
  | 'rules'
  | 'journey'
  | 'clubhouse'
  | 'drills'
  | 'collection'
  | 'pick'
  | 'settings'
  | 'skills'
  | 'rank'
  | 'events'
  | 'stats'
  | 'mentor'
  | 'help'
  | 'practice';
