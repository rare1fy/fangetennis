import type { SaveStore } from '../core/types';
import {mini} from './mini';
export type Offer='silver'|'opener';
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
export function playVideo(v:Video):Promise<Result>{
 return new Promise(resolve=>{
   let ended=false;
   const timer=setTimeout(()=>done('error'),125000);
   function done(r:Result){
    if(ended)return;
    ended=true;clearTimeout(timer);
    try{v.offClose(close);v.offError(error)}finally{resolve(r)}
   }
   const close=(e?:{isEnded?:boolean})=>done(e?.isEnded===true?'complete':'cancel');
   const error=()=>done('error');
   try{v.onClose(close);v.onError(error);v.load().then(()=>ended?undefined:v.show()).catch(error)}catch{error()}
 })
}
const dayKey=()=>{const d=new Date();return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate()};
export class Incentives {
 busy=false;
 private until=0;
 private note='';
 private log:Ledger={date:0,silver:0,opener:0};
 private wake=()=>{};
 private store?:SaveStore;
 private video?:()=>Promise<Result>;
 private tick=0;
 constructor(private today=dayKey){}
 init(store:SaveStore,wake=()=>{},video?:()=>Promise<Result>){
   this.log={date:0,silver:0,opener:0};
   this.note='';this.until=0;
   this.store=store;this.wake=wake;this.video=video;
   try{
     const save=JSON.parse(store.readStore(rewardKey)||'{}');
     if(Number.isSafeInteger(save?.date)&&save.date>0){
       this.log={date:save.date,silver:0,opener:0};
       for(const key of ['silver','opener'] as const)this.log[key]=Number.isInteger(save[key])?Math.min(max[key],Math.max(save[key],0)):0;
     }
   }catch{}
   this.refresh();
 }
 get openerLeft(){if(Date.now()>=this.tick)this.refresh();return max.opener-this.log.opener}
 get message(){return Date.now()<this.until?this.note:''}
 private refresh(){
   this.tick=Date.now()+15000;
   const day=this.today();
   if(day>this.log.date)this.log={date:day,silver:0,opener:0};
 }
 label(which:Offer){
   if(Date.now()>=this.tick)this.refresh();
   if(!this.store || (which==='opener'&&this.log.opener>=max.opener))return '';
   if(this.busy)return '请稍候';
   return (this.video?'看视频':'免费')+(which==='silver'?'升银箱':'助阵');
 }
 private hint(t:string){this.note=t;this.until=Date.now()+2300;this.wake()}
 async run(which:Offer,apply:()=>boolean){
   this.refresh();
   if(this.busy||!this.label(which))return false;
   this.busy=true;this.note='';this.wake();
   try{
     const result=this.video?await this.video():'complete';
     if(result!=='complete'){this.hint(result==='cancel'?'未看完，保留次数':'视频暂不可用，保留次数');return false}
     // Silver inventory and its daily quota are committed as one island write.
     if(which==='silver'){
       const success=apply();
       this.hint(success?'已升为白银宝箱':'宝箱未改变，请重试');
       return success;
     }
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
   finally{this.busy=false;this.wake()}
 }
}
export const sponsor=new Incentives();
export function setupRewards(store:SaveStore,wake:()=>void){
 const api=mini as typeof mini & {createRewardedVideoAd?:(opts:{adUnitId:string})=>Video};
 const id=import.meta.env.VITE_WX_REWARDED_ID;
 let player:Video|undefined;
 const provider=id&&api?.createRewardedVideoAd?()=>playVideo(player??=api.createRewardedVideoAd!({adUnitId:id})):undefined;
 sponsor.init(store,wake,provider);
}
