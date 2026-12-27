// Fast extensions keep the authored shoe plants and the original IK wrist / handle basis.
// Apply after vinylUpper, so fusion and extra braking can use the same spine.
export function vinylFast(T,p,id,k,t,amount=1){
  const dive=k===26||k===27, brake=k===20||k===21
  if(!p||(!dive&&!brake)||!(amount>0)||!Number.isFinite(t)||t<=0)return p
  const d=k===26||k===20?1:-1
  const gain=Math.min(1,amount)*[1.03,1.07,.94,1,.98,.91][id]
  const pulse=(a,b,c,end)=>{
    const S=(x,y)=>T.MathUtils.smoothstep(t,x,y)
    return gain*(S(a,b)-S(c,end))
  }
  let drop=0,roll=0,tilt=0,yaw=0,focus=0,press=0
  if(dive){
    if(t>=.342||t===.039||t===.12)return p
    // Short negative countermovement, an open flight, then a snap over the outer hip.
    // Never change contact or the support-hand landing.
    const load=(k===26 ? .22 : 1)*pulse(0,.021,.026,.039),jump=pulse(.039,.074,.081,.12)
    const chase=pulse(.12,.178,.205,.274)
    drop=.014*load+.011*chase
    tilt=.115*load+.056*jump+.125*chase
    roll=d*(.048*load-.114*jump-.184*chase)
    yaw=d*(.048*jump-.088*chase)
    focus=.07*jump+.14*chase
    press=.47*load+.8*jump+.56*chase
  }else{
    if(t>=.594)return p
    const catchStep=pulse(.008,.081,.107,.164)
    const load=pulse(.085,.18,.211,.304)
    const kick=pulse(.235,.328,.362,.445)
    const settle=pulse(.382,.451,.472,.594)
    drop=.014*catchStep+.021*load+.009*kick
    tilt=.073*catchStep+.107*load-.075*kick+.05*settle
    roll=d*(-.147*catchStep+.094*load+.184*kick-.076*settle)
    yaw=d*(.105*catchStep-.19*load-.208*kick+.083*settle)
    focus=.22*load+.215*kick
    press=.45*catchStep+.74*load+.27*kick
  }
  if(!drop&&!roll&&!tilt&&!yaw)return p
  const Q=T.Quaternion,V=T.Vector3,E=T.Euler
  const turn=new Q().setFromEuler(new E(tilt,yaw,roll))
  const hip=new Q().setFromEuler(new E(...p.body))
  const pivot=new V(0,.039,0).applyQuaternion(hip).add(new V(...p.hip))
  const spine=hip.clone().invert().multiply(turn).multiply(hip)
  if(p.spine)spine.multiply(new Q().setFromEuler(new E(...p.spine)))
  const e=new E().setFromQuaternion(spine)
  p.spine=[e.x,e.y,e.z]
  p.hip=[p.hip[0],p.hip[1]-drop,p.hip[2]]
  for(const key of ['grip','off']){
    const hand=new V(...p[key]).sub(pivot).applyQuaternion(turn).add(pivot)
    hand.y-=drop
    p[key]=hand.toArray()
  }
  for(const key of ['axis','normal'])p[key]=new V(...p[key]).applyQuaternion(turn).toArray()
  // Open a lane for the butt cap past the skirt. Rotate the whole forehand
  // target around the moving shoulder rather than stretching the IK chain.
  const flared=id===2||id===3||id===5
  const lift=!flared ? 0 : k===21 ? .22*pulse(.034,.078,.126,.166)
       : k===20 ? .175*pulse(.135,.19,.245,.301)
       : k===26 ? .135*pulse(.148,.19,.228,.266)+.056*pulse(.006,.019,.03,.039) : 0
  if(lift){
    const upper=hip.clone().multiply(spine)
    pivot.y-=drop
    const sh=pivot.add(new V(-.064,.108,0).applyQuaternion(upper))
    const clear=new Q().setFromAxisAngle(new V(1,0,0),-lift)
    p.grip=new V(...p.grip).sub(sh).applyQuaternion(clear).add(sh).toArray()
    for(const key of ['axis','normal'])p[key]=new V(...p[key]).applyQuaternion(clear).toArray()
  }
  p.head=p.head.slice()
  p.head[1]-=d*focus
  p.head[0]-=.48*tilt
  p.press+=(1-p.press)*press
  return p
}



