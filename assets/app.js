(() => {
  'use strict';
  const $ = (selector, root=document) => root.querySelector(selector);
  const app = $('#app');
  const labels = {news:'뉴스',regulation:'규제·기준',research:'인사이트'};
  const groups = {McKinsey:'MBB',BCG:'MBB',Bain:'MBB',Deloitte:'Big4',PwC:'Big4',KPMG:'Big4',EY:'Big4',Kearney:'Other','Frost & Sullivan':'Other'};
  const editorialSources=new Set(['Harvard Business Review','MIT Sloan Management Review','Stanford Social Innovation Review']);
  const researchInstitutions=new Set(['IEA','OECD','World Economic Forum','World Bank','World Resources Institute','UN Global Compact']);
  const researchType=r=>r.source_group==='경영·학술 매체'||editorialSources.has(r.publisher)?'editorial':
    r.source_group==='국제기구·연구기관'||researchInstitutions.has(r.publisher)?'institutional':'consulting';
  const researchMatch=(r,group)=>group==='all'||group===researchType(r)||
    (researchType(r)==='consulting'&&groupOf(r)===group);
  const storeKey='kmba-esg-bookmarks-v4';
  const roleStoreKey='kmba-esg-interest-role-v1';
  const roles=window.ESGRole;
  const state={
    articles:[],regs:[],meta:{},reviewedAt:'',loaded:false,error:'',
    saved:new Set(),lastList:'#/home', visible:12, positions:{}, currentRoute:'',
    group:'all', regMode:'tracker', region:'all', role:'all',
    search:{q:'',kind:'all',pillar:'all',period:'all',topic:'all',publisher:'all',from:'',to:'',open:false}
  };
  try { state.saved = new Set(JSON.parse(localStorage.getItem(storeKey)||'[]')); } catch (_) {}
  try { state.role = roles.roleId(localStorage.getItem(roleStoreKey)||'all'); } catch (_) { state.role='all'; }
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
    const raw=(location.hash.startsWith('#/')?location.hash.slice(2):'home').split('?')[0];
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
  const isRelevant=r=>roles.match(r,state.role).matched;
  const roleRank=rows=>roles.rank(rows,state.role);
  const roleStatus=rows=>{
    if(state.role==='all')return '모든 ESG 이슈 표시 · 기본순';
    const n=roles.count(rows,state.role);
    return n?'관련 '+n+'건 우선 · 다른 기사도 모두 표시':'이 목록에서 관련 주제 없음 · 전체 자료는 그대로 표시';
  };
  const roleControls=rows=>
    '<section class="role-picker" aria-label="직무별 ESG 맞춤 정렬">'+
      '<div class="role-picker-line"><div class="role-picker-heading"><span class="role-picker-icon" aria-hidden="true">✦</span>'+
      '<label for="interestRole">내 관심 직무</label></div>'+
      '<select id="interestRole" aria-label="관심 직무 선택">'+roles.roles.map(item=>
      '<option value="'+esc(item.id)+'" '+(state.role===item.id?'selected':'')+'>'+esc(item.label)+'</option>').join('')+'</select></div>'+
      '<p class="role-picker-note" id="roleStatus">'+esc(roleStatus(rows))+'</p>'+
    '</section>';
  const go=path=>{if(location.hash===path)render();else location.hash=path;};
  const navigateBack=(fallback)=>{const path=state.lastList&&state.lastList!=='#/article'&&state.lastList!=='#/rule'?state.lastList:fallback;go(path)};
  const sectionTitle=(overline,title,subtitle='')=>'<div class="page-heading"><div><div class="page-overline">'+esc(overline)+'</div><h1 class="page-title">'+esc(title)+'</h1>'+(subtitle?'<p class="page-sub">'+esc(subtitle)+'</p>':'')+'</div></div>';
  const empty=(title,message)=>'<div class="empty"><strong>'+esc(title)+'</strong><p>'+esc(message)+'</p></div>';
  const link=(url,title='원문 보기')=>safeUrl(url)?'<a class="primary-link" href="'+esc(safeUrl(url))+'" target="_blank" rel="noopener noreferrer">'+esc(title)+' ↗</a>':'';
  const articleCard=(r,i,opts={})=>{
    const relevant=isRelevant(r);
    const summary=r.summary?'<p class="item-summary">'+esc(r.summary)+'</p>':'';
    const hint=relevant?'<span class="role-match-label">내 직무 관련</span>':'';
    return '<a href="'+articleHref(r)+'" class="item-card'+(relevant?' role-relevant':'')+'" data-article-id="'+esc(r.id)+'">'+
      '<div class="item-body">'+tagsFor(r)+hint+'<div class="item-heading">'+esc(recordTitle(r))+'</div>'+summary+
      '<div class="item-meta card-bottom"><span class="content-kind">'+esc(category(r.kind))+'</span><span>'+esc(r.publisher||'발행처 미확인')+'</span><span>'+esc(niceDate(recordDay(r)))+'</span></div></div>'+
      '<span class="card-chevron" aria-hidden="true">›</span></a>';
  };
  const ruleCard=r=>{
    const relevant=isRelevant(r);
    return '<a href="'+ruleHref(r)+'" class="item-card'+(relevant?' role-relevant':'')+'" data-rule-id="'+esc(r.id)+'"><div class="item-body">'+tagsFor(r)+
      (relevant?'<span class="role-match-label">내 직무 관련</span>':'')+
      '<div class="item-heading">'+esc(r.name)+'</div><div class="item-meta card-bottom"><span class="content-kind">'+esc(r.jurisdiction)+'</span>'+
      (r.jurisdiction_level?'<span>'+esc(r.jurisdiction_level)+'</span>':'')+'<span>'+esc(r.status)+'</span></div>'+
      '<div class="card-date">적용: '+esc(r.application_label||'확인 필요')+'</div></div><span class="card-chevron" aria-hidden="true">›</span></a>';
  };
  const shortList=(items,option={})=>items.length?'<div class="cards">'+items.map((r,i)=>articleCard(r,i,option)).join('')+'</div>':empty('등록된 자료가 없습니다','다른 카테고리를 확인해 주세요.');
  function listPage(page,title,overline,rows){
    const ranked=roleRank(rows);
    return sectionTitle(overline,title)+roleControls(rows)+
      '<div class="toolbar"><span class="count">'+rows.length.toLocaleString('ko-KR')+'건</span><a class="view-all" href="#/search">상세 검색 ›</a></div>'+
      (rows.length?shortList(ranked.slice(0,state.visible)):empty('자료가 아직 없습니다','수집된 자료가 등록되면 표시됩니다.'))+
      (rows.length>state.visible?'<button class="list-more" data-load-more>더 보기 ('+(rows.length-state.visible)+'건 남음)</button>':'');
  }
  function homePage(){
    const yesterdayDay=yesterday();
    const eligible=sorted(state.articles.filter(r=>(r.daily_brief===true||!r.curated)&&/^\d{4}-\d{2}-\d{2}$/.test(recordDay(r))&&recordDay(r)<=yesterdayDay));
    const lastDay=eligible.length?recordDay(eligible[0]):'';
    const rows=lastDay?eligible.filter(r=>recordDay(r)===lastDay):[];
    const ranked=roleRank(rows);
    const hasYesterday=lastDay===yesterdayDay;
    const note=!lastDay?'':'<p class="brief-context">'+(hasYesterday?'한국시간 발행일 기준':'최신 등록 브리핑 · '+esc(niceDate(lastDay))+' 이후 신규 등록 없음')+'</p>';
    const daily=rows.length?'<div class="cards">'+ranked.slice(0,6).map((r,i)=>articleCard(r,i)).join('')+'</div>'+
      (rows.length>6?'<a href="#/daily/'+esc(lastDay)+'" class="view-all">이 날짜 전체 '+rows.length+'건 보기 ›</a>':''):
      '<div class="notice"><strong>아직 등록된 일일 브리핑이 없습니다.</strong><p>확인된 자료가 쌓이면 최근 브리핑부터 표시됩니다.</p></div>';
    return '<div class="home-cover"><div class="cover-label">KOREA UNIVERSITY MBA · E-SQUARE</div><h1>ESG Issue Brief</h1><p class="home-date">'+(lastDay?'최근 브리핑  '+esc(niceDate(lastDay)):'일일 브리핑 준비 중')+'</p></div>'+roleControls(rows)+
      '<div class="section-heading"><h2>'+esc(niceDate(lastDay||yesterdayDay))+' 브리핑</h2><span class="section-actions"><span class="count">'+rows.length+'건</span>'+(lastDay?'<button type="button" class="share-brief-btn" data-share-day="'+esc(lastDay)+'">↗ 공유</button>':'')+'</span></div>'+
      note+daily+
      '<a class="archive-jump" href="#/briefings"><span><strong>날짜별 브리핑</strong><small>이전 날짜의 이슈 살펴보기</small></span><b aria-hidden="true">›</b></a>';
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
    const ranked=roleRank(rows);
    const manual=rows.some(r=>r.daily_brief);
    const intro=manual?'<p class="small-note">2026.12.29 자료는 공식 원문을 확인해 수동으로 편집한 브리핑입니다. 자동 수집 결과로 표시하지 않습니다. 일부 해외 발표는 현지 발행일 기준입니다.</p>':'';
    return '<a class="detail-back" href="#/briefings">‹ 날짜별 브리핑</a>'+
      sectionTitle('DAILY BRIEF',niceDate(day)+' 브리핑')+roleControls(rows)+
      '<div class="toolbar"><span class="count">'+rows.length+'건</span><div class="section-actions"><button type="button" class="share-brief-btn" data-share-day="'+esc(day)+'">↗ 공유</button><a class="view-all" href="#/search">전체 검색 ›</a></div></div>'+
      (rows.length?'<div class="cards">'+ranked.map((r,i)=>articleCard(r,i)).join('')+'</div>':empty('이 날짜의 브리핑은 없습니다','다른 날짜를 선택해 주세요.'))+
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
      '<button class="'+(state.region==='EU'?'active':'')+'" data-region="EU">EU</button>'+
      '<button class="'+(state.region==='미국'?'active':'')+'" data-region="미국">미국</button></div><span class="count">'+available.length+'건</span></div>';
    return sectionTitle('REGULATION','규제·기준')+t+filter+
      roleControls(available)+(available.length?'<div class="cards">'+roleRank(available).map(ruleCard).join('')+'</div>':empty('등록된 규제 현황이 없습니다','조건을 바꿔 주세요.'))+
      '<p class="small-note">진행 상태·적용일은 수동 검증된 자료이며 신규 기사만으로 자동 확정하지 않습니다. 최종 검증: '+esc(niceDate(state.reviewedAt))+'</p>';
  }
  function listContent(rows,type){
    return '<div class="toolbar"><span class="count">'+rows.length+'건</span><a class="view-all" href="#/search">통합 검색 ›</a></div>'+
      (rows.length?shortList(rows.slice(0,state.visible)):empty(type+' 없음','수집된 자료가 없습니다.'))+
      (rows.length>state.visible?'<button class="list-more" data-load-more>더 보기</button>':'');
  }
  function reportPage(){
    const all=state.articles.filter(r=>r.kind==='research');
    const rows=sorted(all.filter(r=>researchMatch(r,state.group)));
    const options=[['all','전체'],['consulting','컨설팅'],['editorial','경영·학술'],['institutional','국제기구·연구기관'],['MBB','MBB'],['Big4','Big4'],['Other','기타 컨설팅']];
    return sectionTitle('INSIGHTS','인사이트·리서치')+
      '<div class="toolbar"><div class="segment" aria-label="인사이트 자료 발행기관별 필터">'+options.map(([k,v])=>
        '<button data-group="'+esc(k)+'" class="'+(state.group===k?'active':'')+'" aria-pressed="'+(state.group===k)+'">'+esc(v)+'</button>').join('')+'</div></div>'+
      '<p class="research-note">컨설팅 · 경영·학술 매체 · 국제기구의 공개 자료를 함께 찾습니다. 유료 자료는 원문 접근이 제한될 수 있습니다.</p>'+
      roleControls(rows)+listContent(roleRank(rows),'인사이트·리서치');
  }
  const searchPresets=[['all','전체'],['news','뉴스'],['regulation','규제'],['research','인사이트']];
  const pillarPresets=[['all','전체 분야'],['E','E 환경'],['S','S 사회'],['G','G 지배구조'],['ESG','ESG 공통']];
  const searchable=()=>[
    ...state.articles,
    ...state.regs.map(r=>({
      ...r,kind:'regulation',isRule:true,title:r.name,title_ko:r.name,
      publisher:r.source||'공식 자료',date:r.verified_at||state.reviewedAt,
      url:r.official_url,topic:(r.esg_topics||[]).join(' · ')
    }))
  ];
  const qs=()=>state.search;
  const topicOptions=()=>{
    const eligible=searchable().filter(r=>qs().pillar==='all'||(r.esg_pillars||[]).includes(qs().pillar));
    const topics=[...new Set(eligible.flatMap(r=>r.esg_topics||[]))].sort((a,b)=>a.localeCompare(b,'ko'));
    return '<option value="all">전체 주제</option>'+topics.map(t=>'<option value="'+esc(t)+'" '+(qs().topic===t?'selected':'')+'>'+esc(t)+'</option>').join('');
  };
  const filterOptions=(rows,field,initial)=>'<option value="all">'+esc(initial)+'</option>'+
    [...new Set(rows.map(r=>r[field]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko')).map(v=>
      '<option value="'+esc(v)+'" '+(qs()[field]===v?'selected':'')+'>'+esc(v)+'</option>').join('');
  const searchableText=r=>[
    r.title,r.title_ko,r.short_name,r.summary,r.implication,r.publisher,r.topic,
    r.stage,r.scope,r.changes,r.latest_note,r.status,r.jurisdiction,r.effective_label,
    r.application_label,...(r.esg_pillars||[]),...(r.esg_topics||[]),...(r.keywords||[])
  ].join(' ').toLocaleLowerCase();
  function matchedSearch(ignoreDates=false){
    const f=qs(),tokens=f.q.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
    const now=new Date(kstDate()+'T00:00:00Z');
    let cutoff='';
    if(f.period!=='all'&&f.period!=='custom'){
      now.setUTCDate(now.getUTCDate()-Number(f.period));
      cutoff=now.toISOString().slice(0,10);
    }
    return sorted(searchable().filter(r=>{
      if(f.kind!=='all'&&r.kind!==f.kind)return false;
      if(f.pillar!=='all'&&!(r.esg_pillars||[]).includes(f.pillar))return false;
      if(f.topic!=='all'&&!(r.esg_topics||[]).includes(f.topic))return false;
      if(f.publisher!=='all'&&r.publisher!==f.publisher)return false;
      const text=searchableText(r);
      if(tokens.length&&!tokens.every(t=>text.includes(t)))return false;
      if(ignoreDates)return true;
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
    const ranked=roleRank(rows);
    const missing=qs().period==='all'?0:matchedSearch(true).filter(r=>!recordDay(r)).length;
    const cards=rows.length?'<div class="cards">'+ranked.slice(0,state.visible).map((r,i)=>r.isRule?ruleCard(r):articleCard(r,i)).join('')+'</div>':
      empty('검색 결과가 없습니다','검색어 또는 ESG 분류·기간을 변경해 주세요.');
    return '<div class="toolbar"><span class="count" id="searchCount">'+rows.length+'건 검색됨</span>'+
      '<button class="text-button export-option" data-export '+(!rows.length?'disabled':'')+'>CSV 저장 ↓</button></div>'+
      (missing?'<p class="filter-notice">발행일 미확인 '+missing+'건은 선택한 기간에서 제외됐습니다. 전체 기간에서 확인할 수 있습니다.</p>':'')+
      (rows.some(r=>r.isRule)?'<p class="search-explainer">규제 현황은 최근 검증일 기준으로 표시됩니다. 기사 발행일과 다릅니다.</p>':'')+
      '<div id="searchCards">'+cards+'</div>'+
      (rows.length>state.visible?'<button class="list-more" data-load-more>더 보기 ('+(rows.length-state.visible)+'건 남음)</button>':'');
  }
  function searchPage(){
    const f=qs();
    const periods=[['all','전체 기간'],['7','최근 7일'],['30','최근 30일'],['90','최근 90일'],['365','최근 1년'],['custom','날짜 직접 선택']];
    const opts=(arr,selected)=>arr.map(([k,v])=>'<option value="'+esc(k)+'" '+(selected===k?'selected':'')+'>'+esc(v)+'</option>').join('');
    const filters='<details id="filterDetails" class="filters" '+(f.open?'open':'')+'><summary class="filter-toggle">세부 필터 · 주제 / 날짜 / 발행처</summary>'+
      '<div class="filter-grid" style="margin-top:13px"><label>기간<select data-filter="period">'+opts(periods,f.period)+'</select></label>'+
      '<label>세부 주제<select data-filter="topic">'+topicOptions()+'</select></label>'+
      '<label>발행처<select data-filter="publisher">'+filterOptions(searchable(),'publisher','전체 발행처')+'</select></label></div>'+
      (f.period==='custom'?'<div class="filter-grid" style="margin-top:11px"><label>시작일<input type="date" data-filter="from" value="'+esc(f.from)+'"></label><label>종료일<input type="date" data-filter="to" value="'+esc(f.to)+'"></label></div>':'')+
      '<div class="filter-actions"><button class="text-button" data-reset>필터 초기화</button><span class="small-note">기사: KST 발행일 · 규제: 검증일</span></div></details>';
    return sectionTitle('ARCHIVE','통합 검색')+
      '<div class="search-bar"><span class="search-glyph" aria-hidden="true">⌕</span><input id="globalSearch" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" placeholder="ESRS, CBAM, 인권 등" aria-label="자료 검색" value="'+esc(f.q)+'">'+
      '<button class="clear-btn" title="검색어 지우기" aria-label="검색어 지우기" data-clear '+(!f.q?'hidden':'')+'>×</button></div>'+
      '<div class="toolbar"><div class="segment">'+searchPresets.map(([k,v])=>'<button data-search-kind="'+k+'" class="'+(f.kind===k?'active':'')+'">'+v+'</button>').join('')+'</div></div>'+
      '<div class="pillar-selector"><span class="pillar-label">ESG 분야</span><div class="segment">'+pillarPresets.map(([k,v])=>'<button data-search-pillar="'+k+'" class="pillar-filter '+(f.pillar===k?'active':'')+'" aria-pressed="'+(f.pillar===k)+'">'+v+'</button>').join('')+'</div></div>'+
      roleControls(matchedSearch())+filters+'<section id="resultsArea" aria-live="polite">'+searchResults()+'</section>';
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
      (r.daily_brief?'<span class="detail-tag">'+esc(niceDate(recordDay(r)))+' 편집 브리핑</span>':(r.curated?'<span class="detail-tag">참고 자료</span>':''))+'</div>'+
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
    const pairs=[['관할',r.jurisdiction],...(r.jurisdiction_level?[['관할 구분',r.jurisdiction_level]]:[]),['현재 단계',r.status],['진행·시행',r.effective_label],['적용 일정',r.application_label],['적용 대상',r.scope]];
    const history=(r.history||[]).map(x=>'<div class="history-row"><time>'+esc(niceDate(x.date))+'</time><span>'+esc(x.label)+'</span></div>').join('');
    return '<a href="'+esc(state.lastList||'#/regulations')+'" class="detail-back">‹ 목록으로</a>'+
      '<div class="detail-head"><div class="detail-tags"><span class="detail-tag">'+esc(r.jurisdiction)+'</span><span class="detail-tag verified">'+esc(r.status)+'</span></div>'+
      tagsFor(r,'detail')+'<h1 class="detail-title">'+esc(r.name)+'</h1><div class="detail-meta">검증: '+esc(niceDate(r.verified_at||state.reviewedAt))+' · '+esc(r.source||'공식 원문')+'</div></div>'+
      '<div class="detail-section"><h2>적용 정보</h2><div class="detail-list">'+pairs.map(([a,b])=>'<div class="detail-pair"><b>'+esc(a)+'</b><span>'+esc(b||'확인 필요')+'</span></div>').join('')+'</div></div>'+
      '<div class="detail-section"><h2>주요 변경사항</h2><p>'+esc(r.changes||'')+'</p></div>'+
      (r.latest_note?'<div class="detail-section"><h2>확인 사항</h2><p>'+esc(r.latest_note)+'</p></div>':'')+
      (history?'<div class="detail-section"><h2>진행 이력</h2><div class="history">'+history+'</div></div>':'')+
      '<div class="detail-actions">'+link(r.official_url,'공식 원문 보기')+'<button class="outline-link" data-bookmark-rule="'+esc(r.id)+'">'+(state.saved.has('rule:'+r.id)?'★ 저장됨':'☆ 저장하기')+'</button></div><p class="small-note">규제 진행 단계는 수동 검증 내용이며 업데이트 이후 달라질 수 있습니다.</p>';
  }
  function savedPage(){
    const rows=sorted([
      ...state.articles.filter(r=>state.saved.has(r.id)),
      ...state.regs.filter(r=>state.saved.has('rule:'+r.id)).map(r=>({...r,isRule:true,kind:'regulation',date:r.verified_at||state.reviewedAt}))
    ]);
    return sectionTitle('BOOKMARKS','저장한 자료')+
      '<div class="toolbar"><span class="count">'+rows.length+'건</span></div>'+
      (rows.length?'<div class="cards">'+rows.map((r,i)=>r.isRule?ruleCard(r):articleCard(r,i)).join('')+'</div>':
      empty('저장한 자료가 없습니다','뉴스·리포트 또는 규제 상세 화면에서 별표를 누르면 여기에 저장됩니다.'));
  }
  const sourceGroups=[
    ['규제·공식 기관',[
      ['금융위원회','https://www.fsc.go.kr/'],['EFRAG','https://www.efrag.org/'],
      ['EU Commission','https://finance.ec.europa.eu/'],['IFRS / ISSB','https://www.ifrs.org/'],
      ['U.S. SEC','https://www.sec.gov/'],['California CARB','https://ww2.arb.ca.gov/'],
      ['U.S. EPA','https://www.epa.gov/'],['U.S. Department of Labor','https://www.dol.gov/']]],
    ['컨설팅',[
      ['McKinsey','https://www.mckinsey.com/'],['BCG','https://www.bcg.com/'],
      ['Bain','https://www.bain.com/'],['Deloitte','https://www.deloitte.com/'],
      ['PwC','https://www.pwc.com/'],['KPMG','https://kpmg.com/'],
      ['EY','https://www.ey.com/'],['Kearney','https://www.kearney.com/'],
      ['Frost & Sullivan','https://www.frost.com/']]],
    ['경영·학술 매체',[
      ['Harvard Business Review','https://hbr.org/'],
      ['MIT Sloan Management Review','https://sloanreview.mit.edu/'],
      ['Stanford Social Innovation Review','https://ssir.org/']]],
    ['국제기구·연구기관',[
      ['IEA','https://www.iea.org/reports/'],['OECD','https://www.oecd.org/'],
      ['World Economic Forum','https://www.weforum.org/publications/'],
      ['World Bank','https://www.worldbank.org/'],['WRI','https://www.wri.org/research/'],
      ['UN Global Compact','https://unglobalcompact.org/']]]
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
    const origin=(state.lastList||'').split('?')[0];
    const target=page==='article'?(origin.startsWith('#/search')?'search':origin.startsWith('#/news')?'news':origin.startsWith('#/reports')?'reports':origin.startsWith('#/regulations')?'regulations':'home'):
      page==='rule'?(origin.startsWith('#/search')?'search':'regulations'):
      page==='daily'||page==='briefings'?'home':page;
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
  const searchKeys=['q','kind','pillar','period','topic','publisher','from','to'];
  function loadSearchHash(){
    if(!location.hash.startsWith('#/search?'))return;
    const params=new URLSearchParams(location.hash.slice('#/search?'.length));
    for(const key of searchKeys){
      const value=params.get(key);
      if(value!==null&&value.length<2000)state.search[key]=value;
    }
  }
  function syncSearchHash(){
    if(route().page!=='search')return;
    const params=new URLSearchParams();
    for(const key of searchKeys){
      const v=state.search[key];
      if(v&&v!=='all')params.set(key,v);
    }
    const hash='#/search'+(params.size?'?'+params.toString():'');
    if(location.hash!==hash)history.replaceState(null,'',location.pathname+location.search+hash);
    state.currentRoute=location.hash;
  }
  function renderAndTop(){
    const prior=state.currentRoute;
    const next=location.hash||'#/home';
    const returning=(prior.startsWith('#/article/')||prior.startsWith('#/rule/'))&&
      !next.startsWith('#/article/')&&!next.startsWith('#/rule/');
    if(returning){/* Keep list size and filters when returning from detail. */}
    else state.visible=12;
    loadSearchHash();
    render();
    const y=returning&&Number.isFinite(state.positions[next])?state.positions[next]:0;
    requestAnimationFrame(()=>requestAnimationFrame(()=>window.scrollTo(0,y)));
    state.currentRoute=next;
  }
  history.scrollRestoration='manual';
  state.currentRoute=location.hash||'#/home';
  document.addEventListener('click',e=>{
    const link=e.target.closest('a[href^="#/"]');
    if(!link)return;
    const source=location.hash||'#/home';
    if(!source.startsWith('#/article/')&&!source.startsWith('#/rule/'))
      state.positions[source]=window.scrollY;
    if(link.matches('[data-rule-id]') || link.matches('[data-article-id]'))
      state.lastList=source;
  },true);
  window.addEventListener('hashchange',renderAndTop);
  app.addEventListener('click',e=>{
    const article=e.target.closest('[data-article-id]');
    const rule=e.target.closest('[data-rule-id]');
    if(article||rule){if(!['article','rule'].includes(route().page))state.lastList=location.hash||'#/home';}
    const b=e.target.closest('button');
    if(!b)return;
    if(b.hasAttribute('data-share-day')){shareBrief(b.dataset.shareDay,b);return;}
    if(b.hasAttribute('data-open-date')){const v=$('#briefDate')?.value;if(v)go('#/daily/'+v);return;}
    if(b.hasAttribute('data-group')){state.group=b.dataset.group;state.visible=12;render();return;}
    if(b.hasAttribute('data-reg-mode')){state.regMode=b.dataset.regMode;state.visible=12;render();return;}
    if(b.hasAttribute('data-region')){state.region=b.dataset.region;render();return;}
    if(b.hasAttribute('data-search-kind')){state.search.kind=b.dataset.searchKind;state.visible=12;render();syncSearchHash();return;}
    if(b.hasAttribute('data-search-pillar')){state.search.pillar=b.dataset.searchPillar;state.search.topic='all';state.visible=12;render();syncSearchHash();return;}
    if(b.hasAttribute('data-load-more')){const y=window.scrollY;state.visible+=12;render();window.scrollTo(0,y);return;}
    if(b.hasAttribute('data-clear')){
      state.search.q='';state.visible=12;const input=$('#globalSearch');if(input)input.value='';const clear=$('[data-clear]');if(clear)clear.hidden=true;renderSearchResultsOnly();syncSearchHash();input?.focus();return;
    }
    if(b.hasAttribute('data-reset')){
      state.search={...state.search,kind:'all',pillar:'all',period:'all',topic:'all',publisher:'all',from:'',to:''};
      state.visible=12;render();syncSearchHash();return;
    }
    if(b.hasAttribute('data-bookmark-rule')){
      const id='rule:'+b.dataset.bookmarkRule;
      if(state.saved.has(id))state.saved.delete(id);else state.saved.add(id);
      try{localStorage.setItem(storeKey,JSON.stringify([...state.saved]));}catch(_){}
      render();return;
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
      state.search.q=e.target.value;state.visible=12;const clear=$('[data-clear]');if(clear)clear.hidden=!state.search.q;renderSearchResultsOnly();syncSearchHash();
    }
  });
  app.addEventListener('change',e=>{
    if(e.target.id==='interestRole'){
      state.role=roles.roleId(e.target.value);
      try{localStorage.setItem(roleStoreKey,state.role);}catch(_){}
      state.visible=12;
      render();
      return;
    }
    const key=e.target.dataset.filter;
    if(!key)return;
    if(Object.hasOwn(state.search,key))state.search[key]=e.target.value;
    state.visible=12;render();syncSearchHash();
  });
  app.addEventListener('toggle',e=>{
    if(e.target.id==='filterDetails')state.search.open=e.target.open;
  },true);
  function renderSearchResultsOnly(){const area=$('#resultsArea');if(area)area.innerHTML=searchResults();const st=$('#roleStatus');if(st)st.textContent=roleStatus(matchedSearch());}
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
  function shareBrief(day, button){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return;
    const shareUrl=new URL('./brief/'+day+'/',window.location.href).href;
    const title='E-SQUARE Issue Brief | '+niceDate(day);
    const fallback=()=>{
      if(navigator.clipboard?.writeText){
        navigator.clipboard.writeText(shareUrl).then(()=>{
          button.textContent='✓ 링크 복사됨';
          setTimeout(()=>{if(button.isConnected)button.textContent='↗ 공유';},2200);
        }).catch(()=>window.prompt('공유 링크를 복사해 주세요',shareUrl));
      }else{
        window.prompt('공유 링크를 복사해 주세요',shareUrl);
      }
    };
    if(navigator.share){
      navigator.share({title,text:title,url:shareUrl})
        .catch(e=>{if(e?.name!=='AbortError')fallback();});
    }else fallback();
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
    loadSearchHash();
    if(!location.hash.startsWith('#/'))location.replace('#/home');
    render();
  });
})();