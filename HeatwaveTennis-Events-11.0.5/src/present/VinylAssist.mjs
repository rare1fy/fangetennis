// Runtime overlays for the shared right-handed rig. t and age are seconds.
// A mentor is a projection only: never spawn a second ball or hit marker.
// Defensive overlays explicitly refuse all shot clips, including dives.
const clamp=x=>Math.max(0,Math.min(1,x))
const ramp=x=>(x=clamp(x),x*x*(3-2*x))
export function assistPose(T,p,id,k,t,opt){
  const age=opt?.age
  if(!p||!Number.isFinite(age)||age<0)return p
  const pull=opt.mentor==='windup'&&k===6, cross=opt.mentor==='cross'&&k===7
  const wrong=opt.defense==='wrong'&&(k===20||k===21)
  const brace=opt.defense==='brace'&&(k===29||k===39)
  if(!(pull||cross||wrong||brace))return p
  const end=(pull||cross) ? .4 : wrong ? .42 : .43
  if(pull||cross)p.ball=null
  if(age>=end)return p
  const V=T.Vector3, v=a=>new V(...a), toWorld=new T.Euler(...p.body)
  const shoulder=s=>new V(s*.064,.147,0).applyEuler(toWorld).add(v(p.hip))
  const hand=shoulder(-1), free=shoulder(1)
  // Fixed starts/ends. The eyes lead the turn, then shoulders and hands follow.
  const amp=[1.07,1,.93,1.09,1.04,.89][id]
  const pulse=(a,b,c,d)=>ramp((age-a)/(b-a))-ramp((age-c)/(d-c))
  const look=pulse(0,.055,.17,end),load=pulse(0,.092,.132,.257)
  const push=pulse(.095,.194,.244,end),recover=pulse(.19,.278,.308,end)
  let arm,other,yaw,pitch,roll,force
  if(pull){
    // Load behind the outer shoulder, open the off hand, finish above the hip.
    arm=[-.31*load-.15*push,-.31*load+.21*push,-.12*load]
    other=[-.23*load,.29*push,.31*load]
    yaw=.24*look;pitch=-.08*look;roll=.09*push;force=.56*load+.31*push
  }else if(cross){
    // Keep the crossed takeback compact, then sweep diagonally and check the finish.
    arm=[-.26*load-.34*recover,.26*load-.21*push,-.16*push+.045*recover]
    other=[.13*load,.32*push,.25*push]
    yaw=-.26*look;pitch=-.12*push;roll=-.13*push;force=.55*push+.36*load
  }else if(wrong){
    // Look back across the running line before the planted foot pushes off.
    const side=k===20?1:-1
    arm=[-.17*load,-side*.26*load+.13*side*push,-.13*load]
    other=[-.18*load,-side*.22*push,.31*load]
    yaw=-side*(.45*look+.16*load);pitch=-.07*push;roll=side*.13*load;force=.5*load
  }else{
    // Raise a short protective guard before the original stagger catches the weight.
    const guard=k===39 ? pulse(.022,.108,.132,.257) : load
    arm=[-.32*guard-.14*push,.19*guard,.13*guard+.04*push+(k===39 ? .12*pulse(0,.052,.072,.115) : 0)]
    other=[-.15*load,-.18*push,.22*load]
    yaw=-.16*look;pitch=.17*look;roll=-.11*load;force=.63*load+.17*push
  }
  const rotation=a=>new T.Euler(...a.map(x=>x*amp))
  const q=rotation(arm)
  // Move handle, normal and arm together. Preserve reach, wrist angle and hand IK.
  p.grip=v(p.grip).sub(hand).applyEuler(q).add(hand).toArray()
  p.axis=v(p.axis).applyEuler(q).normalize().toArray()
  p.normal=v(p.normal).applyEuler(q).normalize().toArray()
  p.off=v(p.off).sub(free).applyEuler(rotation(other)).add(free).toArray()
  p.head=p.head.map((x,i)=>x+amp*[pitch,yaw,roll][i])
  p.press=clamp(p.press+(1-p.press)*force)
  return p
}



