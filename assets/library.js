/* Thư viện offline: tìm chính xác số mẫu, hỗ trợ tiếng Việt không dấu. */
(()=>{'use strict';
const entries=window.LESSON_CATALOG||[], $=id=>document.getElementById(id);
const home=$('home'), library=$('library'), filter=$('filter'), cards=$('cards');
const topics={
 'ba-hinh-chieu':{title:'BA HÌNH CHIẾU VUÔNG GÓC',sub:'8 vật thể · Hướng đứng, bằng, cạnh · Bản tổng hợp cùng tỷ lệ',hint:'Chọn một mẫu. Quan sát 3D, xác định hướng nhìn rồi tự vẽ vào vở. Bật Tự luyện để ẩn hình đối chiếu; dùng Tổng hợp để kiểm tra vị trí và quan hệ kích thước giữa ba hình chiếu.'},
 'hinh-cat':{title:'HÌNH CẮT TOÀN PHẦN',sub:'8 vật thể · Đứng A–A và cạnh B–B · Phân biệt tiết diện và hình cắt',hint:'Mỗi mẫu có A–A tại 13 vị trí theo Z và B–B cố định ở giữa chiều dài. Dùng nút Tô xanh nét thấy phía sau và đường dóng để đọc cấu tạo. Các mặt phẳng cắt là bài thực hành bổ sung trên vật thể của bài ba hình chiếu.'}
};
let topic='';
const normalize=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase().trim();
const compact=s=>normalize(s).replace(/[^a-z0-9]/g,'');
function matches(m,q){
 if(!q)return true;
 const number=q.match(/^(?:mau\s*)?0*(\d{1,2})$/);
 if(number)return Number(m.num)===Number(number[1]);
 if(/^[0-9.()\sabc]+$/i.test(q)&&q.includes('.'))return compact(m.sourceExercise).includes(compact(q));
 const hay=normalize(m.sourceExercise+' '+m.title+' '+m.focus);
 return q.split(/\s+/).every(word=>hay.includes(word))||compact(m.sourceExercise).includes(compact(q));
}
function render(){
 const q=normalize(filter.value);cards.replaceChildren();const selected=entries.filter(m=>matches(m,q));
 for(const m of selected){
  const a=document.createElement('a');a.className='item';a.href=topic==='hinh-cat'?m.sectionPage:m.projectionPage;
  const thumb=document.createElement('div');thumb.className='thumb';const img=document.createElement('img');img.src=m.thumb;img.loading='lazy';img.alt='Mẫu '+m.num+': '+m.title;thumb.append(img);
  const desc=document.createElement('div');desc.className='item-desc';
  for(const [cls,value]of[['item-title','Mẫu '+m.num],['feature',m.title],['code','Bài gốc: '+m.sourceExercise],['dims','Dài × Cao × Sâu: '+m.size.join(' × ')+' mm'],['enter',topic==='hinh-cat'?'Học hình cắt A–A, B–B →':'Học ba hình chiếu →']]){const s=document.createElement('span');s.className=cls;s.textContent=value;desc.append(s);}
  a.append(thumb,desc);cards.append(a);
 }
 $('resultCount').textContent=selected.length+' / '+entries.length+' mẫu'+(q?' phù hợp với tìm kiếm':'');
 if(!selected.length){const empty=document.createElement('div');empty.className='empty';const strong=document.createElement('strong');strong.textContent='Không tìm thấy mẫu phù hợp.';const p=document.createElement('p');p.textContent='Thử số từ 1 đến 8, mã như 2.01.03b hoặc từ khóa “rãnh”, “mặt trụ”.';const b=document.createElement('button');b.className='back';b.type='button';b.textContent='Xóa tìm kiếm';b.addEventListener('click',()=>{filter.value='';render();filter.focus();});empty.append(strong,p,b);cards.append(empty);}
}
function show(focusHeading=false){
 topic=location.hash.slice(1);const info=topics[topic];
 home.hidden=!!info;library.hidden=!info;
 if(!info){document.title='Học liệu 3D · Vẽ kỹ thuật';return;}
 $('libraryHeading').textContent=info.title;$('librarySub').textContent=info.sub;$('topicHint').textContent=info.hint;
 $('topicMeta').textContent='Chuyên đề '+(topic==='hinh-cat'?'02':'01')+' · Dùng hoàn toàn offline';
 filter.value='';render();document.title=info.title+' · Học liệu 3D';window.scrollTo(0,0);
 if(focusHeading)$('libraryHeading').focus({preventScroll:true});
}
filter.addEventListener('input',render);document.querySelectorAll('[data-topic]').forEach(b=>b.addEventListener('click',()=>{location.hash=b.dataset.topic;}));
$('goHome').addEventListener('click',()=>{location.hash='';window.scrollTo(0,0);});
window.addEventListener('hashchange',()=>show(true));show(false);
})();
