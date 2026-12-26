// Embedded GLB renderer. Lengths in the local camera and studio are in mm.
const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl2',{antialias:true,alpha:true,premultipliedAlpha:true,preserveDrawingBuffer:true});
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const pi=Math.PI,rad=pi/180,clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),mix=(a,b,k)=>a+(b-a)*k;
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0),plus=(...p)=>p.reduce((a,b)=>a.map((x,i)=>x+b[i])),mul=(v,s)=>v.map(x=>x*s),sub=(a,b)=>plus(a,mul(b,-1));
const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uv;
layout(location=3) in vec4 tangent;
layout(location=4) in vec4 ao;
uniform mat3 basis;
uniform vec3 eye;
uniform vec2 lens;
uniform float swing;
uniform float handle;
out vec3 p,n;
out vec2 coord;
out vec4 tn;
out float occ;
void main(){
 float a=swing*handle,ca=cos(a),sa=sin(a);
 mat3 turn=mat3(1.,0.,0.,0.,ca,-sa,0.,sa,ca);
 p=turn*pos*1000.+vec3(0.,70.*handle,0.);
 // The shoulder of the strap flexes slightly as the bail rotates past the leather rim.
 float s=1000.*pos.y;
 p.x+=sign(p.x)*10.5*sa*sa*smoothstep(24.,57.,s)*(1.-smoothstep(57.,100.,s));
 vec3 q=(p-eye)*basis;
 float w=-q.z;
 gl_Position=vec4(q.xy*lens,1.02020202*w-20.20202,w);
 n=turn*normal;coord=uv;tn=vec4(turn*tangent.xyz,tangent.w);occ=ao.r;
}`;
const fragment=`#version 300 es
precision highp float;
in vec3 p,n;
in vec4 tn;
in vec2 coord;
in float occ;
uniform mat3 basis;
uniform vec3 eye;
uniform float night;
uniform vec3 albedo;
uniform vec4 props;
uniform int kind;
uniform sampler2D texColor,texNormal,texMR;
out vec4 frag;
float sat(float a){return clamp(a,0.,1.);}
float s2(float a){return a*a;}
float s5(float a){return a*a*a*a*a;}
vec3 norm(vec3 a){return a*inversesqrt(max(.00001,dot(a,a)));}
float lobe(vec3 v,vec3 center,float a,float b,float blur){
 vec3 z=normalize(center);vec3 x=normalize(cross(z,vec3(0.,1.,0.)));vec3 y=cross(x,z);
 vec2 q=abs(vec2(dot(v,x),dot(v,y)))/max(.0001,dot(v,z));
 q-=vec2(a,b);float dist=max(q.x,q.y);
 return smoothstep(-blur,blur,-dist)*smoothstep(0.,.06,dot(v,z));
}
vec3 studio(vec3 r,float rough){
 float f=.022+rough*rough*2.1;
 vec3 sky=mix(vec3(.10,.082,.065),vec3(.54,.60,.71),.5+.5*r.y);
 sky=mix(sky,vec3(.88,.79,.64),1.-smoothstep(-.5,-.13,r.y));
 sky*=.48+.52*smoothstep(.04,.31,abs(r.y+.08));
 vec3 key=vec3(1.,.886,.751);
 vec3 rim=vec3(.78,.88,1.);
 sky+=key*(3.70*lobe(r,vec3(-.86,.93,.40),.53,.98,f)+2.45*lobe(r,vec3(.08,1.,-.23),.76,.32,f));
 sky+=rim*(4.1*lobe(r,vec3(.97,.35,-.61),.19,1.18,f)+1.15*lobe(r,vec3(.91,.25,.4),.145,.83,f));
 sky+=key*(2.1*lobe(r,vec3(-.6,.18,-.84),.26,.73,f)+.64*lobe(r,vec3(-.52,.14,.98),.46,.64,f));
 return sky;
}
float grain(vec3 a){
 vec3 p3=fract(a*vec3(.1031,.1030,.0973));p3+=dot(p3,p3.yxz+33.33);return fract((p3.x+p3.y)*p3.z);
}
vec3 film(vec3 c){vec3 a=max(c-.70,vec3(0));return min(c,vec3(.70))+.30*(1.-exp(-a/.30));}
float ggx(vec3 n,vec3 v,vec3 l,float rough){
 vec3 h=norm(v+l);float nh=sat(dot(n,h)),nv=max(.1,dot(n,v)),nl=sat(dot(n,l));
 float a=rough*rough;
 float k=s2(rough+1.)*.125;
 float d=a*a/max(.00001,3.14159*s2(nh*nh*(a*a-1.)+1.));
 return d*.25*nl/((nv*(1.-k)+k)*(nl*(1.-k)+k));
}
void main(){
 vec3 V=norm(eye-p),N=norm(n);
 float ao=occ,m=props.x,rough=props.y;
 vec3 base=albedo;
 if(kind==1||kind==2){
  base*=pow(texture(texColor,coord).rgb,vec3(2.2));
  vec3 delta=texture(texNormal,coord).xyz*2.-1.;
  vec3 T=norm(tn.xyz-N*dot(N,tn.xyz));
  N=norm(N+(kind==2?1.38:1.)*props.z*(T*delta.x+cross(N,T)*tn.w*delta.y));
  if(kind==1){
   vec3 mr=texture(texMR,coord).rgb;
   m=mr.b;rough=mr.g;
  }
 }
 vec3 L=normalize(basis*vec3(-.66,1.08,.72));
 vec3 L2=normalize(basis*vec3(.95,.6,-.76));
 vec3 L3=normalize(basis*vec3(.42,.34,.82));
 float nv=sat(dot(N,V)),nl=sat(dot(N,L)),rim=sat(dot(N,L2)),fill=sat(dot(N,L3));
 vec3 R=reflect(-V,N),ray=R*basis;
 float up=.5+.5*N.y;
 float ground=1.-.27*(1.-smoothstep(-7.,36.,p.y))*smoothstep(-.02,.23,basis[2].y);
 vec3 key=mix(vec3(1.,.963,.89),vec3(1.07,.909,.72),night);
 vec3 cool=mix(vec3(.88,.945,1.),vec3(.68,.83,1.1),night);
 vec3 irradiance=(.38+.22*up)*mix(vec3(.965,.99,1.),vec3(.84,.85,.97),night);
 irradiance+=.64*nl*key+(.24*fill+.47*rim)*cool;
 float f=s5(1.-nv);
 vec3 spec=studio(ray,rough);
 vec3 c;
 if(kind==1){
  float silk=smoothstep(.006,.27,max(max(base.r,base.b),base.g));
  float shimmer=pow(sat(dot(norm(V+L),N)),11.);
  float edge=pow(1.-nv,3.);
  float reflection=.18+.56*sat(spec.r*.46)+.37*shimmer;
  vec3 sparkle=base*m*(spec*.24+vec3(reflection));
  c=base*irradiance*(1.03-.47*m)+sparkle*.78;
  c+=vec3(.0021,.00225,.0035)*(.65+.65*nl)+(.028+.055*silk)*edge*cool;
  c+=silk*vec3(.014,.016,.019)*(.15+.86*shimmer);
  c+=vec3(.034,.028,.022)*m*ggx(N,V,L,max(.38,rough));
  if (abs(p.x)<70. && p.y>96.) c*=1.-.24*exp(-s2((p.z-3.)/12.))*sat((p.y-96.)/14.);
 }else if(m>.8){
  float fine=grain(floor(p*vec3(28.,32.,23.)))-.5;
  vec3 F=mix(base,vec3(1),f*.84);
  vec3 env=pow(spec,vec3(.80))*.67;
  c=F*env+base*irradiance*.061;
  c+=F*(.38*ggx(N,V,L,rough)+.20*ggx(N,V,L2,rough))*key;
  c*=.97+.2*fine+.075*grain(floor(p*6.));
  c*=.87+.12*ray.x+.11*ray.y;
 }else{
  float leather=kind==2?1.:.0;
  float brdf=ggx(N,V,L,rough)+.64*ggx(N,V,L2,rough)+.18*ggx(N,V,L3,rough);
  vec3 F=vec3(mix(.009,.016,leather)+f*.117);
  float graze=ggx(N,V,normalize(basis*vec3(1.,.65,-.25)),rough*.91);
  c=base*irradiance*.78+F*(spec*.34+brdf*1.16+.78*graze);
  c+=vec3(.003,.0037,.005)*rim;
  if(kind==2){
   float glaze=pow(sat(dot(R,basis*normalize(vec3(.79,.43,-.69)))),7.);
   c+=vec3(.022,.027,.039)*glaze;
   float ribbon=ggx(N,V,normalize(basis*vec3(-.85,.44,-.27)),.415);
   c+=vec3(.015,.018,.024)*ribbon;
   c*=.74+.40*smoothstep(3.,94.,p.y);
   c*=vec3(.89,.941,1.05)*(.87+.105*N.y+.115*nl);
  }
 }
 c*=ground*pow(ao,m>.8?.78:1.18);
 c=film(c*mix(1.,1.075,night));
 frag=vec4(pow(max(c,vec3(0)),vec3(1./2.2)),1.);
}`;
const floorVert=`#version 300 es
out vec2 q;
void main(){q=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2))*2.-1.;gl_Position=vec4(q,0.,1.);}`;
const floorFrag=`#version 300 es
precision highp float;
in vec2 q;
uniform vec2 lens;
uniform vec3 eye;
uniform mat3 basis;
uniform float night;
out vec4 frag;
float s2(float a){return a*a;}
float shade(vec2 u,vec2 size,float soft){
 vec2 v=max(abs(u)-size,vec2(0.))/soft;
 return exp(-dot(v,v));
}
void main(){
 vec3 dir=basis*vec3(q/lens,-1.);
 if(dir.y>=-.004 || eye.y< -8.)discard;
 vec2 p=eye.xz-dir.xz*((eye.y+8.)/dir.y);
 vec2 p1=p-vec2(16.,-9.);
 float a=.16*shade(p1,vec2(68.,39.),39.)+.24*shade(p1,vec2(69.,32.),20.);
 a+=.38*shade(p,vec2(75.,40.),11.);
 a+=.57*exp(-s2(length(abs(p)-vec2(54.8,16.4))/8.5));
 a+=(1.-a)*.54*shade(p,vec2(81.,43.),9.);
 a=min(.96,a)*smoothstep(.004,.14,-dir.y);
 frag=vec4(mix(vec3(.16,.112,.079),vec3(0.),night)*a,a);
}`;
function program(v,f){
 const p=gl.createProgram();
 for(let [type,code] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
  let sh=gl.createShader(type);gl.shaderSource(sh,code);gl.compileShader(sh);
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
  gl.attachShader(p,sh)
 }
 gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
 let un={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){let name=gl.getActiveUniform(p,i).name;un[name]=gl.getUniformLocation(p,name)}
 return {p,un}
}
let batch=[],sh,shadow,white;
function buildTex(src){
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
 if(src) gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);
 else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
 gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 let f=gl.getExtension('EXT_texture_filter_anisotropic');
 if(f)gl.texParameterf(gl.TEXTURE_2D,f.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(gl.getParameter(f.MAX_TEXTURE_MAX_ANISOTROPY_EXT),8));
 return tex
}
async function loadModel(data){
 const header=new DataView(data),len=header.getUint32(12,true);
 const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(data,20,len)));
 const view=i=>{let v=doc.bufferViews[i];return new Uint8Array(data,28+len+v.byteOffset,v.byteLength)};
 const images=await Promise.all(doc.images.map(async im=>{
  let bmp=await createImageBitmap(new Blob([view(im.bufferView)],{type:im.mimeType}));
  let tex=buildTex(bmp);bmp.close();return tex
 }));
 const get=t=>t?images[doc.textures[t.index].source]:white;
 for(let mesh of doc.meshes)for(let part of mesh.primitives){
  let vao=gl.createVertexArray();gl.bindVertexArray(vao);
  for(let [attr,j] of Object.entries(part.attributes)){
   let a=doc.accessors[j],i=['POSITION','NORMAL','TEXCOORD_0','TANGENT','COLOR_0'].indexOf(attr);
   gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,view(a.bufferView),gl.STATIC_DRAW);
   gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,Number(a.type[3]),a.componentType,!!a.normalized,0,0);
  }
  let index=doc.accessors[part.indices];
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,view(index.bufferView),gl.STATIC_DRAW);
  const mat=doc.materials[part.material],p=mat.pbrMetallicRoughness;
  batch.push({vao,handle:mesh.name==='弓形提梁',count:index.count,base:p.baseColorFactor.slice(0,3),props:[p.metallicFactor,p.roughnessFactor,mat.normalTexture?.scale||0,0],kind:p.metallicRoughnessTexture?1:p.baseColorTexture?2:0,textures:[get(p.baseColorTexture),get(mat.normalTexture),get(p.metallicRoughnessTexture)]})
 }
 gl.bindVertexArray(null);
}
function render(camera){
 let {basis,eye,lens}=camera;
 const night=document.body.classList.contains('night')?1:0;
 function use(s){
  let {p,un}=s;gl.useProgram(p);gl.uniformMatrix3fv(un.basis,false,basis);gl.uniform3fv(un.eye,eye);gl.uniform2fv(un.lens,lens);gl.uniform1f(un.night,night);
 }
 gl.viewport(0,0,canvas.width,canvas.height);
 gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 gl.disable(gl.DEPTH_TEST);
 if(!document.body.classList.contains('cutout')){
  use(shadow);gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLES,0,3);
 }
 gl.enable(gl.DEPTH_TEST);use(sh);
 const u=sh.un;
 gl.uniform1f(u.swing,swing*rad);gl.uniform1i(u.texColor,0);gl.uniform1i(u.texNormal,1);gl.uniform1i(u.texMR,2);
 for(let b of batch){
  gl.uniform1f(u.handle,b.handle?1:0);gl.bindVertexArray(b.vao);gl.uniform3fv(u.albedo,b.base);gl.uniform4fv(u.props,b.props);gl.uniform1i(u.kind,b.kind);
  for(let i=0;i<3;i++){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,b.textures[i])}
  gl.drawElements(gl.TRIANGLES,b.count,gl.UNSIGNED_SHORT,0)
 }
 gl.bindVertexArray(null)
}


const views=[
 ['全貌',-27,19,.975,0,73,0],
 ['正面',0,9,1.016,0,75,0],['侧面',90,4,1.016,0,75,0],['背面',180,9,1.016,0,75,0],
 ['顶面',-5,69,1.08,0,67,0],['底面',0,-89,1.13,0,30,0],
 ['织纹',-10,9,2.63,-10,61,52],['锁扣',23,35,3.75,0,112,8]
];
let swing=0,modelReady=false,W,H,px=1;
let [yaw,pitch,zoom,cx,cy,cz]=views[0].slice(1);
function camera(){
 let a=yaw*rad,b=pitch*rad,sa=Math.sin(a),ca=Math.cos(a),sb=Math.sin(b),cb=Math.cos(b);
 let z=[sa*cb,sb,ca*cb],x=[ca,0,-sa],y=[-sa*sb,cb,-ca*sb],dist=595;
 let eye=plus([cx,cy,cz],mul(z,dist));
 let fit=Math.min(W/(W<700?263:298),H/(H<590?345:(W>700&&H<875?297+Math.min(32,(875-H)*.087):297)));
 if(W<=700)eye=plus(eye,mul(y,-(H<550?37:24)/(zoom*fit)));
 let focal=dist*fit*zoom;
 return {eye,basis:[...x,...y,...z],lens:[2*focal/W,2*focal/H],x,y,z,fit:fit*zoom,
  project:p=>{let d=sub(p,eye),k=-focal/dot(z,d);return [W*.5+k*dot(d,x),H*.5-k*dot(d,y)]}}
}
function resize(){
 W=canvas.clientWidth;H=canvas.clientHeight;px=Math.min(2.5,Math.max(devicePixelRatio,1.4),4300/Math.max(W,H));
 canvas.width=Math.round(W*px);canvas.height=Math.round(H*px);
 if(modelReady)draw()
}
function draw(){if(!modelReady)return;render(camera());if(typeof annotate==='function')annotate()}
async function init(){
 if(!gl)throw Error('WebGL 2');
 resize();sh=program(vertex,fragment);shadow=program(floorVert,floorFrag);white=buildTex(null);
 const resp=await fetch('./bag.glb');if(!resp.ok)throw Error('model');
 await loadModel(await resp.arrayBuffer());modelReady=true;draw();
 window.addEventListener('resize',resize);document.body.classList.add('ready');
 window.ready=true;
}
init().catch(e=>{console.error(e);document.body.classList.add('failed')})

const ui=document.body,viewbar=$('#views'),caption=$('#caption'),ruler=$('#measure');
let rotating=false,measure=false,lowered=false,flight=null,lean=null,frame=0,t0=0;
let active=0,hasUsed=false;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
function pressed(btn,on){$(btn).setAttribute('aria-pressed',String(!!on))}
function pick(i){active=i; $$('#views button').forEach((el,k)=>el.setAttribute('aria-current',String(k===i)))}
function hint(){
 caption.textContent=measure?'包身参考尺寸　·　不含提手及凸出五金':hasUsed?'':window.innerWidth<=700||matchMedia('(pointer:coarse)').matches?'单指旋转　·　双指缩放或平移':'拖动旋转　·　滚轮缩放　·　右键平移'
}
function showDim(on){measure=on;pressed('#ruler',on);hint();if(!on)ruler.replaceChildren()}
function rotate(on){
 rotating=on;pressed('#spin',on);
 $('#spin span').textContent=on?'暂停旋转':'自动旋转';
 $('#spin').setAttribute('aria-label',$('#spin span').textContent);
 if(on)request()
}
function reach(state,ms=780){
 let a=[yaw,pitch,zoom,cx,cy,cz],b=state.slice();
 b[0]=yaw+((b[0]-yaw+540)%360+360)%360-180;
 flight={a,b,start:performance.now(),ms:reduce?1:ms};
 request()
}
function angle(down){
 lowered=down;pressed('#tilt',down);
 $('#tilt').dataset.tip=down?'立起提手':'放低提手';$('#tilt').setAttribute('aria-label',$('#tilt').dataset.tip);
 lean={a:swing,b:down?42:0,start:performance.now(),ms:reduce?1:640};request()
}
function choose(i){
 hasUsed=true;rotate(false);showDim(false);pick(i);
 if(i===4||i===7)angle(true);
 else if([0,1,2,3].includes(i))angle(false);
 reach(views[i].slice(1))
}
function interact(){
 hasUsed=true;rotate(false);showDim(false);pick(-1);flight=null
}
function ease(obj,t){let x=clamp((t-obj.start)/obj.ms,0,1);return x*x*x*(10+x*(6*x-15))}
function request(){if(!frame)frame=requestAnimationFrame(tick)}
function tick(t){
 frame=0;
 let dt=Math.min(.055,(t-t0)*.001);t0=t;
 if(flight){
  let k=ease(flight,t);[yaw,pitch,zoom,cx,cy,cz]=flight.a.map((v,i)=>mix(v,flight.b[i],k));
  if(k>=1)flight=null
 }
 if(lean){let k=ease(lean,t);swing=mix(lean.a,lean.b,k);if(k>=1)lean=null}
 if(rotating&&!flight)yaw=(yaw+dt*14)%360;
 if(rotating||flight||lean)request();
 draw()
}
function annotate(){
 ui.classList.toggle('detail',zoom>1.26);
 if(!measure||flight){ruler.replaceChildren();return}
 let {project}=camera(),markup='';
 function dim(a,b,s,label,offset=17){
  const A=project(a),B=project(b);
  let v=sub(B,A),d=Math.hypot(...v),n=mul([-v[1],v[0]],s/d);
  let p=plus(A,mul(n,offset)),q=plus(B,mul(n,offset));
  let x=plus(mul(plus(p,q),.5),mul(n,15));
  let theta=Math.atan2(v[1],v[0])/rad;if(theta>90)theta-=180;if(theta< -90)theta+=180;
  markup+='<path d="M'+plus(A,mul(n,3))+' L'+plus(p,mul(n,4))+' M'+plus(B,mul(n,3))+' L'+plus(q,mul(n,4))+' M'+p+' L'+q+'"/>';
  markup+='<text dominant-baseline="central" text-anchor="middle" transform="translate('+x+') rotate('+theta+')">'+label+' cm</text>'
 }
 dim([-95,-3,57.5],[95,-3,57.5],1,'19');
 dim([95,-3,57.5],[95,-3,-57.5],1,'11.5');
 dim([-95,112,57.5],[-95,-3,57.5],1,'11.5',12);
 ruler.innerHTML=markup
}
$('#rosette').innerHTML=Array.from({length:16},(_,i)=>'<use href="#petal" transform="rotate('+i*22.5+')"/>').join('');
views.forEach(([label],i)=>{
 if(i===6)viewbar.append(document.createElement('i'));
 const b=document.createElement('button');b.textContent=label;b.onclick=()=>choose(i);viewbar.append(b)
});
pick(0);hint();
$('#home').onclick=()=>choose(0);
$('#spin').onclick=()=>{
 if(rotating)rotate(false);
 else{
  hasUsed=true;showDim(false);pick(-1);flight=null;
  if(zoom>1.18||Math.abs(pitch)>45||Math.abs(cz)>4||Math.abs(cx)>4)reach([yaw,15,1,0,73,0],570);
  rotate(true)
 }
};
$('#tilt').onclick=()=>angle(!lowered);
$('#ruler').onclick=()=>{
 if(measure)return choose(0);
 hasUsed=true;rotate(false);pick(-1);showDim(true);angle(false);
 reach([34,17,W<701?.78:.84,0,60,0])
};
$('#moon').onclick=()=>{
 const on=ui.classList.toggle('night');pressed('#moon',on);
 $('#moon span').textContent=on?'日光':'夜色';draw()
};
if(!document.fullscreenEnabled)$('#full').hidden=true;
$('#full').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch(e){console.warn('全屏不可用')}
};
document.addEventListener('fullscreenchange',()=>{
 pressed('#full',document.fullscreenElement);$('#full').title=document.fullscreenElement?'退出全屏':'全屏';
 $('#full').setAttribute('aria-label',$('#full').title);resize()
});
function zoomBy(x,smooth=false){
 let q=clamp(zoom*x,.58,5.6),f=q<1.09?0:clamp((q-1.09)/Math.max(.1,zoom-1.09),0,1);
 let move=[yaw,pitch,q,cx*f,mix(74,cy,f),cz*f];
 if(smooth)reach(move,230);else{[yaw,pitch,zoom,cx,cy,cz]=move;request()}
}
$('#bigger').onclick=()=>{interact();zoomBy(1.28,true)};
$('#smaller').onclick=()=>{interact();zoomBy(1/1.28,true)};
const fingers=new Map();
function fingerData(){
 let a=[...fingers.values()],m=a[0],n=a[1]||a[0];
 return {x:(m[0]+n[0])*.5,y:(m[1]+n[1])*.5,gap:Math.hypot(m[0]-n[0],m[1]-n[1])}
}
canvas.onpointerdown=e=>{
 interact();ui.classList.add('drag');canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,[e.clientX,e.clientY])
};
canvas.onpointermove=e=>{
 if(!fingers.has(e.pointerId))return;
 let p=fingerData();fingers.set(e.pointerId,[e.clientX,e.clientY]);let q=fingerData();
 let dx=q.x-p.x,dy=q.y-p.y;
 if(fingers.size>1||e.buttons===2||e.buttons===4||e.shiftKey){
  if(p.gap>1&&q.gap>1)zoomBy(q.gap/p.gap);
  let {x,y,fit}=camera();
  [cx,cy,cz]=plus([cx,cy,cz],mul(x,-dx/fit),mul(y,dy/fit));
  cx=clamp(cx,-114,114);cy=clamp(cy,-16,193);cz=clamp(cz,-68,68)
 }else{
  let scale=198/Math.min(W,H)/Math.min(1.85,Math.sqrt(zoom));
  yaw=(yaw-dx*scale)%360;pitch=clamp(pitch+dy*scale,-89.9,89.9)
 }
 request()
};
canvas.onpointercancel=canvas.onlostpointercapture=canvas.onpointerup=e=>{fingers.delete(e.pointerId);if(!fingers.size)ui.classList.remove('drag')};
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onwheel=e=>{
 e.preventDefault();interact();
 let old=camera(),q=zoom,dx=e.clientX-W*.5,dy=e.clientY-H*.5;
 zoomBy(Math.exp(clamp(-e.deltaY*(e.deltaMode===1?.038:.00135),-.48,.48)));
 if(zoom>q&&zoom>1.12){
  let f=(1-q/zoom)/old.fit;
  [cx,cy,cz]=plus([cx,cy,cz],mul(old.x,dx*f),mul(old.y,-dy*f));
  cx=clamp(cx,-108,108);cy=clamp(cy,-12,190);cz=clamp(cz,-62,62)
 }
};
canvas.ondblclick=()=>choose(0);
document.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.key===' '&&e.target.tagName!=='BUTTON'){e.preventDefault();$('#spin').click();return}
 if(e.key==='0'||e.key==='Home'){choose(0);return}
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-','='].includes(e.key))return;
 interact();e.preventDefault();
 if(e.key==='ArrowLeft')yaw-=6;else if(e.key==='ArrowRight')yaw+=6;
 else if(e.key==='ArrowDown')pitch=Math.max(-89.9,pitch-5);else if(e.key==='ArrowUp')pitch=Math.min(89.9,pitch+5);
 else zoomBy(e.key==='-'?.9:1.11);request()
});
function photo(maxsize=3000){
 const w=canvas.width,h=canvas.height,s=maxsize/Math.max(W,H);
 let c=document.createElement('canvas'),ctx=c.getContext('2d'),night=ui.classList.contains('night');
 try{
  c.width=canvas.width=Math.round(W*s);c.height=canvas.height=Math.round(H*s);
  render(camera());
  ctx.save();ctx.scale(c.width*(night?.65:.72),c.height*(night?.83:.63));
  let x=night?.46/.65:.4/.72,y=night?.43/.83:.33/.63;
  let g=ctx.createRadialGradient(x,y,0,x,y,1);
  (night?[[0,'#756a5f'],[.43,'#534a40'],[.85,'#29241f'],[1,'#201c18']]:[[0,'#fffcf4'],[.55,'#f3efe6'],[1,'#e7dfd2']]).forEach(([a,b])=>g.addColorStop(a,b));
  ctx.fillStyle=g;ctx.fillRect(0,0,2,2);ctx.restore();ctx.drawImage(canvas,0,0);
  if(measure&&ruler.innerHTML){
   ctx.scale(s,s);ctx.lineWidth=1;ctx.strokeStyle=night?'#e3cdac':'#655d54';
   for(let line of ruler.querySelectorAll('path'))ctx.stroke(new Path2D(line.getAttribute('d')));
   ctx.font='italic '+(W<701?14:17)+'px Georgia';ctx.fillStyle=night?'#fff1dc':'#332c26';ctx.textAlign='center';ctx.textBaseline='middle';
   for(let e of ruler.querySelectorAll('text')){ctx.save();let m=e.transform.baseVal.consolidate().matrix;ctx.transform(m.a,m.b,m.c,m.d,m.e,m.f);ctx.fillText(e.textContent,0,0);ctx.restore()}
  }
  return c
 }finally{canvas.width=w;canvas.height=h;draw()}
}
$('#snapshot').onclick=()=>{
 rotate(false);
 photo().toBlob(b=>{
  let a=document.createElement('a');a.download='墨地团花·'+(measure?'参考尺寸':active>=0?views[active][0]:'自选角度')+'.png';a.href=URL.createObjectURL(b);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
 })
};
window.addEventListener('resize',hint);
function fallback(){ $('#still').src='cover.jpg' }
if(!gl||document.body.classList.contains('failed'))fallback();
new MutationObserver(()=>{if(ui.classList.contains('failed')&&!$('#still').src)fallback()}).observe(ui,{attributes:true,attributeFilter:['class']});
