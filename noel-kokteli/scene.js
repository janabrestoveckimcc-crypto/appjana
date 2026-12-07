/* Noel Street. Photo-projected geometry, perspective flight and screen-space
   liquid refraction. Scroll is the sole clock for camera and chapter cuts. */
(() => {
  const section = document.currentScript.closest('.noel-pour') || document.querySelector('.noel-pour');
  if (!section || section.dataset.initialized) return;
  section.dataset.initialized = 'true';
  const stage = section.querySelector('.noel-stage');
  const canvas = stage.querySelector('canvas');
  const poster = stage.querySelector('.noel-poster');
  const nav = stage.querySelector('nav');
  const next = stage.querySelector('.noel-next');
  const count = stage.querySelector('.noel-count span');
  const assets = window.noelDepthPlates;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (x, a=0, b=1) => Math.min(b,Math.max(a,x));
  const mix = (a,b,t) => a+(b-a)*t;
  function smooth(a,b,x) {const t=clamp((x-a)/(b-a));return t*t*(3-2*t);}
  const TAU=Math.PI*2, DIST=6.8, PHOTO_H=7, PHOTO_W=PHOTO_H*2/3;

  // Eye and point of interest in metres of scene space. Axes are right, up,
  // towards the viewer. Every flight passes the glass on a different bearing.
  const films=[
    {name:'Mlaz i pjena', focus:[.50,.62], rim:[.47,.445], end:[.78,.86,2.38], bend:[-.58,-.35], target:[-.14,.13], roll:-.041, fov:40},
    {name:'Tri kapi na pjeni', focus:[.435,.58], rim:[.435,.378], end:[-.63,2.52,2.76], bend:[.40,.89], target:[0,-.12], roll:.047, fov:44},
    {name:'Limunova korica', focus:[.514,.59], rim:[.575,.388], end:[1.36,1.05,2.46], bend:[-.88,.42], target:[.19,-.12], roll:-.066, fov:43},
    {name:'Led u jantaru', focus:[.46,.47], rim:[.457,.373], end:[-1.42,.12,2.35], bend:[.68,-.65], target:[.05,-.38], roll:.058, fov:43},
    {name:'Rubin na stalku', focus:[.518,.60], rim:[.519,.397], end:[.68,1.67,2.82], bend:[-.87,-1.0], target:[0,-.23], roll:-.034, fov:40},
    {name:'Zlatni odsjaj', focus:[.49,.565], rim:[.49,.453], end:[1.24,-.11,2.48], bend:[.84,.92], target:[-.17,-.41], roll:.048, fov:44},
    {name:'Trag začina', focus:[.568,.552], rim:[.567,.445], end:[-.49,2.22,2.45], bend:[-.82,.20], target:[0,.015], roll:-.055, fov:44}
  ];
  films.forEach(f=>{f.lip=[(f.rim[0]-f.focus[0])*PHOTO_W,(f.focus[1]-f.rim[1])*PHOTO_H,.22];});
  const normalize=v=>{const n=Math.hypot(...v)||1;return v.map(x=>x/n);};
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  // A chapter has a take-off, a frozen macro beat and a reveal from the
  // opposite bearing. The hero detail crosses the focal plane on release.
  const exitBearings=[-.52,.46,-.57,.48,-.32,-.41,.34];
  const macroBias=[[.05,-.10],[-.08,.08],[.14,.02],[-.12,.06],[.12,-.12],[.08,.03],[-.02,.08]];
  films.forEach((f,i)=>{
    f.index=i;
    f.hero=f.lip.map((v,j)=>mix(v,f.end[j],.48)+(j<2?macroBias[i][j]:0));
  });
  function macroAnchor(f,t){
    const rise=smooth(.08,.38,t),release=smooth(.62,.81,t);
    return f.lip.map((v,j)=>mix(v,f.hero[j],rise)+release*[
      Math.sign(f.end[0])*.65,.22,1.52
    ][j]);
  }
  function eyeAt(f,t){
    const push=smooth(.015,.66,t), reveal=smooth(.64,.95,t), arc=Math.sin(push*Math.PI);
    const side=exitBearings[f.index];
    return [
      f.end[0]*push+f.bend[0]*arc+reveal*(side-f.end[0]),
      f.end[1]*push+f.bend[1]*arc+reveal*(.14-f.end[1]),
      mix(DIST,f.end[2],push)+(DIST-.18-f.end[2])*reveal
    ];
  }
  function camera(f,t,aspect,px,py){
    const eye=eyeAt(f,t),push=smooth(.025,.61,t),reveal=smooth(.62,.91,t);
    const anchor=macroAnchor(f,t),rack=smooth(.19,.46,t)*(1-smooth(.59,.72,t));
    eye[0]+=px*.085;eye[1]+=py*.05;
    const interest=f.lip.map((v,j)=>{
      const offset=j<2?f.target[j]:0;
      const lead=mix((v+offset)*push,anchor[j],rack*.92);
      return mix(lead,j===1?.06:0,reveal);
    });
    const forward=normalize(interest.map((x,j)=>x-eye[j]));
    const right=normalize(cross(forward,[0,1,0])), up=cross(right,forward);
    const roll=f.roll*Math.sin(push*Math.PI)-f.roll*.38*Math.sin(reveal*Math.PI);
    const c=Math.cos(roll),s=Math.sin(roll);
    const angle=mix(mix(aspect<.65?44:39,f.fov-2,push),aspect<.65?46:41,reveal);
    const focal=1/Math.tan(angle*Math.PI/360);
    const handFraming=f===films[0]?clamp(1.05-(1-f.focus[0])*PHOTO_W*focal/(aspect*DIST),0,.8)*
      (1-smooth(.12,.48,t)+.58*reveal):0;
    return {eye,forward,handFraming,right:right.map((x,i)=>x*c+up[i]*s),up:up.map((x,i)=>x*c-right[i]*s),focal};
  }
  function rowAt(rows,y){
    if(y<rows[0][0]||y>rows[rows.length-1][0])return null;
    let i=1;while(i<rows.length-1&&rows[i][0]<y)i++;
    const a=rows[i-1],b=rows[i],t=clamp((y-a[0])/(b[0]-a[0]));
    return [mix(a[1],b[1],t)/200,mix(a[2],b[2],t)/200];
  }
  // Recover view-aligned geometry from the measured silhouette. Projecting
  // through the original pinhole keeps the source photograph exact at rest.
  function mesh(f,asset,front){
    const points=[],indices=[];
    const foot=asset.bounds[asset.bounds.length-1][0]/300;
    function grid(nx,ny,xMin,xMax,yMin,yMax,surface){
      const start=points.length/5;
      for(let j=0;j<=ny;j++){
        const v=mix(yMin,yMax,j/ny),row=front?rowAt(asset.bounds,v*300):null;
        for(let i=0;i<=nx;i++){
          const u=mix(xMin,xMax,i/nx);
          let z=-2.18;
          if(surface===1||surface===3){
            // A pitched plane under pinhole projection. Straight counter
            // edges stay straight when the lens cranes over a drink.
            z=clamp(DIST*(v-foot)/Math.max(.38,1.82+v-foot),-2.14,2.4);
          }else if(front){
            z=.025;
            if(row){
              const r=Math.max(.004,(row[1]-row[0])*.5);
              const x=(u-(row[0]+row[1])*.5)/r;
              const section=Math.sqrt(Math.max(0,1-x*x));
              z+=r*PHOTO_W*.51*section;
            }else if(asset.id==='09'&&v<.446){z=.11+.06*u;}
          }
          const k=(DIST-z)/DIST;
          points.push((u-f.focus[0])*PHOTO_W*k,(f.focus[1]-v)*PHOTO_H*k,z,u,v+(surface===3?16:surface===1?8:0));
        }
      }
      for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
        const n=start+j*(nx+1)+i;
        indices.push(n,n+1,n+nx+1,n+1,n+nx+2,n+nx+1);
      }
    }
    if(front){grid(104,144,0,1,0,1,2);}
    else if(asset.id==='09'||asset.id==='08'){grid(30,64,-3.3,4.3,-1.7,2.6,3);}
    else{
      grid(2,2,-3.3,4.3,-1.7,2.6,0);
      grid(24,56,-1.12,2.12,-.075,1.08,1);
    }
    return {points:new Float32Array(points),indices:new Uint16Array(indices)};
  }
  function dropCloud(f,index){
    // Each event is a few coherent liquid jets. A jet starts continuous,
    // narrows into a neck, then breaks into a head and dispersed satellites.
    const scores=[
      {angles:[2.98,2.50,-.35], lift:.85, reach:1.04, width:.019, fall:.63},
      {angles:[2.64,.52,-1.10], lift:.42, reach:.69, width:.011, fall:.43},
      {angles:[.24,.49], lift:.72, reach:1.34, width:.008, fall:.23},
      {angles:[-.28,2.47,.73,-1.54], lift:.54, reach:1.13, width:.024, fall:.50},
      {angles:[2.73,-.83], lift:.31, reach:.79, width:.012, fall:.61},
      {angles:[.04,.22,2.85], lift:.30, reach:1.31, width:.016, fall:.33},
      {angles:[1.18,2.45], lift:.94, reach:.68, width:.007, fall:.35}
    ];
    const score=scores[index], faces=[],corners=[[-1,-1],[1,-1],[-1,1],[-1,1],[1,-1],[1,1]];
    let state=89215+index*995;
    function random(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;}
    function drop(center,radius,tangent,elongation,kind){
      const shape=random();
      const data=corners.flatMap(([x,y])=>[...center,radius,x,y,shape,kind,...tangent,elongation]);
      faces.push({z:center[2],data});
    }
    function jet(angle,u,variation){
      const distance=score.reach*u, bend=Math.sin(u*2.7+variation)*u*.10;
      return [
        f.lip[0]+Math.cos(angle)*distance-Math.sin(angle)*bend,
        f.lip[1]+score.lift*u-score.fall*u*u,
        f.lip[2]+Math.sin(angle)*distance+Math.cos(angle)*bend
      ];
    }
    function direction(angle,u,variation){
      const a=jet(angle,u,variation), b=jet(angle,u+.01,variation);
      return normalize(b.map((v,j)=>v-a[j]));
    }
    for(const angle of score.angles){
      const variation=random()*TAU;
      const length=.53+random()*.21;
      const steps=16;
      const strip=[];
      for(let j=0;j<=steps;j++){
        const t=j/steps,u=.065+length*t;
        const center=jet(angle,u,variation),axis=direction(angle,u,variation);
        const width=score.width*(.21+.84*Math.pow(1-t,.56)+.19*Math.sin(u*29+variation));
        strip.push([-1,1].map(side=>[...center,width,side,t,variation/TAU,2,...axis,1]));
      }
      for(let j=0;j<steps;j++){
        const [l,r]=strip[j],[nl,nr]=strip[j+1];
        faces.push({z:(l[2]+nl[2])*.5,data:[...l,...r,...nl,...nl,...r,...nr]});
      }
      for(let j=0;j<14;j++){
        const u=.62+j*(.055+random()*.021),p=jet(angle,u,variation);
        const spread=.017+.061*u;
        p[0]+=(random()-.5)*spread;p[1]+=(random()-.5)*spread;p[2]+=(random()-.5)*spread;
        const radius=score.width*(.45+random()*1.08)*(1.36-u*.33);
        drop(p,radius,direction(angle,u,variation),mix(2.42,1.06,clamp((u-.62)/.85)),0);
      }
      for(let j=0;j<24;j++){
        const u=.55+random()*1.04,p=jet(angle,u,variation);
        for(let k=0;k<3;k++)p[k]+=(random()-.5)*(.08+.27*u);
        drop(p,.0025+random()**2*.009,direction(angle,u,variation),1.0+random()*.57,0);
      }
    }
    // A small number of fragments is already in front of the glass.
    // Nearby companions preserve the common direction of each spray.
    for(let i=0;i<8;i++){
      const t=.18+(i+random()*.42)*.085,p=eyeAt(f,t);
      const axis=normalize([random()-.48,.26+random()*.56,.42+random()*.6]);
      const side=i%2?-1:1;
      p[0]+=side*(.14+random()*.74);p[1]+=(random()-.5)*.88;
      p[2]-=.47+random()*.76;
      const head=.019+random()*.024;
      drop(p,head,axis,1.13+random()*.38,1);
      const companions=3+Math.floor(random()*4);
      for(let j=1;j<=companions;j++){
        const distance=j*(.028+.032*random());
        const tail=p.map((v,k)=>v-axis[k]*distance+(random()-.5)*.033);
        drop(tail,head*(.14+.26*random()),axis,1.15+.45*random(),1);
      }
    }
    // Four lens crossings are composed in camera space, then left fixed
    // in the world. The lens overtakes them as the viewer advances.
    [.22,.35,.47,.61].forEach((t,k)=>{
      const cam=camera(f,t,1.56,0,0),side=(k+index)%2?1:-1;
      const x=side*(k===2?.095:.21),y=k%2?.062:-.048;
      const p=cam.eye.map((v,j)=>v+cam.forward[j]*(.42+.08*k)+cam.right[j]*x+cam.up[j]*y);
      const tangent=normalize(cam.right.map((v,j)=>side*v*.76+cam.up[j]*.55+cam.forward[j]*.29));
      const radius=.034+.008*(k%3);
      drop(p,radius,tangent,1.25+.13*k,1);
      for(let n=1;n<5;n++){
        const tail=p.map((v,j)=>v-tangent[j]*n*.048+cam.up[j]*Math.sin(n)*.014);
        drop(tail,radius*(.26/n+.08),tangent,1.26,1);
      }
    });
    faces.sort((a,b)=>a.z-b.z);
    return new Float32Array(faces.flatMap(face=>face.data));
  }

  function renderer(){
    const gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:true,powerPreference:'high-performance'});
    if(!gl)return null;
    const objects=[];
    function program(vertex,fragment){
      const p=gl.createProgram();
      for(const [kind,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
        const sh=gl.createShader(kind);gl.shaderSource(sh,src);gl.compileShader(sh);
        if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
        gl.attachShader(p,sh);gl.deleteShader(sh);
      }
      gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
      const u={},a={};
      for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){const n=gl.getActiveUniform(p,i).name;u[n]=gl.getUniformLocation(p,n);}
      for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_ATTRIBUTES);i++){const n=gl.getActiveAttrib(p,i).name;a[n]=gl.getAttribLocation(p,n);}
      return {p,u,a};
    }
    const projection=`
      uniform vec3 eye,forward,right,up;uniform float focal,aspect,handFraming;
      vec3 view(vec3 world){vec3 d=world-eye;return vec3(dot(d,right),dot(d,up),dot(d,forward));}
      vec4 project(vec3 v){return vec4(v.x*focal/aspect+handFraming*v.z,v.y*focal,1.00161*v.z-.080065,v.z);}
    `;
    const plate=program(`
      attribute vec3 pos;attribute vec2 texcoord;varying vec2 uv;varying float tableSurface;`+projection+`
      void main(){tableSurface=step(5.,texcoord.y)+step(12.,texcoord.y);uv=texcoord-vec2(0.,8.*tableSurface);gl_Position=project(view(pos));}`,`
      precision highp float;varying vec2 uv;varying float tableSurface;
      uniform sampler2D photo,room;uniform float front,clock,pour,still;uniform vec2 lip;
      float hash(vec2 p){return fract(sin(dot(p,vec2(123.4,345.6)))*4358.656);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      void main(){
        vec2 p=uv;
        if(front<.5){
          // The source is precomposited from the actual Noel photographs.
          // Its central 600 by 900 pixels retain the original camera mapping.
          p=(uv*vec2(600.,900.)+vec2(660.,60.))/vec2(1920.,1024.);
        }
        if(front>.5&&pour>.5){
          float stream=(1.-smoothstep(.005,.014,abs(p.x-mix(.49,.46,clamp((p.y-.395)/.055,0.,1.)))))*smoothstep(.389,.40,p.y)*(1.-smoothstep(.435,.45,p.y));
          p.y+=stream*.0024*sin(p.y*490.-clock*10.);
        }
        vec4 c=texture2D(photo,p);
        if(front>.5){
          if(c.a<.08)discard;
          // Where the bartender leaves the original portrait, roll the
          // exposure into shadow before the source image ends.
          if(pour>.5){c.rgb*=1.-.42*smoothstep(.96,1.,uv.x);c.a*=1.-smoothstep(.992,1.,uv.x);}
          // Lift only the existing pinprick reflections on the wet surface.
          // The photographic texture specifies where the glass catches light.
          vec3 adjacent=texture2D(photo,p+vec2(.0016,-.0011)).rgb;
          float facesCamera=(1.-smoothstep(.06,.12,abs(p.x-lip.x)))*smoothstep(.04,.11,p.y-lip.y);
          vec3 sparkle=max(c.rgb-adjacent,vec3(0.));
          c.rgb+=sparkle*.16*facesCamera;
        }else{
          float timber=clamp((c.a-128./255.)*(255./127.),0.,1.);
          if(tableSurface>1.5){
            // A continuous photographic plane keeps adjoining counter corners watertight.
          }else if(tableSurface>.5){
            if(timber<.48||any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.))))discard;
          }else{
            // The dark underside behind the top eliminates a duplicate
            // bright timber edge when the counter is disoccluded.
            vec2 wallUv=clamp(vec2(.50+(uv.x-.50)*.18,.49+(uv.y-.50)*.51),.001,.999);
            c.rgb=mix(c.rgb,texture2D(room,wallUv).rgb*.18,timber);
            float fringe=max(max(-p.x,p.x-1.),max(-p.y,p.y-1.));
            if(fringe>0.){
              vec2 roomUv=clamp(vec2(.50+(uv.x-.50)*.18,.49+(uv.y-.50)*.51),.001,.999);
              c.rgb=mix(c.rgb,texture2D(room,roomUv).rgb*.11,smoothstep(0.,.11,fringe));
            }
          }
          c.a=1.;
          vec2 v=lip-uv;
          if(still<.5&&v.y>.005&&v.y<.34&&abs(v.x)<.24){
            float w=.012+.16*v.y,drift=.04*sin(v.y*14.-clock*.34)*smoothstep(.0,.12,v.y);
            float plume=exp(-pow((v.x-drift)/w,2.));
            vec2 n=vec2(v.x*25.,v.y*19.-clock*.29);
            float turb=noise(n+noise(n*1.9)*2.);
            c.rgb=mix(c.rgb,vec3(.76,.71,.64),.15*plume*turb*smoothstep(.005,.05,v.y)*(1.-smoothstep(.18,.34,v.y)));
          }
        }
        float lum=dot(c.rgb,vec3(.2126,.7152,.0722));
        c.rgb=mix(c.rgb,vec3(lum),.045+.13*smoothstep(.62,.94,lum));
        gl_FragColor=c;
      }`);
    const droplets=program(`
      attribute vec4 sphere;
      attribute vec2 corner,detail;
      attribute vec4 flow;
      uniform float flight,clock,pour,chapter;
      uniform vec3 rimWorld;
      varying vec2 q,axis;
      varying vec4 optical; // exposure, circle of confusion, angular radius, jet flag
      varying vec2 shape;
      `+projection+`
      void main(){
        float jet=step(1.5,detail.y);
        float nearField=step(.5,detail.y)*(1.-jet);
        vec3 p=sphere.xyz;
        vec3 tangent=flow.xyz;
        if(nearField<.5){
          vec3 rel=p-rimWorld;
          float extension=.55+.65*smoothstep(.035,.76,flight);
          float angle=flight*(chapter==4.?.36:.095);
          mat2 swing=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
          rel.xz=swing*rel.xz;tangent.xz=swing*tangent.xz;
          p=rimWorld+rel*extension;
          p.y-=.20*flight*flight*length(rel);
        }
        vec3 v=view(p);
        vec2 screenTangent=vec2(dot(tangent,right),dot(tangent,up));
        axis=screenTangent/max(.001,length(screenTangent));
        vec2 across=vec2(axis.y,-axis.x);
        float coc=(1.-smoothstep(.20,1.73,v.z))*.64;
        float age=detail.x*6.2831+flight*2.4;
        float stretch=flow.w+.065*sin(age);
        float radius=sphere.w;
        float exposure=mix(.09+pour*.21,.98,smoothstep(.025,.39,flight));
        if(jet>.5){
          // A triangular ribbon follows the actual ballistic curve in 3D.
          // Its circular cross section is resolved analytically per fragment.
          v.xy+=across*corner.x*radius;
          exposure*=.80*(1.-.33*smoothstep(.6,.95,flight));
        }else{
          v.xy+=(across*corner.x/sqrt(stretch)+axis*corner.y*stretch)*radius*(1.+coc*.34);
          if(nearField>.5)exposure=smoothstep(.045,.27,flight);
        }
        exposure*=1.-.84*smoothstep(.75,.97,flight);
        q=corner;
        shape=vec2(detail.x,stretch);
        optical=vec4(exposure*smoothstep(.08,.38,v.z),coc,radius*focal/max(.18,v.z),jet);
        gl_Position=project(v);
      }`,`
      precision highp float;
      uniform sampler2D sceneTex,reflection;
      uniform vec2 resolution;
      uniform float flight,chapter;
      varying vec2 q,axis,shape;
      varying vec4 optical;
      void main(){
        if(optical.x<.006)discard;
        float jet=optical.w;
        vec2 v=q;
        float phase=shape.x*6.2831+flight*1.72;
        float taper=clamp(.17*(shape.y-1.),.015,.25);
        float sideWidth=1.+taper*v.y+.041*sin(phase+2.7*v.y);
        v.x=(v.x-.049*(1.-v.y*v.y)*sin(phase))/sideWidth;
        if(jet>.5)v.y=0.;
        float r2=dot(v,v);
        if(r2>=1.)discard;
        float z=sqrt(1.-r2),soft=optical.y;
        vec2 across=vec2(axis.y,-axis.x);
        vec2 slope=across*v.x*sqrt(shape.y)+axis*v.y/max(1.,shape.y);
        vec3 n=normalize(vec3(slope,max(.001,z)));
        // Trace the two interfaces of a water bead. The transmitted image
        // inverts through its centre and bends hardest towards its shoulder.
        vec3 incident=vec3(0.,0.,-1.);
        vec3 inside=refract(incident,n,1./1.333);
        float chord=max(.0,-2.*dot(n,inside));
        vec3 exitNormal=normalize(n+inside*chord);
        vec3 outgoing=refract(inside,-exitNormal,1.333);
        vec2 screen=gl_FragCoord.xy/resolution;
        vec2 aspectScale=vec2(resolution.y/resolution.x,1.);
        vec2 lateral=outgoing.xy/max(.40,-outgoing.z);
        vec2 shift=lateral*aspectScale*(.021+min(.055,optical.z*.53))*(1.-soft*.64);
        vec3 through=texture2D(sceneTex,clamp(screen+shift,.001,.999)).rgb;
        vec3 mirrorRay=reflect(incident,n);
        vec2 envUV=clamp(vec2(.50+.455*mirrorRay.x,.52-.43*mirrorRay.y),.002,.998);
        vec3 environment=texture2D(reflection,envUV).rgb;
        float fres=.0204+.9796*pow(1.-n.z,5.);
        float density=(chapter==4.?.23:.09)*chord;
        vec3 transmission=through*through*exp(-density*vec3(.11,.40,.61));
        vec3 reflected=environment*environment;
        // Narrow strip reflection and opposing bounce stay attached to the
        // room as the irregular fragment turns through the light.
        float strip=exp(-pow((mirrorRay.x+.65)*16.,2.)-pow((mirrorRay.y-.28)*1.46,2.));
        float hot=pow(max(0.,dot(mirrorRay,normalize(vec3(-.44,.68,.59)))),105.);
        float bounce=pow(max(0.,dot(mirrorRay,normalize(vec3(.32,-.81,.38)))),28.);
        vec3 radiance=mix(transmission,reflected,fres);
        radiance+=vec3(1.,.88,.67)*(strip*.42+hot*.92+bounce*.21)*(1.-soft*.57);
        float edge=1.-smoothstep(mix(.84,.24,soft),1.,r2);
        float alpha=optical.x*edge*(1.-soft*.42);
        gl_FragColor=vec4(sqrt(clamp(radiance,0.,1.)),alpha);
      }`);
    const quadVert='attribute vec2 pos;varying vec2 uv;void main(){uv=pos*.5+.5;gl_Position=vec4(pos,0.,1.);}';
    const copy=program(quadVert,'precision mediump float;varying vec2 uv;uniform sampler2D frame;void main(){gl_FragColor=texture2D(frame,uv);}');
    // A small half-resolution optical buffer gives the photographed bar a
    // real focus pull while the close material remains sharp.
    const aperture=program(quadVert,`
      precision mediump float;varying vec2 uv;uniform sampler2D frame;uniform vec2 stepUV;
      void main(){
        vec3 sum=vec3(0.);float total=0.;
        for(int i=0;i<16;i++){
          float fi=float(i)+.5,ang=fi*2.39996323;
          vec2 off=vec2(cos(ang),sin(ang))*sqrt(fi/16.)*stepUV;
          vec3 c=texture2D(frame,uv+off).rgb;
          float w=1.+1.45*pow(max(c.r,max(c.g,c.b)),4.);
          sum+=c*c*w;total+=w;
        }
        gl_FragColor=vec4(sqrt(sum/total),1.);
      }`);
    const focusPass=program(quadVert,`
      precision mediump float;varying vec2 uv;uniform sampler2D frame,soft;uniform float amount;
      void main(){vec3 c=texture2D(frame,uv).rgb;vec3 b=texture2D(soft,uv).rgb;
        gl_FragColor=vec4(mix(c,b,amount),1.);}
    `);
    const transition=program(quadVert,`
      precision mediump float;varying vec2 uv;uniform sampler2D before,after;
      uniform float amount,aspect;uniform vec2 direction;
      void main(){
        float sweep=sin(amount*3.14159265),cut=smoothstep(.35,.68,amount);
        vec2 axis=direction/vec2(aspect,1.);
        vec2 tail=axis*.039*sweep;
        vec2 a=uv-axis*(.044*amount*amount),b=uv+axis*(.044*(1.-amount)*(1.-amount));
        vec3 ca=vec3(0.),cb=vec3(0.);
        for(int i=0;i<7;i++){
          float f=float(i)/6.-.5;ca+=texture2D(before,a+tail*f).rgb;cb+=texture2D(after,b+tail*f).rgb;
        }
        vec3 color=mix(ca,cb,cut)/7.;
        gl_FragColor=vec4(color*(1.-.19*sweep*sweep),1.);
      }`);

    function buffer(data,target=gl.ARRAY_BUFFER){const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data,gl.STATIC_DRAW);return b;}
    const quad=buffer(new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]));
    function attr(loc,size,stride,offset){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,stride,offset);}
    function bindTex(u,tex,unit=0){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(u,unit);}
    function texParams(){for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);}
    function loadTex(src){
      const tex=gl.createTexture(),entry={tex,ready:false};const img=new Image();
      img.onload=()=>{gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);texParams();gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);entry.ready=true;request();};
      img.src=src;return entry;
    }
    const environments=assets.reflections.map(loadTex);
    const room=loadTex(assets.room);
    function scene(i){
      if(objects[i])return objects[i];
      const f=films[i],asset=assets.shots[i];
      const layers=[false,true].map(fg=>{
        const m=mesh(f,asset,fg);
        return {v:buffer(m.points),e:buffer(m.indices,gl.ELEMENT_ARRAY_BUFFER),n:m.indices.length,image:loadTex(fg?asset.front:asset.back)};
      });
      const cloud=dropCloud(f,i);
      return objects[i]={layers,cloud:buffer(cloud),vertices:cloud.length/12};
    }
    function camUniforms(shader,cam){
      for(const k of ['eye','forward','right','up'])gl.uniform3fv(shader.u[k],cam[k]);
      gl.uniform1f(shader.u.handFraming,cam.handFraming);gl.uniform1f(shader.u.focal,cam.focal);gl.uniform1f(shader.u.aspect,canvas.width/canvas.height);
    }
    function fullscreen(s){gl.bindBuffer(gl.ARRAY_BUFFER,quad);attr(s.a.pos,2,0,0);gl.drawArrays(gl.TRIANGLES,0,6);gl.disableVertexAttribArray(s.a.pos);}
    // The immutable colour buffer provides the view refracted by each drop.
    // The composite targets share its depth buffer so far drops pass behind glass.
    const impact=window.noelImpact(gl);
    let macro=null;
    try { macro=window.noelMacro?.(gl); } catch(error) { console.warn('Noel macro renderer:',error.message); }
    const blurTarget={fbo:gl.createFramebuffer(),color:gl.createTexture(),w:1,h:1};
    const depth=gl.createRenderbuffer();const targets=Array.from({length:3},()=>({fbo:gl.createFramebuffer(),color:gl.createTexture()}));
    function resize(){
      gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,canvas.width,canvas.height);
      for(const target of targets){
        gl.bindTexture(gl.TEXTURE_2D,target.color);texParams();gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,canvas.width,canvas.height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
        gl.bindFramebuffer(gl.FRAMEBUFFER,target.fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,target.color,0);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
        if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Nepotpun WebGL framebuffer');
      }
      blurTarget.w=Math.max(1,Math.round(canvas.width/3));blurTarget.h=Math.max(1,Math.round(canvas.height/3));
      gl.bindTexture(gl.TEXTURE_2D,blurTarget.color);texParams();gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,blurTarget.w,blurTarget.h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.bindFramebuffer(gl.FRAMEBUFFER,blurTarget.fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,blurTarget.color,0);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,canvas.width,canvas.height);
    }
    function drawScene(i,t,slot){
      const obj=scene(i);if(!room.ready||!obj.layers.every(l=>l.image.ready))return false;
      const f=films[i],aspect=canvas.width/canvas.height;
      const cam=camera(f,t,aspect,tiltX,tiltY);
      gl.bindFramebuffer(gl.FRAMEBUFFER,targets[0].fbo);gl.clearColor(.054,.043,.033,1);gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.useProgram(plate.p);camUniforms(plate,cam);
      gl.uniform2fv(plate.u.lip,f.rim);gl.uniform1f(plate.u.clock,time);gl.uniform1f(plate.u.still,reduced.matches?1:0);gl.uniform1f(plate.u.pour,i===0?1:0);
      obj.layers.forEach((l,j)=>{
        if(j){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);}
        gl.uniform1f(plate.u.front,j);bindTex(plate.u.photo,l.image.tex);bindTex(plate.u.room,room.tex,1);
        gl.bindBuffer(gl.ARRAY_BUFFER,l.v);attr(plate.a.pos,3,20,0);attr(plate.a.texcoord,2,20,12);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,l.e);gl.drawElements(gl.TRIANGLES,l.n,gl.UNSIGNED_SHORT,0);
      });
      gl.disableVertexAttribArray(plate.a.pos);gl.disableVertexAttribArray(plate.a.texcoord);
      gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.depthMask(false);
      const rack=reduced.matches||!macro?0:smooth(.14,.40,t)*(1-smooth(.64,.81,t));
      if(rack>.012){
        gl.bindFramebuffer(gl.FRAMEBUFFER,blurTarget.fbo);gl.viewport(0,0,blurTarget.w,blurTarget.h);
        gl.useProgram(aperture.p);bindTex(aperture.u.frame,targets[0].color);
        const coc=canvas.height*.014*rack;
        gl.uniform2f(aperture.u.stepUV,coc/canvas.width,coc/canvas.height);fullscreen(aperture);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER,targets[slot].fbo);gl.viewport(0,0,canvas.width,canvas.height);
      if(rack>.012){gl.useProgram(focusPass.p);bindTex(focusPass.u.frame,targets[0].color);bindTex(focusPass.u.soft,blurTarget.color,1);
        gl.uniform1f(focusPass.u.amount,rack*.94);fullscreen(focusPass);
      }else{gl.useProgram(copy.p);bindTex(copy.u.frame,targets[0].color);fullscreen(copy);}
      if(!reduced.matches)impact(i,t,cam,f.lip,targets[0].color,canvas.width,canvas.height);
      const env=environments[i===3?1:0];
      if(!reduced.matches&&env.ready){
        gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.useProgram(droplets.p);
        camUniforms(droplets,cam);gl.uniform1f(droplets.u.chapter,i);gl.uniform3fv(droplets.u.rimWorld,f.lip);gl.uniform1f(droplets.u.flight,t);gl.uniform1f(droplets.u.pour,i===0?1:0);
        gl.uniform2f(droplets.u.resolution,canvas.width,canvas.height);
        bindTex(droplets.u.sceneTex,targets[0].color);bindTex(droplets.u.reflection,env.tex,1);
        gl.bindBuffer(gl.ARRAY_BUFFER,obj.cloud);attr(droplets.a.sphere,4,48,0);attr(droplets.a.corner,2,48,16);attr(droplets.a.detail,2,48,24);attr(droplets.a.flow,4,48,32);
        gl.drawArrays(gl.TRIANGLES,0,obj.vertices);
        for(const loc of Object.values(droplets.a))gl.disableVertexAttribArray(loc);
      }
      if(macro&&!reduced.matches&&t>.10&&t<.82){
        macro({index:i,flight:t,cam,lip:f.lip,anchor:macroAnchor(f,t),background:targets[0].color,
          photo:obj.layers[1].image.tex,room:room.tex,width:canvas.width,height:canvas.height,time});
      }
      gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
      return true;
    }
    return {resize,draw(i,phase){
      const t=reduced.matches?0:smooth(.015,.905,phase);
      if(!drawScene(i,t,1))return false;
      const following=i+1<films.length;
      if(following&&phase>.48)scene(i+1);
      const blend=following&&!reduced.matches?smooth(.91,1.,phase):0;
      const dual=blend>0&&drawScene(i+1,0,2);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.depthMask(false);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
      if(dual){
        gl.useProgram(transition.p);bindTex(transition.u.before,targets[1].color);bindTex(transition.u.after,targets[2].color,1);
        gl.uniform1f(transition.u.amount,blend);gl.uniform1f(transition.u.aspect,canvas.width/canvas.height);
        gl.uniform2f(transition.u.direction,i%2?-.83:.83,i%3===0?.52:-.31);fullscreen(transition);
      }else{gl.useProgram(copy.p);bindTex(copy.u.frame,targets[1].color);fullscreen(copy);}
      return true;
    }};
  }

  // The recorded camera path uses the same scroll positions as the live
  // render. Coalesce seeks while the browser is decoding an earlier frame.
  const film=stage.querySelector('.noel-film');
  let filmTime=0,filmFailed=false,filmPrimed=false,usingFilm=false;
  function seekFilm(){
    if(!usingFilm||filmFailed||film.seeking||film.readyState<1)return;
    const seek=clamp(filmTime,0,Math.max(0,film.duration-.04));
    if(Number.isFinite(seek)&&Math.abs(film.currentTime-seek)>.034)film.currentTime=seek;
  }
  function drawFilm(p){
    usingFilm=true;
    filmTime=.4+19*clamp(p/end);
    if(filmFailed)return;
    if(!filmPrimed){filmPrimed=true;film.preload='auto';film.src=film.dataset.film;film.load();}
    const phase=p-Math.floor(p);
    const bias=p<1?(1-smooth(.10,.52,phase))*.19+smooth(.78,.93,phase)*.12:0;
    film.style.objectPosition=(50+100*bias).toFixed(1)+'% 50%';
    seekFilm();
  }
  function showFilm(){
    if(usingFilm&&!filmFailed&&film.readyState>=2){stage.classList.add('film-ready');seekFilm();}
  }
  film.addEventListener('loadedmetadata',seekFilm);
  film.addEventListener('loadeddata',showFilm);
  film.addEventListener('seeked',showFilm);
  film.addEventListener('error',()=>{filmFailed=true;stage.classList.remove('film-ready');});
  let gpu=null,top=0,travel=1,position=0,target=0,active=-1,previous=0,time=0;
  let visible=true,raf=0,aimX=0,aimY=0,tiltX=0,tiltY=0,scale=1,slow=0;
  const end=films.length-.035;
  function select(index){
    window.scrollTo({top:top+travel*(index+.035)/end,behavior:reduced.matches?'instant':'smooth'});
  }
  films.forEach((f,i)=>{
    const b=document.createElement('button');b.type='button';b.textContent=String(i+1).padStart(2,'0');
    b.setAttribute('aria-label',f.name);b.title=f.name;b.onclick=()=>select(i);nav.append(b);
  });
  function selection(i){
    if(i===active)return;active=i;count.textContent=String(i+1).padStart(2,'0');
    poster.src=assets.shots[i].still;poster.alt=films[i].name;
    Array.from(nav.children).forEach((b,j)=>b.setAttribute('aria-current',String(i===j)));
    next.classList.toggle('end',i===films.length-1);next.setAttribute('aria-label',i===films.length-1?'Vrati se na početak':'Sljedeći koktel');
  }
  next.onclick=()=>select((active+1)%films.length);
  function request(){if(!raf&&visible&&!document.hidden)raf=requestAnimationFrame(frame);}
  function scroll(){target=clamp((scrollY-top)/travel)*end;request();}
  function sizeBuffer(){
    const w=stage.clientWidth,h=stage.clientHeight;
    const dpr=Math.min(devicePixelRatio,1.55,Math.sqrt(2300000/(w*h)))*scale;
    canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr));
    gpu?.resize();
  }
  function resize(){top=section.getBoundingClientRect().top+scrollY;travel=Math.max(1,section.offsetHeight-stage.clientHeight);sizeBuffer();scroll();}
  function frame(now){
    raf=0;const dt=Math.min(.09,previous?(now-previous)/1000:0);previous=now;time+=dt;
    const k=1-Math.exp(-dt*13);position=reduced.matches?target:mix(position,target,k);
    if(Math.abs(position-target)<.00015)position=target;
    tiltX=reduced.matches?0:mix(tiltX,aimX,k);tiltY=reduced.matches?0:mix(tiltY,aimY,k);
    const i=Math.min(films.length-1,Math.floor(position)),phase=position-i;
    selection(Math.min(films.length-1,i+Number(!reduced.matches&&phase>.956)));
    const ready=gpu?.draw(i,phase);stage.classList.toggle('ready',Boolean(ready));
    if(!gpu&&!reduced.matches)drawFilm(position);
    else if(usingFilm){usingFilm=false;stage.classList.remove('film-ready');}
    if(gpu&&dt>.035)slow++;else slow=Math.max(0,slow-1);
    if(slow>30&&scale>.72){scale-=.14;slow=0;sizeBuffer();}
    if((!reduced.matches&&gpu)||position!==target)request();
  }
  stage.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;
    const r=stage.getBoundingClientRect();aimX=2*(e.clientX-r.left)/r.width-1;aimY=1-2*(e.clientY-r.top)/r.height;});
  stage.addEventListener('pointerleave',()=>{aimX=aimY=0;});
  stage.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();select(clamp(active+(e.key==='ArrowRight'?1:-1),0,films.length-1));}});
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();gpu=null;stage.classList.remove('ready');request();});
  function initialize(){try{gpu=renderer();resize();}catch(e){gpu=null;console.warn('Noel renderer:',e.message);}request();}
  canvas.addEventListener('webglcontextrestored',initialize);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;previous=0;request();}).observe(stage);
  new ResizeObserver(resize).observe(stage);addEventListener('scroll',scroll,{passive:true});
  document.addEventListener('visibilitychange',()=>{previous=0;request();});reduced.addEventListener('change',request);
  initialize();position=target;
})();
