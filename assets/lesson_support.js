/* Tiện ích học tập và metadata chung. Không tải tài nguyên trực tuyến. */
(()=>{'use strict';
const page=document.body, m=window.LESSON_BY_ID?.[page.dataset.sample];
if(m){
 const vals={exercise:m.sourceExercise,dimensions:m.size.join(' × ')+' mm',feature:m.title,cad:m.cadFile};
 document.querySelectorAll('[data-meta]').forEach(el=>{if(vals[el.dataset.meta])el.textContent=vals[el.dataset.meta];});
}
document.querySelectorAll('[data-print]').forEach(button=>button.addEventListener('click',()=>{
 const status=document.getElementById('printStatus');
 if(page.dataset.lesson==='projection'){
  const single=document.getElementById('singleImage'),all=document.getElementById('view-all');
  const visible=(el)=>!!el&&!el.hidden&&el.getClientRects().length>0;
  if(!visible(single)&&!visible(all)){if(status)status.textContent='Chọn một hình chiếu hoặc Tổng hợp, rồi mở hình đối chiếu trước khi in.';return;}
 }else if(page.dataset.lesson==='section'){
  const answer=document.getElementById('answerPanel');
  if(!answer||answer.hidden){if(status)status.textContent='Mở hình cắt để đối chiếu trước khi in.';return;}
 }
 if(status)status.textContent='';window.print();
}));
})();
