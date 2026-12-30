(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const labels = {news:'ESG 뉴스',regulation:'규제·기준',research:'컨설팅 리포트'};
  const groups = {McKinsey:'MBB',BCG:'MBB',Bain:'MBB',Deloitte:'Big4',PwC:'Big4',KPMG:'Big4',EY:'Big4',Kearney:'Other','Frost & Sullivan':'Other'};
  const state = { records:[],regs:[],active:'all',group:'all',page:1,perPage:12,bookmarks:new Set(),metadata:{} };
  try { state.bookmarks=new Set(JSON.parse(localStorage.getItem('kmba-esg-bookmarks-v4')||'[]')); } catch(_){ }
  const safeUrl = (s) => {try{const u=new URL(s);return ['http:','https:'].includes(u.protocol)?u.href:'';}catch(_){return '';}};
  const dateText = (s) => s?String(s).replaceAll('-','.'): '발행일 미확인';
  const todayKst = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const yesterdayKst = () => { const d = new Date(todayKst()+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-1);return d.toISOString().slice(0,10); };
  const recordDay = (r) => r.date_kst || r.date || '';
  const groupName = (r) => groups[r.publisher] || 'Other';
  const debounce=(fn,ms)=>{let h;return (...a)=>{clearTimeout(h);h=setTimeout(()=>fn(...a),ms);};};
  const rawSearch = (r) => [r.title,r.title_ko,r.summary,r.implication,r.publisher,r.topic,r.stage,r.scope,r.keywords?.join(' ')].join(' ').toLocaleLowerCase();
  function textProvenance(r){
    if(r.summary_type==='ai')return r.summary_basis==='full_text'?'AI 요약 · 공개 본문 기반':'AI 요약 · 일부 발췌 기반';
    if(r.curated&&r.summary)return '기존 확인 자료 · 작성 요약';
    if(r.summary_type==='excerpt')return '원문 소개문 기반';
    return '요약 미제공 · 원문 확인';
  }
  function setStatus(meta){
    state.metadata=meta||{};
    const stamp=meta?.updated_at?new Date(meta.updated_at):null;
    const formatted=stamp&&!isNaN(stamp)?new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(stamp)+' KST':'수집 미실행';
    const status=meta?.collection_state||'초기 참고자료';
    $('#updateLine').textContent=`${status} · ${formatted}`;
    $('#health').innerHTML=[
      ['마지막 수집',formatted],
      ['기준일 (KST)',meta?.target_date_kst||'미설정'],
      ['수집 성공',meta?.feed_total?`${meta.feed_success||0} / ${meta.feed_total} 출처`:'미실행'],
      ['누적 자료',state.records.length.toLocaleString('ko-KR')+'건']
    ].map(([k,v])=>`<div class="health-box"><span>${esc(k)}</span><strong class="${status.includes('오류')?'health-warn':''}">${esc(v)}</strong></div>`).join('');
  }
  function updateCounts(){
    $('#statTotal').textContent=state.records.length.toLocaleString('ko-KR');
    $('#tabAll').textContent=state.records.length.toLocaleString('ko-KR');
    for(const [kind,stat,tab] of [['news','statNews','tabNews'],['regulation','statReg','tabReg'],['research','statResearch','tabResearch']]){
      const n=state.records.filter(r=>r.kind===kind).length.toLocaleString('ko-KR');
      $('#'+stat).textContent=n;$('#'+tab).textContent=n;
    }
    const old=$('#publisher').value;
    const publishers=[...new Set(state.records.map(x=>x.publisher).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'));
    $('#publisher').innerHTML='<option value="all">전체 발행처</option>'+publishers.map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join('');
    if(publishers.includes(old))$('#publisher').value=old;
  }
  function dateAllowed(r){
    const val=$('#dateRange').value,d=recordDay(r);
    if(val==='all')return true;
    if(!d)return false;
    if(val==='custom'){
      const start=$('#fromDate').value,end=$('#toDate').value;
      return (!start||d>=start)&&(!end||d<=end);
    }
    const today=new Date(todayKst()+'T00:00:00Z');
    today.setUTCDate(today.getUTCDate()-Number(val));
    return d>=today.toISOString().slice(0,10);
  }
  function matched(){
    const query=$('#search').value.trim().toLocaleLowerCase();
    const topic=$('#topic').value,pub=$('#publisher').value,sort=$('#sort').value;
    const arr=state.records.filter(r=>{
      if(state.active==='saved'?!state.bookmarks.has(r.id):(state.active!=='all'&&r.kind!==state.active))return false;
      if(state.active==='research'&&state.group!=='all'&&groupName(r)!==state.group)return false;
      if(query&&!rawSearch(r).includes(query))return false;
      if(topic!=='all'&&r.topic!==topic)return false;
      if(pub!=='all'&&r.publisher!==pub)return false;
      return dateAllowed(r);
    });
    arr.sort((a,b)=>sort==='source'?(a.publisher||'').localeCompare(b.publisher||'','ko'):sort==='old'?(recordDay(a)||'9999').localeCompare(recordDay(b)||'9999'):(recordDay(b)||'').localeCompare(recordDay(a)||''));
    return arr;
  }
  function grouped(records){
    if(!$('#groupIssues').checked)return records.map(primary=>({primary,related:[]}));
    const map=new Map(),out=[];
    for(const r of records){
      const key = r.kind==='news'?(r.issue_group||r.id):r.id;
      if(!map.has(key)){const x={primary:r,related:[]};map.set(key,x);out.push(x);}
      else map.get(key).related.push(r);
    }
    return out;
  }
  function link(url,text){
    const s=safeUrl(url);if(!s)return '';
    return `<a class="visit" href="${esc(s)}" target="_blank" rel="noopener noreferrer">${esc(text)} ↗</a>`;
  }
  function articleHtml(g){
    const r=g.primary;
    const translated=r.title_ko&&r.title_ko!==r.title;
    const title=translated?r.title_ko:r.title;
    const provenance=textProvenance(r);
    const isPending=provenance.startsWith('요약 미제공');
    const group=r.kind==='research'?`<span class="pill research-group-pill">${esc(groupName(r))}</span>`:'';
    const stage=r.stage?`<span class="pill stage-pill">${esc(r.stage)}</span>`:'';
    const badge=r.kind==='regulation'&&!r.curated?'<span class="pill unreviewed">규제 법적상태 미확인</span>':'';
    const summary= r.summary ? `<p class="article-summary">${esc(r.summary)}</p>` : '<p class="article-summary summary-pending">아직 본문 기반 요약이 없습니다. 원문 링크에서 내용을 확인해 주세요.</p>';
    const implication=r.implication?`<p class="implication"><strong>시사점</strong> ${esc(r.implication)}</p>`:'';
    const related=g.related.length?`<details class="related-news"><summary>유사 보도 ${g.related.length}건 더 보기</summary>${g.related.map(x=>`<a href="${esc(safeUrl(x.url))}" target="_blank" rel="noopener noreferrer">${esc(x.publisher)} · ${esc(x.title)} ↗</a>`).join('')}</details>`:'';
    const sourceTag=(r.link_type||'').includes('검색 피드')?' · 검색 피드 경유':'';
    const provenanceDetail=r.summary_type==='ai'?` · ${esc(r.ai_model||'AI')}`:'';
    return `<article class="article"><div class="article-main"><div class="article-top"><span class="pill ${esc(r.kind)}">${esc(labels[r.kind]||r.kind)}</span><span class="pill topic-pill">${esc(r.topic||'기타')}</span>${group}${stage}${badge}</div><h3 class="article-title">${esc(title)}</h3>${translated?`<div class="original-title">원제: ${esc(r.title)}</div>`:''}${summary}${implication}<div class="summary-provenance ${isPending?'no-ai':''}">${esc(provenance)}${provenanceDetail}</div><div class="article-meta"><span class="source">${esc(r.publisher||'발행처 미확인')}</span><span>·</span><time>${esc(dateText(recordDay(r)))}</time><span>${esc(sourceTag)}</span></div>${r.published_original?`<div class="article-details">원문 발행시각: ${esc(r.published_original)}</div>`:''}${related}</div><div class="article-actions"><button class="save-btn ${state.bookmarks.has(r.id)?'saved':''}" aria-pressed="${state.bookmarks.has(r.id)}" data-save="${esc(r.id)}" title="관심 자료 저장">${state.bookmarks.has(r.id)?'★':'☆'}</button>${link(r.url,'원문 보기')}</div></article>`;
  }
  function regHtml(r){
    const timeline=(r.history||[]).map(h=>`<li><time>${esc(dateText(h.date))}</time><span>${esc(h.label)}</span></li>`).join('');
    return `<article class="reg-card"><div class="reg-card-top"><span class="reg-jurisdiction">${esc(r.jurisdiction)}</span><span class="reg-status ${esc(r.status_key||'')}">${esc(r.status)}</span></div><h4>${esc(r.name)}</h4><p class="reg-type">${esc(r.type)}</p><div class="reg-details"><div><span>진행·시행</span><strong>${esc(r.effective_label||'확인 필요')}</strong></div><div><span>적용 일정</span><strong>${esc(r.application_label||'확인 필요')}</strong></div><div><span>적용 대상</span><strong>${esc(r.scope||'확인 필요')}</strong></div></div><p class="reg-changes">${esc(r.changes||'')}</p><details class="reg-history"><summary>변경 이력 및 검증 정보</summary><div class="reg-note">${esc(r.latest_note||'')}</div><ol>${timeline}</ol></details><div class="reg-footer"><span>검증일 ${esc(dateText(r.verified_at))} · ${esc(r.source)}</span>${link(r.official_url,'공식 원문')}</div></article>`;
  }
  function renderRegs(){
    if(state.active!=='regulation')return;
    const q=$('#search').value.toLocaleLowerCase(),area=$('#jurisdiction').value,step=$('#regStatus').value;
    const regs=state.regs.filter(r=>(area==='all'||r.jurisdiction===area)&&(step==='all'||r.status_key===step)&&(!q||[r.name,r.short_name,r.changes,r.scope,r.latest_note].join(' ').toLocaleLowerCase().includes(q)));
    $('#regulationCards').innerHTML=regs.length?regs.map(regHtml).join(''):'<div class="empty">해당 조건에 맞는 검증된 규제 현황이 없습니다.</div>';
  }
  function renderDaily(){
    const day=yesterdayKst();
    const dateToday=todayKst();
    const todayObj=new Date(dateToday+'T00:00:00Z');
    const weekday=new Intl.DateTimeFormat('ko-KR',{timeZone:'UTC',weekday:'long'}).format(todayObj);
    $('#heroDate').textContent=dateText(dateToday);
    $('#heroWeekday').textContent=weekday+' · KST';
    $('#digestDate').textContent=dateText(day)+' · 한국시간(KST) 발행일 기준';
    const live=state.records.filter(r=>recordDay(r)===day&&!r.curated)
      .sort((a,b)=>(b.published_at||'').localeCompare(a.published_at||''));
    const status=$('#digestStatus');
    if(live.length){
      status.textContent=live.length+'건 등록 · 최신순';
      $('#dailyDigest').innerHTML=live.slice(0,6).map((r,i)=>{
        const title=r.title_ko&&r.title_ko!==r.title?r.title_ko:r.title;
        const summary=r.summary?'<p class="daily-preview">'+esc(r.summary.slice(0,160))+'</p>':'';
        return '<a class="daily-row" href="'+esc(safeUrl(r.url))+'" target="_blank" rel="noopener noreferrer"><span class="daily-number">'+String(i+1).padStart(2,'0')+'</span><div class="daily-details"><div class="daily-row-top"><span class="daily-type">'+esc(labels[r.kind]||'')+'</span><span class="daily-publisher">'+esc(r.publisher||'발행처 미확인')+'</span></div><div class="daily-title">'+esc(title)+'</div>'+summary+'</div><span class="daily-arrow" aria-hidden="true">↗</span></a>';
      }).join('')+(live.length>6?'<div class="digest-preview-head">표시된 6건 외 '+(live.length-6)+'건은 아래 아카이브에서 확인할 수 있습니다.</div>':'');
      return;
    }
    status.textContent=state.metadata.updated_at?'해당 날짜 신규 게시 없음':'정기 수집 데이터 미확인';
    const recent=[...state.records].filter(r=>r.curated&&safeUrl(r.url))
      .sort((a,b)=>(recordDay(b)||'').localeCompare(recordDay(a)||'')).slice(0,3);
    const message='<div class="digest-empty"><span class="digest-empty-icon" aria-hidden="true">i</span><div><strong>'+esc(dateText(day))+' 발행 자료가 아직 게시되지 않았습니다.</strong><p>현재 확인 가능한 자료는 초기 참고 아카이브입니다. 정기 수집 및 한국어 AI 요약의 실제 운영은 별도로 검증 중이며, 기존 자료를 오늘의 뉴스로 표시하지 않습니다.</p><a href="#archive">전체 아카이브에서 지난 자료 보기 →</a></div></div>';
    const refs=recent.length?'<div class="digest-preview-head"><strong>기존 참고 자료 미리보기</strong><span>오늘의 주요 이슈가 아닙니다</span></div>'+recent.map(r=>'<a class="reference-row" href="'+esc(safeUrl(r.url))+'" target="_blank" rel="noopener noreferrer"><span class="reference-kind">'+esc(labels[r.kind]||'자료')+'</span><span class="reference-title">'+esc(r.title_ko||r.title)+'</span><time class="reference-date">'+esc(dateText(recordDay(r)))+'</time></a>').join(''):'';
    $('#dailyDigest').innerHTML=message+refs;
  }
  function render(){
    $('#regTracker').hidden=state.active!=='regulation';$('#researchTools').hidden=state.active!=='research';
    $('#customDates').hidden=$('#dateRange').value!=='custom';
    renderRegs();
    const matches=matched(), list=grouped(matches),n=Math.max(1,Math.ceil(list.length/state.perPage));
    state.page=Math.min(n,state.page);
    $('#resultCount').textContent=`자료 ${matches.length.toLocaleString('ko-KR')}건`+(matches.length!==list.length?` · 이슈 ${list.length.toLocaleString('ko-KR')}개`:'');
    $('#items').innerHTML=list.length?list.slice((state.page-1)*state.perPage,state.page*state.perPage).map(articleHtml).join(''):'<div class="empty"><strong>검색 결과가 없습니다</strong>자료 유형·검색어·날짜를 변경해 보세요.</div>';
    const pages=[];
    if(n>1){
      pages.push(`<button data-page="${state.page-1}" ${state.page===1?'disabled':''}>이전</button>`);
      let start=Math.max(1,state.page-2),end=Math.min(n,start+4);start=Math.max(1,end-4);
      for(let i=start;i<=end;i++)pages.push(`<button data-page="${i}" ${i===state.page?'class="active" aria-current="page"':''}>${i}</button>`);
      pages.push(`<button data-page="${state.page+1}" ${state.page===n?'disabled':''}>다음</button>`);
    }
    $('#pagination').innerHTML=pages.join('');
    $('#yesterdayButton').classList.toggle('active',$('#dateRange').value==='custom'&&$('#fromDate').value===yesterdayKst()&&$('#toDate').value===yesterdayKst());
    $('#allDatesButton').classList.toggle('active',$('#dateRange').value==='all');
  }
  function setDay(day){
    $('#dateRange').value='custom';$('#fromDate').value=day;$('#toDate').value=day;state.page=1;render();
  }
  $('#yesterdayButton').addEventListener('click',()=>setDay(yesterdayKst()));
  $('#allDatesButton').addEventListener('click',()=>{$('#dateRange').value='all';$('#fromDate').value='';$('#toDate').value='';state.page=1;render();});
  $('#tabs').addEventListener('click',e=>{
    const b=e.target.closest('[data-tab]');if(!b)return;
    state.active=b.dataset.tab;state.group='all';state.page=1;
    $('#publisher').value='all';
    $('#tabs').querySelectorAll('[data-tab]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-selected',x===b?'true':'false');});
    $('#researchGroups').querySelectorAll('[data-group]').forEach(x=>x.classList.toggle('selected',x.dataset.group==='all'));
    render();
  });
  $('#search').addEventListener('input',debounce(()=>{state.page=1;render();},130));
  ['dateRange','fromDate','toDate','topic','publisher','sort','jurisdiction','regStatus','groupIssues'].forEach(id=>$('#'+id).addEventListener('change',()=>{state.page=1;render();}));
  $('#resetButton').addEventListener('click',()=>{
    $('#search').value='';['dateRange','topic','publisher','jurisdiction','regStatus'].forEach(id=>$('#'+id).value='all');
    ['fromDate','toDate'].forEach(id=>$('#'+id).value='');$('#sort').value='new';
    state.group='all';state.page=1;$('#researchGroups').querySelectorAll('[data-group]').forEach(b=>b.classList.toggle('selected',b.dataset.group==='all'));
    render();
  });
  $('#researchGroups').addEventListener('click',e=>{
    const b=e.target.closest('[data-group]');if(!b)return;
    state.group=b.dataset.group;state.page=1;$('#researchGroups').querySelectorAll('[data-group]').forEach(x=>x.classList.toggle('selected',x===b));render();
  });
  $('#items').addEventListener('click',e=>{
    const b=e.target.closest('[data-save]');if(!b)return;
    if(state.bookmarks.has(b.dataset.save))state.bookmarks.delete(b.dataset.save);else state.bookmarks.add(b.dataset.save);
    try{localStorage.setItem('kmba-esg-bookmarks-v4',JSON.stringify([...state.bookmarks]));}catch(_){ }
    render();
  });
  $('#pagination').addEventListener('click',e=>{
    const b=e.target.closest('[data-page]');if(!b||b.disabled)return;
    state.page=Number(b.dataset.page);render();$('.workspace').scrollIntoView({behavior:'smooth',block:'start'});
  });
  $('#exportButton').addEventListener('click',()=>{
    const cols=['date_kst','kind','topic','publisher','title_ko','title','summary','summary_type','url'];
    const csv=[cols.join(','),...matched().map(r=>cols.map(k=>{let value=String(r[k]||'');if(/^[=+@-]/.test(value.trimStart()))value='\''+value;return '"'+value.replaceAll('"','""')+'"';}).join(','))].join('\r\n');
    const blob=new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}),u=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=u;a.download='ESG_Issue_Brief_'+todayKst()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
  });
  document.querySelectorAll('[data-jump-tab]').forEach(button=>button.addEventListener('click',()=>{
    const target=$('#tabs [data-tab="'+button.dataset.jumpTab+'"]');
    if(target)target.click();
    $('#archive').scrollIntoView({behavior:'smooth',block:'start'});
  }));
  const detail=$('.filter-more');
  if(detail&&window.matchMedia('(max-width: 600px)').matches)detail.open=false;
  const getCatalog=window.__ESG_DEMO_CATALOG__?Promise.resolve(window.__ESG_DEMO_CATALOG__):fetch('./data/catalog.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json();});
  const getRegs=window.__ESG_DEMO_REGULATIONS__?Promise.resolve(window.__ESG_DEMO_REGULATIONS__):fetch('./data/regulations.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json();});
  Promise.allSettled([getCatalog,getRegs]).then(([a,b])=>{
    if(a.status==='fulfilled'){
      state.records=(a.value.articles||[]).filter(r=>r?.id&&labels[r.kind]&&r.title&&safeUrl(r.url));
      setStatus(a.value.meta||{});
    }else{
      $('#updateLine').textContent='아카이브 로드 실패 · 데이터 경로를 확인해 주세요';
      $('#health').textContent='데이터를 불러오지 못했습니다. 운영진에게 확인해 주세요.';
    }
    if(b.status==='fulfilled'){
      state.regs=b.value.regulations||[];$('#regReviewed').textContent='수동 검증일 '+dateText(b.value.reviewed_at);
    }else{$('#regReviewed').textContent='규제 자료 로드 실패';}
    updateCounts();renderDaily();render();
  });
})();
