function makeStage(dim){
 const T=THREE,renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
 renderer.setSize(dim,dim);let scene=new T.Scene(),cam=new T.OrthographicCamera(-2.43,2.43,2.43,-2.43,.1,50)
 scene.add(new T.HemisphereLight(0xfffaff,0xffdcf2,1.54))
 for(let [x,y,z,p,c] of [[4,7,6,2.06,0xfff6ee],[-3,4,-5,2.95,0x9eefff],[-4,1,3,.58,0xffeeff]]){
 let l=new T.DirectionalLight(c,p);l.position.set(x,y,z);scene.add(l)}
 let models={},active
 function render(i,t,run,hit,yaw,tilt,bat,zoom=1,stroke,clip){
 if(active)active.visible=false
 if(!models[i]){models[i]=athlete(i);scene.add(models[i])}
 active=models[i];active.visible=true;active.position.set(0,0,0);active.rotation.set(0,0,0)
 if(clip){
  const length=clipspec.find(c=>c[0]===clip)[1]/30
  const u=Math.min(1,(t%(length+(['Sprint','Shuffle','Retreat'].includes(clip)?0:.52)))/length)
  sampleAthlete(active,clip,u,u*length)
 }else {pose(active,t,run,hit,bat,stroke);groundFeet(active)}
 active.rotation.y+=yaw
 cam.position.set(0,2+tilt*10,10);cam.lookAt(0,2,0);cam.zoom=zoom;cam.updateProjectionMatrix()
 renderer.render(scene,cam);return renderer.domElement
 }
 return {canvas:renderer.domElement,render}
}
