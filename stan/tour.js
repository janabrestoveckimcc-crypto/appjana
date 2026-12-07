import * as THREE from './vendor/three.module.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
const root=document.querySelector('#ti-apartment-tour');
if(root){init(root);}
function init(root){
 const base=new URL('.',import.meta.url),q=s=>root.querySelector(s),stage=q('.ti-stage'); stage.style.backgroundImage='url('+new URL('assets/interior-preview.png',base).href+')';stage.style.backgroundSize='cover';
 const chapters=[['Dnevni boravak','Prostor za usporiti.','Svijetli tonovi, prirodne teksture i otvoren raspored stvaraju mirnu pozadinu svakodnevnog života.'],['Soba 2','Mir ima svoje mjesto.','Prostor za odmor, s jednostavnim linijama i nenametljivim detaljima.'],['Kupaonica','Svakodnevni ritual.','Topli kamen i čiste površine povezuju funkcionalnost s osjećajem smirenosti.'],['Soba 1','Manje buke. Više mira.','Neutralna paleta i meke teksture daju prostoru lakoću.'],['Balkon','Otvorite dan svjetlu.','Korak iz privatnog dijela stana prema otvorenom prostoru.'],['Kuhinja i blagovaonica','Mjesto susreta.','Kuhinja i blagovaonica povezane su s dnevnom zonom za jednostavan ritam svakodnevice.'],['Terasa 2','Život se nastavlja vani.','Otvoreni prostor za jutarnju kavu i duge, mirne večeri.'],['Terasa 1','Vaš mali predah.','Drugi vanjski prostor nadovezuje se na dnevni boravak. Dom s više načina za uživanje.']];
 // Positions in metres: x, height, plan-y. Piecewise paths pass through actual openings.
 // Each waypoint: eye x,y; look x,y; chapter. No spline overshoot through walls.
 const nodes=[
 [1.35,4.1,4.7,6.1,0],[3.5,5.0,4.7,5.8,0],[4.0,3.75,2.5,5.6,0],
 [5.25,3.70,4.5,2.8,1],[5.25,2.85,3.5,2.6,1],[4.45,2.85,2.4,1.6,1],[3.85,2.65,2.4,1.7,1],
 [4.45,2.85,5.2,3.0,1],[5.25,2.85,6.9,3.5,2],[5.25,3.55,7.05,2.8,2],[7.05,3.45,7.05,1.4,2],[7.05,2.55,6.8,.7,2],[7.1,2.15,6.4,.65,2],
 [7.05,3.45,8.7,2.7,3],[8.72,3.48,8.72,2.2,3],[8.72,2.5,10.6,1.7,3],[9.05,1.8,11.4,1.5,3],
 [9.05,.4,10.2,-.5,4],[9.85,.4,10.5,-1,4],[9.85,-.65,6.9,-.8,4],
 [9.85,.4,9.0,1.0,4],[9.05,.4,9.05,2.0,4],[9.05,1.8,8.72,2.8,5],[8.72,2.5,8.72,3.6,5],[8.72,3.5,9.0,4.3,5],[8.95,4.2,11.7,4.2,5],[10.4,4.2,12.0,5.3,5],[10.5,5.2,9.35,5.7,5],
 [10.55,6.5,10.5,8.3,6],[10.55,7.5,11.6,8.2,6],[10.3,8.6,9.6,7.8,6],
 [10.55,7.5,10.55,6.5,6],[10.55,6.45,10.5,4.2,7],[10.5,4.2,8.95,4.2,7],[8.95,4.2,8.6,3.6,7],[8.6,3.6,5.2,3.6,7],[5.2,3.6,3.7,4.4,7],[3.7,4.5,3.65,6.5,7],[3.65,6.5,3.65,8.0,7],[3.65,7.5,2.1,8.9,7],[3.9,8.9,1.8,8.8,7]
 ];
 const starts=[0,6,12,16,19,27,30,40].map(i=>i/(nodes.length-1));
 let renderer,model,loaded=false,active=-1,target=0,progress=0,last=0,inView=true,dirty=true;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let bounds={top:0,length:1};
 const scene=new THREE.Scene();scene.background=new THREE.Color('#e7e6df');
 const camera=new THREE.PerspectiveCamera(65,1,.035,120);
 try{renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});}catch(e){q('.ti-loading').textContent='3D prikaz nije dostupan u ovom pregledniku. Pogledajte tlocrt u nastavku.';return;}
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setClearColor('#e7e6df');renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
 stage.prepend(renderer.domElement);
 const hemi=new THREE.HemisphereLight(0xf1f4ff,0xc6b399,1.25);scene.add(hemi);
 const sunlight=new THREE.DirectionalLight(0xfff1da,3.0);sunlight.position.set(-3,10,13);sunlight.target.position.set(5,0,3);sunlight.castShadow=true;sunlight.shadow.mapSize.set(2048,2048);Object.assign(sunlight.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:.5,far:40});sunlight.shadow.bias=-.0002;sunlight.shadow.normalBias=.012;scene.add(sunlight,sunlight.target);
 for(const [x,z,power] of [[2.7,5.3,12],[2.3,1.5,10],[6.9,1.1,10],[10.4,1.4,10],[10.4,5.2,13],[5.3,3.4,8]]){const light=new THREE.PointLight(0xfff3df,power,7,2);light.position.set(x,2.25,z);scene.add(light);}
 // Soft environment for material reflections, generated locally.
 const env=new THREE.Scene();env.background=new THREE.Color('#d6d4ce');
 const shell=new THREE.Mesh(new THREE.BoxGeometry(20,12,20),new THREE.MeshBasicMaterial({color:0xbcb8ac,side:THREE.BackSide}));env.add(shell);
 for(const [x,y,z,sx,sy,sz] of [[-9,2,0,.01,7,12],[9,2,0,.01,6,9],[0,5.9,0,15,.01,15]]){const card=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),new THREE.MeshBasicMaterial({color:new THREE.Color(2,2,2)}));card.position.set(x,y,z);env.add(card);}
 const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(env,.02).texture;pmrem.dispose();
 const grain=document.createElement('canvas');grain.width=grain.height=128;const ctx=grain.getContext('2d'),pixels=ctx.createImageData(128,128);let seed=41;for(let i=0;i<pixels.data.length;i+=4){seed=(seed*1664525+1013904223)>>>0;const v=115+(seed%40);pixels.data.set([v,v,v,255],i);}ctx.putImageData(pixels,0,0);const bump=new THREE.CanvasTexture(grain);bump.wrapS=bump.wrapT=THREE.RepeatWrapping;bump.repeat.set(28,28);
 new GLTFLoader().load(new URL('assets/apartment.glb?v=3',base).href,g=>{
  model=g.scene;model.traverse(o=>{if(!o.isMesh)return;o.castShadow=true;o.receiveShadow=true;
   const mats=Array.isArray(o.material)?o.material:[o.material];for(const m of mats){
    m.envMapIntensity=.32;if(m.name==='Baked architectural light'){o.castShadow=false;o.receiveShadow=false;m.toneMapped=true;}
    if(/linen|bedding|sofa|upholstery|plaster/i.test(m.name)){m.bumpMap=bump;m.bumpScale=/plaster/i.test(m.name)?.008:.012;m.roughness=.92;}
    if(/herringbone|Wood-look/i.test(m.name)){m.color.set('#d1c9bb');m.roughness=.72;}
    if(/Clear architectural/i.test(m.name)){m.transparent=true;m.opacity=.08;m.depthWrite=false;}
   }
  });scene.add(model);renderer.shadowMap.needsUpdate=true;loaded=true;root.classList.add('ti-ready');q('.ti-loading').hidden=true;dirty=true;
 },e=>{if(e.total)q('.ti-loading span').textContent=Math.round(e.loaded/e.total*100)+'%';},e=>{console.error(e);q('.ti-loading').textContent='Model nije učitan. Provjerite putanju assets/apartment.glb na poslužitelju.';});
 function measure(){const r=root.getBoundingClientRect();bounds.top=scrollY+r.top;bounds.length=Math.max(1,root.offsetHeight-stage.clientHeight);const w=stage.clientWidth,h=stage.clientHeight;renderer.setSize(w,h);camera.aspect=w/h;camera.fov=w<700?78:65;camera.updateProjectionMatrix();onScroll();}
 function onScroll(){target=THREE.MathUtils.clamp((scrollY-bounds.top)/bounds.length,0,1);dirty=true;}
 window.addEventListener('scroll',onScroll,{passive:true});window.addEventListener('resize',measure);new ResizeObserver(measure).observe(stage);
 new IntersectionObserver(es=>{inView=es[0].isIntersecting;dirty=true;},{rootMargin:'100px'}).observe(root);
 function frame(now){requestAnimationFrame(frame);const dt=Math.min((now-last)/1000,.05)||.016;last=now;if(!inView||document.hidden||!loaded)return;
  const old=progress;if(reduced){progress=starts.reduce((a,b)=>Math.abs(b-target)<Math.abs(a-target)?b:a,0);}else{progress+=(target-progress)*(1-Math.exp(-dt*9));if(Math.abs(target-progress)<.00001)progress=target;}
  if(!dirty&&Math.abs(old-progress)<.000001)return;dirty=false;
  const value=progress*(nodes.length-1),i=Math.min(nodes.length-2,Math.floor(value)),f=value-i,s=f*f*(3-2*f),a=nodes[i],b=nodes[i+1];
  camera.position.set(THREE.MathUtils.lerp(a[0],b[0],s),1.60,THREE.MathUtils.lerp(a[1],b[1],s));
  const look=new THREE.Vector3(THREE.MathUtils.lerp(a[2],b[2],s),1.28,THREE.MathUtils.lerp(a[3],b[3],s));camera.lookAt(look);
  const chapter=a[4];if(chapter!==active){active=chapter;if(!reduced)q('.ti-copy').animate([{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'translateY(0)'}],{duration:420,easing:'ease-out'});const c=chapters[chapter];q('.ti-room').textContent=c[0];q('.ti-title').textContent=c[1];q('.ti-description').textContent=c[2];}
  renderer.render(scene,camera);
 }
 measure();requestAnimationFrame(frame);
}


