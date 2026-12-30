(() => {
  'use strict';
  const $ = (selector, root=document) => root.querySelector(selector);
  const app = $('#app');
  const labels = {news:'뉴스',regulation:'규제·기준',research:'리포트'};
  const groups = {McKinsey:'MBB',BCG:'MBB',Bain:'MBB',Deloitte:'Big4',PwC:'Big4',KPMG:'Big4',EY:'Big4',Kearney:'Other','Frost & Sullivan':'Other'};
  const storeKey='kmba-esg-bookmarks-v4';
  const state={
    articles:[],regs:[],meta:{},reviewedAt:'',loaded:false,error:'',
    saved:new Set(),lastList:'#/home', visible:12,
    group:'all', regMode:'tracker', region:'all',
    search:{q:'',kind:'all',pillar:'all',period:'all',topic:'all',publisher:'all',from:'',to:'',open:false}
  };
  try { state.saved = new Set(JSON.parse(localStorage.getItem(storeKey)||'[]')); } catch (_) {}
  const esc = value => String(value??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeUrl = value => {try {const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.href:'';} catch(_){return '';}};
  const niceDate = value => value ? String(value).replaceAll('-','.') : '날짜 미확인';
  const kstDate=()=>{
    const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const o=Object.fromEntries(parts.map(p=>[p.type,p.value]));
    return [o.year,o.month,o.day].join('-');
  };
  const yesterday=()=>{
    const d=new Date(kstDate()+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-1);return d.toISOString().slice(0,10);
  };
  const recordDay = r=>r.date_kst||r.date||'';
  const recordTitle = r=>r.title_ko||r.title||'제목 미확인';
  const metaTime = value=>{
    if(!value) return '실행 기록 없음';
    const d=new Date(value);
    return isNaN(d.getTime())?'실행 기록 없음':new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(d)+' KST';
  };
  const sorted = rows => [...rows].sort((a,b)=>(recordDay(b)||'').localeCompare(recordDay(a)||'') || (b.published_at||'').localeCompare(a.published_at||''));
  const articleHref=r=>'#/article/'+encodeURIComponent(r.id);
  const ruleHref=r=>'#/rule/'+encodeURIComponent(r.id);
  const route=()=>{
    const raw=location.hash.startsWith('#/')?location.hash.slice(2):'home';
    const slash=raw.indexOf('/');
    if(slash<0)return {page:raw||'home',id:''};
    let id=raw.slice(slash+1);
    try{id=decodeURIComponent(id);}catch(_){id='';}
    return {page:raw.slice(0,slash),id};
  };
  const groupOf = r=>groups[r.publisher]||'Other';
  const category=kind=>labels[kind]||'자료';
  const tagsFor=(r,mode='card')=>{
    const ps=Array.isArray(r.esg_pillars)&&r.esg_pillars.length?r.esg_pillars:['ESG'];
    const ts=Array.isArray(r.esg_topics)&&r.esg_topics.length?r.esg_topics:['주제 미분류'];
    return '<div class="esg-tags">'+ps.slice(0,2).map(x=>'<span class="esg-pillar pillar-'+esc(x.toLowerCase())+'">'+esc(x)+'</span>').join('')+
      ts.slice(0,mode==='card'?2:4).map(x=>'<span class="esg-topic">'+esc(x)+'</span>').join('')+'</div>';
  };
  const go=path=>{if(location.hash===path)render();else location.hash=path;};
  const navigateBack=(fallback)=>{const path=state.lastList&&state.lastList!=='#/article'&&state.lastList!=='#/rule'?state.lastList:fallback;go(path)};
  const sectionTitle=(overline,title,subtitle='')=>'<div class="page-heading"><div><div class="page-overline">'+esc(overline)+'</div><h1 class="page-title">'+esc(title)+'</h1>'+(subtitle?'<p class="page-sub">'+esc(subtitle)+'</p>':'')+'</div></div>';
  const empty=(title,message)=>'<div class="empty"><strong>'+esc(title)+'</strong><p>'+esc(message)+'</p></div>';
  const link=(url,title='원문 보기')=>safeUrl(url)?'<a class="primary-link" href="'+esc(safeUrl(url))+'" target="_blank" rel="noopener noreferrer">'+esc(title)+' ↗</a>':'';
  const articleCard=(r,i,opts={})=>{
    const n=opts.number?'<span class="index">'+String(i+1).padStart(2,'0')+'</span>':'';
    const ref=r.daily_brief?'<span class="reference-label">원문 확인</span>':(r.curated?'<span class="reference-label">기존 자료</span>':'');
    const summary=r.summary?'<p class="item-summary">'+esc(r.summary)+'</p>':'';
    return '<a href="'+articleHref(r)+'" class="item-card" data-article-id="'+esc(r.id)+'">'+n+
      '<div class="item-body">'+tagsFor(r)+'<div class="item-heading">'+esc(recordTitle(r))+'</div>'+summary+
      '<div class="item-meta card-bottom"><span class="content-kind">'+esc(category(r.kind))+'</span><span>'+esc(r.publisher||'발행처 미확인')+'</span><span>'+esc(niceDate(recordDay(r)))+'</span>'+ref+'</div></div>'+
      '<span class="card-chevron" aria-hidden="true">›</span></a>';
  };
  const ruleCard=r=>'<a href="'+ruleHref(r)+'" class="item-card" data-rule-id="'+esc(r.id)+'"><div class="item-body">'+tagsFor(r)+
    '<div class="item-heading">'+esc(r.name)+'</div><div class="item-meta card-bottom"><span class="content-kind">'+esc(r.jurisdiction)+'</span><span>'+esc(r.status)+'</span></div>'+
    '<div class="card-date">적용: '+esc(r.application_label||'확인 필요')+'</div></div><span class="card-chevron" aria-hidden="true">›</span></a>';
  const shortList=(items,option={})=>items.length?'<div class="cards">'+items.map((r,i)=>articleCard(r,i,option)).join('')+'</div>':empty('등록된 자료가 없습니다','다른 카테고리를 확인해 주세요.');
  function listPage(page, title,overline,rows){
    return sectionTitle(overline,title)+
      '<div class="toolbar"><span class="count">'+rows.length.toLocaleString('ko-KR')+'건</span><a class="view-all" href="#/search">상세 검색 ›</a></div>'+
      (rows.length?shortList(rows.slice(0,state.visible)) : empty('자료가 아직 없습니다','자동 수집 결과가 등록되면 여기에 표시됩니다.'))+
      (rows.length>state.visible?'<button class="list-more" data-load-more>더 보기 ('+(rows.length-state.visible)+'건 남음)</button>':'');
  }
  function homePage(){
    const day=yesterday();
    const current=sorted(state.articles.filter(r=>(r.daily_brief===true||!r.curated)&&recordDay(r)===day));
    
    const last=state.meta.updated_at? '마지막 수집 '+metaTime(state.meta.updated_at) : '일일 수집 운영 미검증';
    const daily=current.length?'<div class="cards">'+current.slice(0,6).map((r,i)=>articleCard(r,i,{number:true})).join('')+'</div>'+(current.length>6?'<a href="#/search" class="view-all">전체 '+current.length+'건 찾기 ›</a>':''):
      '<div class="notice"><strong>전날 발행 자료가 아직 등록되지 않았습니다.</strong><p>최초 자동 수집 결과를 확인한 뒤 이곳에 브리핑이 표시됩니다. 이전 자료를 최신 소식으로 표시하지 않습니다.</p></div>';
    
    return '<div class="home-cover"><div class="cover-label">KOREA UNIVERSITY MBA · E-SQUARE</div><h1>ESG Issue Brief</h1><p>매일 오전 5시(KST) 수집 예정</p><p class="home-date">'+esc(niceDate(kstDate()))+'</p></div>'+
      '<div class="section-heading"><h2>'+esc(niceDate(day))+' 브리핑</h2><span class="count">'+current.length+'건</span></div>'+daily+
      '<a class="archive-jump" href="#/briefings"><span><strong>날짜별 브리핑</strong><small>이전 날짜의 주요 이슈 모아보기</small></span><b aria-hidden="true">›</b></a>'+
      '<div class="status-inline"><span class="dot"></span><span>'+esc(last)+'</span></div>';
  }
  function availableBriefDates(){
    const counts = new Map();
    for(const r of state.articles){
      if(!(r.daily_brief || !r.curated))continue;
      const day=recordDay(r);if(!/^\d{4}-\d{2}-\d{2}$/.test(day))continue;
      counts.set(day,(counts.get(day)||0)+1);
    }
    return [...counts.entries()].sort((a,b)=>b[0].localeCompare(a[0]));
  }
  function briefingsPage(){
    const days=availableBriefDates();
    const rows=days.map(([day,count])=>'<a class="brief-date-row" href="#/daily/'+day+'"><span><strong>'+esc(niceDate(day))+'</strong><small>'+count+'건의 확인된 자료</small></span><b aria-hidden="true">›</b></a>').join('');
    return sectionTitle('DAILY ARCHIVE','날짜별 브리핑')+
      '<div class="search-tools"><label class="date-picker-label">날짜 선택 <input id="briefDate" type="date" value="'+esc(days[0]?.[0]||yesterday())+'"></label><button class="filter-toggle" data-open-date>브리핑 보기</button></div>'+
      (days.length?'<div class="date-index">'+rows+'</div>':empty('저장된 날짜가 없습니다','수집 결과가 등록되면 날짜별 브리핑을 조회할 수 있습니다.'))+
      '<p class="small-note">브리핑은 공식 발표·공개 자료를 기준으로 정리하며, 원문 현지 게시일과 한국시간 날짜가 다른 자료는 별도로 표시합니다.</p>';
  }
  function dailyPage(day){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return sectionTitle('DAILY BRIEF','날짜 형식을 확인해 주세요');
    const rows=sorted(state.articles.filter(r=>recordDay(r)===day&&(r.daily_brief || !r.curated)));
    const manual=rows.some(r=>r.daily_brief);
    const intro=manual?'<p class="small-note">2026.12.29 자료는 공식 원문을 확인해 수동으로 편집한 브리핑입니다. 자동 수집 결과로 표시하지 않습니다. 일부 해외 발표는 현지 발행일 기준입니다.</p>':'';
    return '<a class="detail-back" href="#/briefings">‹ 날짜별 브리핑</a>'+
      sectionTitle('DAILY BRIEF',niceDate(day)+' 브리핑')+
      '<div class="toolbar"><span class="count">'+rows.length+'건</span><a class="view-all" href="#/search">전체 검색 ›</a></div>'+
      (rows.length?'<div class="cards">'+rows.map((r,i)=>articleCard(r,i,{number:true})).join('')+'</div>':empty('이 날짜의 브리핑은 없습니다','다른 날짜를 선택해 주세요.'))+
      intro;
  }
  function newsPage(){
    const rows=sorted(state.articles.filter(r=>r.kind==='news'));
    return listPage('news','ESG 뉴스','NEWS',rows);
  }
  function regulationPage(){
    const t='<div class="toolbar"><div class="segment" aria-label="규제 화면 전환">'+
      '<button data-reg-mode="tracker" class="'+(state.regMode==='tracker'?'active':'')+'">규제 현황</button>'+
      '<button data-reg-mode="feed" class="'+(state.regMode==='feed'?'active':'')+'">관련 발표</button></div></div>';
    if(state.regMode==='feed'){
      const rows=sorted(state.articles.filter(r=>r.kind==='regulation'));
      return sectionTitle('REGULATION','규제·기준')+t+listContent(rows,'공식 발표 자료');
    }
    const available=state.regs.filter(r=>state.region==='all'||r.jurisdiction===state.region);
    const filter='<div class="toolbar"><div class="segment"><button class="'+(state.region==='all'?'active':'')+'" data-region="all">전체</button>'+
      '<button class="'+(state.region==='한국'?'active':'')+'" data-region="한국">한국</button>'+
      '<button class="'+(state.region==='EU'?'active':'')+'" data-region="EU">EU</button></div><span class="count">'+available.length+'건</span></div>';
    return sectionTitle('REGULATION','규제·기준')+t+filter+
      (available.length?'<div class="cards">'+available.map(ruleCard).join('')+'</div>':empty('등록된 규제 현황이 없습니다','조건을 바꿔 주세요.'))+
      '<p class="small-note">진행 상태·적용일은 수동 검증된 자료이며 신규 기사만으로 자동 확정하지 않습니다. 최종 검증: '+esc(niceDate(state.reviewedAt))+'</p>';
  }
  function listContent(rows,type){
    return '<div class="toolbar"><span class="count">'+rows.length+'건</span><a class="view-all" href="#/search">통합 검색 ›</a></div>'+
      (rows.length?shortList(rows.slice(0,state.visible)):empty(type+' 없음','수집된 자료가 없습니다.'))+
      (rows.length>state.visible?'<button class="list-more" data-load-more>더 보기</button>':'');
  }
  function reportPage(){
    const rows=sorted(state.articles.filter(r=>r.kind==='research'&&(state.group==='all'||groupOf(r)===state.group)));
    const options=[['all','전체'],['MBB','MBB'],['Big4','Big4'],['Other','Kearney · Frost 등']];
    return sectionTitle('INSIGHTS','컨설팅 리포트')+
      '<div class="toolbar"><div class="segment">'+options.map(([k,v])=>'<button data-group="'+esc(k)+'" class="'+(state.group===k?'active':'')+'">'+esc(v)+'</button>').join('')+'</div></div>'+
      listContent(rows,'리포트');
  }
  const searchPresets=[['all','전체'],['news','뉴스'],['regulation','규제'],['research','리포트']];
  const pillarPresets=[['all','전체 분야'],['E','E'],['S','S'],['G','G'],['ESG','ESG 공통']];
  const topicOptions=()=>{
    const topics=[...new Set(state.articles.flatMap(r=>r.esg_topics||[]))].sort((a,b)=>a.localeCompare(b,'ko'));
    return '<option value="all">전체 주제</option>'+topics.map(t=>'<option value="'+esc(t)+'" '+(qs().topic===t?'selected':'')+'>'+esc(t)+'</option>').join('');
  };
  const qs=()=>state.search;
  const filterOptions=(rows,field,initial)=>'<option value="all">'+esc(initial)+'</option>'+
    [...new Set(rows.map(r=>r[field]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko')).map(v=>'<option value="'+esc(v)+'" '+(qs()[field]===v?'selected':'')+'>'+esc(v)+'</option>').join('');
  function matchedSearch(){
    const f=qs();const q=f.q.trim().toLocaleLowerCase();
    const now=new Date(kstDate()+'T00:00:00Z');
    let cutoff='';
    if(f.period!=='all'&&f.period!=='custom'){
      now.setUTCDate(now.getUTCDate()-Number(f.period));
      cutoff=now.toISOString().slice(0,10);
    }
    return sorted(state.articles.filter(r=>{
      if(f.kind!=='all'&&r.kind!==f.kind)return false;
      if(f.pillar!=='all'&&!(r.esg_pillars||[]).includes(f.pillar))return false;
      if(f.topic!=='all'&&!(r.esg_topics||[]).includes(f.topic))return false;
      if(f.publisher!=='all'&&r.publisher!==f.publisher)return false;
      if(q&&!([r.title,r.title_ko,r.summary,r.implication,r.publisher,r.topic,r.stage,r.scope,...(r.esg_pillars||[]),...(r.esg_topics||[]),...(r.keywords||[])].join(' ').toLocaleLowerCase().includes(q)))return false;
      const day=recordDay(r);
      if(cutoff&&(!day||day<cutoff))return false;
      if(f.period==='custom'){
        if((f.from||f.to)&&!day)return false;
        if(f.from&&day<f.from)return false;
        if(f.to&&day>f.to)return false;
      }
      return true;
    }));
  }
  function searchResults(){
    const rows=matchedSearch();
    return '<div class="toolbar"><span class="count" id="searchCount">'+rows.length+'건 검색됨</span>'+
       '<button class="text-button" data-export '+(!rows.length?'disabled':'')+'>CSV 저장 ↓</button></div>'+
      '<div id="searchCards">'+(rows.length?shortList(rows.slice(0,state.visible)):empty('검색 결과가 없습니다','검색어나 필터를 변경해 주세요.'))+'</div>'+
      (rows.length>state.visible?'<button class="list-more" data-load-more>더 보기 ('+(rows.length-state.visible)+'건 남음)</button>':'');
  }
  function searchPage(){
    const f=qs();
    const labelsForPeriod=[['all','전체 기간'],['7','최근 7일'],['30','최근 30일'],['90','최근 90일'],['365','최근 1년'],['custom','날짜 직접 선택']];
    const opts=(arr,selected)=>arr.map(([k,v])=>'<option value="'+esc(k)+'" '+(selected===k?'selected':'')+'>'+esc(v)+'</option>').join('');
    const filters='<details id="filterDetails" class="filters" '+(f.open?'open':'')+'><summary class="filter-toggle">세부 필터 · 주제 / 날짜 / 발행처</summary>'+
      '<div class="filter-grid" style="margin-top:13px"><label>기간<select data-filter="period">'+opts(labelsForPeriod,f.period)+'</select></label>'+
      '<label>주제<select data-filter="topic">'+topicOptions()+'</select></label>'+
      '<label>발행처<select data-filter="publisher">'+filterOptions(state.articles,'publisher','전체 발행처')+'</select></label>'+
      '<label>정렬<select disabled aria-label="정렬"> <option>최신순</option></select></label></div>'+
      (f.period==='custom'?'<div class="filter-grid" style="margin-top:11px"><label>시작일<input type="date" data-filter="from" value="'+esc(f.from)+'"></label><label>종료일<input type="date" data-filter="to" value="'+esc(f.to)+'"></label></div>':'')+
      '<div class="filter-actions"><button class="text-button" data-reset>필터 초기화</button><span class="small-note">KST 발행일 기준</span></div></details>';
    return sectionTitle('ARCHIVE','통합 검색')+
      '<div class="search-bar"><span class="search-glyph" aria-hidden="true">⌕</span><input id="globalSearch" type="search" autocomplete="off" placeholder="ESRS, CBAM, 공급망 등" aria-label="자료 검색" value="'+esc(f.q)+'">'+
      '<button class="clear-btn" title="검색어 지우기" data-clear>×</button></div>'+
      '<div class="toolbar"><div class="segment">'+searchPresets.map(([k,v])=>'<button data-search-kind="'+k+'" class="'+(f.kind===k?'active':'')+'">'+v+'</button>').join('')+'</div></div>'+
      '<div class="pillar-selector"><span class="pillar-label">ESG 분야</span><div class="segment">'+pillarPresets.map(([k,v])=>'<button data-search-pillar="'+k+'" class="pillar-filter '+(f.pillar===k?'active':'')+'" aria-pressed="'+(f.pillar===k)+'">'+v+'</button>').join('')+'</div></div>'+
      filters+'<section id="resultsArea" aria-live="polite">'+searchResults()+'</section>';
  }
  function provenance(r){
    if(r.daily_brief&&r.summary)return '공식 원문 확인 · 편집 요약';
    if(r.summary_type==='ai')return r.summary_basis==='full_text'?'AI 요약 · 공개 본문 기반':'AI 요약 · 일부 발췌 기반';
    if(r.curated&&r.summary)return '초기 참고자료 · 작성 요약';
    if(r.summary_type==='excerpt')return '소개문 기반';
    return '한국어 요약 미제공';
  }
  function detailPage(id){
    const r=state.articles.find(a=>a.id===id);
    if(!r)return sectionTitle('DETAIL','자료를 찾을 수 없습니다')+'<a href="#/search" class="outline-link">검색으로 돌아가기</a>';
    const base=r.kind==='research'?'#/reports':r.kind==='news'?'#/news':'#/regulations';
    const back=state.lastList||base;
    const title=recordTitle(r);
    const showOriginal= r.title_ko&&r.title_ko!==r.title&&r.title;
    return '<a href="'+esc(back)+'" class="detail-back" data-back="1">‹ 목록으로</a>'+
      '<section class="detail-head">'+tagsFor(r,'detail')+'<div class="detail-tags"><span class="detail-tag">'+esc(category(r.kind))+'</span>'+
      (r.topic?'<span class="detail-tag">'+esc(r.topic)+'</span>':'')+(r.daily_brief?'<span class="detail-tag">12.29 편집 브리핑</span>':(r.curated?'<span class="detail-tag">초기 참고자료</span>':''))+'</div>'+
      '<h1 class="detail-title">'+esc(title)+'</h1>'+(showOriginal?'<p class="detail-original">'+esc(r.title)+'</p>':'')+
      '<div class="detail-meta"><span>'+esc(r.publisher||'발행처 미확인')+'</span><span>'+esc(niceDate(recordDay(r)))+'</span></div>'+ (r.date_note?'<p class="small-note">'+esc(r.date_note)+'</p>':'')+'</section>'+
      '<div class="detail-section"><h2>핵심 내용</h2><p>'+esc(r.summary||'공개 원문에 근거한 한국어 요약이 아직 제공되지 않았습니다.')+'</p><div class="small-note" style="margin-top:12px">'+esc(provenance(r))+(r.taxonomy_status==='auto'?' · 주제 자동 분류':'')+'</div></div>'+
      (r.implication?'<div class="detail-section"><h2>주요 시사점</h2><p>'+esc(r.implication)+'</p></div>':'')+
      (r.stage?'<div class="detail-section"><h2>관련 단계</h2><p>'+esc(r.stage)+'</p></div>':'')+
      '<div class="detail-actions">'+link(r.url)+
      '<button class="outline-link" data-bookmark="'+esc(r.id)+'">'+(state.saved.has(r.id)?'★ 저장됨':'☆ 저장하기')+'</button></div>'+
      '<p class="small-note">내용은 참고용입니다. 규제 효력과 적용일은 공식 자료에서 재확인해 주세요.</p>';
  }
  function ruleDetail(id){
    const r=state.regs.find(a=>a.id===id);
    if(!r)return sectionTitle('REGULATION','규제 항목을 찾을 수 없습니다')+'<a href="#/regulations" class="outline-link">규제 목록</a>';
    const pairs=[['관할',r.jurisdiction],['현재 단계',r.status],['진행·시행',r.effective_label],['적용 일정',r.application_label],['적용 대상',r.scope]];
    const history=(r.history||[]).map(x=>'<div class="history-row"><time>'+esc(niceDate(x.date))+'</time><span>'+esc(x.label)+'</span></div>').join('');
    return '<a href="#/regulations" class="detail-back">‹ 규제 목록으로</a>'+
      '<div class="detail-head"><div class="detail-tags"><span class="detail-tag">'+esc(r.jurisdiction)+'</span><span class="detail-tag verified">'+esc(r.status)+'</span></div>'+
      tagsFor(r,'detail')+'<h1 class="detail-title">'+esc(r.name)+'</h1><div class="detail-meta">검증: '+esc(niceDate(r.verified_at||state.reviewedAt))+' · '+esc(r.source||'공식 원문')+'</div></div>'+
      '<div class="detail-section"><h2>적용 정보</h2><div class="detail-list">'+pairs.map(([a,b])=>'<div class="detail-pair"><b>'+esc(a)+'</b><span>'+esc(b||'확인 필요')+'</span></div>').join('')+'</div></div>'+
      '<div class="detail-section"><h2>주요 변경사항</h2><p>'+esc(r.changes||'')+'</p></div>'+
      (r.latest_note?'<div class="detail-section"><h2>확인 사항</h2><p>'+esc(r.latest_note)+'</p></div>':'')+
      (history?'<div class="detail-section"><h2>진행 이력</h2><div class="history">'+history+'</div></div>':'')+
      '<div class="detail-actions">'+link(r.official_url,'공식 원문 보기')+'</div><p class="small-note">규제 진행 단계는 수동 검증 내용이며 업데이트 이후 달라질 수 있습니다.</p>';
  }
  function savedPage(){
    const rows=sorted(state.articles.filter(r=>state.saved.has(r.id)));
    return listPage('saved','저장한 자료','BOOKMARKS',rows);
  }
  const sourceGroups=[
    ['규제·기준',[['금융위원회','https://www.fsc.go.kr/'],['EFRAG','https://www.efrag.org/'],['EU Commission','https://finance.ec.europa.eu/'],['IFRS / ISSB','https://www.ifrs.org/']]],
    ['컨설팅·전략',[['McKinsey','https://www.mckinsey.com/'],['BCG','https://www.bcg.com/'],['Bain','https://www.bain.com/'],['Kearney','https://www.kearney.com/'],['Frost & Sullivan','https://www.frost.com/']]],
    ['Big4',[['Deloitte','https://www.deloitte.com/'],['PwC','https://www.pwc.com/'],['KPMG','https://kpmg.com/'],['EY','https://www.ey.com/']]]
  ];
  function aboutPage(){
    const m=state.meta||{};
    const entries=[
      ['정기 수집','매일 오전 5시(KST) 예약'],
      ['마지막 수집',metaTime(m.updated_at)],
      ['기준일',niceDate(m.target_date_kst)],
      ['수집 상태',m.collection_state||'확인 전'],
      ['누적 자료',state.articles.length+'건'],
      ['AI 요약',m.ai_enabled?'연동 설정 있음':'연동 미확인']
    ];
    return sectionTitle('INFORMATION','운영 정보')+
      '<div class="about-section"><h2>수집 상태</h2>'+entries.map(([k,v])=>'<div class="detail-pair"><b>'+esc(k)+'</b><span>'+esc(v)+'</span></div>').join('')+
      '<p class="small-note">자료가 많아지면 정기적으로 출처 누락과 요약 근거를 점검합니다.</p></div>'+
      '<div class="about-section"><h2>공식 발행처</h2>'+sourceGroups.map(([title,links])=>'<div class="detail-section"><h2>'+esc(title)+'</h2><div class="source-cloud">'+links.map(([label,url])=>'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+' ↗</a>').join('')+'</div></div>').join('')+'</div>'+
      '<p class="small-note">KMBA E-SQUARE 학생 주도 프로젝트 · 공식 대학 홈페이지가 아닙니다.</p>';
  }
  function updateNav(page){
    const target=page==='article'||page==='rule'?'':page;
    document.querySelectorAll('[data-nav]').forEach(a=>{
      if(a.dataset.nav===target)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
    });
  }
  function render(){
    if(!state.loaded){app.innerHTML=state.error?empty('데이터를 불러오지 못했습니다',state.error):'<div class="loading">자료를 불러오는 중…</div>';return;}
    const {page,id}=route();
    updateNav(page);
    let markup='';
    if(page==='home')markup=homePage();
    else if(page==='briefings')markup=briefingsPage();
    else if(page==='daily')markup=dailyPage(id);
    else if(page==='news')markup=newsPage();
    else if(page==='regulations')markup=regulationPage();
    else if(page==='reports')markup=reportPage();
    else if(page==='search')markup=searchPage();
    else if(page==='saved')markup=savedPage();
    else if(page==='about')markup=aboutPage();
    else if(page==='article')markup=detailPage(id);
    else if(page==='rule')markup=ruleDetail(id);
    else {location.replace('#/home');return;}
    app.innerHTML=markup;
  }
  function renderAndTop(){state.visible=12;render();window.scrollTo({top:0,left:0,behavior:'instant'});}
  window.addEventListener('hashchange',renderAndTop);
  app.addEventListener('click',e=>{
    const article=e.target.closest('[data-article-id]');
    const rule=e.target.closest('[data-rule-id]');
    if(article||rule){if(!['article','rule'].includes(route().page))state.lastList=location.hash||'#/home';}
    const b=e.target.closest('button');
    if(!b)return;
    if(b.hasAttribute('data-open-date')){const v=$('#briefDate')?.value;if(v)go('#/daily/'+v);return;}
    if(b.hasAttribute('data-group')){state.group=b.dataset.group;state.visible=12;render();return;}
    if(b.hasAttribute('data-reg-mode')){state.regMode=b.dataset.regMode;state.visible=12;render();return;}
    if(b.hasAttribute('data-region')){state.region=b.dataset.region;render();return;}
    if(b.hasAttribute('data-search-kind')){state.search.kind=b.dataset.searchKind;state.visible=12;render();return;}
    if(b.hasAttribute('data-search-pillar')){state.search.pillar=b.dataset.searchPillar;state.visible=12;render();return;}
    if(b.hasAttribute('data-load-more')){const y=window.scrollY;state.visible+=12;render();window.scrollTo(0,y);return;}
    if(b.hasAttribute('data-clear')){
      state.search.q='';state.visible=12;const input=$('#globalSearch');if(input)input.value='';renderSearchResultsOnly();input?.focus();return;
    }
    if(b.hasAttribute('data-reset')){
      state.search={...state.search,kind:'all',pillar:'all',period:'all',topic:'all',publisher:'all',from:'',to:''};
      state.visible=12;render();return;
    }
    if(b.hasAttribute('data-bookmark')){
      const id=b.dataset.bookmark;
      if(state.saved.has(id))state.saved.delete(id);else state.saved.add(id);
      try{localStorage.setItem(storeKey,JSON.stringify([...state.saved]));}catch(_){}
      render();return;
    }
    if(b.hasAttribute('data-export')){exportResults();return;}
  });
  app.addEventListener('input',e=>{
    if(e.target.id==='globalSearch'){
      state.search.q=e.target.value;state.visible=12;renderSearchResultsOnly();
    }
  });
  app.addEventListener('change',e=>{
    const key=e.target.dataset.filter;
    if(!key)return;
    if(Object.hasOwn(state.search,key))state.search[key]=e.target.value;
    state.visible=12;render();
  });
  app.addEventListener('toggle',e=>{
    if(e.target.id==='filterDetails')state.search.open=e.target.open;
  },true);
  function renderSearchResultsOnly(){const area=$('#resultsArea');if(area)area.innerHTML=searchResults();}
  function exportResults(){
    const fields=['date_kst','kind','esg_pillars','esg_topics','topic','publisher','title_ko','title','summary','summary_type','url'];
    const rows=matchedSearch();
    const csv=[fields.join(','),...rows.map(r=>fields.map(k=>{
      let s=String(r[k]??'');
      if(/^[=+\-@]/.test(s.trimStart()))s="'"+s;
      return '"'+s.replaceAll('"','""')+'"';
    }).join(','))].join('\r\n');
    const u=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=u;a.download='KMBA_ESG_'+kstDate()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
  }
  const json=async path=>{
    const response=await fetch(path,{cache:'no-store'});
    if(!response.ok)throw new Error('HTTP '+response.status);
    return response.json();
  };
  Promise.allSettled([json('./data/catalog.json'),json('./data/regulations.json')]).then(([a,b])=>{
    if(a.status==='fulfilled'){
      state.articles=sorted((a.value.articles||[]).filter(r=>r&&r.id&&labels[r.kind]&&r.title&&safeUrl(r.url)));
      state.meta=a.value.meta||{};
    }else{
      state.error='아카이브 파일을 확인해 주세요.';
    }
    if(b.status==='fulfilled'){
      state.regs=(b.value.regulations||[]).filter(r=>r&&r.id&&r.name);
      state.reviewedAt=b.value.reviewed_at||'';
    }
    state.loaded=true;
    if(!location.hash.startsWith('#/'))location.replace('#/home');
    render();
  });
})();