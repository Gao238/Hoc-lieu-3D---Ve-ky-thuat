/* Hình cắt toàn phần A–A/B–B: SVG 2D độc lập với bộ hiển thị WebGL.
   Dữ liệu hình học được nạp cục bộ; hoạt động trực tiếp bằng file://. */
(()=>{'use strict';
const original=window.LESSON_MODEL;
const data=window.SECTION_DATA;
const technical=window.TECHNICAL_SECTIONS||{};
const sideData=window.SIDE_SECTION_DATA||null;
const fullSection=window.FULL_SECTION_GEOMETRY||null;
const $=id=>document.getElementById(id);
const canvas=$('cadCanvas'), host=$('canvasHost'), badge=$('viewBadge');
if(!data||!Array.isArray(data.samples)||!data.samples.length||!fullSection){badge.textContent='Thiếu dữ liệu hình cắt. Hãy giải nén lại đầy đủ bộ học liệu.';return;}
const defaultIndex=Math.max(0,Math.min(data.samples.length-1,Number(data.defaultIndex)||0));
const pageTitleBase=document.title.replace(/\s*[·–—-]\s*Hình cắt.*$/,'');
let gl=null,rendererReady=false,origGroup=null;
let mode='original',idx=defaultIndex,az=.72,el=.45,dist=9.5,zoom=1,halfView='front';
let showAnswer=false,playing=null,needDraw=false;
let progMesh,progLine;
const cache=new Map();
let sideGroup=null;
function compile(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
function program(vs,fs){const p=gl.createProgram();gl.attachShader(p,compile(gl.VERTEX_SHADER,vs));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;}
function initRenderer(){
 if(!original||!original.positions||!original.normals)throw Error('Thiếu dữ liệu mô hình 3D');
 gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true});
 if(!gl)throw Error('WebGL không khả dụng');
 progMesh=program('attribute vec3 aPos;attribute vec3 aNormal;uniform mat4 uMVP;varying vec3 vNormal;void main(){vNormal=aNormal;gl_Position=uMVP*vec4(aPos,1.0);}',
'precision mediump float;varying vec3 vNormal;uniform vec3 uBase;void main(){vec3 n=normalize(vNormal);vec3 key=normalize(vec3(.5,.78,.94));float d=max(dot(n,key),0.0);float f=max(dot(n,normalize(vec3(-.7,.4,-.6))),0.0);float shade=.53+.35*d+.09*f;gl_FragColor=vec4(uBase*shade,1.0);}');
progLine=program('attribute vec3 aPos;uniform mat4 uMVP;void main(){gl_Position=uMVP*vec4(aPos,1.0);}',
'precision mediump float;uniform vec4 uColor;void main(){gl_FragColor=uColor;}');
 origGroup=group({body:original.positions,bodyNormals:original.normals,edges:original.edges});
 rendererReady=true;
}
function mkBuffer(arr){const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(arr),gl.STATIC_DRAW);return {buffer:b,count:arr.length/3};}
function group(obj){return {
 body:mkBuffer(obj.body),norm:mkBuffer(obj.bodyNormals),cap:mkBuffer(obj.cap||[]),capNorm:mkBuffer(obj.capNormals||[]),
 edges:mkBuffer(obj.edges),capEdges:mkBuffer(obj.capEdges||[]),hatch:mkBuffer(obj.hatch||[])
};}
function cutGroup(){if(halfView==='side'&&sideData){if(!sideGroup)sideGroup=group(sideData.sideSample);return sideGroup;}if(!cache.has(idx))cache.set(idx,group(data.samples[idx]));return cache.get(idx);}
function vsub(a,b){return [a[0]-b[0],a[1]-b[1],a[2]-b[2]];}
function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
function norm(v){const len=Math.hypot(...v)||1;return v.map(x=>x/len);}
function lookAt(eye,target,up){const z=norm(vsub(eye,target)),x=norm(cross(up,z)),y=cross(z,x);
return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);}
function mul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o;}
function perspective(fov,aspect,near,far){const f=1/Math.tan(fov/2),o=new Float32Array(16);o[0]=f/aspect;o[5]=f;o[10]=(far+near)/(near-far);o[11]=-1;o[14]=2*far*near/(near-far);return o;}
function orthographic(l,r,b,t,n,f){const o=new Float32Array(16);o[0]=2/(r-l);o[5]=2/(t-b);o[10]=-2/(f-n);o[12]=-(r+l)/(r-l);o[13]=-(t+b)/(t-b);o[14]=-(f+n)/(f-n);o[15]=1;return o;}
function mvp(){const aspect=Math.max(.2,canvas.width/Math.max(canvas.height,1));let eye,up=[0,1,0],proj;
if(mode==='section'){eye=halfView==='side'?[-12,0,0]:[0,0,12];const halfH=Math.max(1.95,2.25/aspect)/zoom;proj=orthographic(-halfH*aspect,halfH*aspect,-halfH,halfH,.1,100);}
else{eye=[dist*Math.cos(el)*Math.sin(az),dist*Math.sin(el),dist*Math.cos(el)*Math.cos(az)];proj=perspective(38*Math.PI/180,aspect,.1,100);}
return mul(proj,lookAt(eye,[0,0,0],up));}
function meshDraw(pos,normals,color,matrix){if(!pos.count)return;
gl.useProgram(progMesh);gl.uniformMatrix4fv(gl.getUniformLocation(progMesh,'uMVP'),false,matrix);
gl.uniform3fv(gl.getUniformLocation(progMesh,'uBase'),new Float32Array(color));
const p=gl.getAttribLocation(progMesh,'aPos'),n=gl.getAttribLocation(progMesh,'aNormal');
gl.bindBuffer(gl.ARRAY_BUFFER,pos.buffer);gl.enableVertexAttribArray(p);gl.vertexAttribPointer(p,3,gl.FLOAT,false,0,0);
gl.bindBuffer(gl.ARRAY_BUFFER,normals.buffer);gl.enableVertexAttribArray(n);gl.vertexAttribPointer(n,3,gl.FLOAT,false,0,0);
gl.drawArrays(gl.TRIANGLES,0,pos.count);gl.disableVertexAttribArray(p);gl.disableVertexAttribArray(n);}
function simpleDraw(buffer,color,matrix,primitive){if(!buffer.count)return;
gl.useProgram(progLine);gl.uniformMatrix4fv(gl.getUniformLocation(progLine,'uMVP'),false,matrix);gl.uniform4fv(gl.getUniformLocation(progLine,'uColor'),new Float32Array(color));
const loc=gl.getAttribLocation(progLine,'aPos');gl.bindBuffer(gl.ARRAY_BUFFER,buffer.buffer);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,3,gl.FLOAT,false,0,0);
gl.drawArrays(primitive,0,buffer.count);gl.disableVertexAttribArray(loc);}
let planeFill=null,planeOutline=null;
function makePlane(){
 if(!rendererReady)return;
 if(planeFill)gl.deleteBuffer(planeFill.buffer);if(planeOutline)gl.deleteBuffer(planeOutline.buffer);
 let a,b,c,d;
 if(halfView==='front'){
  const bb=fullSection.bounds||technical.bounds||original.bbox,ds=[0,1,2].map(i=>bb.max[i]-bb.min[i]),scale=4/Math.max(...ds);
  const z=(data.samples[idx].z-(bb.min[2]+bb.max[2])/2)*scale;
  const xlen=Math.max(0.6,ds[0]*scale*.58),ylen=Math.max(0.6,ds[1]*scale*.58);
  a=[-xlen,-ylen,z];b=[xlen,-ylen,z];c=[xlen,ylen,z];d=[-xlen,ylen,z];
 }else{
  // B–B song song YZ, ở giữa chiều dài vật thể
  const box=sideData&&sideData.bounds;
  const span=box?Math.max(...[0,1,2].map(i=>box.max[i]-box.min[i])):40;
  const h=box?Math.max(.6,(box.max[1]-box.min[1])/span*2.35):2.2;
  const zlen=box?Math.max(.6,(box.max[2]-box.min[2])/span*2.35):2.2;
  a=[0,-h,-zlen];b=[0,h,-zlen];c=[0,h,zlen];d=[0,-h,zlen];
 }
 planeFill=mkBuffer([...a,...b,...c,...a,...c,...d]);
 planeOutline=mkBuffer([...a,...b,...b,...c,...c,...d,...d,...a]);}
function draw(){needDraw=false;if(!rendererReady)return;
const ratio=Math.min(window.devicePixelRatio||1,2),w=Math.max(1,Math.round(host.clientWidth*ratio)),h=Math.max(1,Math.round(host.clientHeight*ratio));
if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
gl.viewport(0,0,w,h);gl.disable(gl.SCISSOR_TEST);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);
const mat=mvp();const useCut=(mode==='cut'||mode==='section'||(mode==='practice'&&showAnswer));
function renderOne(g,isCut){
 gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.1,1.1);gl.depthMask(true);
 meshDraw(g.body,g.norm,[.70,.71,.73],mat);
 if(isCut)meshDraw(g.cap,g.capNorm,[1.0,.76,.42],mat);
 gl.disable(gl.POLYGON_OFFSET_FILL);gl.depthMask(false);
 simpleDraw(g.edges,[.12,.16,.20,1],mat,gl.LINES);
 if(isCut){simpleDraw(g.capEdges,[.25,.15,.05,1],mat,gl.LINES);simpleDraw(g.hatch,[.40,.23,.07,1],mat,gl.LINES);}
 gl.depthMask(true);
}
renderOne(useCut?cutGroup():origGroup,useCut);
if(mode==='plane'||(mode==='practice'&&!showAnswer)){
 gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
 simpleDraw(planeFill,[.20,.59,.83,.25],mat,gl.TRIANGLES);
 gl.disable(gl.DEPTH_TEST);simpleDraw(planeOutline,[.08,.43,.74,.92],mat,gl.LINES);gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
}
gl.depthMask(true);}
function invalidate(){if(rendererReady&&!needDraw){needDraw=true;requestAnimationFrame(draw);}}
function esc(t){return String(t).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));}
function sectionSVG(){
 const svg=$('sectionDrawing'),bb=fullSection.bounds||technical.bounds||original.bbox;
 const side=halfView==='side',letter=side?'B':'A',title=letter+'–'+letter;
 const mx=(bb.min[0]+bb.max[0])/2,my=(bb.min[1]+bb.max[1])/2,mz=(bb.min[2]+bb.max[2])/2;
 const dx=bb.max[0]-bb.min[0],dy=bb.max[1]-bb.min[1],dz=bb.max[2]-bb.min[2];
 const sample=side?fullSection.side:fullSection.frontSamples[idx];
 if(!sample){svg.innerHTML='<text x="20" y="40">Chưa có dữ liệu tại vị trí cắt này.</text>';return;}
 // Cả hai hình dùng MỘT tỷ lệ; A–A dóng X, B–B dóng Y.
 const scale=side?Math.min(225/Math.max(1,dx),235/Math.max(1,dz),270/Math.max(1,dy)):
  Math.min(430/Math.max(1,dx),200/Math.max(1,dy),177/Math.max(1,dz));
 let cutX,cutY,refX,refY;
 if(side){
  cutX=z=>445+(z-mz)*scale;cutY=y=>272-(y-my)*scale;
  refX=x=>145+(x-mx)*scale;refY=y=>272-(y-my)*scale;
 }else{
  cutX=x=>296+(x-mx)*scale;cutY=y=>160-(y-my)*scale;
  refX=x=>296+(x-mx)*scale;refY=d=>444-(d+mz)*scale;
 }
 const path=(pts,xx,yy)=>pts.map((p,i)=>(i?'L':'M')+xx(p[0]).toFixed(2)+','+yy(p[1]).toFixed(2)).join(' ');
 const lines=(arr,xx,yy)=>(arr||[]).map(a=>path(a,xx,yy)).join(' ');
 const closed=ring=>path(ring,cutX,cutY)+' Z';
 const polygonPath=p=>closed(p.outer)+' '+(p.holes||[]).map(closed).join(' ');
 const physicalPolys=sample.hatchPolygons||[];
 const displayPolys=Array.isArray(sample.displayHatchPolygons)?sample.displayHatchPolygons:physicalPolys;
 // Vùng vật liệu thực che các cạnh phía sau, kể cả gân không gạch theo quy ước.
 const whiteCap=physicalPolys.map(p=>`<path d="${polygonPath(p)}" fill="#fff" fill-rule="evenodd"/>`).join('');
 const fill=displayPolys.map(p=>`<path d="${polygonPath(p)}" fill="url(#sectionHatch)" fill-rule="evenodd"/>`).join('');
 const capBoundary=Array.isArray(sample.displayCutBoundaries)?
  `<path d="${lines(sample.displayCutBoundaries,cutX,cutY)}" class="section-visible" stroke="#111"/>`:
  physicalPolys.map(p=>`<path d="${polygonPath(p)}" fill="none" stroke="#111" stroke-width="2.15"/>`).join('');
 const behindPaths=lines(sample.behindVisible||[],cutX,cutY);
 const refPaths=lines(side?fullSection.frontVisible:fullSection.topVisible,refX,refY);
 const strokeBehind=$('highlightRear')?.checked?'#0b65aa':'#101010';
 let mark='';
 if(side){
  const x=refX(sample.x),yt=refY(bb.max[1])-18,yb=refY(bb.min[1])+18;
  mark=`<path d="M${x} ${yt}V${yb}" class="section-cut-guide"/>
   <path d="M${x} ${yt}v18 M${x} ${yb-18}v18 M${x} ${yt+8}h30 M${x} ${yb-8}h30" class="section-cut-end"/>
   <path d="M${x+30} ${yt+8}l-11 -5v10Z M${x+30} ${yb-8}l-11 -5v10Z" fill="#111"/>
   <text x="${x+35}" y="${yt+4}" class="section-marker">B</text><text x="${x+35}" y="${yb-18}" class="section-marker">B</text>`;
 }else{
  const y=refY(-sample.z),l=refX(bb.min[0])-18,r=refX(bb.max[0])+18;
  mark=`<path d="M${l} ${y}H${r}" class="section-cut-guide"/>
   <path d="M${l} ${y}h18 M${r-18} ${y}h18 M${l+9} ${y}v-26 M${r-9} ${y}v-26" class="section-cut-end"/>
   <path d="M${l+9} ${y-26}l-5.5 11h11Z M${r-9} ${y-26}l-5.5 11h11Z" fill="#111"/>
   <text x="${l-10}" y="${y-30}" class="section-marker">A</text><text x="${r+9}" y="${y-30}" class="section-marker">A</text>`;
 }
 let projectionLines='';
 if($('projectionGuides')?.checked){
  const values=side?[bb.min[1],my,bb.max[1]]:[bb.min[0],mx,bb.max[0]];
  projectionLines=values.map(v=>side?
   `M${refX(bb.max[0]).toFixed(2)} ${refY(v).toFixed(2)}H${cutX(bb.min[2]).toFixed(2)}`:
   `M${cutX(v).toFixed(2)} ${cutY(bb.min[1]).toFixed(2)}V309 M${cutX(v).toFixed(2)} 347V${refY(-bb.min[2]).toFixed(2)}`).join(' ');
 }
 const styles=`<style>
  .section-visible{fill:none;stroke-width:2.1;stroke-linecap:round;stroke-linejoin:round}
  .section-cut-guide{fill:none;stroke:#333;stroke-width:1.15;stroke-dasharray:16 4 2 4}
  .section-cut-end{fill:none;stroke:#111;stroke-width:3.1}
  .section-marker{font:italic 17px Arial,sans-serif;fill:#111}
  .section-view-title{font:italic 18px Arial,sans-serif;fill:#111}
  .section-annotation{font:13px Arial,sans-serif;fill:#536474}
  .section-projection-guide{fill:none;stroke:#3184a7;stroke-width:.9;stroke-dasharray:5 4}
 </style>`;
 const refTitle=side?'<text x="145" y="43" text-anchor="middle" class="section-view-title">Hình chiếu đứng · vết B–B</text>':
  '<text x="296" y="331" text-anchor="middle" class="section-view-title">Hình chiếu bằng · vết A–A</text>';
 const position=side?`X = ${fmt(sample.x)} mm`:`Z = ${fmt(sample.z)} mm`;
 const cutTitle=(side?'<text x="445" y="43" text-anchor="middle" class="section-view-title">Hình cắt cạnh B–B</text>':
  '<text x="296" y="29" text-anchor="middle" class="section-view-title">Hình cắt đứng A–A</text>')+
  `<text x="${side?445:296}" y="${side?65:48}" text-anchor="middle" class="section-annotation">${position}</text>`;
 const referenceLayer=`${refTitle}<path d="${refPaths}" class="section-visible" stroke="#101010"/>${mark}`;
 const cutLayer=`<path d="${behindPaths}" class="section-visible" stroke="${strokeBehind}"/>${whiteCap}${fill}${capBoundary}`;
 const angle=Number.isFinite(sample.hatchAngle)?sample.hatchAngle:45;
 svg.setAttribute('viewBox','0 0 592 588');
 svg.setAttribute('data-cut-scale',String(scale));svg.setAttribute('data-reference-scale',String(scale));
 svg.setAttribute('aria-label',side?'Hình chiếu đứng xác định B–B và hình cắt cạnh B–B, cùng tỷ lệ, dóng theo chiều cao.':'Hình cắt đứng A–A và hình chiếu bằng xác định A–A, cùng tỷ lệ, dóng theo chiều dài.');
 svg.innerHTML=`<title>Hình cắt ${title}, ${position}, và hình chiếu xác định vị trí cắt</title><defs>
  <pattern id="sectionHatch" patternUnits="userSpaceOnUse" width="10" height="10" patternTransform="rotate(${angle})"><rect width="10" height="10" fill="#fff"/><path d="M0 0V10" stroke="#111" stroke-width=".85"/></pattern>
 </defs>${styles}<rect width="592" height="588" fill="#fff"/>
 ${projectionLines?`<path data-projection-guides="true" d="${projectionLines}" class="section-projection-guide"/>`:''}
 <g data-section-view="cut">${cutTitle}${cutLayer}</g><g data-section-view="reference">${referenceLayer}</g>
 <text x="296" y="554" text-anchor="middle" class="section-annotation">Hai hình cùng tỷ lệ · ${side?'Dóng theo chiều cao':'Dóng theo chiều dài'}</text>
 <text x="296" y="575" text-anchor="middle" class="section-annotation">${sample.conventionApplied?'Gân cắt dọc không gạch vẫn là vật liệu · Xem ghi chú':'Gạch nét mảnh: vật liệu cắt · Nét liền đậm: đường bao thấy'}</text>`;
 const fallback=$('fallbackDrawing');
 if(fallback){
  fallback.hidden=mode==='original';
  fallback.setAttribute('viewBox',side?'4 22 292 490':'36 306 520 258');
  fallback.setAttribute('aria-label',`Hình chiếu xác định vị trí mặt phẳng ${title}; hình cắt đang được trình bày ở bảng bên phải khi chọn đối chiếu.`);
  fallback.innerHTML=`${styles}${referenceLayer}`;
  const image=$('fallbackReference');if(image)image.hidden=mode!=='original';
  const label=$('fallbackCaption');if(label)label.textContent=mode==='original'?'Quan sát hình vẽ kích thước.':`Vết cắt ${title} trên hình chiếu. Chọn bước 4 để đối chiếu hình cắt hoặc bước 5 để tự luyện.`;
 }
 $('sectionLabel').textContent=`${title} · ${position} · hình cắt toàn phần`;
 const area=physicalPolys.reduce((a,p)=>a+(p.area||0),0);
 const notes=Array.isArray(sample.conventionNotes)?sample.conventionNotes.join(' '):'';
 $('sectionArea').textContent=`Diện tích tiết diện hình học: ${fmt(area)} mm².`+
  (sample.conventionApplied?' Phần không gạch theo quy ước vẫn được tính trong diện tích vật liệu.':'')+(notes?' '+notes:'');
 if($('resultHeading'))$('resultHeading').textContent=side?'HÌNH CẮT CẠNH B–B · TOÀN PHẦN':'HÌNH CẮT ĐỨNG A–A · TOÀN PHẦN';
}

function fmt(v){return Number(v).toLocaleString('vi-VN',{maximumFractionDigits:2});}
function updateUI(){
 const s=data.samples[idx],side=halfView==='side',title=side?'B–B':'A–A';
 const coord=side?fullSection.side.x:s.z,axis=side?'X':'Z',coordinate=`${axis} = ${fmt(coord)} mm`;
 $('sliceRange').min=0;$('sliceRange').max=data.samples.length-1;$('sliceRange').value=idx;
 $('sliceRange').disabled=side;$('playSlice').disabled=side;
 $('sliceRange').setAttribute('aria-valuetext',coordinate);
 if($('planeChip'))$('planeChip').textContent=`${title}: ${coordinate} · song song ${side?'YZ':'XY'}`;
 const planeButton=document.querySelector('[data-mode="plane"]'),sectionButton=document.querySelector('[data-mode="section"]');
 if(planeButton)planeButton.textContent='2. Mặt phẳng cắt '+title;
 if(sectionButton)sectionButton.textContent='4. Hình cắt '+title;
 document.title=pageTitleBase+' – Hình cắt '+title+' toàn phần';
 canvas.setAttribute('aria-label',`Mô hình vật thể với mặt phẳng cắt ${title}, ${coordinate}`);
 if($('practicePanel'))$('practicePanel').querySelector('span').textContent=
  `Quan sát vật thể và mặt phẳng ${title} tại ${coordinate}. Tự vẽ hình cắt toàn phần vào vở, kiểm tra nét và vùng gạch, sau đó mở hình để đối chiếu.`;
 if($('cutNote'))$('cutNote').innerHTML=side?
  `B–B ở giữa chiều dài, <strong>X₀ = ${fmt(coord)} mm</strong>. Bỏ phần <strong>X &lt; X₀</strong>, giữ phần <strong>X ≥ X₀</strong>; nhìn từ phía −X theo hướng +X.`:
  `${data.samples.length} vị trí cắt A–A. Tại <strong>Z₀ = ${fmt(coord)} mm</strong>, giữ phần <strong>Z ≤ Z₀</strong>, bỏ phần <strong>Z &gt; Z₀</strong>; nhìn từ phía +Z theo hướng −Z.`;
 $('sliceValue').textContent=coordinate;
 const controls=$('sliceRange').closest('.controls'),controlLabel=controls&&controls.querySelector('label');
 if(controlLabel)controlLabel.textContent=side?'Mặt phẳng B–B cố định tại giữa chiều dài':'Di chuyển mặt phẳng A–A theo trục Z';
 if($('defaultSlice')){
  $('defaultSlice').disabled=side;
  $('defaultSlice').textContent=side?`B–B cố định: ${coordinate}`:`Về mặt phẳng mặc định Z = ${fmt(data.samples[defaultIndex].z)} mm`;
 }
 if($('halfStatus'))$('halfStatus').textContent=`Hình cắt ${side?'cạnh':'đứng'} ${title} · song song ${side?'YZ':'XY'} · ${coordinate} · Toàn phần`;
 if($('typeReview'))$('typeReview').textContent='Hình cắt toàn phần gồm vùng vật liệu trên mặt phẳng cắt và các nét thấy của phần còn lại. Gạch vật liệu bằng nét mảnh, thường nghiêng 45°; áp dụng quy ước riêng khi có gân hoặc phần tử cắt dọc.';
 const show=mode==='cut'||mode==='section'||(mode==='practice'&&showAnswer);
 $('answerPanel').hidden=!show;$('answerDetails').hidden=!show;
 $('practicePanel').hidden=mode!=='practice'||showAnswer;
 $('hintPanel').hidden=show||mode==='practice';
 if(mode==='original'){
  badge.textContent='Vật thể nguyên vẹn';$('rightTitle').textContent='Hướng dẫn quan sát';
  $('hintPanel').innerHTML=`<div class="symbol">${rendererReady?'3D':'2D'}</div><strong>Quan sát vật thể trước khi cắt</strong><span>${rendererReady?'Xoay mô hình':'Xem hình tham chiếu'} để xác định phần đặc, phần rỗng và các rãnh. Tiếp theo chọn <strong>2. Mặt phẳng cắt ${title}</strong>.</span>`;
 }else if(mode==='plane'){
  badge.textContent='Mặt phẳng '+title;$('rightTitle').textContent='Xác định mặt phẳng '+title;
  $('hintPanel').innerHTML=`<div class="symbol">${title}</div><strong>Mặt phẳng cắt song song ${side?'YZ':'XY'}</strong><span>Vị trí hiện tại: <strong>${coordinate}</strong>. A–A di chuyển được theo Z; B–B cố định giữa chiều dài. Chọn <strong>3. Thực hiện cắt</strong> để xem phần giữ lại và hình cắt.</span>`;
 }else if(mode==='cut'){
  badge.textContent='Vật thể sau cắt · '+title;$('rightTitle').textContent='Hình cắt toàn phần · '+title;
 }else if(mode==='section'){
  badge.textContent='Nhìn vuông góc mặt cắt · '+title;$('rightTitle').textContent='Hình cắt '+title+' · toàn phần';
 }else{
  badge.textContent=showAnswer?'Hình cắt để đối chiếu':'Tự luyện – đang ẩn hình cắt';$('rightTitle').textContent='Tự luyện vẽ hình cắt '+title;
 }
 if(!rendererReady)badge.textContent='Chế độ 2D · '+title;
 $('canvasHelp').textContent=!rendererReady?'Bản vẽ 2D vẫn hoạt động: chọn mặt phẳng cắt, di chuyển A–A, xem hình cắt hoặc tự luyện.':
  mode==='section'?(side?'Camera trực giao: từ −X nhìn theo +X.':'Camera trực giao: từ +Z nhìn theo −Z.')+' Dùng nút phóng to để xem kỹ.':
  'Kéo chuột / ngón tay để xoay · Cuộn / chụm để phóng to, thu nhỏ.';
 sectionSVG();makePlane();invalidate();
}
function resetCamera(){az=halfView==='side'?-1.05:.72;el=.45;dist=9.5;zoom=1;}
function stopPlay(){if(playing!==null){clearInterval(playing);playing=null;}$('playSlice').textContent='▶ Chạy';}
function setMode(next){
 mode=next;showAnswer=false;stopPlay();
 document.querySelectorAll('[data-mode]').forEach(b=>{const active=b.dataset.mode===next;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
 updateUI();
}
document.querySelectorAll('[data-cut-view]').forEach(b=>b.addEventListener('click',()=>{
 if(b.dataset.cutView==='side'&&!fullSection.side)return;
 halfView=b.dataset.cutView;showAnswer=false;stopPlay();resetCamera();
 document.querySelectorAll('[data-cut-view]').forEach(t=>{const selected=t===b;t.classList.toggle('selected',selected);t.setAttribute('aria-pressed',String(selected));});
 updateUI();
}));
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.mode)));
$('sliceRange').addEventListener('input',e=>{
 idx=Math.max(0,Math.min(data.samples.length-1,Math.round(Number(e.target.value)||0)));
 showAnswer=false;stopPlay();updateUI();
});
$('playSlice').addEventListener('click',()=>{
 if(playing!==null){stopPlay();showAnswer=false;updateUI();return;}
 if(halfView==='side')return;
 if(mode==='original')setMode('plane');
 showAnswer=false;$('playSlice').textContent='■ Dừng';
 playing=setInterval(()=>{idx=(idx+1)%data.samples.length;showAnswer=false;updateUI();},1100);
 updateUI();
});
$('defaultSlice').addEventListener('click',()=>{idx=defaultIndex;showAnswer=false;stopPlay();updateUI();});
$('revealBtn').addEventListener('click',()=>{stopPlay();showAnswer=true;updateUI();});
if($('highlightRear'))$('highlightRear').addEventListener('change',sectionSVG);
if($('projectionGuides'))$('projectionGuides').addEventListener('change',sectionSVG);
$('resetView').addEventListener('click',()=>{resetCamera();invalidate();});
$('zoomIn').addEventListener('click',()=>{if(mode==='section')zoom=Math.min(4,zoom*1.18);else dist=Math.max(4,dist/1.18);invalidate();});
$('zoomOut').addEventListener('click',()=>{if(mode==='section')zoom=Math.max(.5,zoom/1.18);else dist=Math.min(26,dist*1.18);invalidate();});
function rendererFallback(error){
 rendererReady=false;gl=null;canvas.hidden=true;
 console.warn('3D không khả dụng; học liệu tiếp tục bằng SVG 2D.',error&&error.message||error);
 if(!$('renderFallback'))host.insertAdjacentHTML('beforeend',`<div class="render-fallback" id="renderFallback" role="status"><strong>Quan sát bằng hình 2D</strong><p>Thiết bị chưa hiển thị được mô hình 3D. Các hình cắt và chức năng tự luyện vẫn sử dụng được.</p><img id="fallbackReference" src="hinh_tham_chieu.png" alt="Hình vẽ kích thước vật thể"><svg id="fallbackDrawing" role="img" xmlns="http://www.w3.org/2000/svg" hidden></svg><p id="fallbackCaption"></p></div>`);
 ['resetView','zoomIn','zoomOut'].forEach(id=>{$(id).disabled=true;$(id).title='Chức năng thay đổi góc nhìn 3D';});
}
const touches=new Map();let oldPinch=null;
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,[e.clientX,e.clientY]);oldPinch=null;});
canvas.addEventListener('pointermove',e=>{if(!touches.has(e.pointerId))return;const old=touches.get(e.pointerId);touches.set(e.pointerId,[e.clientX,e.clientY]);
if(touches.size>=2){const pts=[...touches.values()];const d=Math.hypot(pts[0][0]-pts[1][0],pts[0][1]-pts[1][1]);if(oldPinch){const f=d/oldPinch;if(mode==='section')zoom=Math.min(4,Math.max(.5,zoom*f));else dist=Math.min(26,Math.max(4,dist/f));invalidate();}oldPinch=d;return;}
oldPinch=null;if(mode!=='section'){az-=(e.clientX-old[0])*.008;el=Math.max(-1.38,Math.min(1.38,el+(e.clientY-old[1])*.008));invalidate();}});
const release=e=>{touches.delete(e.pointerId);oldPinch=null;};canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);
canvas.addEventListener('wheel',e=>{e.preventDefault();const f=Math.exp(-e.deltaY*.001);if(mode==='section')zoom=Math.min(4,Math.max(.5,zoom*f));else dist=Math.min(26,Math.max(4,dist/f));invalidate();},{passive:false});
if(window.ResizeObserver)new ResizeObserver(invalidate).observe(host);else window.addEventListener('resize',invalidate);
window.addEventListener('keydown',e=>{if(e.key==='Escape')stopPlay();});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();rendererFallback('Mất ngữ cảnh WebGL');updateUI();});
try{initRenderer();}catch(error){rendererFallback(error);}
setMode('original');
})();
