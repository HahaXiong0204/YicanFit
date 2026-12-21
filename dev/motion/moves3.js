import * as T from 'three';
export function createRig(S,bones,kit){
 const V=(...a)=>new T.Vector3(...a),D= Math.PI/180,Q=()=>new T.Quaternion(),up=V(0,1,0),down=V(0,-1,0);
 const R=(pitch=0,yaw=0,roll=0)=>Q().setFromEuler(new T.Euler(pitch*D,yaw*D,roll*D,'YXZ'));
 const mul=(...qs)=>qs.reduce((q,v)=>q.multiply(v),Q());
 const xyz=(k)=>bones[k].getWorldPosition(V()),rot=o=>o.getWorldQuaternion(Q());
 const rest=Object.fromEntries(Object.entries(bones).map(([id,o])=>[id,{pt:xyz(id),rot:rot(o),ql:o.quaternion.clone(),pl:o.position.clone()}]));
 const axis=(k,i)=>rest[i].pt.clone().sub(rest[k].pt);
 const rotate=(key,q)=>{const b=bones[key];b.quaternion.copy(mul(rot(b.parent).invert(),q,rest[key].rot))};
 const aim=(k,end,q)=>rotate(k,mul(q,Q().setFromUnitVectors(axis(k,end).normalize(),down)));
 const dir=(k,end,d,q)=>aim(k,end,mul(Q().setFromUnitVectors(down.clone().applyQuaternion(q),d.clone().normalize()),q));
 const m0=rest.LeftUpLeg.pt.clone().lerp(rest.RightUpLeg.pt,.5).sub(rest.Hips.pt);
 const pairs=[['Left',1],['Right',-1]];
 function ik(a,b,c,end,pole,q=Q()){
   const org=xyz(a),ray=end.clone().sub(org),l1=axis(a,b).length(),l2=axis(b,c).length();
   const d=Math.min(l1+l2-.00015,Math.max(Math.abs(l1-l2)+.004,ray.length()));
   const along=(d*d+l1*l1-l2*l2)/(2*d),alt=Math.sqrt(Math.max(0,l1*l1-along*along));
   ray.normalize();const off=pole.clone().addScaledVector(ray,-pole.dot(ray)).normalize();
   const v=ray.clone().multiplyScalar(along).addScaledVector(off,alt);
   const w=ray.clone().multiplyScalar(d).sub(v);
   dir(a,b,v,q);dir(b,c,w,q);
   return w.normalize()
 }
 function shift(k,v){const o=bones[k];o.position.copy(o.parent.worldToLocal(v.clone()))}
 function pose(id,t){
   for(const [k,b] of Object.entries(bones)){b.quaternion.copy(rest[k].ql);b.position.copy(rest[k].pl)}
   kit.clear();
   const phase=t*2*Math.PI,c=Math.cos(phase),s=Math.sin(phase),u=(1-c)/2,osc=Math.sin(phase),alt=Math.abs(c);
   const plus=v=>Math.max(0,v),mix=(a,b,u)=>a+(b-a)*u;
   const cam={height:1.94,y:.85,x:0,z:0,angle:19,tilt:6};
   if(id==='base')return cam;
   let pelvis=V(0,.883,0),pitch=0,yaw=0,lean=0,look=0,roll=0,twist=0,hipAngle,hipTwist,hipTilt;
   let foot=s=>[s*.155,.149,0,0,0],arm=s=>[4,13,13,12],legAim=null,upperAim=null,prop=null,onEnd=null;
   const fit=spec=>Object.assign(cam,spec);
   const setup={march:[.18,.205,28,32],knee:[.295,.32,33,44],jog:[.147,.035,46,52]};
   if(setup[id]){
     const [h,reach,front,elbow]=setup[id],jog=id==='jog';
     fit({angle:id==='knee'?53:39});
     pelvis.x=.062*c;pelvis.y=.878-.026*(1-alt)+(jog?.064*(1-alt):0);
     pitch=jog?9:2;twist=11*c;
     foot=f=>{
       const a=plus(f*c),b=plus(-f*c);
       return [f*.127,.149+h*a*a,(jog?-.137:reach)*a-.035*b,(jog?45:9)*a,0];
     };
     arm=f=>[3-f*c*front,11,elbow+3-f*c*(front+7),10]
   }
   if(id==='step'||id==='jack'){
     const jack=id==='jack',a=Math.abs(c),side=c>0?1:-1;
     fit({angle:6,height:jack?2.05:1.94,y:jack?.925:.85});
     const beat=s*s;
     pelvis.y=jack?.876-.068*a*a:.877-.048*beat;
     pelvis.x=jack?-.026*c:-.218*c;
     foot=f=>{
       const open=plus(c*f);
       if(jack)return [f*(.119+.254*open*open),.149+.047*Math.abs(s*c)*2*(open?1:0),.045*open,open*9,4*f];
       const left=f===1;
       const k=Math.floor(t*4),local=t*4-k,smooth=.5-.5*Math.cos(local*Math.PI);
       const pts=left?[-.122,.314,.314,.314,-.122]:[-.314,-.314,.122,-.314,-.314];
       const rise=pts[k]!==pts[k+1]?.059*Math.sin(local*Math.PI):0;
       return [mix(pts[k],pts[k+1],smooth),.149+rise,0,rise*90,0];
     };
     arm=f=>jack?[2,11+134*a*a,2,9+143*a*a]:[12+20*beat,14+beat*8,45+31*beat,18]
   }
   if(id==='jump'||id==='rope'){
     const jump=id==='jump',wide=(1-c)/2,bounce=jump?s*s:wide;
     fit({angle:10,height:jump?2.21:2.09,y:jump?.998:.945});
     pelvis.y=.851+.128*bounce-.05*(jump?wide:0);pitch=4;
     foot=f=>[f*(jump?.083+.23*wide:.096),.149+.096*bounce,0,bounce*16,0];
     arm=f=>jump?[3,10+151*wide,1,10+155*wide]:[0,15,29+19*s,28+9*c];
     if(!jump)onEnd=()=>kit.rope(phase)
   }
   if(id==='reach'||id==='swing'||id==='stretch'||id==='breathe'){
      const ext=id==='stretch';
      if(id==='reach'||ext)fit({angle:9,y:.985,height:2.23});
      if(id==='reach')arm=f=>[0,11+151*u,0,9+165*u];
      if(id==='swing'){
       fit({angle:27,tilt:14,height:1.96});
       arm=f=>[85,15+76*u,88,1+80*u];
      }
      if(ext){
       lean=s*16;
       arm=f=>[2,12+140*plus(f*s),0,10+169*plus(f*s)];
      }
      if(id==='breathe'){fit({angle:22});pitch=2-u*3;arm=f=>[8,11,26+13*u,14+26*u]}
   }
   if(id==='squat'||id==='goblet'||id==='chair'||id==='machine6'){
     const chair=id==='chair',hold=id==='goblet',bar=id==='machine6';
     fit({angle:chair?72:54,z:-.04});
     pitch=3+(chair?18:26)*u;
     pelvis=V(0,.879-(chair?.351:.346)*u,-(chair?.337:.269)*u);
     foot=f=>[f*(chair?.141:.212),.149,.005,0,f*9];
     arm=f=>hold?[21,19,135,-7]:bar?[-9,65,152,11]:[10+75*u,12,25+66*u,6];
     if(chair)kit.chair(0,.427,-.466);
     if(hold){upperAim=(side,f)=>[xyz(side+'Arm').add(V(-.067*f,-.14,.219).applyQuaternion(R(pitch*.4))),V(f*.23,-1,-.3)];onEnd=()=>kit.goblet()}
     if(bar){upperAim=(side,f)=>[xyz(side+'Arm').add(V(.171*f,-.066,-.098).applyQuaternion(R(pitch))),V(.78*f,-1,-.12)];onEnd=()=>kit.bar(false,true)}
   }
   if(['hinge','rdl','row','machine7'].includes(id)){
     const row=id==='row';
     const a=row?1:u;
     fit({angle:row?54:71,z:.019});
     pitch=4+a*(row?52:55);pelvis.y=.879-.129*a;pelvis.z=-.214*a;look=-.077*pitch;
     arm=f=>row?[-66*u,15,-5*u,10]:[2+4*u,12,10,6];
     if(id!=='hinge')onEnd=()=>id==='machine7'?kit.bar():kit.db('z')
   }
   if(id==='calf'){
     pelvis.y+=.068*u;pelvis.z+=.104*u;fit({angle:69,y:.897,height:2});
     foot=f=>[f*.139,.149+.067*u,.104*u,37*u,1]
   }
   if(id==='curl'||id==='raise'||id==='press'){
     const raise=id==='raise',press=id==='press';fit({angle:press?19:raise?12:38,...press?{height:2.24,y:.99}:{}});
     arm=f=>press?[3,68+86*u,0,159+20*u]:raise?[0,13+68*u,15,11+68*u]:[3+5*u,14,11+118*u,9];
     onEnd=()=>kit.db(raise?'z':'x')
   }
   if(id==='box'){
     fit({angle:43});twist=29*s;pitch=4;pelvis.y=.846;
     foot=f=>[f*.19,.149,f*.17,0,-3];
     arm=f=>{const a=plus(-s*f);return [24+61*a,15,125-39*a,-10+3*a]}
   }
   if(id==='sideleg'||id==='tree'){
     const tree=id==='tree';
     const a=Math.sin(phase),amt=a*a;
     fit({angle:tree?12:3});
     pelvis.x=-.133*a;pelvis.y=.882-.013*amt;
     arm=f=>tree?[14,22,121,-34]:[5,24,8,19];
     foot=f=>{
       const b=plus(a*f)**2;
       return tree?[f*(.15-.189*b),.149+.045*b,.066*b,15*b,-13*b*f,0,V(f*(.08+.98*b),0,1-.92*b)]:[f*(.155+.284*b),.149+.22*b,.01,28*b,1,-28*b*f]
     }
   }
   if(id==='warrior'){
     fit({angle:8,height:1.94,y:.788});
     pelvis.y=.731-.182*s*s;pelvis.x=.199*s;
     arm=f=>[0,90,0,90];
     foot=f=>[f*.501,.149,0,0,f*(34+45*plus(f*s)),0,V(.89*f,0,.35)];
     twist=14*s
   }
   if(id==='lunge'){
     fit({angle:58,z:-.09});
     const amt=s*s;
     pelvis.y=.88-.33*amt;pelvis.z=-.222*amt;pitch=14*amt;
     foot=f=>{const r=plus(s*f),a=r*r;
      return [f*.129,.149+.057*a+.098*Math.sin(Math.PI*a),-.735*a,62*a,3*f]
     };
     arm=f=>[14,17,118,-15]
   }
   if(id==='wall'){
     fit({angle:87,z:-.04});
     pitch=10+8*u;look=-5;hipAngle=pitch;
     pelvis.y=.883-.044*u;pelvis.z=-.437+.73*Math.sin(pitch*D);
     foot=f=>[f*.13,.149,-.437,0,0];
     upperAim=(side,f)=>[V(f*.184,1.289,.217),V(f*.85,-1,0),R(-90),R(-169,0,f*24)];
     kit.pad(0,.985,.278,1,1.97,.07,0xb6cacf)
   }
   const prone=['push','plank','bird','climb'].includes(id);
   const lying=['bridge','dead','floorpress','machine5'].includes(id);
   if(prone||lying){
     const bench=id==='machine5';
     if(!bench){
       kit.pad(0,.006,0,.74,.012,1.97,0x68858f);
       kit.pad(0,.013,.919,.74,.004,.008,0x75b09f)
     }
     fit({angle:prone?68:67,tilt:prone?14:19,height:1.8,y:.324,z:0});
   }
   if(prone){
     const push=id==='push',plank=id==='plank',bird=id==='bird',climb=id==='climb';
     const low=push?u:0;
     pitch=plank?84:bird?86:73+16*low;hipAngle=pitch;
     pelvis.y=plank?.237+.006*u:bird?.438:.353-.192*low;
     pelvis.z=bird?-.158:0;
     if(bird)fit({y:.431,height:1.844,z:.025,angle:69});
     if(plank)fit({height:1.84,z:.018,y:.283,angle:71});
     if(climb)fit({height:1.83,z:.018});
     foot=f=>{
       const b=plus(s*f)**2;
       return bird?[.128*f,.127+.33*b,pelvis.z-.388-.346*b,82-9*b,0,0,V(f*.04,-1,0),R(90)]
        :[f*.115,.174+(climb?.070*b:0),-(.722+.015*low)+(climb?.588*b:0),65,0,0,V(f*.11,-1,.3),R(84)]
     };
     upperAim=(side,f)=>{
       const b=bird?plus(-s*f)**2:0,w=push?.244:plank?.15:.181;
       const hand=plank?V(f*w,.059,.656):V(f*w,.067+b*.475,(bird?.286:.441)+.47*b);
       return [hand,V(f*(bird?.24:push?.64:.31),plank?-.76:-.06,-1),R(-25),R(-77,0,f*17)]
     };
     if(plank)upperAim=(side,f)=>[V(f*.148,.052,.686),V(0,-1,-.6),R(-30),R(-90,0,f*17)]
   }
   if(lying){
     const bridge=id==='bridge',dead=id==='dead',bench=id==='machine5',elev=bench?.396:0;
     pitch=bridge?-90-29*u:-90;hipAngle=pitch;look=bridge?26*u:0;
     pelvis.y=.127+(bridge?.226*u:0)+elev;
     pelvis.z=bridge?-.069*u:.02;
     fit({height:1.72,y:.38,z:-.06,angle:70,tilt:18});
     if(dead){
       fit({height:1.828,y:.46,z:-.115,angle:62});
       foot=f=>{
        const a=plus(s*f)**2;
        return [f*.136,.493-.31*a,.39+.363*a,-75,0,0,V(0,1,0),R(-90)]
       };
       arm=f=>{const n=178+83*plus(-s*f)**2;return [n,7,n+4,1]}
     }else{
       foot=f=>[f*(bench?.316:.138),.16,bench?.488:.503,0,f*6,0,V(f*.14,1,.15),R(-90)];
       if(bridge){
         upperAim=(side,f)=>[V(.231*f,.071,-.002),V(f*.21,-1,0),R(-90),R(-90,0,f*21)];
       }else{
         fit({angle:bench?44:50,height:bench?2.04:1.747,y:bench?.65:.412,z:-.087,tilt:22});
         upperAim=(side,f)=>[V(f*(bench?.28:.334-.11*u),elev+(bench?.246:.346)+(bench?.323:.234)*u,-.337-.076*u),V(f*.8,-1,.63),R(-164),R(-178,0,f*23)];
         if(bench){
           kit.pad(0,.39,-.321,.323,.058,1.22);
           for(const z of [-.77,.145]){kit.pad(0,.201,z,.071,.35,.065);kit.pad(0,.037,z,.53,.074,.083)}
           onEnd=()=>kit.bar()
         }else onEnd=()=>kit.db('x')
       }
     }
   }
   if(/^machine\d+$/.test(id)&&!['machine5','machine6','machine7'].includes(id)){
     const k=Number(id.slice(7)),{pad,line,rod,ink,mint,black,rubber,steel,hands,X,Y,Z,barAt}=kit;
     const seated=k!==8&&k!==10;
     const back=[0,2,4,9,11].includes(k);
     const benchY=.476;
     const y0=benchY+.108;
     function beam(x,y,z,x2,y2,z2,r=.021,col=steel){line([x,y,z],[x2,y2,z2],r,col)}
     function grip(s,x,y,z){
       const h=hands[s].p;
       rod(V(x,y,z),h,.018,steel);
       barAt(h,Y,-.079,.079,.019,rubber)
     }
     function pulley(y,z,top=true){
       const to=hands.Left.p.clone().lerp(hands.Right.p,.5);
       rod(to,V(0,y,z),.0055,black);
       barAt(V(0,y,z),X,-.042,.042,.043,black);
       barAt(V(0,y,z),X,-.045,.045,.016,mint)
     }
     if(seated){
       fit({height:1.75,x:0,y:.73,z:.098,angle:k===11?16:65,tilt:9});
       pelvis=V(0,y0,0);
       pitch=back?-9:2;
       pad(0,benchY-.035,.08,.407,.07,.402,ink);
       pad(0,.248,.025,.078,.404,.081,steel);
       pad(0,.058,.298,.162,.076,.94,ink);
       for(let z of [-.182,.767])pad(0,.026,z,.535,.052,.121,black);
       if(back)pad(0,.803,-.165,.367,.642,.069,ink,-9);
       foot=f=>[f*.153,.15,.403,0,0,0,V(f*.1,.446,1),R(-45)];
       upperAim=(d,f)=>[V(f*.225,.647,.133),V(f*.55,-.13,-1)];
     }
     if(k===0||k===1){
       const press=k===0;
       fit({angle:press?72:61,z:press?.211:.281,height:1.807});
       const z=press?.417+.31*u:.648,ay=press?.563:.364;
       foot=f=>[f*.149,ay,z,press?-82:-65,0,0,V(.068*f,1,0),R(-89)];
       const plate=z+(press?.177:.164);
       for(const f of [-1,1]){
        const fx=f*.138;
        if(press){
          beam(fx,.231,.21,fx,.231,1.022,.024);
          for(const site of [.25,.96]){
           pad(fx,.13,site,.055,.211,.058,ink);
           pad(0,.028,site,.57,.056,.101,ink)
          }
          pad(fx,.231,plate,.086,.085,.142,ink);
          beam(fx,.246,plate,fx,ay,plate+.029,.029,black);
          pad(fx,.271,plate,.089,.012,.053,mint);
          beam(.219*f,.485,.067,.228*f,.572,.18,.017,ink)
        }else beam(fx,.079,.664,fx,ay,plate,.028,ink);
        pad(.153*f,ay,plate,.205,.413,.04,black,press?8:25);
        for(let j=-3;j<=3;j++){
          pad(.153*f,ay+.05*j,plate-.023+j*(press?.007:.022),.201,.012,.011,ink,press?8:25)
        }
       }
       if(press){
         for(const f of [-1,1]){beam(f*.248,.56,.063,f*.248,.56,.244,.018,black);beam(f*.248,.552,.16,f*.248,.46,.16,.017,steel)}
       }else{
         pitch=6-10*u;
         upperAim=(side,f)=>[V(.116*f,.897-.088*u,.46-.415*u),V(f*.39,-.55,-1),R(-67)];
         pad(0,.458,1.093,.103,.833,.081,steel);
         onEnd=()=>{
           pulley(.809,1.041);
           const p=hands.Left.p.clone().lerp(hands.Right.p,.5);
           rod(hands.Left.p,hands.Right.p,.017,black);
           for(const entry of Object.values(hands))barAt(entry.p,Y,-.067,.064,.017,rubber)
         }
       }
     }
     if(k===2){
       fit({angle:54,tilt:10});
       upperAim=(side,f)=>[V(f*(.275-.071*u),.934+.041*u,.022+.328*u),V(f*.88,-.76,-.46),R(-72)];
       onEnd=()=>{
         for(let [side,f] of pairs){
           const h=hands[side].p;
           beam(.307*f,.053,-.036,.307*f,.149,-.036,.046,ink);
           beam(.307*f,.152,-.036,f*.356,h.y-.121,h.z-.028,.021);
           beam(.356*f,h.y-.121,h.z-.028,h.x,h.y-.102,h.z,.021);
           barAt(h,Y,-.127,.096,.019,black);
           barAt(h,Y,.079,.089,.02,mint)
         }
         pad(0,.038,-.036,.724,.07,.092,ink)
       }
     }
     if(k===3){
       pitch=-6;fit({angle:-49,height:2.10,y:.915,z:.138});
       upperAim=(side,f)=>[V(f*.346,1.448-.464*u,.069+.061*u),V(f*.73,-1,-.04),R(-176),R(-178,0,f*22)];
       pad(0,.912,.944,.106,1.761,.116,ink);
       pad(0,1.776,.48,.094,.077,.98,ink);
       beam(-.248,.697,.218,.248,.697,.218,.053,black);
       onEnd=()=>{pulley(1.709,.1);const p=hands.Left.p.clone().lerp(hands.Right.p,.5);
        barAt(p,X,-.484,.484,.016,steel);
        for(const f of [-1,1])barAt(p,X,.282*f,.47*f,.019,black)
       }
     }
     if(k===4||k===9||k===11){
       const out=k===11?.15+.566*u:.12,alpha=k===11?0:(k===4?1-u:u)*1.44;
       const len=.368+.374*Math.sin(alpha);
       const x0=.089+len*Math.sin(out),y0p=y0-.375*Math.cos(alpha),z0p=len*Math.cos(out);
       foot=f=>[f*x0,y0p,z0p,-alpha/D,f*out/D,0,V(f*Math.sin(out),1,Math.cos(out)),R(-48,f*out/D)];
       pad(0,.052,.172,.662,.064,.106);
       for(const f of [-1,1]){
         beam(f*.233,.57,.072,f*.233,.57,.238,.018,black);
         beam(f*.233,.56,.085,f*.233,.457,.085,.017,steel);
         if(k===11){
           const x=.089+.345*Math.sin(out),z=.345*Math.cos(out);
           pad(f*(x+.105),.604,z,.055,.153,.178,black,0).rotation.y=f*out;
           beam(f*.035,.379,.024,f*(x+.114),.379,z,.023);
           beam(f*(x+.114),.379,z,f*(x+.114),.597,z,.02);
         }
       }
       if(k!==11){
         const side=k===4?-1:1,cz=z0p-.062*Math.sin(alpha)+.092*side*Math.cos(alpha),cy=y0p+.062*Math.cos(alpha)+.092*side*Math.sin(alpha);
         beam(-.273,cy,cz,.273,cy,cz,.051,black);
         beam(-.274,.471,.161,-.274,.56,.367);
         beam(-.274,.56,.367,-.274,cy,cz,.022);
         if(k===4)beam(-.23,.684,.237,.23,.684,.237,.049,black);
       }
     }
     if(k===8){
       fit({height:2.55,angle:29,y:1.16});
       pelvis.y=1.017+.413*u;pitch=-4;
       for(const f of [-1,1]){
        pad(f*.549,1,.16,.081,2.02,.087,ink);pad(f*.549,.04,.06,.12,.08,.863,black);
        beam(f*.546,2.016,.159,f*.521,2.018,.045,.026);
       }
       beam(-.54,2.018,.045,.54,2.018,.045,.02,black);
       pad(0,pelvis.y-.446,-.041,.421,.053,.363,ink);
       pad(0,(pelvis.y-.464)/2,-.062,.079,pelvis.y-.464,.087,steel);
       foot=f=>[f*.109,pelvis.y-.366,-.395,70,0,0,V(0,-1,.13),R(36)];
       upperAim=(side,f)=>[V(.361*f,1.93,.046),V(f*.89,-1,-.29),R(-164),R(-180,0,f*21)]
     }
     if(k===10){
       pitch=8;fit({height:2.06,angle:61,z:.128,y:.917});
       arm=f=>[2,9,97-81*u,-6];
       pad(0,.926,.689,.098,1.845,.095,ink);
       pad(0,1.804,.584,.092,.088,.386,ink);
       pad(0,.037,.625,.524,.074,.219,black);
       onEnd=()=>{pulley(1.74,.432);const p=hands.Left.p.clone().lerp(hands.Right.p,.5);barAt(p,X,-.249,.249,.018,black)}
     }
   }
   // Chair work keeps both hips over a fixed seat. The knee is the pivot in the extension.
   if(['sitmarch','sitlift','sitcalf','sitopen'].includes(id)){
     kit.chair(0,.466,-.05);
     fit({angle:id==='sitopen'?22:62,tilt:9,y:.737,z:id==='sitlift'?.196:.102,height:1.68});
     pelvis=V(0,.576,0);pitch=2;
     foot=f=>{
       const a=plus(s*f)**2;
       if(id==='sitlift'){
         const angle=1.40*a;
         return [f*.144,.152+.377*(1-Math.cos(angle)),.399+.338*Math.sin(angle),-angle/D,0,0,V(f*.05,1,1),R(-52)];
       }
       const dy=id==='sitmarch'?.124*a:id==='sitcalf'?.07*u:0;
       return [f*.148,.15+dy,.407+(id==='sitcalf'?.049*u:0),id==='sitcalf'?30*u:0,0,0,V(f*.05,1,1),R(-48)]
     };
     if(id==='sitopen'){
       arm=f=>[11-30*u,16+29*u,19-42*u,18+40*u];
       pitch=3-6*u;
     }else upperAim=(side,f)=>[V(.226*f,.549,.072),V(f*.4,.06,-1),R(-21)];
   }
   if(id==='heel'||id==='sidetap'||id==='legcurl'){
     const tap=id==='sidetap',back=id==='legcurl';
     fit({angle:tap?11:back?68:43,height:1.99,z:back?-.08:.039});
     pelvis.x=-.113*s;pelvis.y=.878-(tap?.06:.021)*s*s;
     foot=f=>{
       const a=plus(s*f)**2;
       const lift=a*(1-a);
       if(back)return [f*.137,.149+.277*a,-.336*a,66*a];
       if(tap)return [f*(.126+.245*a),.149+.16*lift+.03*a,0,14*a];
       return [f*.138,.149+.14*lift+.055*a,.334*a,-21*a];
     };
     arm=f=>tap?[8,14+32*s*s,30,22+31*s*s]:[10-23*f*s,14,47-34*f*s,12];
   }
   if(id==='rotate'){
     fit({angle:7,tilt:10});twist=31*s;pelvis.y=.855;
     // Rotate both arms with the rib cage, keeping the pelvis still.
     arm=f=>[34,26,112,-27,twist,twist]
   }
   if(id==='wide'){
     fit({angle:20,y:.815,height:1.93});pelvis.y=.814-.244*u;
     pelvis.z=-.173*u;pitch=7+16*u;
     foot=f=>[f*.346,.149,0,0,f*28,0,V(.55*f,0,.84)];
     arm=f=>[18+27*u,19,117-26*u,-20]
   }
   if(id==='hammer'||id==='front'){
     const curl=id==='hammer';fit({angle:curl?36:45,z:curl?0:.09,height:1.98});
     arm=f=>{
       const a=curl?plus(f*s)**2:u;
       return curl?[4+5*a,14,16+113*a,7]:[3+78*a,12,13+76*a,8]
     };
     onEnd=()=>kit.db(curl?'z':'x')
   }
   if(id==='slide'||id==='toetap'||id==='kick'){
     const kick=id==='kick',tap=id==='toetap';
     kit.pad(0,.006,0,.74,.012,1.97,0x68858f);
     kit.pad(0,.013,.919,.74,.004,.008,0x75b09f);
     fit({height:1.84,y:kick?.43:.326,z:kick?.018:0,angle:kick?69:59,tilt:kick?14:21});
     pitch=kick?86:-90;hipAngle=pitch;
     pelvis.y=kick?.438:.127;pelvis.z=kick?-.158:.012;
     foot=f=>{
       const a=plus(f*s)**2;
       if(kick)return [f*.136,.136+.343*a,pelvis.z-.39-.342*a,82-9*a,0,0,V(f*.04,-1,0),R(90)];
       if(tap)return [f*.14,.5-.288*a,.391+.263*a,-73+88*a,0,0,V(0,1,.05),R(-90)];
       return [f*.136,.16-.072*a,.449+.293*a,-68*a,f*4,0,V(f*.10,1,.08),R(-90)]
     };
     upperAim=(side,f)=>kick?[V(f*.181,.067,.286),V(f*.24,-.06,-1),R(-25),R(-77,0,f*17)]:[V(.241*f,.071,-.002),V(f*.19,-1,0),R(-90),R(-90,0,f*21)]
   }
   const pitchHip=hipAngle??pitch*.68;
   const torso=R(pitch,yaw+twist,lean);
   const hips=R(pitchHip,hipTwist??yaw,hipTilt??lean*.24);
   shift('Hips',pelvis.clone().sub(m0.clone().applyQuaternion(hips)));rotate('Hips',hips);
   rotate('Spine02',hips.clone().slerp(torso,.52));rotate('Spine01',hips.clone().slerp(torso,.83));rotate('Spine',torso);
   rotate('neck',mul(R(pitch,yaw+twist*.55,lean*.78),R(look*.54,0,roll*.45)));
   rotate('Head',mul(R(pitch,yaw+twist*.36,lean*.7),R(look,0,roll)));
   for(const [side,f] of pairs){
     const [x,y,z,heel=0,turn=0,sideTilt=0,pole=V(f*.06,0,1),q=Q()]=foot(f);
     if(!legAim?.(side,f))ik(side+'UpLeg',side+'Leg',side+'Foot',V(x,y,z),pole,q);
     rotate(side+'Foot',R(heel,turn,sideTilt));
     const [upper,out,fore,splay,hTwist=0,botTurn=0]=arm(f);
     const a=side+'Arm',e=side+'ForeArm',h=side+'Hand';
     const hand=upperAim?.(side,f);
     if(hand){const [pt,elbowPole,basis=Q(),palm]=hand;
       const v=ik(a,e,h,pt,elbowPole,basis);
       if(palm)rotate(h,palm);
     }else{
       const A=R(-upper,botTurn,f*out),B=R(-fore,hTwist,f*splay);
       aim(a,e,A);aim(e,h,B)
     }
     kit.palm(side,xyz(h),xyz(h).sub(xyz(e)).normalize())
   }
   onEnd?.();kit.contact(pelvis,foot,id);return cam
 }
 return pose
}
