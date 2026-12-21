import * as T from 'three';
export function equipment(S){
 const v=(...a)=>new T.Vector3(...a),Y=v(0,1,0),X=v(1,0,0),Z=v(0,0,1),Q=()=>new T.Quaternion();
 const colors={},solids={},root=new T.Group(),hands={};
 const steel=0x81929b,black=0x22333e,rubber=0x23313b,mint=0x18cc97,ink=0x344755;
 S.add(root);
 const geom=(k,make)=>solids[k]||=make();
 const mat=color=>colors[color]||=new T.MeshStandardMaterial({color,metalness:color===steel?.38:.07,roughness:.58});
 function mesh(g,material,p){
   const m=new T.Mesh(g,material);m.position.copy(p);m.castShadow=true;m.receiveShadow=true;root.add(m);return m
 }
 function pad(x,y,z,w,h,d,col=ink,theta=0){
   const g=geom('unit',()=>new T.BoxGeometry(1,1,1)),m=mesh(g,mat(col),v(x,y,z));
   m.scale.set(w,h,d);m.rotation.x=theta*Math.PI/180;return m
 }
 function rod(a,b,r=.02,col=steel,segments=20){
   const ray=b.clone().sub(a),len=ray.length();
   const g=geom('round'+segments,()=>new T.CylinderGeometry(1,1,1,segments));
   const m=mesh(g,mat(col),a.clone().lerp(b,.5));
   m.scale.set(r,len,r);m.quaternion.setFromUnitVectors(Y,ray.normalize());return m
 }
 const line=(a,b,...o)=>rod(v(...a),v(...b),...o);
 function barAt(p,axis,start,end,r,c,k=20){return rod(p.clone().addScaledVector(axis,start),p.clone().addScaledVector(axis,end),r,c,k)}
 function dbAt(p,axis){
   barAt(p,axis,-.085,.085,.017,steel);
   for(const f of [-1,1]){
    barAt(p,axis,.064*f,.113*f,.055,rubber,8);
    barAt(p,axis,.112*f,.117*f,.039,black,12);
    barAt(p,axis,.116*f,.12*f,.019,mint,12)
   }
 }
 function bar(floor=false,upper=false){
   const p=hands.Left.p.clone().lerp(hands.Right.p,.5);
   barAt(p,X,-.865,.865,.018,steel);
   for(const f of [-1,1]){
    barAt(p,X,.623*f,.672*f,.153,rubber,32);barAt(p,X,.671*f,.676*f,.112,ink,32);
    barAt(p,X,.675*f,.697*f,.05,mint);barAt(p,X,.696*f,.74*f,.025,steel);
   }
 }
 function db(along){for(let p of Object.values(hands))dbAt(p.p,along==='x'?X:Z)}
 function goblet(){
   const p=hands.Left.p.clone().lerp(hands.Right.p,.5);
   dbAt(p,Y)
 }
 function chair(x=0,y=.427,z=-.466){
   pad(x,y-.026,z,.425,.052,.385,black);
   pad(x,y+.243,z-.189,.42,.32,.051,ink);
   for(let f of [-1,1])for(let s of [-1,1])line([x+.178*f,.022,z+.156*s],[x+.163*f,s===1?y-.025:y+.118,z+.17*s],.019,ink)
 }
 function rope(phase){
  const meshPts=[];
  for(let i=0;i<26;i++){
   const t=i/25,p=hands.Left.p.clone().lerp(hands.Right.p,t);
   p.x+=.158*Math.sin(t*2*Math.PI);p.y+=.98*Math.cos(phase)*Math.sin(t*Math.PI);
   p.z+=1.03*Math.sin(phase)*Math.sin(t*Math.PI);
   if(i)rod(meshPts.at(-1),p,.004,black,6);meshPts.push(p)
  }
 }
 const tex=(()=>{
   const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
   const g=canvas.getContext('2d'),grad=g.createRadialGradient(64,64,0,64,64,64);
   grad.addColorStop(0,'rgba(4,23,28,.52)');grad.addColorStop(.4,'rgba(9,33,39,.24)');grad.addColorStop(1,'rgba(11,29,40,0)');
   g.fillStyle=grad;g.fillRect(0,0,128,128);
   return new T.CanvasTexture(canvas)
 })();
 const shadows=new T.MeshBasicMaterial({map:tex,transparent:true,opacity:.3,depthWrite:false});
 function shadow(x,y,z,w,l,opacity){
   const m=mesh(geom('flat',()=>new T.PlaneGeometry(1,1)),shadows,v(x,y,z));
   m.castShadow=m.receiveShadow=false;m.scale.set(w,l,1);m.rotation.x=-Math.PI/2
 }
 function contact(pelvis,foot,id){
   shadow(pelvis.x,.001,pelvis.z,1.58,.85);
   for(let f of [1,-1]){
    const [x,y,z]=foot(f);if(y<.21)shadow(x,.002,z+.028,.25,.454)
   }
 }
 return {db,bar,chair,contact,goblet,rope,mesh,pad,v,rod,line,barAt,black,mint,ink,rubber,steel,hands,X,Y,Z,shadow,clear(){root.clear()},palm(s,x,dir){hands[s]={p:x.clone().addScaledVector(dir,.107),x,dir}}}
}
