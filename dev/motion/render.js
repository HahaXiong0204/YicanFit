import {createRig} from './moves3.js';
import {equipment} from './equip.js';
import * as T from 'three';
import {GLTFLoader} from './package/examples/jsm/loaders/GLTFLoader.js';
const gl=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFSoftShadowMap;
document.body.append(gl.domElement);
const S=new T.Scene(),V=(...a)=>new T.Vector3(...a),camera=new T.OrthographicCamera(-1,1,1,-1,.01,40);
S.background=new T.Color('#e9eff0');
const floor=new T.Mesh(new T.PlaneGeometry(70,70),new T.ShadowMaterial({color:'#304e5c',opacity:.133}));
floor.rotation.x=-Math.PI/2;floor.position.y=-.005;floor.receiveShadow=true;S.add(floor);
const key=new T.DirectionalLight(0xfff4e6,2.05);
key.position.set(-2,6,3);key.castShadow=true;key.shadow.mapSize.set(1024,1024);
Object.assign(key.shadow.camera,{left:-1.65,right:1.65,top:2.1,bottom:-1.3,near:1,far:14});key.shadow.normalBias=.009;key.shadow.bias=-.0003;
const rim=new T.DirectionalLight(0xe7f9ff,2.8);rim.position.set(1.5,3,-2.5);
const fill=new T.HemisphereLight(0xffffff,0xf1e8e0,1.88);
S.add(key,rim,fill);
const gltf=await new GLTFLoader().loadAsync('./athlete.glb'),model=gltf.scene;S.add(model);
const bones={},world=o=>o.getWorldPosition(V());
model.traverse(o=>{if(o.isBone)bones[o.name]=o;if(o.isSkinnedMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false}});
S.updateMatrixWorld(true);
window.boneInfo=()=>[gl.getContext().getParameter(0x9246),...Object.values(bones).map(o=>[o.name,o.parent?.name,...world(o).toArray().map(v=>v.toFixed(4))].join(' '))];
const athlete=model.getObjectByName('char1'),pos=athlete.geometry.attributes.position,skin=athlete.geometry.attributes.skinIndex;
const fingerEdits=[];
for(const side of ['Left','Right']){
 const f=side==='Left'?1:-1,hand=bones[side+'Hand'],start=world(hand),axis=start.clone().sub(world(bones[side+'ForeArm'])).normalize();
 for(let i=0;i<pos.count;i++){
   if(athlete.skeleton.bones[skin.getX(i)]!==hand)continue;
   const orig=V().fromBufferAttribute(pos,i),rel=orig.clone().sub(start),h=axis.dot(rel);
   if(h<.045)continue;
   const dif=Math.max(0,h-.103),external=Math.min(1,(h-.045)/.061);
   const bend=Math.min(.105,dif)*20,along=dif?.103+.032*Math.sin(bend):h;
   const center=V(-f*(.023+.23*dif),-.019-.18*dif,.034-.13*dif);
   const clenched=orig.clone().addScaledVector(axis,along-h).sub(center).add(V(-.022*f,0,-.012).multiplyScalar(1-Math.cos(bend)));
   fingerEdits.push([i,orig,orig.clone().lerp(clenched,external)])
 }
}
let holding=false;
function changeHands(id){
 const hold=/^machine|^(box|rope|hammer|front|curl|press|raise|row|rdl|floorpress)$/.test(id);
 if(holding===hold)return;
 for(const row of fingerEdits){const p=row[hold?2:1];pos.setXYZ(row[0],p.x,p.y,p.z)}
 pos.needsUpdate=true;holding=hold
}
const jpeg=()=>gl.domElement.toDataURL('image/jpeg',.975).split(',')[1];
const pose=createRig(S,bones,equipment(S));
function render(id,t,w,h){
 changeHands(id);
 const {height,x,y,z,angle,tilt}=pose(id,t),theta=angle*Math.PI/180,pivot=V(x,y,z);
 Object.assign(camera,{left:-height*w/h/2,right:height*w/h/2,top:height/2,bottom:-height/2});
 camera.position.copy(pivot).add(V(6*Math.sin(theta),6*Math.tan(tilt*Math.PI/180),6*Math.cos(theta)));
 camera.lookAt(pivot);camera.updateProjectionMatrix();
 gl.render(S,camera)
}
window.render3=(id,t,w,h)=>{if(gl.domElement.width!==w||gl.domElement.height!==h)gl.setSize(w,h);render(id,t,w,h);return jpeg()};
window.contact=ids=>{
 const w=230,h=208,n=4;
 gl.setSize(w*n,h*ids.length);gl.setScissorTest(true);
 for(let j=0;j<ids.length;j++)for(let k=0;k<n;k++){
  const y=(ids.length-1-j)*h;
  gl.setViewport(w*k,y,w,h);gl.setScissor(w*k,y,w,h);render(ids[j],k/n,w,h)
 }
 return jpeg()
};
window.speeds={march:1.45,step:2.6,jack:2.45,knee:2.2,box:2.3,reach:3.7,swing:3,chair:3.2,squat:3.3,hinge:3.4,calf:2.6,lunge:5,sideleg:4.3,wall:3,bridge:3.5,plank:3.6,push:2.9,bird:6,dead:6,climb:3,stretch:6,tree:7,warrior:7,breathe:6,rope:.69,jump:1.4,jog:.9,curl:3,press:3,raise:3,row:3,goblet:3.7,rdl:3.45,floorpress:3,...Object.fromEntries(Array.from({length:12},(_,i)=>['machine'+i,3.8]))};
Object.assign(window.speeds,{"sitmarch":4.4,"sitlift":5,"sitcalf":2.8,"sitopen":4,"heel":3,"sidetap":3.3,"legcurl":4,"rotate":4.8,"wide":3.6,"hammer":4.8,"front":3.4,"slide":5.5,"toetap":5.2,"kick":5.8});
// Render a small, static index once, so the action list never starts multiple players.
window.thumbnails=()=>{
  const ids=Object.keys(window.speeds),cols=10,rows=Math.ceil(ids.length/cols),w=240,h=208;
  const alternate=new Set('march step knee box lunge sideleg bird dead climb stretch tree warrior jog sitmarch sitlift heel sidetap legcurl rotate hammer slide toetap kick'.split(' '));
  gl.setSize(w*cols,h*rows);gl.setScissorTest(true);
  ids.forEach((id,k)=>{
    const x=k%cols*w,y=(rows-1-Math.floor(k/cols))*h;
    gl.setViewport(x,y,w,h);gl.setScissor(x,y,w,h);
    render(id,alternate.has(id)?.25:.5,w,h);
  });
  return {ids,cols,rows,content:gl.domElement.toDataURL('image/webp',.92).split(',')[1]};
};
window.ready=true;
