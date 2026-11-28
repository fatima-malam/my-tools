
const $=id=>document.getElementById(id);let cues=[],name='subtitles',original=new Map(),last=null,rawSrt='',page=0,undoStack=[],redoStack=[],previousTranslation='';const SAVE_KEY='srt-translation-tool-project-v2';let restoring=false;
function msg(el,s,k=''){el.textContent=s;el.className='status '+k}
function clean(s){return s.replace(/<br\s*\/?\s*>/gi,' ').replace(/<[^>]*>/g,'').replace(/\{\\an\d+\}/g,'').replace(/\s+/g,' ').trim()}
function parseSrt(s){s=s.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();if(!s)return[];return s.split(/\n\s*\n+/).map(b=>{let l=b.split('\n'),i=l.findIndex(x=>x.includes('-->'));if(i<0)return null;return{num:i>0&&/^\s*\d+\s*$/.test(l[i-1])?l[i-1].trim():'',lines:l,text:clean(l.slice(i+1).join(' ')),ti:i}}).filter(Boolean).map((c,i)=>({...c,num:c.num||String(i+1)}))}
function parseLines(s){let map=new Map(),errors=[];s.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split('\n').forEach((l,i)=>{if(!l.trim())return;let m=l.trim().match(/^(\d+)\s*(?:\||｜|\t|[–—-]|[.):：])\s*(.*)$/);if(!m){errors.push('السطر '+(i+1)+' لا يحتوي رقمًا وفاصلًا صحيحًا.');return}if(map.has(m[1])){errors.push('رقم '+m[1]+' مكرر.');return}map.set(m[1],m[2].trim())});return{map,errors}}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function dl(s,n,t){let u=URL.createObjectURL(new Blob([s],{type:t})),a=document.createElement('a');a.href=u;a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function makeExtract(){let out=[];original=new Map();for(let c of cues){if(!c.text)continue;if(original.has(c.num))throw Error('الرقم '+c.num+' مكرر في الملف الأصلي.');original.set(c.num,c);out.push(c.num+' | '+c.text)}return out.join('\n')}
function updateSummary(){
 if(!last)return;
 const missing=[...original.keys()].filter(n=>!last.map.has(n));
 const extra=[...last.map.keys()].filter(n=>!original.has(n));
 const changed=[...original.keys()].filter(n=>last.map.has(n)&&original.get(n).text!==last.map.get(n)).length;
 last.missing=missing;last.extra=extra;last.changed=changed;
 $('summary').textContent=original.size+' مقطعًا؛ '+changed+' نصًا مختلفًا؛ '+missing.length+' ترجمة مفقودة؛ '+extra.length+' رقم زائد.';
}
function syncTranslationBox(){
 const lines=$('translated').value.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split('\n');
 const seen=new Set();
 const updated=lines.map(line=>{
  const m=line.trim().match(/^(\d+)\s*(?:\||｜|\t|[–—-]|[.):：])\s*(.*)$/);
  if(!m||seen.has(m[1])||!last.map.has(m[1]))return line;
  seen.add(m[1]);return m[1]+' | '+last.map.get(m[1]);
 });
 for(const [n,text] of last.map){if(!seen.has(n)){updated.push(n+' | '+text);seen.add(n)}}
 $('translated').value=updated.join('\n');
}
function render(){
 let box=$('comparison');box.innerHTML='';
 if(!last){box.innerHTML='<div class="empty">ستظهر المقارنة هنا.</div>';updatePagination(0);return}
 let {map}=last,items=[];
 for(let n of original.keys()){
  let a=original.get(n).text,has=map.has(n),b=has?map.get(n):'',diff=!has||a!==b;
  if($('changedOnly').checked&&!diff)continue;
  items.push({n,a,b,has,diff,isOriginal:true});
 }
 for(let n of last.extra||[])items.push({n,a:'لا يوجد مقطع بهذا الرقم في النص الأصلي.',b:map.get(n)||'',has:true,diff:true,isOriginal:false});
 const size=Number($('pageSize').value)||50;const pages=Math.max(1,Math.ceil(items.length/size));if(page>=pages)page=pages-1;if(page<0)page=0;
 const current=items.slice(page*size,(page+1)*size);
 for(let it of current){let {n,a,b,has,diff,isOriginal}=it;
  let row=document.createElement('div');row.className='row '+(!isOriginal?'missing':!has?'missing':diff?'changed':'same');row.dataset.num=n;
  row.innerHTML='<div class="cell"><div class="head">'+(isOriginal?'النص الأصلي':'النص الأصلي — لا يوجد هذا الرقم')+' — المقطع '+esc(n)+'</div><div class="txt">'+esc(a)+'</div></div><div class="cell"><div class="head">النص المترجم — قابل للتعديل</div><textarea class="edit-translation" data-num="'+esc(n)+'" aria-label="تعديل ترجمة المقطع '+esc(n)+'" placeholder="أدخلي الترجمة هنا">'+esc(b)+'</textarea><span class="badge '+(!isOriginal?'missing':!has?'missing':diff?'changed':'same')+'">'+(!isOriginal?'رقم زائد':!has?'ترجمة مفقودة':!b.trim()?'الترجمة فارغة':diff?'النص مختلف':'مطابق حرفيًا')+'</span></div>';
  box.appendChild(row)
 }
 if(!current.length)box.innerHTML='<div class="empty">لا توجد مقاطع وفق الفلتر الحالي.</div>';
 updatePagination(items.length);updateSummary();
}
function updatePagination(total){const size=Number($('pageSize').value)||50,pages=Math.max(1,Math.ceil(total/size));const label='الصفحة '+(total?page+1:0)+' من '+(total?pages:0)+' — '+total+' مقطعًا';for(const id of ['pageInfo','pageInfoBottom'])$(id).textContent=label;for(const id of ['prevPage','prevPageBottom'])$(id).disabled=page<=0;for(const id of ['nextPage','nextPageBottom'])$(id).disabled=page>=pages-1||!total}
function pushUndo(value){if(undoStack.length===0||undoStack[undoStack.length-1]!==value)undoStack.push(value);if(undoStack.length>300)undoStack.shift();redoStack=[];updateUndoButtons()}
function updateUndoButtons(){$('undo').disabled=undoStack.length===0;$('redo').disabled=redoStack.length===0}
function applyTranslationText(value){$('translated').value=value;last=parseLines(value);last.missing=[...original.keys()].filter(n=>!last.map.has(n));last.extra=[...last.map.keys()].filter(n=>!original.has(n));last.changed=[...original.keys()].filter(n=>last.map.has(n)&&original.get(n).text!==last.map.get(n)).length;page=0;render();saveProgress()}
function saveProgress(){if(restoring)return;try{const state={rawSrt,name,extracted:$('extracted').value,translated:$('translated').value,preview:$('preview').value,changedOnly:$('changedOnly').checked,pageSize:$('pageSize').value,page,hasOriginal:!!cues.length};localStorage.setItem(SAVE_KEY,JSON.stringify(state));$('saveState').textContent='حُفظ التقدم تلقائيًا على هذا الجهاز';}catch(e){$('saveState').textContent='تعذّر الحفظ التلقائي؛ نزّلي نسخة من النصوص للاحتياط.'}}
function restoreProgress(){try{const raw=localStorage.getItem(SAVE_KEY);if(!raw)return;const state=JSON.parse(raw);if(!state||!state.rawSrt)return;restoring=true;rawSrt=state.rawSrt;name=state.name||'subtitles';cues=parseSrt(rawSrt);original=new Map();for(const c of cues)if(c.text&&!original.has(c.num))original.set(c.num,c);$('extracted').value=state.extracted||'';$('translated').value=state.translated||'';$('preview').value=state.preview||'';$('changedOnly').checked=!!state.changedOnly;$('pageSize').value=state.pageSize||'50';page=Number(state.page)||0;$('copy').disabled=$('txt').disabled=!$('extracted').value;$('compare').disabled=$('rebuild').disabled=!cues.length;$('saveSrt').disabled=!$('preview').value;if(cues.length){msg($('fileStatus'),'تمت استعادة جلسة العمل المحفوظة: '+cues.length+' مقطعًا.','ok');if($('translated').value){const p=parseLines($('translated').value);last={map:p.map,missing:[...original.keys()].filter(n=>!p.map.has(n)),extra:[...p.map.keys()].filter(n=>!original.has(n)),changed:0};last.changed=[...original.keys()].filter(n=>last.map.has(n)&&original.get(n).text!==last.map.get(n)).length;render()}msg($('buildStatus'),'استُعيد التقدم المحفوظ. يمكنك متابعة العمل.','ok');}restoring=false;$('saveState').textContent='تمت استعادة التقدم المحفوظ';}catch(e){restoring=false;$('saveState').textContent='لم يمكن استعادة التقدم المحفوظ.'}}
$('comparison').addEventListener('focusin',e=>{if(e.target.matches('.edit-translation'))previousTranslation=$('translated').value});
$('comparison').addEventListener('input',e=>{
 const field=e.target.closest('.edit-translation');if(!field||!last)return;
 const n=field.dataset.num;const old=$('translated').value;last.map.set(n,field.value);
 const row=field.closest('.row'),isOriginal=original.has(n),diff=isOriginal&&original.get(n).text!==field.value;
 row.className='row '+(!isOriginal?'missing':diff?'changed':'same');const badge=row.querySelector('.badge');
 if(badge){badge.className='badge '+(!isOriginal?'missing':diff?'changed':'same');badge.textContent=!isOriginal?'رقم زائد':!field.value.trim()?'الترجمة فارغة':diff?'النص مختلف':'مطابق حرفيًا'}
 const lines=$('translated').value.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split('\n');let found=false;const updated=lines.map(line=>{const m=line.trim().match(/^(\d+)\s*(?:\||｜|\t|[–—-]|[.):：])\s*(.*)$/);if(!m||m[1]!==n)return line;found=true;return n+' | '+field.value});if(!found)updated.push(n+' | '+field.value);$('translated').value=updated.join('\n');
 if(old!==$('translated').value){pushUndo(old);saveProgress()}updateSummary();
});
$('comparison').addEventListener('change',e=>{if(e.target.matches('.edit-translation')){const y=e.target.getBoundingClientRect().top;render();const target=document.querySelector('.edit-translation[data-num="'+CSS.escape(e.target.dataset.num)+'"]');if(target)target.focus();}});
function movePage(delta){page+=delta;render();$('step3').scrollIntoView({behavior:'smooth',block:'start'});saveProgress()}
$('prevPage').onclick=()=>movePage(-1);$('prevPageBottom').onclick=()=>movePage(-1);$('nextPage').onclick=()=>movePage(1);$('nextPageBottom').onclick=()=>movePage(1);
$('pageSize').onchange=()=>{page=0;render();saveProgress()};
$('undo').onclick=()=>{if(!undoStack.length)return;redoStack.push($('translated').value);const value=undoStack.pop();updateUndoButtons();applyTranslationText(value)};
$('redo').onclick=()=>{if(!redoStack.length)return;undoStack.push($('translated').value);const value=redoStack.pop();updateUndoButtons();applyTranslationText(value)};
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){if(document.activeElement&&document.activeElement.matches('.edit-translation')){e.preventDefault();$('undo').click()}}else if((e.ctrlKey||e.metaKey)&&(e.key.toLowerCase()==='y'||(e.shiftKey&&e.key.toLowerCase()==='z'))){if(document.activeElement&&document.activeElement.matches('.edit-translation')){e.preventDefault();$('redo').click()}}});
document.querySelectorAll('.step-link').forEach(link=>link.addEventListener('click',()=>{document.querySelectorAll('.step-link').forEach(a=>a.classList.toggle('active',a===link))}));
for(const id of ['extracted','translated','preview'])$(id).addEventListener('input',()=>{if(id==='translated'&&last){const p=parseLines($('translated').value);last={map:p.map,missing:[...original.keys()].filter(n=>!p.map.has(n)),extra:[...p.map.keys()].filter(n=>!original.has(n)),changed:0};last.changed=[...original.keys()].filter(n=>last.map.has(n)&&original.get(n).text!==last.map.get(n)).length;page=0;render()}saveProgress()});
$('changedOnly').addEventListener('change',()=>{page=0;render();saveProgress()});
$('file').addEventListener('change',async()=>{cues=[];original.clear();last=null;undoStack=[];redoStack=[];updateUndoButtons();$('extracted').value=$('translated').value=$('preview').value='';for(let id of ['copy','txt','compare','rebuild','saveSrt'])$(id).disabled=true;let f=$('file').files[0];if(!f){msg($('fileStatus'),'لم يتم اختيار ملف بعد.');return}try{rawSrt=await f.text();cues=parseSrt(rawSrt);name=f.name.replace(/\.[^.]+$/,'')||'subtitles';if(!cues.length){msg($('fileStatus'),'لم أجد مقاطع SRT صالحة.','warn');return}msg($('fileStatus'),'تم العثور على '+cues.length+' مقطعًا. اضغطي استخراج النص.','ok');$('compare').disabled=$('rebuild').disabled=false;saveProgress();msg($('buildStatus'),'بعد الترجمة، الصقي النص في المربع أعلاه.')}catch(e){msg($('fileStatus'),'تعذّرت قراءة الملف.','warn')}render()});
$('extract').onclick=()=>{if(!cues.length){msg($('fileStatus'),'اختاري ملف SRT أولًا.','warn');return}try{$('extracted').value=makeExtract();$('copy').disabled=$('txt').disabled=!$('extracted').value;$('translated').value=$('preview').value='';$('saveSrt').disabled=true;last=null;undoStack=[];redoStack=[];updateUndoButtons();page=0;render();saveProgress();msg($('fileStatus'),'تم استخراج '+original.size+' مقطعًا. انسخي النص إلى DeepL.','ok')}catch(e){msg($('fileStatus'),e.message,'warn')}};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('extracted').value);msg($('fileStatus'),'تم نسخ النص.','ok')}catch(e){$('extracted').select();msg($('fileStatus'),'حددي النص وانسخيه باستخدام Ctrl+C.')}};
$('txt').onclick=()=>dl('\\uFEFF'+$('extracted').value,name+'-text.txt','text/plain;charset=utf-8');
$('compare').onclick=()=>{if(!original.size){try{makeExtract()}catch(e){msg($('buildStatus'),e.message,'warn');return}}let p=parseLines($('translated').value),missing=[...original.keys()].filter(n=>!p.map.has(n)),extra=[...p.map.keys()].filter(n=>!original.has(n)),changed=[...original.keys()].filter(n=>p.map.has(n)&&original.get(n).text!==p.map.get(n)).length;last={map:p.map,missing,extra,changed};page=0;undoStack=[];redoStack=[];updateUndoButtons();render();saveProgress();msg($('buildStatus'),p.errors.length?'تحققي من تنسيق الأسطر: '+p.errors.join(' '):'اكتملت المقارنة. راجعي المقاطع المختلفة قبل الحفظ.',p.errors.length?'warn':'ok')};
$('changedOnly').onchange=render;
$('rebuild').onclick=()=>{ $('preview').value='';$('saveSrt').disabled=true;if(!cues.length){msg($('buildStatus'),'اختاري ملف SRT الأصلي أولًا.','warn');return}if(!original.size){try{makeExtract()}catch(e){msg($('buildStatus'),e.message,'warn');return}}let p=(last&&last.map instanceof Map)?{map:new Map(last.map),errors:[]}:parseLines($('translated').value),missing=[...original.keys()].filter(n=>!p.map.has(n)),extra=[...p.map.keys()].filter(n=>!original.has(n)),issues=[...p.errors];if(missing.length)issues.push('ترجمة مفقودة للأرقام: '+missing.slice(0,12).join(', '));if(extra.length)issues.push('أرقام زائدة: '+extra.slice(0,12).join(', '));if(issues.length){msg($('buildStatus'),'لم يُنشأ الملف. '+issues.join(' '),'warn');return}let blocks=cues.map(c=>{if(!original.has(c.num))return c.lines.join('\n');return [...c.lines.slice(0,c.ti+1),p.map.get(c.num)].join('\n')});$('preview').value=blocks.join('\n\n').trim()+'\n';$('saveSrt').disabled=false;last={map:p.map,missing,extra,changed:[...original.keys()].filter(n=>p.map.has(n)&&original.get(n).text!==p.map.get(n)).length};page=0;render();saveProgress();msg($('buildStatus'),'تمت مطابقة كل المقاطع. راجعي المعاينة ثم نزّلي الملف.','ok')};
$('saveSrt').onclick=()=>{if($('preview').value)dl('\\uFEFF'+$('preview').value,name+'-translated.srt','application/x-subrip;charset=utf-8')};