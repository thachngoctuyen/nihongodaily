'use strict';
const $=id=>document.getElementById(id), NS='sk-deetas-nihongo-v100';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s??'').normalize('NFKC').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
const cleanJP=s=>String(s??'').normalize('NFKC').replace(/\s+/g,'').trim();
function readStore(){try{return JSON.parse(localStorage.getItem(NS)||'{}')||{}}catch{return{}}}
const initial=readStore();
const state={tab:'daily',date:'',category:'all',status:'all',query:'',page:0,expanded:new Set(),mastered:new Set(Array.isArray(initial.mastered)?initial.mastered:[]),saved:new Set(Array.isArray(initial.saved)?initial.saved:[]),custom:Array.isArray(initial.custom)?initial.custom:[],reviewPos:0,revealed:false,reverse:false};
let raw=[], unique=[], dates=[], vocab=[], grammars=[], reviewQueue=[], index=new Map(), toastTimer;
function notify(msg){$('toast').textContent=msg;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3200)}
function validRow(r){return r&&typeof r.jp==='string'&&r.jp.trim()&&typeof r.vi==='string'&&r.vi.trim()&&Array.isArray(r.vocab)&&r.vocab.every(x=>typeof x==='string')&&typeof r.grammar==='string'&&typeof r.subject==='string'&&(r.date===''||/^\d{4}-\d{2}-\d{2}$/.test(r.date))&&['Đời sống','Công việc'].includes(r.category);}
function persist(){try{localStorage.setItem(NS,JSON.stringify({mastered:[...state.mastered],saved:[...state.saved],custom:state.custom}));}catch{notify('Không thể lưu tiến độ trên trình duyệt này. Hãy xuất bản sao lưu.');}}
function rebuild(){
 const seen=new Set();raw=[...base,...state.custom.filter(validRow)].filter(r=>{const k=r.date+'|'+cleanJP(r.jp);if(seen.has(k))return false;seen.add(k);return true;}).map((r,i)=>({...r,id:'s'+i,key:cleanJP(r.jp)}));
 index=new Map(raw.map(r=>[r.id,r]));
 const uni=new Map();for(const r of raw){if(!uni.has(r.key))uni.set(r.key,r)}unique=[...uni.values()];
 dates=[...new Set(raw.map(r=>r.date).filter(Boolean))].sort().reverse();
 if(!dates.includes(state.date))state.date=defaultDate();
 const vm=new Map(),gm=new Map();
 for(const r of unique){
  for(const entry of r.vocab){const sep=entry.indexOf(':');const term=sep>=0?entry.slice(0,sep).trim():entry;const def=sep>=0?entry.slice(sep+1).trim():'';const k=term.normalize('NFKC');if(!vm.has(k))vm.set(k,{term,def,refs:[]});vm.get(k).refs.push(r);}
  for(const entry of r.grammar.split(';').map(x=>x.trim()).filter(Boolean)){const sep=entry.indexOf(':');const term=sep>=0?entry.slice(0,sep).trim():entry;const def=sep>=0?entry.slice(sep+1).trim():'';const k=term.normalize('NFKC');if(!gm.has(k))gm.set(k,{term,def,refs:[]});gm.get(k).refs.push(r)}
 }
 vocab=[...vm.values()].sort((a,b)=>b.refs.length-a.refs.length||a.term.localeCompare(b.term,'ja'));
 grammars=[...gm.values()].sort((a,b)=>b.refs.length-a.refs.length||a.term.localeCompare(b.term,'ja'));
}
let base=[];
function defaultDate(){const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const get=t=>p.find(x=>x.type===t)?.value;const today=get('year')+'-'+get('month')+'-'+get('day');return dates.find(d=>d<=today)||dates.at(-1)||'';}
function formatDate(d){return d?d.split('-').reverse().join('/'):'Bổ sung'}
function countMastered(arr){return arr.filter(r=>state.mastered.has(r.key)).length}
function updateStats(){
 $('total').textContent=unique.length;$('mastered').textContent=countMastered(unique);$('remaining').textContent=unique.length-countMastered(unique);
 $('masteredNote').textContent=unique.length?Math.round(countMastered(unique)/unique.length*100)+'% kho câu mẫu':'0%';$('navReview').textContent=unique.length-countMastered(unique);$('navSaved').textContent=unique.filter(r=>state.saved.has(r.key)).length;
}
const titles={daily:['Bài học mỗi ngày','10 câu theo ngày · 5 đời sống, 5 công việc'],all:['Tất cả câu mẫu','Kho câu tiếng Nhật giao tiếp và kết cấu thép.'],vocab:['Từ vựng','Kanji, hiragana và nghĩa tiếng Việt.'],grammar:['Ngữ pháp','Tra cứu cấu trúc theo các câu đã học.'],review:['Ôn tập','Tự dịch, nghe và kiểm tra khả năng ghi nhớ.'],saved:['Yêu thích','Những câu bạn muốn xem lại.'],settings:['Cài đặt & sao lưu','Quản lý dữ liệu học tập của bạn.']};
function navigate(tab){
 if(!titles[tab])return;state.tab=tab;state.query='';state.category='all';state.status='all';state.page=0;state.revealed=false;state.reviewPos=0;
 if(tab==='review')reviewQueue=unique.filter(r=>!state.mastered.has(r.key)).map(r=>r.id);
 render();
 window.scrollTo({top:0,behavior:'instant'});
 const active=document.querySelector('#nav button.active');if(active&&window.innerWidth<=680)active.scrollIntoView({inline:'nearest',block:'nearest'});
}
function matching(r){return (state.category==='all'||state.category===r.category)&&(state.status==='all'||(state.status==='learned'?state.mastered.has(r.key):!state.mastered.has(r.key)))&&(!state.query||norm([r.jp,r.vi,r.vocab.join(' '),r.grammar,r.subject].join(' ')).includes(norm(state.query.trim())))}
function categories(){return '<div class="seg" aria-label="Chủ đề">'+[['all','Tất cả'],['Đời sống','Đời sống'],['Công việc','Công việc']].map(([key,label])=>'<button data-cat="'+esc(key)+'" class="'+(state.category===key?'active':'')+'">'+label+'</button>').join('')+'</div>'}
function searchBox(){return '<input type="search" id="query" placeholder="Tìm tiếng Nhật hoặc tiếng Việt…" aria-label="Tìm kiếm" value="'+esc(state.query)+'">'}
function controls(){
 let h='';
 if(state.tab==='daily'){h='<h2 class="section-heading">Bài học theo ngày</h2><div class="filters"><select id="date" aria-label="Ngày học">'+dates.map(d=>'<option value="'+d+'" '+(d===state.date?'selected':'')+'>'+formatDate(d)+'</option>').join('')+'</select><button data-action="prev-day" '+(dates.indexOf(state.date)>=dates.length-1?'disabled':'')+'>‹ Hôm trước</button><button data-action="today">Hôm nay</button><button data-action="next-day" '+(dates.indexOf(state.date)<=0?'disabled':'')+'>Hôm sau ›</button>'+categories()+'</div><div class="result-line"><span id="resultCount"></span><button class="subtle" data-action="expand-all">Hiện phân tích tất cả</button></div>'}
 if(state.tab==='all'||state.tab==='saved'){h='<h2 class="section-heading">'+(state.tab==='all'?'Kho câu mẫu':'Câu đã lưu')+'</h2><div class="filters">'+searchBox()+'<select id="status" aria-label="Trạng thái"><option value="all">Mọi trạng thái</option><option value="learned" '+(state.status==='learned'?'selected':'')+'>Đã thuộc</option><option value="unlearned" '+(state.status==='unlearned'?'selected':'')+'>Chưa thuộc</option></select>'+categories()+'</div><div class="result-line"><span id="resultCount"></span></div>'}
 if(state.tab==='vocab'||state.tab==='grammar'){h='<h2 class="section-heading">'+(state.tab==='vocab'?'Từ vựng trong bài học':'Cấu trúc đã học')+'</h2><div class="filters">'+searchBox()+'</div><div class="result-line"><span id="resultCount"></span></div>'}
 if(state.tab==='review'){h='<h2 class="section-heading">Thẻ ôn tập</h2><div class="filters"><div class="seg"><button data-review-mode="jp" class="'+(!state.reverse?'active':'')+'">Nhật → Việt</button><button data-review-mode="vi" class="'+(state.reverse?'active':'')+'">Việt → Nhật</button></div><button data-action="shuffle">Trộn câu</button><button data-action="review-all">Ôn tất cả</button></div>'}
 if(state.tab==='settings')h='<h2 class="section-heading">Dữ liệu cá nhân</h2>';
 $('controls').innerHTML=h;
}
function detail(r){return '<div class="detail"><div><h3>Từ vựng · 語彙</h3><ul>'+r.vocab.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul></div><div><h3>Ngữ pháp · 文法</h3><p>'+esc(r.grammar)+'</p></div><div><h3>Chủ vị · 主語・述語</h3><p>'+esc(r.subject)+'</p></div></div>'}
function card(r,num){const expanded=state.expanded.has(r.id);return '<article class="lesson-card"><div class="lesson-top"><span class="number">'+String(num).padStart(2,'0')+'</span><span class="category '+(r.category==='Đời sống'?'life':'')+'">'+esc(r.category)+'</span><span class="lesson-date">'+formatDate(r.date)+'</span></div><div class="japanese" lang="ja">'+esc(r.jp)+'</div><p class="translation">'+esc(r.vi)+'</p>'+ (expanded?detail(r):'')+'<div class="actions"><button data-action="speak" data-id="'+r.id+'" aria-label="Nghe tiếng Nhật">▶ Nghe</button><button data-action="detail" data-id="'+r.id+'" aria-expanded="'+expanded+'">'+(expanded?'Ẩn phân tích':'Từ vựng & ngữ pháp')+'</button><span class="spacer"></span><button data-action="save" data-id="'+r.id+'" aria-pressed="'+state.saved.has(r.key)+'" class="'+(state.saved.has(r.key)?'saved':'')+'">'+(state.saved.has(r.key)?'★ Đã lưu':'☆ Lưu')+'</button><button data-action="master" data-id="'+r.id+'" aria-pressed="'+state.mastered.has(r.key)+'" class="'+(state.mastered.has(r.key)?'marked':'')+'">'+(state.mastered.has(r.key)?'✓ Đã thuộc':'Đánh dấu thuộc')+'</button></div></article>'}
function paginate(items,limit){const max=Math.max(0,Math.ceil(items.length/limit)-1);state.page=Math.min(max,Math.max(0,state.page));return {slice:items.slice(state.page*limit,(state.page+1)*limit),html:max?'<div class="pagination"><button data-action="prev-page" '+(!state.page?'disabled':'')+'>Trước</button><span>Trang '+(state.page+1)+' / '+(max+1)+'</span><button data-action="next-page" '+(state.page===max?'disabled':'')+'>Sau</button></div>':''}}
function listContent(){
 const list=(state.tab==='daily'?raw.filter(r=>r.date===state.date):state.tab==='saved'?unique.filter(r=>state.saved.has(r.key)):unique).filter(matching);
 const count=$('resultCount');if(count)count.textContent=list.length+' câu'+(state.tab==='daily'?' · '+countMastered(list)+' đã thuộc':'');
 if(!list.length){$('content').innerHTML='<div class="empty"><h2>'+ (state.tab==='saved'&&!state.query?'Chưa có câu yêu thích':'Không tìm thấy câu phù hợp')+'</h2><p>'+ (state.tab==='saved'?'Chọn ☆ Lưu ở một câu bất kỳ để thêm vào đây.':'Thử thay đổi từ khóa hoặc bộ lọc.')+'</p></div>';return;}
 const p=paginate(list,state.tab==='daily'?100:20);$('content').innerHTML='<div class="sentence-list">'+p.slice.map((r,i)=>card(r,state.page*(state.tab==='daily'?100:20)+i+1)).join('')+'</div>'+p.html;
}
function dictContent(){
 const list=(state.tab==='vocab'?vocab:grammars).filter(x=>!state.query||norm([x.term,x.def,...x.refs.map(r=>r.jp+' '+r.vi)].join(' ')).includes(norm(state.query.trim())));
 $('resultCount').textContent=list.length+' mục';if(!list.length){$('content').innerHTML='<div class="empty">Không tìm thấy mục phù hợp.</div>';return;}
 const p=paginate(list,30);$('content').innerHTML='<div class="dictionary">'+p.slice.map(x=>'<details class="dict-item"><summary><div><strong lang="ja">'+esc(x.term)+'</strong><p>'+esc(x.def||'Xem ví dụ trong bài học')+'</p></div></summary>'+x.refs.slice(0,5).map(r=>'<div class="example"><b lang="ja">'+esc(r.jp)+'</b><p>'+esc(r.vi)+'</p><button data-action="speak" data-id="'+r.id+'" class="subtle">▶ Nghe</button></div>').join('')+'</details>').join('')+'</div>'+p.html;
}
function reviewContent(){
 if(!reviewQueue.length){$('content').innerHTML='<div class="empty"><h2>Đã hoàn thành lượt ôn tập!</h2><p>Chọn Ôn tất cả để luyện lại toàn bộ kho câu.</p><button class="primary" data-action="review-all" style="margin-top:15px">Ôn tất cả</button></div>';return;}
 state.reviewPos=Math.max(0,Math.min(reviewQueue.length-1,state.reviewPos));
 const r=index.get(reviewQueue[state.reviewPos]);if(!r){reviewQueue=[];reviewContent();return;}
 $('content').innerHTML='<article class="lesson-card review-card"><div class="lesson-top"><span class="category '+(r.category==='Đời sống'?'life':'')+'">'+esc(r.category)+'</span><span class="lesson-date">'+(state.reviewPos+1)+' / '+reviewQueue.length+'</span></div><div class="progress"><span style="width:'+((state.reviewPos+1)/reviewQueue.length*100)+'%"></span></div><p class="review-prompt">'+(state.reverse?'Hãy dịch sang tiếng Nhật.':'Hãy tự dịch sang tiếng Việt.')+'</p><div class="japanese" lang="'+(state.reverse?'vi':'ja')+'">'+esc(state.reverse?r.vi:r.jp)+'</div>'+ (state.revealed?'<div class="review-result"><strong>Đáp án</strong><p lang="'+(state.reverse?'ja':'vi')+'">'+esc(state.reverse?r.jp:r.vi)+'</p>'+detail(r)+'</div>':'<button class="primary" data-action="reveal">Hiện đáp án</button>')+'<div class="review-actions"><button data-action="speak" data-id="'+r.id+'">▶ Nghe</button><button data-action="review-skip">Câu tiếp theo</button>'+(state.revealed?'<button class="primary" data-action="review-master" data-id="'+r.id+'">✓ Đã thuộc</button>':'')+'</div></article>';
}
function settingsContent(){
 $('content').innerHTML='<div class="settings-panel"><h2>Tiến độ & dữ liệu</h2><p>Tiến độ và câu yêu thích được lưu trong trình duyệt này. Xuất bản sao lưu nếu bạn dùng máy tính hoặc điện thoại khác.</p><div class="data-actions"><button data-action="export-progress">Xuất bản sao lưu JSON</button><button data-action="export-lessons">Xuất kho câu mẫu JSON</button><button data-action="import">Nhập dữ liệu JSON</button><button data-action="reset" class="danger">Xóa trạng thái đã thuộc và yêu thích</button></div></div><div class="settings-panel"><h2>Phát âm và học ngoại tuyến</h2><p>Nút Nghe sử dụng giọng đọc tiếng Nhật của trình duyệt. Chất lượng phụ thuộc vào giọng đã cài đặt trên thiết bị.</p><p>Nếu trình duyệt hỗ trợ, hãy thêm ứng dụng vào màn hình chính. Bài học có thể dùng lại khi offline sau lần tải thành công; phạm vi hỗ trợ phụ thuộc vào trình duyệt và đăng nhập của Site.</p></div><div class="settings-panel"><h2>Nguồn dữ liệu V1.01</h2><p>365 bài học từ 19/12/2026 đến 18/12/2027: 3.650 câu theo ngày và 22 câu bổ sung. Nội dung mới được soạn từ các tình huống và mẫu ngữ pháp; không trùng lặp nguyên câu.</p><p>Đã nạp sẵn bài học cả năm. Có thể nhập bản JSON bổ sung tại đây.</p></div>';
}
function rail(){
 const day=raw.filter(r=>r.date===state.date), n=countMastered(day), all=countMastered(unique);
 $('rail').innerHTML='<div class="rail-card"><h2>Tiến độ bài học</h2><p>'+formatDate(state.date)+'</p><div class="big">'+n+' / '+day.length+'</div><div class="progress" aria-label="Tiến độ bài học"><span style="width:'+(day.length?n/day.length*100:0)+'%"></span></div><p>'+ (n===day.length&&day.length?'Đã hoàn thành bài học!':'Còn '+(day.length-n)+' câu chưa thuộc')+'</p><button class="primary" data-nav="review">Bắt đầu ôn tập</button></div><div class="rail-card"><h2>Kho học của bạn</h2><div class="mini-line"><span>Bài học theo ngày</span><b>'+dates.length+'</b></div><div class="mini-line"><span>Từ vựng</span><b>'+vocab.length+'</b></div><div class="mini-line"><span>Câu yêu thích</span><b>'+unique.filter(r=>state.saved.has(r.key)).length+'</b></div><div class="mini-line"><span>Đã thuộc</span><b>'+all+'/'+unique.length+'</b></div><button data-nav="settings">Cài đặt & sao lưu</button></div>';
}
function content(){updateStats();rail();if(['daily','all','saved'].includes(state.tab))listContent();else if(['vocab','grammar'].includes(state.tab))dictContent();else if(state.tab==='review')reviewContent();else settingsContent();}
function render(){document.querySelectorAll('[data-nav]').forEach(btn=>btn.classList.toggle('active',btn.dataset.nav===state.tab));$('heading').textContent=titles[state.tab][0];$('subtitle').textContent=titles[state.tab][1];controls();content()}
function speak(r){if(!r)return;if(!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window)){notify('Trình duyệt này chưa hỗ trợ đọc thành tiếng.');return;}try{window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(r.jp);u.lang='ja-JP';u.rate=.88;const v=window.speechSynthesis.getVoices().find(x=>x.lang.toLowerCase().startsWith('ja'));if(v)u.voice=v;u.onerror=()=>notify('Không phát được âm thanh. Hãy kiểm tra giọng tiếng Nhật của thiết bị.');window.speechSynthesis.speak(u)}catch{notify('Không phát được âm thanh trên thiết bị này.');}}
function toggle(set,r){if(!r)return;set.has(r.key)?set.delete(r.key):set.add(r.key);persist();content()}
function download(data,name){const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||b.disabled)return;
 if(b.dataset.nav){navigate(b.dataset.nav);return;}
 if(b.id==='searchTop'){navigate('all');$('query')?.focus();return;}
 if(b.dataset.cat){state.category=b.dataset.cat;state.page=0;controls();content();return;}
 if(b.dataset.reviewMode){state.reverse=b.dataset.reviewMode==='vi';state.revealed=false;controls();reviewContent();return;}
 const r=index.get(b.dataset.id);
 switch(b.dataset.action){
 case 'speak':speak(r);break;
 case 'detail':if(state.expanded.has(r.id))state.expanded.delete(r.id);else state.expanded.add(r.id);content();break;
 case 'save':toggle(state.saved,r);break;
 case 'master':toggle(state.mastered,r);break;
 case 'expand-all':{const day=raw.filter(r=>r.date===state.date&&matching(r));const all=day.every(r=>state.expanded.has(r.id));day.forEach(r=>all?state.expanded.delete(r.id):state.expanded.add(r.id));b.textContent=all?'Hiện phân tích tất cả':'Ẩn phân tích tất cả';content();break;}
 case 'prev-day':case 'next-day':case 'today':state.date=b.dataset.action==='today'?defaultDate():dates[dates.indexOf(state.date)+(b.dataset.action==='prev-day'?1:-1)]||state.date;state.page=0;controls();content();break;
 case 'prev-page':state.page--;content();$('controls').scrollIntoView({block:'start'});break;
 case 'next-page':state.page++;content();$('controls').scrollIntoView({block:'start'});break;
 case 'reveal':state.revealed=true;reviewContent();break;
 case 'shuffle':for(let i=reviewQueue.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[reviewQueue[i],reviewQueue[j]]=[reviewQueue[j],reviewQueue[i]]}state.reviewPos=0;state.revealed=false;reviewContent();break;
 case 'review-all':reviewQueue=unique.map(r=>r.id);state.reviewPos=0;state.revealed=false;reviewContent();break;
 case 'review-skip':if(reviewQueue.length)state.reviewPos=(state.reviewPos+1)%reviewQueue.length;state.revealed=false;reviewContent();break;
 case 'review-master':if(r){state.mastered.add(r.key);persist();reviewQueue.splice(state.reviewPos,1);if(state.reviewPos>=reviewQueue.length)state.reviewPos=0;state.revealed=false;content();}break;
 case 'export-progress':download({version:1,mastered:[...state.mastered],saved:[...state.saved],custom:state.custom},'nihongo-progress.json');break;
 case 'export-lessons':download({version:1,lessons:raw.map(({key,...r})=>r)},'nihongo-lessons.json');break;
 case 'import':$('importFile').click();break;
 case 'reset':if(confirm('Xóa tất cả trạng thái đã thuộc và câu yêu thích trên thiết bị này? Kho câu vẫn được giữ.')){state.mastered.clear();state.saved.clear();persist();content();notify('Đã xóa tiến độ và câu yêu thích.')}break;
 }
});
document.addEventListener('input',e=>{if(e.target.id==='query'){state.query=e.target.value;state.page=0;content()}});
document.addEventListener('change',e=>{
 if(e.target.id==='date'){state.date=e.target.value;state.page=0;controls();content()}
 if(e.target.id==='status'){state.status=e.target.value;state.page=0;content()}
});
$('importFile').addEventListener('change',async e=>{
 const file=e.target.files?.[0];if(!file)return;
 try{
  if(file.size>10*1024*1024)throw Error('File quá lớn');
  const x=JSON.parse(await file.text());let changed=false;
  const rows=Array.isArray(x)?x:Array.isArray(x.lessons)?x.lessons:Array.isArray(x.custom)?x.custom:null;
  if(rows&&rows.length){if(!rows.every(validRow))throw Error('Một số câu không đúng định dạng');const known=new Set(raw.map(r=>r.date+'|'+r.key));for(const r of rows){const k=r.date+'|'+cleanJP(r.jp);if(!known.has(k)){state.custom.push({date:r.date,category:r.category,jp:r.jp,vi:r.vi,vocab:r.vocab,grammar:r.grammar,subject:r.subject});known.add(k);changed=true;}}}
  for(const [name,set] of [['mastered',state.mastered],['saved',state.saved]])if(Array.isArray(x[name])){for(const v of x[name])if(typeof v==='string')set.add(v);changed=true;}
  if(!rows&&!Array.isArray(x.mastered)&&!Array.isArray(x.saved))throw Error('Không đúng định dạng sao lưu');
  rebuild();persist();render();notify(changed?'Đã nhập dữ liệu.':'Không có câu mới cần thêm.');
 }catch(err){notify('Không nhập được: '+err.message)}finally{e.target.value='';}
});
(async()=>{try{const res=await fetch('./lessons.json');if(!res.ok)throw Error('Không tải được dữ liệu');base=await res.json();if(!Array.isArray(base)||!base.every(validRow))throw Error('Dữ liệu bài học không hợp lệ');rebuild();render();if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});}catch(err){$('content').innerHTML='<div class="empty"><h2>Không tải được bài học</h2><p>'+esc(err.message)+'</p><p>Hãy tải lại trang khi có mạng.</p></div>'}})();
