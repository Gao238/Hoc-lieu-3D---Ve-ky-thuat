/* Bộ hiển thị CAD 3D tự chứa: WebGL + camera phối cảnh/trực giao.
   Không dùng thư viện CDN, fetch, import hoặc yêu cầu máy chủ. Chạy file://.
   Geometry được nạp bằng thẻ <script src="geometry.js"> thông thường. */
(function(){
'use strict';
const model=window.LESSON_MODEL;
const canvas=document.getElementById('cadCanvas');
const box=document.getElementById('canvasHost');
const badge=document.getElementById('viewBadge');
const modeNames={free:'Quan sát tự do',front:'Hình chiếu đứng',top:'Hình chiếu bằng',side:'Hình chiếu cạnh',all:'Tổng hợp 3 hình chiếu'};
let mode='free', az=0.68, el=0.38, dist=9.2, orthoZoom=1;
let needDraw=false,gl=null,prog=null,progLine=null,triBuf=null,normBuf=null,lineBuf=null,rendererReady=false;
let nTri=0,nLines=0;
const dim=model&&model.size_mm||[1,1,1];
const maxDim=Math.max(...dim);
const d=[dim[0]/maxDim*4,dim[1]/maxDim*4,dim[2]/maxDim*4];

const $=id=>document.getElementById(id);
const all=$('view-all'),placeholder=$('view-placeholder');
const singleImg=$('singleImage');
const projTitle=$('projectionTitle');
const projectionStatus=$('projectionStatus');
const practice=$('practiceMode');
const hidden=$('answerHidden');
const reveal=$('revealAnswer');
const allHidden=$('allAnswerHidden'),revealAll=$('revealAllAnswer');
let revealed=false;

function vecSub(a,b){return [a[0]-b[0],a[1]-b[1],a[2]-b[2]];}
function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
function norm(a){let v=Math.hypot(...a);return a.map(x=>x/(v||1));}
function lookAt(eye,target,up){
 const z=norm(vecSub(eye,target)),x=norm(cross(up,z)),y=cross(z,x);
 return new Float32Array([x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0,
  -dot(x,eye),-dot(y,eye),-dot(z,eye),1]);
}
function mul(a,b){const o=new Float32Array(16);
 for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];
 return o;
}
function perspective(fov,aspect,near,far){const f=1/Math.tan(fov/2),o=new Float32Array(16);
 o[0]=f/aspect;o[5]=f;o[10]=(far+near)/(near-far);o[11]=-1;o[14]=(2*far*near)/(near-far);return o;
}
function orthographic(left,right,bottom,top,near,far){const o=new Float32Array(16);
 o[0]=2/(right-left);o[5]=2/(top-bottom);o[10]=-2/(far-near);o[12]=-(right+left)/(right-left);
 o[13]=-(top+bottom)/(top-bottom);o[14]=-(far+near)/(far-near);o[15]=1;return o;
}
function shader(type,src){let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
 if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s;}
function program(vs,fs){let p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,vs));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));return p;}
function init(){
 if(!model||!model.positions||!model.normals)throw new Error('Không có dữ liệu hình học.');
 gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,preserveDrawingBuffer:false});
 if(!gl)throw new Error('Trình duyệt không hỗ trợ WebGL.');
 prog=program('attribute vec3 aPos;attribute vec3 aNormal;uniform mat4 uMVP;varying vec3 vNormal;void main(){vNormal=aNormal;gl_Position=uMVP*vec4(aPos,1.0);}',
 'precision mediump float;varying vec3 vNormal;void main(){vec3 n=normalize(vNormal);vec3 l=normalize(vec3(0.55,0.8,0.95));float diff=max(dot(n,l),0.0);float fill=max(dot(n,normalize(vec3(-0.8,0.25,-0.35))),0.0);float shade=0.41+0.28*diff+0.09*fill;gl_FragColor=vec4(vec3(shade),1.0);}');
 progLine=program('attribute vec3 aPos;uniform mat4 uMVP;void main(){gl_Position=uMVP*vec4(aPos,1.0);}',
 'precision mediump float;void main(){gl_FragColor=vec4(0.11,0.12,0.14,1.0);}');
 triBuf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,triBuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(model.positions),gl.STATIC_DRAW);
 normBuf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,normBuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(model.normals),gl.STATIC_DRAW);
 lineBuf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,lineBuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(model.edges),gl.STATIC_DRAW);
 nTri=model.positions.length/3;nLines=model.edges.length/3;
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
 gl.disable(gl.CULL_FACE);
 gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.1,1.1);
 rendererReady=true;
 resize();
}
function mvp(){
 let eye,up,proj;
 const aspect=Math.max(0.2,canvas.width/Math.max(1,canvas.height));
 if(mode==='front'||mode==='top'||mode==='side'){
  if(mode==='front'){eye=[0,0,12];up=[0,1,0];}
  else if(mode==='top'){eye=[0,12,0];up=[0,0,-1];}
  else {eye=[-12,0,0];up=[0,1,0];}
  const w=(mode==='side'?d[2]:d[0]);
  const h=(mode==='top'?d[2]:d[1]);
  const halfH=Math.max(h*0.59,w*0.59/aspect)/orthoZoom;
  proj=orthographic(-halfH*aspect,halfH*aspect,-halfH,halfH,0.1,100);
 }else{
  eye=[dist*Math.cos(el)*Math.sin(az),dist*Math.sin(el),dist*Math.cos(el)*Math.cos(az)];
  up=[0,1,0];proj=perspective(38*Math.PI/180,aspect,0.1,100);
 }
 return mul(proj,lookAt(eye,[0,0,0],up));
}
function draw(){needDraw=false;if(!gl||!rendererReady)return;
 const ratio=Math.min(2,window.devicePixelRatio||1);
 const w=Math.max(1,Math.round(box.clientWidth*ratio)),h=Math.max(1,Math.round(box.clientHeight*ratio));
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 const matrix=mvp();
 gl.useProgram(prog);
 gl.uniformMatrix4fv(gl.getUniformLocation(prog,'uMVP'),false,matrix);
 let loc=gl.getAttribLocation(prog,'aPos');gl.bindBuffer(gl.ARRAY_BUFFER,triBuf);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,3,gl.FLOAT,false,0,0);
 let nloc=gl.getAttribLocation(prog,'aNormal');gl.bindBuffer(gl.ARRAY_BUFFER,normBuf);gl.enableVertexAttribArray(nloc);gl.vertexAttribPointer(nloc,3,gl.FLOAT,false,0,0);
 gl.enable(gl.POLYGON_OFFSET_FILL);gl.depthMask(true);gl.drawArrays(gl.TRIANGLES,0,nTri);
 gl.disableVertexAttribArray(loc);gl.disableVertexAttribArray(nloc);
 gl.disable(gl.POLYGON_OFFSET_FILL);
 gl.useProgram(progLine);gl.uniformMatrix4fv(gl.getUniformLocation(progLine,'uMVP'),false,matrix);
 let ll=gl.getAttribLocation(progLine,'aPos');gl.bindBuffer(gl.ARRAY_BUFFER,lineBuf);gl.enableVertexAttribArray(ll);gl.vertexAttribPointer(ll,3,gl.FLOAT,false,0,0);
 gl.depthMask(false);gl.drawArrays(gl.LINES,0,nLines);gl.depthMask(true);gl.disableVertexAttribArray(ll);
}
function invalidate(){if(rendererReady&&!needDraw){needDraw=true;requestAnimationFrame(draw);}}
function resize(){invalidate();}
if(window.ResizeObserver)new ResizeObserver(resize).observe(box);else window.addEventListener('resize',resize);

const views={front:['Hình chiếu đứng','hinh_chieu_dung.png'],top:['Hình chiếu bằng','hinh_chieu_bang.png'],side:['Hình chiếu cạnh','hinh_chieu_canh.png']};
function updateAnswer(){
 const isProjection=!!views[mode],isAll=mode==='all';
 const shouldHide=(isProjection||isAll)&&practice.checked&&!revealed;
 hidden.hidden=!isProjection||!shouldHide;singleImg.hidden=!isProjection||shouldHide;
 reveal.hidden=hidden.hidden;
 all.hidden=!isAll||shouldHide;
 if(allHidden)allHidden.hidden=!isAll||!shouldHide;
 // Older lesson HTML can reuse the single-answer gate for the aggregate view.
 if(isAll&&shouldHide&&!allHidden){$('view-single').hidden=false;hidden.hidden=false;reveal.hidden=false;}
 if(isAll&&!shouldHide)$('view-single').hidden=true;
 projectionStatus.textContent=shouldHide?'Tự luyện: hãy vẽ trước, sau đó mở hình để đối chiếu.':
  isAll?'Ba hình cùng tỷ lệ · Bố trí theo phương pháp góc thứ nhất.':
  isProjection?(rendererReady?'Camera trực giao (tia chiếu song song)':'Chế độ 2D: đối chiếu với hình vẽ kích thước.'):'Chọn hướng nhìn để đối chiếu với hình 2D';
}
function setMode(next){
 mode=next;orthoZoom=1;revealed=false;
 document.querySelectorAll('[data-mode]').forEach(b=>{const active=b.dataset.mode===mode;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
 badge.textContent=rendererReady?(mode==='free'?'Quan sát tự do':(mode==='all'?'Quan sát 3D + ba hình chiếu':'Đối chiếu: '+modeNames[mode].toLowerCase())):'Chế độ học bằng hình 2D';
 [all,placeholder,$('view-single'),allHidden].filter(Boolean).forEach(el=>el.hidden=true);
 if(views[mode]){
  projTitle.textContent=views[mode][0];singleImg.src=views[mode][1];
  $('view-single').hidden=false;
  projectionStatus.textContent='Camera trực giao (tia chiếu song song)';
 }else if(mode==='all'){
  $('view-single').hidden=true;all.hidden=false;
  projTitle.textContent='Tổng hợp ba hình chiếu';
  projectionStatus.textContent='Bố trí hình chiếu theo phương pháp góc thứ nhất';
 }else{
  $('view-single').hidden=true;placeholder.hidden=false;
  projTitle.textContent='Kết quả hình chiếu';
  projectionStatus.textContent='Chọn hướng nhìn để đối chiếu với hình 2D';
 }
 updateAnswer();invalidate();
}
$('view-single').hidden=true;
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.mode)));
practice.addEventListener('change',()=>{revealed=false;updateAnswer();});
reveal.addEventListener('click',()=>{revealed=true;updateAnswer();});
if(revealAll)revealAll.addEventListener('click',()=>{revealed=true;updateAnswer();});
$('resetView').addEventListener('click',()=>{az=0.68;el=0.38;dist=9.2;orthoZoom=1;setMode('free');});
$('zoomIn').addEventListener('click',()=>{if(views[mode])orthoZoom=Math.min(5,orthoZoom*1.16);else dist=Math.max(4.0,dist/1.16);invalidate();});
$('zoomOut').addEventListener('click',()=>{if(views[mode])orthoZoom=Math.max(0.5,orthoZoom/1.16);else dist=Math.min(28,dist*1.16);invalidate();});

// Chuột + chạm. Kéo xoay ở chế độ Quan sát vật thể; góc chiếu kỹ thuật được khóa.
const touches=new Map();let oldPinch=null;
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,[e.clientX,e.clientY]);oldPinch=null;});
canvas.addEventListener('pointermove',e=>{
 if(!touches.has(e.pointerId))return;
 const old=touches.get(e.pointerId);touches.set(e.pointerId,[e.clientX,e.clientY]);
 if(touches.size>=2){
  const p=[...touches.values()];const len=Math.hypot(p[0][0]-p[1][0],p[0][1]-p[1][1]);
  if(oldPinch){const f=len/oldPinch;if(views[mode])orthoZoom=Math.max(.5,Math.min(5,orthoZoom*f));else dist=Math.max(4,Math.min(28,dist/f));invalidate();}
  oldPinch=len;return;
 }
 oldPinch=null;
 if(mode==='free'||mode==='all'){
  az-=(e.clientX-old[0])*0.008;
  el=Math.max(-1.38,Math.min(1.38,el+(e.clientY-old[1])*0.008));
  invalidate();
 }
});
function release(e){touches.delete(e.pointerId);oldPinch=null;}
canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);
canvas.addEventListener('wheel',e=>{e.preventDefault();const f=Math.exp(-e.deltaY*0.001);
 if(views[mode])orthoZoom=Math.max(.5,Math.min(5,orthoZoom*f));else dist=Math.max(4,Math.min(28,dist/f));invalidate();
},{passive:false});

// Modal hình tham chiếu; ảnh IDW nhúng chỉ là thumbnail 180×180, không thay cho bản vẽ gốc.
const modal=$('refModal');
let modalReturnFocus=null,previousOverflow='';
function openModal(){
 modalReturnFocus=document.activeElement;previousOverflow=document.body.style.overflow;
 modal.hidden=false;document.body.style.overflow='hidden';$('closeReference').focus();
}
function closeModal(){
 if(modal.hidden)return;modal.hidden=true;document.body.style.overflow=previousOverflow;
 const target=modalReturnFocus&&modalReturnFocus.isConnected?modalReturnFocus:$('openReference');target.focus();
}
$('openReference').addEventListener('click',openModal);
$('closeReference').addEventListener('click',closeModal);
modal.addEventListener('click',e=>{if(e.target===modal)closeModal();});
document.addEventListener('keydown',e=>{
 if(modal.hidden)return;
 if(e.key==='Escape'){e.preventDefault();closeModal();return;}
 if(e.key!=='Tab')return;
 const items=[...modal.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),[tabindex="0"]')].filter(el=>!el.hidden&&!el.closest('[hidden]'));
 if(!items.length){e.preventDefault();modal.focus();return;}
 const first=items[0],last=items[items.length-1],active=document.activeElement;
 if(e.shiftKey&&(active===first||!modal.contains(active))){e.preventDefault();last.focus();}
 else if(!e.shiftKey&&(active===last||!modal.contains(active))){e.preventDefault();first.focus();}
});

function rendererFallback(error){
 rendererReady=false;gl=null;canvas.hidden=true;
 console.warn('3D không khả dụng; tiếp tục bằng hình 2D.',error&&error.message||error);
 if(!$('renderFallback'))box.insertAdjacentHTML('beforeend','<div class="render-error" id="renderFallback" role="status">Thiết bị chưa hiển thị được 3D. Bạn vẫn có thể chọn hướng nhìn, xem hình tham chiếu và tự luyện bằng các hình 2D.</div>');
 $('zoomIn').disabled=true;$('zoomOut').disabled=true;
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();rendererFallback('Mất ngữ cảnh WebGL');setMode(mode);});
try{init();}catch(e){rendererFallback(e);}
setMode('free');
})();
