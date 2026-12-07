/* A thin impact lamella grows from the actual photographed contact point.
   Its rim carries greater volume than its film. The holes follow strain
   along the sheet as the fluid separates into the surrounding ligaments. */
window.noelImpact = function createImpact(gl) {
  const TAU=Math.PI*2;
  const vertices=[],elements=[];
  const slices=144,rows=32;
  for(let j=0;j<=rows;j++)for(let i=0;i<=slices;i++){
    vertices.push(i/slices,j/rows);
    if(i<slices&&j<rows){
      const k=j*(slices+1)+i;elements.push(k,k+1,k+slices+1,k+1,k+slices+2,k+slices+1);
    }
  }
  function buf(target,data){const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data,gl.STATIC_DRAW);return b;}
  const grid=buf(gl.ARRAY_BUFFER,new Float32Array(vertices)),index=buf(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(elements));
  const program=gl.createProgram();
  const v=`
    attribute vec2 parameter;
    uniform vec3 lip,eye,right,up,forward;uniform vec4 shape;
    uniform float t,focal,aspect,shift,seed;
    varying vec3 normal,incident;varying vec2 coord;varying float weight,thick;
    vec3 surface(vec2 uv) {
      float p=uv.y;float a=shape.z+uv.x*shape.w;
      float age=smoothstep(.01,.48,t);
      float fall=smoothstep(.52,.81,t);
      float n=.5*sin(a*5.+seed)+.26*sin(a*9.-1.1*t)+.18*sin(a*17.+seed*2.);
      float petals=pow(max(0.,cos(a*7.+seed+.42*sin(a*4.))),4.);
      float height=shape.y*(.55+.25*n+.35*petals);
      float rad=shape.x*(.10+.59*age+.19*fall+p*(.10+.29*age)+p*p*(.07+.06*n));
      float rip=.012*sin(a*21.+p*11.+seed)*sin(3.14159*p)*age;
      rad+=shape.x*(n*.13*p+rip)*age;
      float y=height*age*(p*(1.45-.43*p))*(1.-.78*fall)-shape.y*fall*p*p*.24;
      y+=shape.y*.10*sin(a*3.+seed)*p*p;
      return lip+vec3(rad*cos(a),y,rad*sin(a)*.76);
    }
    void main(){
      coord=parameter;
      vec3 p=surface(coord);float eps=.001;
      vec3 du=surface(coord+vec2(eps,0))-surface(coord-vec2(eps,0));
      vec3 dv=surface(coord+vec2(0,eps))-surface(coord-vec2(0,eps));
      normal=normalize(cross(du,dv));incident=normalize(p-eye);
      float side=shape.w>6.2?1.:smoothstep(0.,.10,coord.x)*(1.-smoothstep(.88,1.,coord.x));
      weight=side*smoothstep(.018,.19,t)*(1.-smoothstep(.53,.82,t));
      thick=.16+pow(coord.y,14.)*.67+.22*pow(1.-coord.y,4.);
      vec3 d=p-eye;float z=dot(d,forward);
      gl_Position=vec4(dot(d,right)*focal/aspect+shift*z,dot(d,up)*focal,1.00161*z-.080065,z);
    }`;
  const f=`
    precision highp float;uniform sampler2D image;uniform vec2 size;uniform vec3 right,up;
    uniform float t,seed;varying vec3 normal,incident;varying vec2 coord;varying float weight,thick;
    float hash(vec2 p){return fract(sin(dot(p,vec2(17.16,91.87)))*32721.231);}
    void main(){
      vec2 cell=coord*vec2(28.,4.);vec2 id=floor(cell);
      vec2 c=(fract(cell)-.5)-(vec2(hash(id+seed),hash(id+seed+8.))-.5)*.45;
      float r=length(c*vec2(1.05,1.35));
      float slit=.26*smoothstep(.17,.55,t)*smoothstep(.23,.82,coord.y)*(.50+hash(id+1.));
      float tear=mix(1.,smoothstep(slit-.012,slit+.035,r),smoothstep(.0,.015,slit));
      if(weight*tear<.004)discard;
      vec3 n=faceforward(normalize(normal),incident,normalize(normal));
      vec3 reflected=reflect(incident,n);
      float viewCos=clamp(-dot(incident,n),0.,1.),F=.022+.978*pow(1.-viewCos,5.);
      vec2 bend=vec2(dot(n,right),dot(n,up));
      vec2 uv=gl_FragCoord.xy/size;
      vec2 displace=bend*(.005+.031*thick)*(1.-viewCos*.5);
      vec3 transmitted=texture2D(image,clamp(uv+displace,.001,.999)).rgb;
      float rib=pow(coord.y,19.)+.45*(1.-smoothstep(.015,.055,abs(r-slit)))*step(.03,slit);
      float softbox=exp(-19.*pow(reflected.x+.58,2.)-5.*pow(reflected.y-.62,2.));
      float filament=exp(-100.*pow(reflected.x-.52,2.)-3.*pow(reflected.y-.40,2.));
      vec3 spec=vec3(1.,.89,.71)*(softbox*.51+filament*.48);
      vec3 col=transmitted*(.98-.17*F-.08*thick)+spec*(.19+.65*F+.41*rib);
      float opacity=weight*tear*clamp(.24+.44*F+.22*thick+.12*rib,0.,.88);
      gl_FragColor=vec4(col,opacity);
    }`;
  for(const [kind,source] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
    const sh=gl.createShader(kind);gl.shaderSource(sh,source);gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));gl.attachShader(program,sh);gl.deleteShader(sh);
  }
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  const u={};for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++){const n=gl.getActiveUniform(program,i).name;u[n]=gl.getUniformLocation(program,n);}
  const attrib=gl.getAttribLocation(program,'parameter');
  const shapes=[[.57,.59,-.57,TAU],[.15,.22,.85,4.0],null,[.83,.57,-.58,3.98],[.45,.32,-1.7,2.22],[.69,.35,.12,3.06],null];
  return function draw(i,t,cam,lip,texture,w,h){
    const shape=shapes[i];
    if(!shape||t<=.018||t>=.82)return;
    gl.useProgram(program);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(u.image,0);
    for(const k of ['eye','forward','right','up'])gl.uniform3fv(u[k],cam[k]);
    gl.uniform1f(u.t,t);gl.uniform1f(u.focal,cam.focal);gl.uniform1f(u.aspect,w/h);gl.uniform1f(u.shift,cam.handFraming);
    gl.uniform2f(u.size,w,h);gl.uniform4fv(u.shape,shape);
    gl.bindBuffer(gl.ARRAY_BUFFER,grid);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);gl.enableVertexAttribArray(attrib);gl.vertexAttribPointer(attrib,2,gl.FLOAT,false,0,0);
    gl.enable(gl.DEPTH_TEST);gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    const copies=i===1?3:1;
    for(let n=0;n<copies;n++){
      const a=n*TAU/3.;gl.uniform3f(u.lip,lip[0]+(copies===3?.17*Math.cos(a):0),lip[1]+.025,lip[2]+(copies===3?.11*Math.sin(a):0));
      gl.uniform1f(u.seed,(i+1)*1.62+n);gl.drawElements(gl.TRIANGLES,elements.length,gl.UNSIGNED_SHORT,0);
    }
    gl.disableVertexAttribArray(attrib);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
  };
};
