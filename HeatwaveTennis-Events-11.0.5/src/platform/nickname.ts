import {mini} from './mini';
type Input = {value:string};
type TextHost = {
  showKeyboard(options:Record<string,unknown>):void;
  hideKeyboard(options:Record<string,unknown>):void;
  onKeyboardConfirm(f:(e:Input)=>void):void;
  offKeyboardConfirm(f:(e:Input)=>void):void;
  onKeyboardComplete(f:(e:Input)=>void):void;
  offKeyboardComplete(f:(e:Input)=>void):void;
};
// Editing never consumes the rename. The separate confirmation does.
export function enterNickname(previous:string,done:(s?:string)=>void){
 if(mini){
   const host=mini as typeof mini & TextHost;
   let finished=false;
   const finish=(value?:string)=>{
     if(finished)return;
     finished=true;
     host.offKeyboardConfirm?.(confirm);
     host.offKeyboardComplete?.(dismiss);
     host.hideKeyboard?.({});
     done(value);
   };
   const confirm=(e:Input)=>finish(e.value);
   const dismiss=()=>finish();
   if(!host.showKeyboard){dismiss();return dismiss}
   host.onKeyboardConfirm(confirm);host.onKeyboardComplete(dismiss);
   host.showKeyboard({defaultValue:previous,maxLength:8,multiple:false,confirmType:'done',fail:dismiss});
   return dismiss;
 }
 const layer=document.createElement('div');
 layer.style.cssText='position:fixed;inset:0;display:grid;align-items:start;justify-items:center;padding-top:max(8vh,env(safe-area-inset-top));z-index:30;background:#031139c9;overflow:auto;';
 const form=document.createElement('form');
 form.style.cssText='width:min(81vw,386px);box-sizing:border-box;padding:22px;border:3px solid #81daff;border-radius:25px;background:linear-gradient(#2252a8,#0a2050);box-shadow:0 6px 0 4px #061532;color:white;text-align:center;font-family:system-ui,sans-serif;';
 const title=document.createElement('label');
 title.textContent='修改昵称';title.htmlFor='player-name';
 title.style.cssText='font-size:26px;font-weight:900;text-shadow:0 3px 0 #041532';
 const input=document.createElement('input');
 input.id='player-name'; input.value=previous;input.maxLength=8;input.autocomplete='off';
 input.placeholder='输入新昵称';
 input.style.cssText='display:block;width:100%;box-sizing:border-box;margin:16px 0 9px;border:3px solid #071539;border-radius:14px;color:#101f50;background:#effaff;font-size:21px;font-weight:bold;text-align:center;padding:11px 4px;outline-color:#ffee5d;user-select:text;-webkit-user-select:text';
 const hint=document.createElement('div');
 hint.textContent='2～8 个汉字、字母、数字或下划线';
 hint.style.cssText='color:#c3ecff;font-size:14px;margin-bottom:17px';
 const finish=(value?:string)=>{if(layer.isConnected){layer.remove();done(value)}};
 const cancel=()=>finish();
 form.append(title,input,hint);
 for (const name of ['取消','下一步']){
   const btn=document.createElement('button');
   btn.type=name==='取消'?'button':'submit';btn.textContent=name;
   btn.style.cssText='width:46%;height:49px;margin:0 2%;font-weight:900;color:#061a43;font-size:19px;border-radius:15px;border:2px solid #051739;box-shadow:0 4px 0 #041637;background:linear-gradient('+(name==='取消'?'#b8efff,#55aaff':'#fff89c,#ffcf35')+')';
   if(name==='取消')btn.onclick=cancel;
   form.append(btn);
 }
 form.onsubmit=e=>{e.preventDefault();finish(input.value)};
 layer.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape')cancel()};
 // Android may re-target the opening tap's compatibility click onto a new button.
 let touched=false;
 layer.addEventListener('click',e=>{
   if(!touched&&(e.detail>0||e.clientX!==0||e.clientY!==0)){
     e.preventDefault();e.stopImmediatePropagation();
   }
 },true);
 layer.onpointerdown=e=>{touched=true;if(e.target===layer)cancel()};
 layer.append(form);document.body.append(layer);input.focus();input.select();
 return cancel;
}
