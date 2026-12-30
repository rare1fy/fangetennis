import {expect,it} from 'vitest';
import {stickBaseOpacity} from '../src/effects/presentation';

function opacity(y:number, who:0|1, elapsed:number,cutIn=true,phase:'live'|'point'='live') {
  const focus={id:3,name:'',who,elapsed,banner:1.12,ult:true};
  return stickBaseOpacity({phase,focus,ball:{cutIn},motionOK:true},y);
}

it('keeps the original thumb base between shots and away from the cut-in',()=>{
  expect(opacity(1275,1,.4,false)).toBe(1);
  expect(opacity(1275,1,.4,true,'point')).toBe(1);
  expect(opacity(1275,0,.4)).toBe(1);
  expect(opacity(1470,1,.4)).toBe(1);
  expect(opacity(1275,1,0)).toBe(1);
  expect(opacity(1275,1,1.12)).toBe(1);
});

it('dims only the overlapping base while holding the thumb in place',()=>{
  const hold=opacity(1275,1,.4);
  expect(hold).toBeCloseTo(.16);
  expect(opacity(1275,1,.045)).toBeCloseTo((1+hold)/2);
  expect(opacity(1275,1,1.075)).toBeCloseTo((1+hold)/2);
  expect(opacity(1390,1,.4)).toBeGreaterThan(hold);
  expect(opacity(1390,1,.4)).toBeLessThan(1);
});
