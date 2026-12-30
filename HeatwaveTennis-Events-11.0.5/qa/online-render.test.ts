import { describe, it, expect, vi } from 'vitest';
import type * as T from 'three';
import { Match } from '../src/core/match';
import { createCourt } from '../src/present/court';

describe('court idle shader reflection',()=>{
  for(const mode of ['normal','early','reset','removed','noKHR','software','private']){
    it(mode,({onTestFinished})=>{
      onTestFinished(()=>vi.unstubAllGlobals());
      const ctx=new Proxy({},{get:()=>()=>({addColorStop(){},width:30})});
      const canvas=()=>({getContext:()=>ctx}) as unknown as HTMLCanvasElement;
      vi.stubGlobal('Path2D',class {});
      vi.stubGlobal('document',{createElement:canvas});
      const state=new Match();
      state.startFusionPractice(43);
      let ready=false;
      const shader=()=>({program:{},isReady:vi.fn(()=>ready),getUniforms:vi.fn()});
      const before=shader(),a=shader(),b=shader(),programs=[before];
      const previous = {};
      const renderer={
        getRenderTarget:()=>previous,
        setRenderTarget:vi.fn(),
        shadowMap:{autoUpdate:true},
        extensions:{has:()=>mode!=='noKHR'},
        compile:vi.fn((scene:T.Scene, _camera:T.Camera, target?:T.Scene)=>{
          if (target) {
            expect(scene.children.map(c=>(c as T.Mesh).material).map(m=>(m as T.Material).type))
              .toEqual(['MeshDepthMaterial','MeshDepthMaterial']);
            programs.push(b);
          } else {
            programs.push(a);
          }
        }),
        info:{programs},
      };
      const canRead=!['software','private','noKHR'].includes(mode);
      const court=createCourt(renderer as unknown as T.WebGLRenderer,()=>{},state,canvas,mode==='software',canRead);
      try{
        expect(court.prepare(0,true)).toBe(!canRead);
        expect(court.prepare(0,true)).toBe(!canRead);
        expect(renderer.compile).toHaveBeenCalledTimes(mode==='noKHR'?0:canRead?2:1);
        if(canRead) expect(renderer.setRenderTarget).toHaveBeenLastCalledWith(previous);
        else expect(renderer.setRenderTarget).not.toHaveBeenCalled();
        expect(a.getUniforms).not.toHaveBeenCalled();
        ready=true;
        if(mode==='removed')programs.splice(programs.indexOf(a),1);
        if(mode==='early')court.render(state,16,()=>{});
        if(mode==='reset')court.resetPlayers();
        const active=canRead&&!['early','reset'].includes(mode);
        expect(court.prepare(0,true)).toBe(!active);
        expect(a.getUniforms).toHaveBeenCalledTimes(active&&mode!=='removed'?1:0);
        expect(b.getUniforms).not.toHaveBeenCalled();
        expect(court.prepare(0,true)).toBe(true);
        expect(b.getUniforms).toHaveBeenCalledTimes(active?1:0);
        expect(before.getUniforms).not.toHaveBeenCalled();
      } finally {court.dispose();}
    });
  }
});
