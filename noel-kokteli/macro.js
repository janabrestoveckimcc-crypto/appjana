/* Close-focus optical studies for Noel Street.
   All transmitted light comes from the immutable, currently rendered scene.
   Local silhouettes and the two photographed garnishes have separate meshes. */
window.noelMacro = function noelMacro(gl) {
  const TAU = Math.PI * 2;
  const clamp = (x, lo=0, hi=1) => Math.max(lo, Math.min(hi,x));
  const ease = (lo,hi,x) => {const t=clamp((x-lo)/(hi-lo));return t*t*(3-2*t);};
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const sub = (a,b) => a.map((v,i)=>v-b[i]);
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const normal = a => {const h=Math.hypot(...a)||1;return a.map(v=>v/h);};
  const lerp = (a,b,t) => a.map((v,i)=>v+(b[i]-v)*t);

  function upload(vertices,indices) {
    const vbo=gl.createBuffer(),ibo=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
    return {vbo,ibo,count:indices.length};
  }

  function skin(surface, slices=56, rings=48) {
    const vertices=[],indices=[];
    for(let j=0;j<=rings;j++)for(let i=0;i<=slices;i++){
      const u=i/slices,t=j/rings,eps=.0003;
      const p=surface(u,t);
      const du=sub(surface(u+eps,clamp(t,.001,.999)),surface(u-eps,clamp(t,.001,.999)));
      const dv=sub(surface(u,clamp(t+eps)),surface(u,clamp(t-eps)));
      vertices.push(...p,...normal(cross(du,dv)),u,t);
    }
    for(let j=0;j<rings;j++)for(let i=0;i<slices;i++){
      const a=j*(slices+1)+i,b=a+1,c=a+slices+1,d=c+1;
      indices.push(a,b,c,b,d,c);
    }
    return upload(vertices,indices);
  }

  function drop(u,t) {
    const a=TAU*u,b=Math.PI*t;
    const r=Math.sin(b)*(.69+.19*t+.065*Math.sin(a*3+b*2.7)*Math.sin(b));
    return [r*Math.sin(a)+.11*t*t,1.02*Math.cos(Math.PI*(1-t)),r*Math.cos(a)];
  }
  // Rayleigh breakup leaves beads linked by a fine thread. Its cross
  // section stays round, even where it is being stretched.
  function ligament(u,t){
    const a=TAU*u,cap=Math.pow(Math.max(0,Math.sin(t*Math.PI)),.54);
    const head=.55*Math.exp(-Math.pow((t-.83)/.116,2));
    const tail=.26*Math.exp(-Math.pow((t-.14)/.094,2));
    const radius=cap*(.027+head+tail)*(1.+.087*Math.sin(a*3.+t*5.));
    const y=.18*Math.sin(t*5.13)-.04*t,z=.18*Math.sin(t*3.93)-.06;
    return [(t-.5)*2.,y+radius*Math.cos(a),z+radius*Math.sin(a)*(.92+.08*t)];
  }
  function wetIce(u,t,chip){
    const a=TAU*u,b=Math.PI*t;
    const d=[Math.sin(b)*Math.sin(a),-Math.cos(b),Math.sin(b)*Math.cos(a)];
    // Rounded cuboid eroded by tilted fracture planes. Different corner radii
    // and slow face undulation give each specular reflection its own contour.
    const n=chip?4.7:6.5;
    let bound=Math.pow(d.reduce((sum,c)=>sum+Math.pow(Math.abs(c),n),0),1/n);
    const planes=chip?[[.18,.88,.40,.73],[-.65,-.18,.79,.80],[.74,-.64,.18,.88],[-.80,.44,-.43,.93]]:
                      [[.71,.56,.42,1.13],[-.62,.76,.53,1.19],[.71,-.58,-.38,1.18]];
    for(const [x,y,z,offset] of planes)bound=Math.max(bound,(x*d[0]+y*d[1]+z*d[2])/offset);
    const m=(1+.024*Math.sin(4.4*d[0]+2.7*d[2])*Math.cos(3.2*d[1])+.015*d[0]*d[1])/bound;
    return [d[0]*m+.074*d[1]*d[2],d[1]*m*(1.-.085*d[0]),d[2]*m*(1.-.073*d[1])];
  }
  const bead=skin(drop,28,30),thread=skin(ligament,30,74);
  const ice=skin((u,t)=>wetIce(u,t,false),92,64),chip=skin((u,t)=>wetIce(u,t,true),90,62);
  const meshes=[thread,thread,null,ice,thread,chip,null];
  const bubble=bead;
  function compile(kind,source) {
    const shader=gl.createShader(kind);gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    return shader;
  }
  const vertex=compile(gl.VERTEX_SHADER,`
    attribute vec3 localPos,localNormal;attribute vec2 localUV;
    uniform mat3 objectBasis;uniform vec3 center,extent,eye,forward,right,up;
    uniform float focal,aspect,shift;
    varying vec3 local,wp,wn;varying vec2 uv;
    void main(){
      local=localPos;uv=localUV;wp=center+objectBasis*(extent*localPos);
      wn=normalize(objectBasis*(localNormal/extent));
      vec3 d=wp-eye;vec3 v=vec3(dot(d,right),dot(d,up),dot(d,forward));
      gl_Position=vec4(v.x*focal/aspect+shift*v.z,v.y*focal,1.00161*v.z-.080065,v.z);
    }`);
  const fragment=compile(gl.FRAGMENT_SHADER,`
    precision highp float;uniform sampler2D sceneTex,photoTex,roomTex;
    uniform mat3 objectBasis;uniform vec3 extent,eye,right,up,forward;
    uniform vec2 resolution;uniform float material,alpha,focal,aspect;
    varying vec3 local,wp,wn;varying vec2 uv;
    float hash(vec2 p){return fract(sin(dot(p,vec2(131.3,287.9)))*32486.651);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
    vec3 srgb(vec3 x){return x*x;}
    vec3 unitLocal(vec3 ray){return vec3(dot(ray,objectBasis[0]),dot(ray,objectBasis[1]),dot(ray,objectBasis[2]));}
    vec3 env(vec3 ray){
      vec2 uv=vec2(.51+.45*ray.x,.49-.43*ray.y);return srgb(texture2D(roomTex,uv).rgb);
    }
    float pore(vec2 p){
      vec2 id=floor(p);vec2 q=fract(p)-.5-(vec2(hash(id),hash(id+4.7))-.5)*.51;
      return exp(-dot(q,q)*57.)*(.23+.77*hash(id+1.1));
    }
    float crack(vec3 p,float seed){
      vec2 v=vec2(p.x*.62+p.z*.55,p.y*.78+p.z*.21);
      float bend=noise(v*6.+seed)*.10+noise(v*21.+seed)*.016;
      float fissure=abs(v.y+v.x*.72+bend-.15*seed);
      float fork=abs(v.y-v.x*.29+bend*.36+.03*seed);
      float fin=(1.-smoothstep(.002,.021,fissure))+.45*(1.-smoothstep(.001,.010,fork))*smoothstep(-.2,.39,v.x);
      return fin*smoothstep(.04,.31,noise(v*8.+seed));
    }
    void main(){
      vec3 n=normalize(wn),incident=normalize(wp-eye);
      if(material==3.||material==5.){
        vec2 wetUV=vec2(local.x+.46*local.z,local.y+.35*local.z);
        vec2 ripple=vec2(noise(wetUV*9.7+.23)-.5,noise(wetUV*13.4-5.3)-.5);
        n=normalize(n+objectBasis*vec3(ripple*.11,(noise(wetUV*21.)-.5)*.043));
      }
      float cosine=max(.001,-dot(incident,n));
      vec3 refl=reflect(incident,n);
      vec3 stripA=normalize(vec3(-.66,.35,.72)), stripB=normalize(vec3(.43,.58,.68));
      float key=exp(-92.*pow(refl.x-stripA.x,2.)-7.*pow(refl.y-stripA.y,2.))*smoothstep(-.10,.60,refl.z);
      float thin=exp(-1360.*pow(refl.x-stripB.x,2.)-6.*pow(refl.y-stripB.y,2.))*smoothstep(-.08,.64,refl.z);
      float edgeKey=key*.65+thin*.39;
      vec3 radiance;
      {
        bool ice=material==3.||material==5.;
        float ior=ice?1.309:1.333;
        vec3 inside=refract(incident,n,1./ior),exitRay=inside;
        vec3 localRay=unitLocal(inside)/extent;float thickness;
        float fracture=0.,bubbles=0.;vec3 exitN=-n;
        if(ice){
          // Distance to the opposite slab is evaluated in crystal space,
          // including rotation and nonuniform shape. Refraction then crosses
          // the opposite face; total internal reflection reuses the room light.
          vec3 farSide=sign(localRay);
          vec3 times=(farSide-local)/mix(vec3(.00001),localRay,step(vec3(.00001),abs(localRay)));
          thickness=max(.0,min(times.x,min(times.y,times.z)));
          vec3 face=times.x<=times.y&&times.x<=times.z?vec3(farSide.x,0,0):times.y<=times.z?vec3(0,farSide.y,0):vec3(0,0,farSide.z);
          exitN=normalize(objectBasis*face);
          vec3 travel=localRay*thickness;
          fracture=crack(local+travel*.32,.7)+.65*crack(local+travel*.67,-1.2)+.32*crack(local+travel*.54,2.1);
          // Tiny pockets of air, varying in depth. Projecting each onto the
          // transmitted ray makes it shift underneath the wet front surface.
          for(int k=0;k<8;k++){
            float id=float(k);
            vec3 c=vec3(-.44+.13*id+.086*sin(id*3.1),-.32+.070*id+.09*cos(id*1.9),.43-.12*id+.16*sin(id*2.7));
            vec3 dist=local+travel*clamp(dot(c-local,travel)/max(.0001,dot(travel,travel)),0.,1.)-c;
            float radius=.019+.019*fract(id*.331+.73),d=length(dist)/radius;
            bubbles+=smoothstep(.20,.47,d)*(1.-smoothstep(.64,1.1,d))*(.31+.46*max(.0,-dist.y/radius));
          }
        }else{
          thickness=max(.006,2.*(.08+cosine)*length(extent)*.45);
          if(material==4.)thickness*=.36;
          if(material==0.)thickness*=.65;
          exitN=normalize(n+inside*max(.08,-2.*dot(inside,n)));
        }
        exitRay=refract(inside,-exitN,ior);
        float cosineExit=dot(inside,exitN);
        float critical=1.-ior*ior*(1.-cosineExit*cosineExit);
        float tir=1.-smoothstep(-.075,.088,critical);
        if(dot(exitRay,exitRay)<.001)exitRay=reflect(inside,exitN);
        vec2 screen=gl_FragCoord.xy/resolution;
        vec2 angular=vec2(dot(exitRay,right),dot(exitRay,up))/max(.35,dot(exitRay,forward))-
                     vec2(dot(incident,right),dot(incident,up))/max(.35,dot(incident,forward));
        float distanceEye=length(wp-eye);
        float gap=clamp((.36+thickness)/(distanceEye+.3),.08,.56);
        vec2 displacement=angular*vec2(1./aspect,1.)*focal*.5*gap;
        displacement=clamp(displacement,vec2(-.15),vec2(.15));
        vec2 refracted=clamp(screen+displacement,.002,.998);
        vec3 straight=srgb(texture2D(sceneTex,screen).rgb);
        vec3 through=mix(straight,srgb(texture2D(sceneTex,refracted).rgb),ice?.58:.62);
        if(ice){
          vec3 nearColor=srgb(texture2D(sceneTex,clamp(refracted+vec2(.016,-.009),.002,.998)).rgb);
          through=mix(through,nearColor,clamp(fracture*.65,0.,.78));
          through=mix(through,.63*straight+.37*env(exitRay)+vec3(.009,.011,.014),tir*.26);
        }
        vec3 absorption=material==0.?vec3(.29,.83,2.7):
                        material==1.?vec3(.63,3.4,6.1):
                        material==4.?vec3(.44,3.9,2.9):vec3(.145,.076,.056);
        vec3 color=through*exp(-absorption*thickness);
        float f0=pow((ior-1.)/(ior+1.),2.);
        float fres=f0+(1.-f0)*pow(1.-cosine,5.);
        radiance=mix(color,env(refl),fres);
        radiance+=vec3(1.,.89,.71)*edgeKey*(.28+fres*.75);
        if(ice){
          float lightIn=dot(normalize(vec3(.58,.68,.44)),-inside);
          radiance+=vec3(.81,.87,.90)*(fracture*(.12+.26*abs(lightIn))+bubbles*.24);
          radiance=mix(radiance,straight,.13);
          float melt=.5+.5*noise(local.xy*23.+local.z*6.);
          vec2 facets=material==3.?vec2(.457,.556):vec2(.492,.654);
          vec2 uvDetail=facets+vec2(local.x+.33*local.z,local.y)*vec2(.117,.044);
          vec3 a=texture2D(photoTex,uvDetail).rgb,b=texture2D(photoTex,uvDetail+vec2(.003,.002)).rgb;
          float scratch=clamp(dot(a-b,vec3(.39,.48,.13)),-.12,.18);
          radiance*=1.+scratch*1.6;
          radiance+=vec3(.008,.010,.012)*melt*(.4+.6*cosine);
          radiance+=vec3(.17,.18,.18)*max(.0,scratch)*(1.-cosine*.53);
          radiance+=.14*pow(1.-cosine,2.4)*vec3(.86,.86,.78);
        }else{
          vec3 glow=material==4.?vec3(.30,.019,.016):material==1.?vec3(.185,.049,.008):vec3(.21,.105,.032);
          radiance+=glow*(1.-exp(-thickness*2.1))*(.23+.40*pow(1.-cosine,2.));
        }
      }
      gl_FragColor=vec4(sqrt(clamp(radiance,0.,1.)),alpha*(material==3.||material==5.?.80:.86));
    }`);
  const program=gl.createProgram();gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);
  gl.deleteShader(vertex);gl.deleteShader(fragment);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  const u={},a={};
  for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++){
    const name=gl.getActiveUniform(program,i).name;u[name]=gl.getUniformLocation(program,name);
  }
  for(const name of ['localPos','localNormal','localUV'])a[name]=gl.getAttribLocation(program,name);
  // Zest oil atomizes in a short directed fan. The powder over the last
  // foam cap drifts upwards in irregular, denser islands. Both are shot
  // through the one still, so their tint follows the actual photographed rim.
  const moteVertex=compile(gl.VERTEX_SHADER,`
    attribute vec3 offset;attribute vec2 corner;attribute vec3 seed;
    uniform vec3 center,eye,forward,right,up;uniform float focal,aspect,shift,flight,material;
    varying vec2 q,imageUV;varying float tone,coc;
    void main(){
      bool spice=material>5.;
      float phase=seed.z*6.283;
      vec3 flow=offset*(.63+.68*flight);
      flow.y+=spice?flight*(.20+seed.y*.25):sin(flight*3.1416)*.059;
      flow.x+=sin(phase+flight*3.3)*(.010+.021*seed.y);
      vec3 p=center+flow;
      vec3 d=p-eye;
      vec3 v=vec3(dot(d,right),dot(d,up),dot(d,forward));
      float size=seed.x;
      float angle=phase+flight*(spice?.68:.27);
      float c=cos(angle),s=sin(angle);vec2 xy=corner*vec2(spice?.83:.79,spice?1.38:1.55);
      v.xy+=mat2(c,s,-s,c)*xy*size;
      gl_Position=vec4(v.x*focal/aspect+shift*v.z,v.y*focal,1.00161*v.z-.080065,v.z);
      q=corner;tone=seed.z;coc=smoothstep(.07,.59,abs(dot(flow,forward)));
      imageUV=spice?vec2(.570+(seed.y-.5)*.043,.444+(seed.z-.5)*.049):vec2(.648+(seed.y-.5)*.074,.372+(seed.z-.5)*.018);
    }`);
  const moteFragment=compile(gl.FRAGMENT_SHADER,`
    precision highp float;uniform sampler2D sceneTex,photoTex;uniform vec2 resolution;uniform float alpha,material;
    varying vec2 q,imageUV;varying float tone,coc;
    void main(){
      bool spice=material>5.;
      vec2 v=q;v.x+=.12*(1.-v.y*v.y)*(tone-.4);float r=dot(v,v);
      float shell=1.+(spice?.17:.05)*sin(3.*atan(v.y,v.x)+tone*5.);
      if(r>shell)discard;
      float edge=(1.-smoothstep(.48-.26*coc,shell,r))*alpha;
      vec3 samplePhoto=texture2D(photoTex,imageUV).rgb;
      float z=sqrt(max(.0,1.-r));vec3 n=normalize(vec3(v,z));
      float gleam=pow(max(.0,dot(n,normalize(vec3(-.55,.47,.66)))),17.);
      vec3 color;
      if(spice){
        vec3 alternate=texture2D(photoTex,imageUV+vec2(.004,.003)).rgb;
        vec3 powder=min(samplePhoto,alternate)*vec3(.90,.59,.35);
        color=powder*(.68+.46*dot(n,normalize(vec3(-.48,.63,.61))))+vec3(.22,.15,.057)*gleam;
        edge*=.74;
      }else{
        vec2 screen=gl_FragCoord.xy/resolution;
        vec2 bend=-q*vec2(resolution.y/resolution.x,1.)*.018;
        vec3 through=texture2D(sceneTex,clamp(screen+bend,.002,.998)).rgb;
        color=mix(through,samplePhoto,.11+.11*pow(1.-z,2.));
        color+=vec3(.97,.87,.59)*gleam*.79;
        edge*=.87;
      }
      gl_FragColor=vec4(color,edge*(1.-coc*.34));
    }`);
  const moteProgram=gl.createProgram();gl.attachShader(moteProgram,moteVertex);gl.attachShader(moteProgram,moteFragment);gl.linkProgram(moteProgram);
  gl.deleteShader(moteVertex);gl.deleteShader(moteFragment);
  if(!gl.getProgramParameter(moteProgram,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(moteProgram));
  const mu={},ma={};
  for(let i=0;i<gl.getProgramParameter(moteProgram,gl.ACTIVE_UNIFORMS);i++){
    const name=gl.getActiveUniform(moteProgram,i).name;mu[name]=gl.getUniformLocation(moteProgram,name);
  }
  for(const name of ['offset','corner','seed'])ma[name]=gl.getAttribLocation(moteProgram,name);
  function seedMotes(spice){
    let state=spice?57103:72498;
    const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    const data=[],corners=[[-1,-1],[1,-1],[-1,1],[-1,1],[1,-1],[1,1]];
    const count=spice?95:77;
    for(let i=0;i<count;i++){
      const branch=i%4,t=rand(),distance=(.13+rand()*.63)*t,angle=(branch-1.6)*.32;
      const scatter=(rand()-.5)*(.055+distance*.21);
      const x=spice?(branch-1.5)*.074*t+scatter*1.6:(distance-.21)*Math.cos(angle)+scatter;
      const y=spice?distance-.255:(distance-.16)*Math.sin(angle)+.55*distance+scatter;
      const z=(rand()-.5)*(.041+distance*.63);
      const radius=spice?.0018+Math.pow(rand(),3.)*.009:.0024+Math.pow(rand(),3.)*.014;
      const ySeed=rand(),w=rand();
      for(const [cx,cy] of corners)data.push(x,y,z,cx,cy,radius,ySeed,w);
    }
    const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    return {b,count:count*6};
  }
  const motes=[seedMotes(false),seedMotes(true)];
  function drawMotes(index,flight,cam,anchor,background,photo,width,height,alpha){
    const cloud=motes[index===6?1:0];
    gl.useProgram(moteProgram);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    for(const name of ['eye','forward','right','up'])gl.uniform3fv(mu[name],cam[name]);
    gl.uniform3fv(mu.center,anchor);gl.uniform1f(mu.flight,flight);gl.uniform1f(mu.alpha,alpha);gl.uniform1f(mu.material,index);
    gl.uniform1f(mu.focal,cam.focal);gl.uniform1f(mu.aspect,width/height);gl.uniform1f(mu.shift,cam.handFraming||0);gl.uniform2f(mu.resolution,width,height);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,background);gl.uniform1i(mu.sceneTex,0);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,photo);gl.uniform1i(mu.photoTex,1);
    gl.bindBuffer(gl.ARRAY_BUFFER,cloud.b);
    for(const [name,n,k] of [['offset',3,0],['corner',2,12],['seed',3,20]]){
      gl.enableVertexAttribArray(ma[name]);gl.vertexAttribPointer(ma[name],n,gl.FLOAT,false,32,k);
    }
    gl.drawArrays(gl.TRIANGLES,0,cloud.count);
    Object.values(ma).forEach(i=>gl.disableVertexAttribArray(i));gl.activeTexture(gl.TEXTURE0);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
  }
  // Column-major rotation matrix, mapping crystal axes into world axes.
  function basis(rx,ry,rz) {
    const x=Math.cos(rx),s=Math.sin(rx),y=Math.cos(ry),t=Math.sin(ry),z=Math.cos(rz),v=Math.sin(rz);
    return [y*z,y*v,-t,s*t*z-x*v,s*t*v+x*z,s*y,x*t*z+s*v,x*t*v-s*z,x*y];
  }
  const shapeScale=[
    [.249,.210,.193],[.196,.237,.206],[0,0,0],[.202,.184,.174],
    [.255,.206,.191],[.226,.115,.159],[0,0,0]
  ];
  const orientation=[
    [-.18,.32,.38],[.13,.37,-.25],[.18,-.34,.34],[-.34,.56,.26],
    [.26,-.43,-.25],[-.33,.60,-.34],[-.34,.39,-.31]
  ];
  return function draw({index,flight,cam,lip,anchor,background,photo,room,width,height}) {
    if(flight<=.10||flight>=.82)return;
    const reveal=ease(.10,.31,flight)*(1-ease(.62,.82,flight));
    const alpha=ease(.0,.48,reveal);
    if(alpha<.005)return;
    if(index===2||index===6){drawMotes(index,flight,cam,anchor,background,photo,width,height,alpha);return;}
    const scale=.54+.46*reveal, spin=ease(.15,.76,flight)-.5;
    const angles=orientation[index].map((v,i)=>v+spin*[.23,.99,.33][i]);
    const objectBasis=basis(...angles);
    gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.depthMask(false);gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    for(const name of ['eye','forward','right','up'])gl.uniform3fv(u[name],cam[name]);
    gl.uniform1f(u.focal,cam.focal);gl.uniform1f(u.aspect,width/height);gl.uniform1f(u.shift,cam.handFraming||0);
    gl.uniform2f(u.resolution,width,height);gl.uniform1f(u.alpha,alpha);
    const textures=[[u.sceneTex,background],[u.photoTex,photo],[u.roomTex,room]];
    textures.forEach(([location,tex],i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(location,i);});
    function render(mesh,center,dims,material,b) {
      gl.uniform3fv(u.center,center);gl.uniform3fv(u.extent,dims);gl.uniform1f(u.material,material);gl.uniformMatrix3fv(u.objectBasis,false,b);
      gl.bindBuffer(gl.ARRAY_BUFFER,mesh.vbo);
      for(const [name,count,offset] of [['localPos',3,0],['localNormal',3,12],['localUV',2,24]]){
        gl.enableVertexAttribArray(a[name]);gl.vertexAttribPointer(a[name],count,gl.FLOAT,false,32,offset);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.ibo);
      gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0);
    }
    const dims=shapeScale[index].map(v=>v*scale);
    // Detached remnants keep the same exposure and drift as their parent.
    // The subject itself always stays at the camera's authored focus anchor.
    if(index===0||index===1||index===4){
      const offsets=[[.25,.04,-.045],[.29,.047,-.053],[.324,.031,-.052],[.36,.015,-.03],[-.235,-.015,.009],[-.267,-.037,.018]];
      const sizes=[.039,.014,.025,.009,.020,.008];
      offsets.forEach(([dx,dy,dz],i)=>{
        const travel=.80+flight*.51;
        const d=[dx,dy,dz];
        const child=anchor.map((v,k)=>v+travel*(objectBasis[k]*d[0]+objectBasis[k+3]*d[1]+objectBasis[k+6]*d[2]));
        const r=sizes[i]*scale;
        render(bubble,child,[r,r*(1.09+.18*flight),r],index,basis(.2,.3,-1.12));
      });
    }
    render(meshes[index],anchor,dims,index,objectBasis);
    Object.values(a).forEach(loc=>gl.disableVertexAttribArray(loc));
    gl.activeTexture(gl.TEXTURE0);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
  };
};
