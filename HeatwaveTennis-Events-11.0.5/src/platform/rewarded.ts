import type { SaveStore } from '../core/types';
import type { Match } from '../core/match';
import { commitOffer, offersLeft, localDate, validDate, type Offer } from '../core/m4Offers';
import {mini, type MiniHost} from './mini';
export type { Offer };
const names = { silver:'升银箱', opener:'助阵', part:'补齐', trial:'试用', revive:'复活' };
interface Video {
  load():Promise<void>;
  show():Promise<void>;
  onClose(f:(event?:{isEnded?:boolean})=>void):void;
  offClose(f:(event?:{isEnded?:boolean})=>void):void;
  onError(f:()=>void):void;
  offError(f:()=>void):void;
}
type Result='complete'|'cancel'|'error';
export const rewardKey='tennis.rewarded.v1';
const max={silver:2,opener:2};
type Ledger={date:number;silver:number;opener:number};
type Lifecycle = Partial<Pick<MiniHost,'onHide'|'offHide'|'onShow'|'offShow'>>;
const playbackTimeout = 125_000;
export function playVideo(v:Video, host:Lifecycle=mini):Promise<Result>{
 return new Promise(resolve=>{
   let ended=false, started=false, shown=false;
   let closed:Result|undefined, hidden=false;
   const watchHide=typeof host?.onHide==='function' && typeof host.offHide==='function';
   const watchShow=typeof host?.onShow==='function' && typeof host.offShow==='function';
   // Mini-game timers can pause in the background. Host events and promise
   // continuations may run before the timer gets another chance to fire.
   const deadline=Date.now()+playbackTimeout;
   const error=()=>done('error');
   let timer=setTimeout(error,playbackTimeout);
   function active(){
     if(!ended && Date.now()>=deadline)error();
     return !ended;
   }
   function hide(){
     // Displaying the native player can itself hide the game.
     if(!started)done('cancel');
     else hidden=watchShow;
   }
   function resume(){
     if(!active())return;
     hidden=false;
     if(closed && shown)return done(closed);
     clearTimeout(timer);
     timer=setTimeout(error,Math.min(playbackTimeout,deadline-Date.now()));
   }
   function done(r:Result){
    // A completed revival starts a match. Never enter play while still hidden.
    if(ended || (r==='complete' && hidden))return;
    ended=true;clearTimeout(timer);
    try{v.offClose(close)}catch{}
    try{v.offError(error)}catch{}
    try{if(watchHide)host.offHide(hide)}catch{}
    try{if(watchShow)host.offShow(resume)}catch{}
    resolve(r);
   }
   const close=(e?:{isEnded?:boolean})=>{
     // A reused player can deliver a late close while the next ad is loading.
     if(!active() || !started || closed)return;
     closed=e?.isEnded===true?'complete':'cancel';
     // A cancelled native display may never settle its show() promise.
     if(shown || closed==='cancel')done(closed);
   };
   try{
     if(watchShow)host.onShow(resume);
     if(watchHide)host.onHide(hide);
     if(ended)return;
     v.onClose(close);
     v.onError(error);
     v.load().then(async()=>{
       if(!active())return;
       started=true;
       // Some hosts close synchronously inside show(). Never pay until its
       // promise also confirms that this particular display succeeded.
       await v.show();
       if(!active())return;
       shown=true;
       if(closed)done(closed);
     }).catch(error);
   }catch{error()}
 })
}
export class Incentives {
 busy=false;
 private announcedAt=0;
 private note='';
 private log:Ledger={date:0,silver:0,opener:0};
 private wake=()=>{};
 private store?:SaveStore;
 private video?:()=>Promise<Result>;
 private generation=0;
 constructor(private today=localDate){}
 init(store:SaveStore,wake=()=>{},video?:()=>Promise<Result>){
   this.generation++;this.busy=false;
   this.log={date:0,silver:0,opener:0};
   this.note='';this.announcedAt=0;
   this.store=store;this.wake=wake;this.video=video;
   try{
     const save=JSON.parse(store.readStore(rewardKey)||'{}');
     if(validDate(save?.date)){
       this.log={date:save.date,silver:0,opener:0};
       for(const key of ['silver','opener'] as const)this.log[key]=Number.isInteger(save[key])?Math.min(max[key],Math.max(save[key],0)):0;
     }
   }catch{}
   this.refresh();
 }
 get openerLeft(){this.refresh();return max.opener-this.log.opener}
 get message(){
   if(!this.note)return '';
   const elapsed=Date.now()-this.announcedAt;
   // Clock corrections must not pin a notice over the next action or revive it.
   if(elapsed<0 || elapsed>=2300)this.note='';
   return this.note;
 }
 private refresh(){
   const day=this.today();
   if(day>this.log.date)this.log={date:day,silver:0,opener:0};
 }
 // Island saves migrate the legacy counters once. Do not consult a second
 // ledger when showing or playing an offer paid through commitOffer.
 label(which:Offer, unified=false){
   if(!this.store || (which==='opener'&&!unified&&!this.openerLeft))return '';
   if(this.busy)return '请稍候';
   if(which==='gift'||which==='supply'||which==='replay'||which==='extra'){
     const prefix=this.video?'看广告':import.meta.env.DEV?'模拟广告':'';
     const label={gift:'领球',supply:'领木箱',replay:'再打一球',extra:'加球'};
     return prefix ? prefix + label[which] : '';
   }
   if(which==='skipChest')return this.video?'看广告跳过':import.meta.env.DEV?'模拟广告跳过':'';
   return (this.video?'看视频':'免费')+names[which];
 }
 private hint(t:string){this.note=t;this.announcedAt=Date.now();this.wake()}
 async run(which:Offer,apply:()=>boolean,unified=false){
   if(this.busy||!this.label(which,unified))return false;
   const generation=this.generation;
   this.busy=true;this.note='';this.wake();
   try{
     const result=this.video?await this.video():'complete';
     if(generation!==this.generation)return false;
     if(result!=='complete'){this.hint(result==='cancel'?'未看完，保留次数':'视频暂不可用，保留次数');return false}
     if(which==='skipChest'){
       const success=apply();
       this.hint(success?'已跳过等待，可立即开启':'请查看宝箱当前状态');
       return success;
     }
     // Silver inventory and its daily quota are committed as one island write.
     if(which==='silver'){
       const success=apply();
       this.hint(success?'已升为白银宝箱':'宝箱未改变，请重试');
       return success;
     }
     if(which!=='opener'||unified){
       const ok=apply();
       if(!ok)this.hint('状态已变化，请重试');
       else if(which==='part')this.hint('精良装备已入库');
       else if(which==='trial')this.hint('已借用，接下来 3 场道馆赛生效');
       return ok;
     }
     // Older standalone hosts use the original opener-only ledger.
     this.refresh();
     const next={...this.log,[which]:this.log[which]+1};
     this.store!.writeStore(rewardKey,JSON.stringify(next));
     let applied=false;
     try{applied=apply()}finally{
       if(applied)this.log=next;
       else this.store!.writeStore(rewardKey,JSON.stringify(this.log));
     }
     if(!applied)this.hint('状态已变化，请重试');

     return applied;
   }catch{this.hint('暂时无法领取，请重试');return false}
   finally{if(generation===this.generation){this.busy=false;this.wake()}}
 }
}
export const sponsor=new Incentives();
type Account = Pick<Match,'islands'|'saveIsland'>;
export function offerLabel(s: Pick<Match,'islands'> & {islandDirty?:boolean}, kind: Offer) {
  return !s.islandDirty && offersLeft(s.islands,kind) ? sponsor.label(kind,true) : '';
}
// Arena callbacks replace the run with an updated value. Neither playback
// failure nor a failed disk write consumes the run's single revival.
export function runOffer(s: Account, kind: 'revive' | 'opener', apply: () => boolean) {
  if (!offerLabel(s,kind)) return Promise.resolve(false);
  const islands = s.islands;
  return sponsor.run(kind, () => s.islands === islands && commitOffer(s,kind,apply), true);
}
export function setupRewards(store:SaveStore,wake:()=>void){
 const api=mini as typeof mini & {createRewardedVideoAd?:(opts:{adUnitId:string})=>Video};
 const id=import.meta.env.VITE_WX_REWARDED_ID?.trim();
 let player:Video|undefined;
 const provider=id&&typeof api?.createRewardedVideoAd==='function'?async()=>{
   const result=await playVideo(player??=api.createRewardedVideoAd!({adUnitId:id}));
   if(result==='error')player=undefined;
   return result;
 }:undefined;
 sponsor.init(store,wake,provider);
}
