const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert/strict');
const ROOT=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const OUT=path.resolve(process.argv[3]||path.join(ROOT,'kiem-tra-ket-qua'));
fs.mkdirSync(OUT,{recursive:true});
const voids=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
const decode=s=>String(s).replace(/&(?:amp|lt|gt|quot|#39);/g,m=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':"'"}[m]));
function fixture(rel,glMode='normal'){
 const elements={},all=[],warnings=[],intervals=new Map(),calls={draws:0,matrices:[],printed:0};let intervalId=0;
 let document;
 class Element {
  constructor(tag='div',attrs={}){
   this.tagName=tag.toUpperCase();this.tag=tag;this.attrs=attrs;this.id=attrs.id||'';this.dataset={};this.style={};this.children=[];this.parentNode=null;this.listeners={};this._html='';this._text='';this.value=attrs.value||'';this.checked='checked'in attrs;this.disabled='disabled'in attrs;this.hidden='hidden'in attrs;this.width=800;this.height=600;this.clientWidth=800;this.clientHeight=600;this.isConnected=true;
   for(let[k,v]of Object.entries(attrs))if(k.startsWith('data-'))this.dataset[k.slice(5).replace(/-([a-z])/g,(_,s)=>s.toUpperCase())]=v;
   this.classList={toggle:(cl,force)=>{let c=new Set((this.attrs.class||'').split(/\s+/));let add=force===undefined?!c.has(cl):force;add?c.add(cl):c.delete(cl);this.attrs.class=[...c].join(' ')},contains:cl=>(this.attrs.class||'').split(/\s+/).includes(cl)};
   all.push(this);if(this.id)elements[this.id]=this;
  }
  addEventListener(t,fn){(this.listeners[t]??=[]).push(fn)}
  emit(t,props={}){const e={target:this,prevented:false,preventDefault(){this.prevented=true},...props};for(let fn of this.listeners[t]||[])fn(e);return e;}
  setAttribute(k,v){this.attrs[k]=String(v)}getAttribute(k){return this.attrs[k]??null}
  get innerHTML(){return this._html}set innerHTML(s){this._html=s;this._text='';this.children=[];parse(s,this)}
  get textContent(){return this._text+this.children.map(x=>x.textContent).join('')}set textContent(t){this._text=String(t);this.children=[];this._html=String(t)}
  appendChild(el){this.children.push(el);el.parentNode=this;return el}
  get childElementCount(){return this.children.length}
  descendants(){return this.children.flatMap(c=>[c,...c.descendants()])}
  matches(selector){
   const notDisabled=selector.includes(':not([disabled])');selector=selector.replace(':not([disabled])','');if(notDisabled&&this.disabled)return false;
   if(selector.startsWith('.'))return this.classList.contains(selector.slice(1));
   if(selector.startsWith('#'))return this.id===selector.slice(1);
   const m=selector.match(/^([a-zA-Z][\w-]*)?(?:\[([^=\]]+)(?:=["']?([^\]"']*)["']?)?\])?$/);if(!m)return false;
   if(m[1]&&this.tag!==m[1].toLowerCase())return false;
   if(m[2]){if(m[2]==='hidden')return this.hidden;if(!(m[2]in this.attrs))return false;if(m[3]!==undefined&&this.attrs[m[2]]!==m[3])return false;}
   return true;
  }
  querySelectorAll(q){return this.descendants().filter(el=>q.split(',').some(s=>el.matches(s.trim())))}
  querySelector(q){return this.querySelectorAll(q)[0]||null}
  closest(q){for(let e=this;e;e=e.parentNode)if(e.matches(q))return e;return null}
  contains(el){for(let e=el;e;e=e.parentNode)if(e===this)return true;return false}
  insertAdjacentHTML(_,s){this._html+=s;parse(s,this)}
  setPointerCapture(){}focus(){document.activeElement=this}
  getClientRects(){return this.closest('[hidden]')?[]:[{}]}
  getContext(){return glMode==='null'?null:gl}
 }
 function parse(text,parent){
  const stack=[parent];for(const token of text.match(/<!--[\s\S]*?-->|<![^>]*>|<\/?[a-zA-Z][^>]*>|[^<]+/g)||[]){
   if(token.startsWith('<!'))continue;
   if(token.startsWith('</')){const tag=token.match(/^<\/([^ >]+)/)[1].toLowerCase();for(let i=stack.length-1;i>0;i--)if(stack[i].tag===tag){stack.length=i;break;}continue;}
   if(token.startsWith('<')){
    const tag=token.match(/^<([\w-]+)/)[1].toLowerCase(),attrs={};
    const raw=token.slice(tag.length+1,-1).replace(/\/$/,'');for(const m of raw.matchAll(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+)))?/g))attrs[m[1]]=decode(m[2]??m[3]??m[4]??'');
    const el=new Element(tag,attrs);stack.at(-1).appendChild(el);if(!voids.has(tag)&&!token.endsWith('/>'))stack.push(el);
   }else stack.at(-1)._text+=decode(token);
  }
 }
 const holder=new Element('document'),html=fs.readFileSync(path.join(ROOT,rel),'utf8');parse(html,holder);
 document={getElementById:id=>elements[id]||null,querySelector:q=>holder.querySelector(q),querySelectorAll:q=>holder.querySelectorAll(q),createElement:tag=>new Element(tag),title:holder.querySelector('title').textContent,body:holder.querySelector('body'),listeners:{},addEventListener(t,fn){(this.listeners[t]??=[]).push(fn)},emit(t,p={}){const e={prevented:false,preventDefault(){this.prevented=true},...p};for(let f of this.listeners[t]||[])f(e);return e;}};document.activeElement=document.body;
 let objectId=0;
 const gl=new Proxy({getShaderParameter:()=>glMode!=='compile',getProgramParameter:()=>glMode!=='link',getShaderInfoLog:()=>glMode==='compile'?'Test shader compile failure':'',getProgramInfoLog:()=>glMode==='link'?'Test link failure':'',createShader:()=>({id:++objectId}),createProgram:()=>({id:++objectId}),createBuffer:()=>({id:++objectId}),getUniformLocation:()=>0,getAttribLocation:()=>0,drawArrays:()=>calls.draws++,uniformMatrix4fv:(_,transpose,m)=>{assert(m.every(Number.isFinite),'Finite camera matrix');calls.matrices.push([...m]);}}, {get:(o,k)=>o[k]??(/^[A-Z_0-9]+$/.test(k)?1:()=>{})});
 const ctx={console:{log:()=>{},error:()=>{},warn:(...args)=>warnings.push(args.map(String).join(' '))},document,ResizeObserver:class{observe(){}},requestAnimationFrame:fn=>fn(),setInterval:fn=>{intervals.set(++intervalId,fn);return intervalId},clearInterval:id=>intervals.delete(id),Float32Array,Map,Number,Math};
 ctx.window=ctx;ctx.addEventListener=(...args)=>document.addEventListener(...args);ctx.devicePixelRatio=1;ctx.print=()=>calls.printed++;
 vm.createContext(ctx);
 for(const script of holder.querySelectorAll('script[src]')){const file=path.resolve(ROOT,path.dirname(rel),script.attrs.src);vm.runInContext(fs.readFileSync(file,'utf8'),ctx,{filename:file});}
 return {elements,document,ctx,intervals,warnings,calls,modes:holder.querySelectorAll('[data-mode]'),cuts:holder.querySelectorAll('[data-cut-view]')};
}
function clickMode(f,mode){const el=f.modes.find(e=>e.dataset.mode===mode);assert(el,mode+' exists');el.emit('click')}
function clickCut(f,dir){const el=f.cuts.find(e=>e.dataset.cutView===dir);assert(el,dir+' exists');el.emit('click')}
const results={scope:'Node vm with a DOM fixture, WebGL stub; not browser/GPU or layout verification',projection:[],section:[]};
for(let i=1;i<=8;i++)for(const glMode of ['normal','null','compile','link']){
 const n=String(i).padStart(2,'0');
 let f=fixture(`mau-${n}/index.html`,glMode),e=f.elements;
 clickMode(f,'front');e.practiceMode.checked=true;e.practiceMode.emit('change');assert(e.singleImage.hidden);assert(!e.answerHidden.hidden);
 e.revealAnswer.emit('click');assert(!e.singleImage.hidden);clickMode(f,'top');assert(e.singleImage.hidden);
 clickMode(f,'all');assert(e['view-all'].hidden);assert(!e.allAnswerHidden.hidden);e.revealAllAnswer.emit('click');assert(!e['view-all'].hidden);assert(e.allAnswerHidden.hidden);
 clickMode(f,'side');assert(e.singleImage.hidden);e.revealAnswer.emit('click');e.practiceMode.checked=false;e.practiceMode.emit('change');assert(!e.singleImage.hidden);
 e.openReference.focus();e.openReference.emit('click');assert(!e.refModal.hidden);assert.equal(f.document.activeElement.id,'closeReference');
 const trap=f.document.emit('keydown',{key:'Tab',shiftKey:true});assert(trap.prevented);assert.equal(f.document.activeElement.tag,'a');
 const escape=f.document.emit('keydown',{key:'Escape'});assert(escape.prevented);assert(e.refModal.hidden);assert.equal(f.document.activeElement.id,'openReference');
 for(let mode of ['free','front','top','side','all'])clickMode(f,mode);
 assert.equal(e.cadCanvas.hidden,glMode!=='normal');if(glMode!=='normal')assert(e.renderFallback);
 assert.equal(e['view-all'].hidden,false);
 const printer=f.document.querySelector('[data-print]');printer.emit('click');assert.equal(f.calls.printed,1);
 results.projection.push({sample:n,renderer:glMode,passed:true,drawCalls:f.calls.draws});
 f=fixture(`mau-${n}/hinh-cat.html`,glMode);e=f.elements;
 const def=f.ctx.SECTION_DATA.defaultIndex,fmt=v=>Number(v).toLocaleString('vi-VN',{maximumFractionDigits:2});
 assert.equal(Number(e.sliceRange.value),def);assert(e.defaultSlice.textContent.includes(fmt(f.ctx.SECTION_DATA.samples[def].z)));
 for(let dir of ['front','side']){
  clickCut(f,dir);assert.equal(e.sliceRange.disabled,dir==='side');assert.equal(e.playSlice.disabled,dir==='side');
  for(let mode of ['original','plane','cut','section','practice'])clickMode(f,mode);
  assert(e.answerPanel.hidden);e.revealBtn.emit('click');assert(!e.answerPanel.hidden);
  assert.equal(e.sectionDrawing.getAttribute('data-cut-scale'),e.sectionDrawing.getAttribute('data-reference-scale'));
  assert(e.sectionDrawing.getAttribute('aria-label').includes(dir==='side'?'B–B':'A–A'));
  assert(f.document.title.includes(dir==='side'?'B–B':'A–A'));assert(!f.document.title.includes(dir==='side'?'A–A':'B–B'));
 }
 clickCut(f,'front');assert(e.answerPanel.hidden);e.revealBtn.emit('click');clickCut(f,'side');assert(e.answerPanel.hidden);
 clickCut(f,'front');clickMode(f,'practice');e.revealBtn.emit('click');e.defaultSlice.emit('click');assert(e.answerPanel.hidden);
 clickMode(f,'section');
 for(let idx=0;idx<13;idx++){
  e.sliceRange.value=idx;e.sliceRange.emit('input');assert(e.sectionLabel.textContent.includes(fmt(f.ctx.SECTION_DATA.samples[idx].z)));
  assert(!e.sectionDrawing.innerHTML.includes('NaN'));assert(e.sectionDrawing.innerHTML.includes('sectionHatch'));
 }
 e.projectionGuides.checked=true;e.projectionGuides.emit('change');assert(e.sectionDrawing.innerHTML.includes('data-projection-guides'));
 e.projectionGuides.checked=false;e.projectionGuides.emit('change');assert(!e.sectionDrawing.innerHTML.includes('data-projection-guides'));
 clickMode(f,'practice');e.revealBtn.emit('click');e.playSlice.emit('click');assert(e.answerPanel.hidden);assert.equal(f.intervals.size,1);const before=Number(e.sliceRange.value);[...f.intervals.values()][0]();assert.equal(Number(e.sliceRange.value),(before+1)%13);assert(e.answerPanel.hidden);
 e.revealBtn.emit('click');assert.equal(f.intervals.size,0);assert(!e.answerPanel.hidden);
 if(glMode!=='normal'){assert(e.renderFallback);assert(e.fallbackDrawing.innerHTML.includes('section-cut-guide'));assert(!e.fallbackDrawing.innerHTML.includes('sectionHatch'));assert(!e.fallbackDrawing.hidden);assert.equal(f.calls.draws,0)}else assert(f.calls.draws>0);
 clickMode(f,'original');assert(e.answerPanel.hidden);clickMode(f,'section');const sectionPrinter=f.document.querySelector('[data-print]');sectionPrinter.emit('click');assert.equal(f.calls.printed,1);
 e.defaultSlice.emit('click');e.projectionGuides.checked=false;e.projectionGuides.emit('change');
 if(glMode==='normal'){
  const save=dir=>{const metadata=`Mẫu ${n} · Bài ${f.ctx.LESSON_BY_ID[n].sourceExercise} · ${e.sectionLabel.textContent}`;const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 592 588" role="img"><title>'+metadata+'</title>'+e.sectionDrawing.innerHTML.replace(/<title>[\s\S]*?<\/title>/,'')+'</svg>';fs.writeFileSync(path.join(OUT,`mau_${n}_${dir}.svg`),svg);};
  save('AA');if(n==='04'){for(const slice of [4,8,9]){e.sliceRange.value=slice;e.sliceRange.emit('input');assert(f.ctx.FULL_SECTION_GEOMETRY.frontSamples[slice].conventionApplied);assert(e.sectionArea.textContent.includes('Phần không gạch'));save('AA_index'+slice)}}clickCut(f,'side');save('BB');
  // Lost context must preserve the active 2D lesson.
  e.cadCanvas.emit('webglcontextlost');assert(e.renderFallback);assert(!e.answerPanel.hidden);clickMode(f,'practice');assert(e.answerPanel.hidden);e.revealBtn.emit('click');assert(!e.answerPanel.hidden);
 }
 results.section.push({sample:n,renderer:glMode,passed:true,frontSlices:13,defaultIndex:def,defaultZ:f.ctx.SECTION_DATA.samples[def].z,drawCalls:f.calls.draws});
}
results.summary={projectionCases:results.projection.length,sectionCases:results.section.length,sliceTransitions:results.section.length*13,exportedSvgFigures:19,rendererConditions:['normal stub','no WebGL','shader compile failure','program link failure']};
fs.writeFileSync(path.join(OUT,'results.json'),JSON.stringify(results,null,2));
console.log(JSON.stringify({passedProjection:results.projection.length,passedSection:results.section.length,sliceTransitions:results.section.length*13,rendererModes:['normal','null','compile','link'],exports:19},null,2));
module.exports={fixture,clickCut,clickMode};
