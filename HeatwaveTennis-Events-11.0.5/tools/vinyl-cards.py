import sys,base64
from pathlib import Path
sys.path.insert(0,str(Path('../TennisV8/Vinyl42').resolve()))
from review import launch,sync_playwright
with sync_playwright() as pw:
 p=launch(pw)
 pack=p.evaluate("""()=>{const out=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
 const canvases=[0,1,2].map(i=>{let c=document.createElement('canvas');c.width=i==2?1920:1860;c.height=i==2?320:845;return c});
 scene.background=null;shadows.forEach(s=>s.visible=false);
 function render(ix,j,w,h,yaw,span,y){
 out.setSize(w,h,false);camera.top=span/2;camera.bottom=-camera.top;camera.right=camera.top*w/h;camera.left=-camera.right;camera.updateProjectionMatrix();
 let target=new T.Vector3(0,y,0);camera.position.setFromSphericalCoords(4,Math.PI/2-.055,yaw).add(target);camera.lookAt(target);out.render(scene,camera);
 canvases[ix].getContext('2d').drawImage(out.domElement,j*w,0)}
 for(let i=0;i<6;i++){
 choose(i);pose(1,.19);actor.getObjectByName('TennisBall').visible=false;
 render(i<3?0:1,i%3,620,845,-.22,.825,.391);
 actor.getObjectByName('Racket').visible=false;render(2,i,320,320,-.11,.411,.555)
 }return canvases.map(c=>c.toDataURL().split(',')[1])}""")
 for key,data in [('vinylHeads',pack[2])]:
  Path('src/assets/'+key+'.png').write_bytes(base64.b64decode(data))

