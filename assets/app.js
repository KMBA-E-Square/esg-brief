(() => {
  'use strict';
  const $ = (selector, root=document) => root.querySelector(selector);
  const app = $('#app');
  const labels = {news:'뉴스',regulation:'정책',research:'인사이트'};
  const groups = {McKinsey:'MBB',BCG:'MBB',Bain:'MBB',Deloitte:'Big4',PwC:'Big4',KPMG:'Big4',EY:'Big4',Kearney:'Other','Frost & Sullivan':'Other',Accenture:'Other','Oliver Wyman':'Other','Roland Berger':'Other','Strategy&':'Other','L.E.K. Consulting':'Other','Arthur D. Little':'Other',ERM:'Other','Capgemini Invent':'Other'};
  const legalSources=new Set(['김·장 법률사무소','법무법인 광장','법무법인 태평양','법무법인 율촌','법무법인 세종','법무법인 화우','법무법인 지평','법무법인 바른']);
  const editorialSources=new Set(['Harvard Business Review','MIT Sloan Management Review','Stanford Social Innovation Review']);
  const researchInstitutions=new Set(['IEA','OECD','World Economic Forum','World Bank','World Resources Institute','UN Global Compact']);
  const researchType=r=>r.source_group==='법무법인'||legalSources.has(r.publisher)?'legal':
    r.source_group==='경영·학술 매체'||editorialSources.has(r.publisher)?'editorial':
    r.source_group==='국제기구·연구기관'||researchInstitutions.has(r.publisher)?'institutional':'consulting';
  const researchMatch=(r,group)=>group==='all'||group===researchType(r)||
    (researchType(r)==='consulting'&&groupOf(r)===group);
  const storeKey='kmba-esg-bookmarks-v4';
  const roleStoreKey='kmba-esg-interest-roles-v2';
  const legacyRoleKey='kmba-esg-interest-role-v1';
  const roles=window.ESGRole;
  const state={
    articles:[],regs:[],meta:{},reviewedAt:'',loaded:false,error:'',
    saved:new Set(),lastList:'', visible:12, positions:{}, currentRoute:'',
    group:'all', consultingSub:'all', consultingFirm:'all', legalFirm:'all', reportYear:'all', regMode:'all', region:'all', selectedRoles:[], newsDay:'', newsWeekAnchor:'',
    search:{q:'',kind:'all',pillar:'all',period:'all',topic:'all',publisher:'all',from:'',to:'',open:false}
  };
  try { state.saved = new Set(JSON.parse(localStorage.getItem(storeKey)||'[]')); } catch (_) {}
  try {
    const stored=localStorage.getItem(roleStoreKey);
    state.selectedRoles=stored!==null?roles.normalize(JSON.parse(stored)):
      roles.normalize(localStorage.getItem(legacyRoleKey)||'all');
  } catch (_) { state.selectedRoles=[]; }
  const esc = value => String(value??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeUrl = value => {try {const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.href:'';} catch(_){return '';}};
  const niceDate = value => value ? String(value).replaceAll('-','.') : '날짜 미확인';
  const kstDate=()=>{
    const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const o=Object.fromEntries(parts.map(p=>[p.type,p.value]));
    return [o.year,o.month,o.day].join('-');
  };
  const briefingDate=()=>{
    const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
    return hour>=6?kstDate():yesterday();
  };
  const yesterday=()=>{
    const d=new Date(kstDate()+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-1);return d.toISOString().slice(0,10);
  };
  const recordDay = r=>r.date_kst||r.date||'';
  const recordTitle = r=>r.title_ko||r.title||'제목 미확인';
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
  const isRelevant=r=>roles.match(r,state.selectedRoles).matched;
  const roleRank=rows=>roles.rank(rows,state.selectedRoles);
  const roleControls=rows=>{
    const selected=state.selectedRoles;
    const title=selected.length?selected.map(x=>roles.label(x)).join(' · '):'전체 직무';
    return '<section class="role-picker" aria-label="관심 직무 다중 선택">'+
      '<details class="role-multi" id="roleMulti"><summary class="role-summary"><span class="role-summary-label">관심 직무</span>'+
      '<span class="role-summary-value">'+esc(title)+'</span><span class="role-summary-caret" aria-hidden="true">⌄</span></summary>'+
      '<p class="role-hint">고른 직무와 관련된 기사를 먼저 보여드립니다.</p><div class="role-options" role="group" aria-label="관심 직무 목록">'+
      roles.roles.filter(r=>r.id!=='all').map(item=>
      '<label class="role-option'+(selected.includes(item.id)?' selected':'')+'"><input type="checkbox" data-interest-role="'+esc(item.id)+'" '+
      (selected.includes(item.id)?'checked':'')+'><span>'+esc(item.label)+'</span></label>').join('')+
      '</div><button type="button" class="role-reset" data-role-reset>전체 직무로 보기</button></details></section>';
  };
  const go=path=>{if(location.hash===path)render();else location.hash=path;};
  const navigateBack=(fallback)=>{const path=state.lastList&&state.lastList!=='#/article'&&state.lastList!=='#/rule'?state.lastList:fallback;go(path)};
  const sectionTitle=(overline,title,subtitle='')=>'<div class="page-heading"><div><div class="page-overline">'+esc(overline)+'</div><h1 class="page-title">'+esc(title)+'</h1>'+(subtitle?'<p class="page-sub">'+esc(subtitle)+'</p>':'')+'</div></div>';
  const empty=(title,message)=>'<div class="empty"><strong>'+esc(title)+'</strong><p>'+esc(message)+'</p></div>';
  const link=(url,title='원문 보기')=>safeUrl(url)?'<a class="primary-link" href="'+esc(safeUrl(url))+'" target="_blank" rel="noopener noreferrer">'+esc(title)+' ↗</a>':'';
  const articleCard=(r,i,opts={})=>{
    const relevant=Boolean(opts.showRole&&isRelevant(r));
    const summary=r.summary?'<p class="item-summary">'+esc(r.summary)+'</p>':'';
    const hint=relevant?'<span class="role-match-label">내 직무 관련</span>':'';
    return '<a href="'+articleHref(r)+'" class="item-card'+(relevant?' role-relevant':'')+'" data-article-id="'+esc(r.id)+'">'+
      '<div class="item-body">'+tagsFor(r)+hint+'<div class="item-heading">'+esc(recordTitle(r))+'</div>'+summary+
      '<div class="item-meta card-bottom"><span class="content-kind">'+esc(category(r.kind))+'</span><span>'+esc(r.publisher||'발행처 미확인')+'</span><span>'+esc(niceDate(recordDay(r)))+'</span></div></div>'+
      '<span class="card-chevron" aria-hidden="true">›</span></a>';
  };
  const place=r=>r.jurisdiction+(r.jurisdiction_level?' '+r.jurisdiction_level:'');
  const ruleCard=r=>
    '<a href="'+ruleHref(r)+'" class="item-card" data-rule-id="'+esc(r.id)+'"><div class="item-body">'+tagsFor(r)+
      '<div class="item-heading">'+esc(r.name)+'</div>'+(r.changes?'<p class="item-summary">'+esc(r.changes)+'</p>':'')+
      '<div class="item-meta card-bottom"><span class="content-kind">정책</span><span>'+esc(place(r))+'</span><span>'+esc(r.status)+'</span>'+
      '<span>최종 확인일 '+esc(niceDate(r.verified_at||state.reviewedAt))+'</span></div></div><span class="card-chevron" aria-hidden="true">›</span></a>';
  const shortList=(items,option={})=>items.length?'<div class="cards">'+items.map((r,i)=>articleCard(r,i,option)).join('')+'</div>':empty('등록된 자료가 없습니다','다른 카테고리를 확인해 주세요.');
  function homePage(){
    const latestAllowed=briefingDate();
    const eligible=sorted(state.articles.filter(r=>r.daily_brief===true&&/^\d{4}-\d{2}-\d{2}$/.test(recordDay(r))&&recordDay(r)<=latestAllowed));
    const lastDay=eligible.length?recordDay(eligible[0]):'';
    const rows=lastDay?eligible.filter(r=>recordDay(r)===lastDay):[];
    const ranked=roleRank(rows);
    const note=!lastDay?'':lastDay===latestAllowed?'':'<p class="brief-context">'+esc(niceDate(latestAllowed))+' 기준 새로 검수된 기사 없음 · '+esc(niceDate(lastDay))+' 최근 브리핑을 보여드립니다.</p>';
    const morning=state.meta.target_date_kst===latestAllowed;
    const morningMessage=morning
      ?'<span class="morning-state">● '+esc(niceDate(latestAllowed))+' 오전 6시 자료 수집 기록 확인 · 검수 완료 '+Number(state.meta.daily_verified_count_for_target||0)+'건 · 검수 대기 '+Number(state.meta.daily_unreviewed_count_for_target||0)+'건</span>'
      :'<span class="morning-state pending">○ '+esc(niceDate(latestAllowed))+' 오전 6시 수집 기록 미확인 · 신규 기사는 검수 후 공개</span>';
    const heading=lastDay&&lastDay!==latestAllowed?niceDate(lastDay)+' 최근 ESG 브리핑':niceDate(lastDay||latestAllowed)+' ESG 브리핑';
    const daily=rows.length?'<div class="cards">'+ranked.slice(0,7).map((r,i)=>articleCard(r,i,{showRole:true})).join('')+'</div>'+
      (rows.length>7?'<a href="#/daily/'+esc(lastDay)+'" class="view-all">이 날짜 전체 '+rows.length+'건 보기 ›</a>':''):
      empty('아직 등록된 일일 브리핑이 없습니다','새 브리핑이 올라오면 이곳에 표시됩니다.');
    return roleControls(rows)+
      '<div class="section-heading"><h2>'+esc(heading)+'</h2>'+
      '<span class="section-actions"><span class="count">'+rows.length+'건</span></span></div>'+
      '<p class="morning-byline">매일 오전 6시(KST) 발행 기준 · 검수된 한국어 요약만 게시</p>'+
      morningMessage+note+daily+
      '<a class="archive-jump" href="#/briefings"><span><strong>날짜별 브리핑</strong><small>다른 날의 주요 이슈 보기</small></span><b aria-hidden="true">›</b></a>';
  }
  function availableBriefDates(){
    const counts = new Map();
    for(const r of state.articles){
      if(r.daily_brief!==true)continue;
      const day=recordDay(r);if(!/^\d{4}-\d{2}-\d{2}$/.test(day))continue;
      counts.set(day,(counts.get(day)||0)+1);
    }
    return [...counts.entries()].sort((a,b)=>b[0].localeCompare(a[0]));
  }
  function briefingsPage(){
    const days=availableBriefDates();
    const rows=days.map(([day,count])=>'<a class="brief-date-row" href="#/daily/'+day+'"><span><strong>'+esc(niceDate(day))+'</strong><small>'+count+'건</small></span><b aria-hidden="true">›</b></a>').join('');
    return sectionTitle('DAILY ARCHIVE','날짜별 브리핑')+
      '<div class="search-tools"><label class="date-picker-label">날짜 선택 <input id="briefDate" type="date" value="'+esc(days[0]?.[0]||yesterday())+'"></label><button class="filter-toggle" data-open-date>브리핑 보기</button></div>'+
      (days.length?'<div class="date-index">'+rows+'</div>':empty('저장된 날짜가 없습니다','브리핑이 올라오면 날짜별로 볼 수 있습니다.'))+
      '<p class="small-note">해외 자료는 현지 발행일과 브리핑 날짜가 다를 수 있습니다.</p>';
  }
  function dailyPage(day){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return sectionTitle('DAILY BRIEF','날짜 형식을 확인해 주세요');
    const rows=sorted(state.articles.filter(r=>recordDay(r)===day&&r.daily_brief===true));
    const ranked=roleRank(rows);
    const manual=rows.some(r=>r.daily_brief);
    const intro=manual?'<p class="small-note">운영진이 확인한 자료만 게시합니다. 해외 자료는 현지 발행일과 브리핑 날짜가 다를 수 있습니다.</p>':'';
    return '<a class="detail-back" href="#/briefings">‹ 날짜별 브리핑</a>'+
      sectionTitle('DAILY BRIEF',niceDate(day)+' 브리핑')+
      roleControls(rows)+
      '<div class="toolbar"><span class="count">'+rows.length+'건</span></div>'+
      (rows.length?'<div class="cards">'+ranked.map((r,i)=>articleCard(r,i,{showRole:true})).join('')+'</div>':empty('이 날짜에 검수된 브리핑이 없습니다','새 자료가 수집되어도 검수 승인 전에는 목록에 표시되지 않습니다.'))+
      intro;
  }
  const weekStart=day=>{
    const d=new Date(day+'T00:00:00Z');
    const weekday=(d.getUTCDay()+6)%7;
    d.setUTCDate(d.getUTCDate()-weekday);
    return d.toISOString().slice(0,10);
  };
  const shiftDay=(day,n)=>{
    const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);
    return d.toISOString().slice(0,10);
  };
  const weekNames=['월','화','수','목','금','토','일'];
  function newsPage(){
    const firstDay='2026-12-29';
    const today=briefingDate();
    const all=sorted(state.articles.filter(r=>r.kind==='news'&&/^\d{4}-\d{2}-\d{2}$/.test(recordDay(r))&&recordDay(r)>=firstDay&&recordDay(r)<=today));
    const currentBrief=briefingDate();
    if(!state.newsDay||state.newsDay<firstDay||state.newsDay>today)state.newsDay=currentBrief;
    const day=state.newsDay;
    const rows=all.filter(r=>recordDay(r)===day);
    const anchor=state.newsWeekAnchor||weekStart(day);
    const firstWeek=weekStart(firstDay),currentWeek=weekStart(today);
    const dates=weekNames.map((weekday,i)=>{
      const date=shiftDay(anchor,i);
      const has=all.some(r=>recordDay(r)===date);
      const outside=date<firstDay||date>today;
      return '<button type="button" class="news-day'+(day===date?' active':'')+'" data-news-day="'+date+
        '" aria-pressed="'+(day===date)+'"'+(outside?' disabled':'')+'><span>'+weekday+'</span><b>'+Number(date.slice(-2))+'</b>'+
        (has?'<i aria-label="자료 있음"></i>':'<i class="no-news-dot" aria-hidden="true"></i>')+'</button>';
    }).join('');
    const navigator='<div class="news-date-nav"><button type="button" data-week-shift="-7" aria-label="지난주 보기"'+(anchor<=firstWeek?' disabled':'')+'>‹</button>'+
      '<span>'+esc(niceDate(anchor))+' ~ '+esc(niceDate(shiftDay(anchor,6)))+'</span>'+
      '<button type="button" data-week-shift="7" aria-label="다음주 보기"'+(anchor>=currentWeek?' disabled':'')+'>›</button></div>';
    return sectionTitle('NEWS','ESG 뉴스','매일 오전 6시(KST)까지 발행된 기사 가운데 원문·요약을 검수한 소식')+navigator+
      '<div class="news-calendar" aria-label="요일과 날짜 선택">'+dates+'</div>'+
      '<label class="news-direct-date">날짜 직접 선택 <input type="date" id="newsDatePicker" value="'+esc(day)+
      '" min="'+firstDay+'" max="'+esc(today)+'"></label>'+
      '<div class="toolbar"><strong class="news-day-title">'+esc(niceDate(day))+' · '+rows.length+'건</strong></div>'+
      (rows.length?shortList(rows):empty('이 날짜에 검수된 뉴스가 없습니다','자료를 수집했더라도 원문 확인·한국어 요약 검수를 마쳐야 공개됩니다. 다른 날짜도 살펴보세요.'));
  }
  const policyClass=r=>{
    if(r.policy_category)return r.policy_category;
    if(/^(UN|ILO|UNFCCC|UNEP|UNDP|UNCTAD|OECD|World Bank)/i.test(r.publisher||r.source||''))return 'international';
    if(r.isRule&&/roadmap|proposal|policy/i.test(r.id||''))return 'announcement';
    return r.isRule?'law':'announcement';
  };
  function regulationPage(){
    const categories=[['all','전체'],['law','법률·규제'],['announcement','정책·발표'],['international','국제 합의·권고']];
    const tracker=state.regs.map(r=>({...r,isRule:true,kind:'regulation',date:r.published_at||r.verified_at}));
    // Announcements that belong to a tracked policy are listed inside that policy.
    const grouped=new Set(state.regs.flatMap(r=>r.related_articles||[]));
    const published=state.articles.filter(r=>r.kind==='regulation'&&!grouped.has(r.id));
    const rows=sorted([...tracker,...published].filter(r=>state.regMode==='all'||policyClass(r)===state.regMode));
    return sectionTitle('POLICY','정책','정부 정책·법률과 국제기구의 합의·권고 사항')+
      '<div class="toolbar"><div class="segment policy-tabs" aria-label="정책 자료 분류">'+
      categories.map(([k,v])=>'<button data-reg-mode="'+k+'" class="'+(state.regMode===k?'active':'')+'" aria-pressed="'+(state.regMode===k)+'">'+v+'</button>').join('')+'</div></div>'+
      (state.regMode==='international'?'<p class="small-note policy-note">UN·ILO·UNFCCC 등의 공식 합의·권고·행동계획입니다. 연구·전망 보고서는 인사이트에서 확인할 수 있습니다.</p>':'')+
      '<div class="toolbar"><span class="count">'+rows.length+'건</span></div>'+
      (rows.length?'<div class="cards">'+rows.slice(0,state.visible).map((r,i)=>r.isRule?ruleCard(r):articleCard(r,i)).join('')+'</div>':empty('해당 분류의 자료가 없습니다','다른 분류를 선택해 주세요.'))+
      (rows.length>state.visible?'<button class="list-more" data-load-more>더 보기 ('+(rows.length-state.visible)+'건 남음)</button>':'')+
      '<p class="small-note policy-note">국제기구의 권고는 법적 구속력이 있는 법률과 다릅니다. 시행일과 적용 대상은 공식 원문에서 확인해 주세요.</p>';
  }
  function reportPage(){
    const research=state.articles.filter(r=>r.kind==='research');
    const years=[...new Set(research.map(r=>recordDay(r).slice(0,4)).filter(y=>/^\d{4}$/.test(y)))].sort().reverse();
    const yearOptions=[['all','전체 기간'],...years.map(y=>[y,y+'년'])];
    const all=research.filter(r=>(state.reportYear==='all'||recordDay(r).startsWith(state.reportYear)));
    const group=state.group;
    const primary=[['all','전체'],['consulting','컨설팅'],['legal','법무법인'],['editorial','경영·학술'],['institutional','국제 연구·보고서']];
    const consulting=[['all','컨설팅 전체'],['MBB','MBB'],['Big4','Big4'],['Other','기타 컨설팅']];
    const filtered=all.filter(r=>group==='all'||researchType(r)===group);
    const consultingRows=filtered.filter(r=>researchType(r)==='consulting'&&(state.consultingSub==='all'||groupOf(r)===state.consultingSub));
    const firms=[...new Set(consultingRows.map(r=>r.publisher).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'));
    const firmCounts=Object.fromEntries(firms.map(p=>[p,consultingRows.filter(r=>r.publisher===p).length]));
    if(state.consultingFirm!=='all'&&!firms.includes(state.consultingFirm))state.consultingFirm='all';
    const legalFirms=[...legalSources];
    const legalRows=all.filter(r=>researchType(r)==='legal');
    const legalCounts=Object.fromEntries(legalFirms.map(p=>[p,legalRows.filter(r=>r.publisher===p).length]));
    if(state.legalFirm!=='all'&&!legalFirms.includes(state.legalFirm))state.legalFirm='all';
    const rows=sorted(filtered.filter(r=>(group!=='consulting'||((state.consultingSub==='all'||groupOf(r)===state.consultingSub)&&(state.consultingFirm==='all'||r.publisher===state.consultingFirm)))&&
      (group!=='legal'||state.legalFirm==='all'||r.publisher===state.legalFirm)));
    return sectionTitle('INSIGHTS','인사이트·리서치','컨설팅·법무법인·연구기관의 ESG 분석과 규제 대응 해설')+
      '<div class="toolbar insight-year"><label>자료 발행연도 <select id="reportYear">'+
      yearOptions.map(([k,v])=>'<option value="'+k+'"'+(state.reportYear===k?' selected':'')+'>'+v+'</option>').join('')+'</select></label></div>'+
      '<div class="toolbar"><div class="segment insight-source-tabs" aria-label="인사이트 발행기관 분류">'+primary.map(([k,v])=>
       '<button data-group="'+esc(k)+'" class="'+(group===k?'active':'')+'">'+v+'</button>').join('')+'</div></div>'+
      (group==='institutional'?'<p class="small-note policy-note">IEA·OECD·세계은행 등의 조사·통계·시장 전망과 심층 보고서입니다. 국제 협약·권고는 정책에서 확인할 수 있습니다.</p>':'')+
      (group==='legal'?'<p class="small-note policy-note">법무법인이 발표한 ESG 법률 해설·규제 동향·기업 대응 방안입니다. 법령의 확정 여부 및 적용일은 정책 탭의 공식 원문으로 확인하세요.</p>'+
        '<div class="toolbar consulting-firm-filter"><label>법무법인 <select id="legalFirm"><option value="all">전체 법무법인 ('+legalRows.length+'건)</option>'+
        legalFirms.map(p=>'<option value="'+esc(p)+'"'+(state.legalFirm===p?' selected':'')+'>'+esc(p)+' ('+legalCounts[p]+'건)</option>').join('')+
        '</select></label></div>':'')+
      (group==='consulting'?'<div class="toolbar"><div class="segment consulting-subgroup" aria-label="컨설팅 회사 그룹">'+
        consulting.map(([k,v])=>'<button data-consulting-sub="'+esc(k)+'" class="'+(state.consultingSub===k?'active':'')+'">'+v+'</button>').join('')+'</div></div>'+
        '<div class="toolbar consulting-firm-filter"><label>컨설팅사 <select id="consultingFirm"><option value="all">전체 회사</option>'+
        firms.map(p=>'<option value="'+esc(p)+'"'+(state.consultingFirm===p?' selected':'')+'>'+esc(p)+' ('+firmCounts[p]+'건)</option>').join('')+
        '</select></label></div>':'')+
      '<div class="toolbar"><span class="count">'+rows.length+'건</span></div>'+
      (rows.length?shortList(rows.slice(0,state.visible)):empty('해당 분류의 자료가 없습니다','다른 분류나 발행연도를 선택해 주세요.'))+
      (rows.length>state.visible?'<button class="list-more" data-load-more>더 보기 ('+(rows.length-state.visible)+'건 남음)</button>':'');
  }
  const searchPresets=[['all','전체'],['news','뉴스'],['regulation','정책'],['research','인사이트']];
  const pillarPresets=[['all','전체 분야'],['E','E 환경'],['S','S 사회'],['G','G 지배구조'],['ESG','ESG 공통']];
  const searchable=()=>[
    ...state.articles,
    ...state.regs.map(r=>({
      ...r,kind:'regulation',isRule:true,title:r.name,title_ko:r.name,
      publisher:r.source||'공식 자료',date:r.published_at||r.verified_at||state.reviewedAt,
      url:r.official_url,summary:r.changes,topic:(r.esg_topics||[]).join(' · ')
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
  // Everyday names for terms that the records spell out formally.
  const searchAliases=[
    ['노동조합법','노란봉투법 노조법'],['산업안전보건법','산안법'],['중대재해','중대재해처벌법 중처법'],
    ['자기주식','자사주'],['탄소국경','탄소국경세 cbam'],['산림전용','eudr'],['산림훼손','산림전용 deforestation'],
    ['다양성·포용','dei d&i 여성'],['지속가능성 공시 의무화','kssb 기후공시 esg공시'],['공시 제도화','kssb 기후공시 esg공시'],
    ['지속가능성 공시','esg공시'],['scope 3','스코프3'],['pfas','과불화화합물'],['이중 중대성','이중중대성'],
    ['에너지 효율','에너지효율'],['csddd','공급망실사'],['공급망 실사','공급망실사']
  ];
  const plainText=r=>[
    r.title,r.title_ko,r.short_name,r.summary,r.implication,r.publisher,r.topic,
    r.stage,r.scope,r.changes,r.latest_note,r.status,r.jurisdiction,r.effective_label,
    r.application_label,...(r.esg_pillars||[]),...(r.esg_topics||[]),...(r.keywords||[])
  ].join(' ').toLocaleLowerCase();
  const searchableText=r=>{
    const text=plainText(r);
    return text+((r.esg_pillars||[]).includes('G')?' 지배구조 ':' ')+searchAliases.filter(([term])=>text.includes(term)).map(([,words])=>words).join(' ');
  };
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
    const ranked=rows;
    const missing=qs().period==='all'?0:matchedSearch(true).filter(r=>!recordDay(r)).length;
    const cards=rows.length?'<div class="cards">'+ranked.slice(0,state.visible).map((r,i)=>r.isRule?ruleCard(r):articleCard(r,i)).join('')+'</div>':
      empty('검색 결과가 없습니다','검색어 또는 ESG 분류·기간을 변경해 주세요.');
    return '<div class="toolbar"><span class="count" id="searchCount">'+rows.length+'건 검색됨</span>'+
      '<button class="text-button export-option" data-export '+(!rows.length?'disabled':'')+'>엑셀용 저장(CSV) ↓</button></div>'+
      (missing?'<p class="filter-notice">발행일 미확인 '+missing+'건은 선택한 기간에서 제외됐습니다. 전체 기간에서 확인할 수 있습니다.</p>':'')+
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
      '<div class="filter-actions"><button class="text-button" data-reset>필터 초기화</button><span class="small-note">기간은 발행일 기준입니다.</span></div></details>';
    return sectionTitle('ARCHIVE','통합 검색')+
      '<div class="search-bar"><span class="search-glyph" aria-hidden="true">⌕</span><input id="globalSearch" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" placeholder="ESRS, CBAM, 인권 등" aria-label="자료 검색" value="'+esc(f.q)+'">'+
      '<button class="clear-btn" title="검색어 지우기" aria-label="검색어 지우기" data-clear '+(!f.q?'hidden':'')+'>×</button></div>'+
      '<div class="toolbar"><div class="segment">'+searchPresets.map(([k,v])=>'<button data-search-kind="'+k+'" class="'+(f.kind===k?'active':'')+'">'+v+'</button>').join('')+'</div></div>'+
      '<div class="pillar-selector"><span class="pillar-label">ESG 분야</span><div class="segment">'+pillarPresets.map(([k,v])=>'<button data-search-pillar="'+k+'" class="pillar-filter '+(f.pillar===k?'active':'')+'" aria-pressed="'+(f.pillar===k)+'">'+v+'</button>').join('')+'</div></div>'+
      filters+'<section id="resultsArea" aria-live="polite">'+searchResults()+'</section>';
  }
  function provenance(r){
    if(r.summary_type==='ai')return r.summary_basis==='full_text'?'AI 요약 · 공개 본문 기준':'AI 요약 · 일부 발췌 기준';
    if(r.summary_type==='excerpt')return '발행처 소개문';
    if(!r.summary)return '';
    if(r.kind==='news')return (r.summary_basis==='official_source_checked'?'공식 원문 확인':'언론 보도 확인')+' · E-SQUARE 요약';
    return 'E-SQUARE 요약';
  }
  // Collection timestamps in date notes are for editors, not readers.
  const dateNote=r=>String(r.date_note||'').replace(/\s*·\s*한국시간[^·]*수집피드[^·]*$/,'').replace(/\s*\(한국시간 발행일 미확인\)/,'').trim();
  const homeOf=r=>r.isRule||r.kind==='regulation'?'#/regulations':r.kind==='research'?'#/reports':'#/news';
  function detailPage(id){
    const r=state.articles.find(a=>a.id===id);
    if(!r)return sectionTitle('DETAIL','자료를 찾을 수 없습니다')+'<a href="#/search" class="outline-link">검색으로 돌아가기</a>';
    const back=state.lastList||homeOf(r);
    const title=recordTitle(r);
    const showOriginal= r.title_ko&&r.title_ko!==r.title&&r.title;
    return '<a href="'+esc(back)+'" class="detail-back" data-back="1">‹ 목록으로</a>'+
      '<section class="detail-head">'+tagsFor(r,'detail')+'<div class="detail-tags"><span class="detail-tag">'+esc(category(r.kind))+'</span></div>'+
      '<h1 class="detail-title">'+esc(title)+'</h1>'+(showOriginal?'<p class="detail-original">'+esc(r.title)+'</p>':'')+
      '<div class="detail-meta"><span>'+esc(r.publisher||'발행처 미확인')+'</span><span>브리핑 기준일 '+esc(niceDate(recordDay(r)))+'</span>'+(r.event_date?'<span>사건·공식 발표일 '+esc(niceDate(r.event_date))+'</span>':'')+'</div>'+ (dateNote(r)?'<p class="small-note">'+esc(dateNote(r))+'</p>':'')+'</section>'+
      '<div class="detail-section"><h2>핵심 내용</h2><p>'+esc(r.summary||'한국어 요약을 준비하고 있습니다.')+'</p><div class="small-note" style="margin-top:12px">'+esc(provenance(r))+'</div></div>'+
      (r.implication?'<div class="detail-section"><h2>주요 시사점</h2><p>'+esc(r.implication)+'</p></div>':'')+
      (r.stage?'<div class="detail-section"><h2>관련 단계</h2><p>'+esc(r.stage)+'</p></div>':'')+
      '<div class="detail-actions">'+link(r.url)+
      '<button type="button" class="outline-link" data-share-article="'+esc(r.id)+'">↗ 공유하기</button>'+
      '<button class="outline-link" data-bookmark="'+esc(r.id)+'">'+(state.saved.has(r.id)?'★ 저장됨':'☆ 저장하기')+'</button></div>'+
      '<p class="small-note">요약은 참고용입니다. 중요한 판단에는 원문을 확인해 주세요.</p>';
  }
  function ruleDetail(id){
    const r=state.regs.find(a=>a.id===id);
    if(!r)return sectionTitle('POLICY','정책 자료를 찾을 수 없습니다')+'<a href="#/regulations" class="outline-link">정책 목록</a>';
    const pairs=[['적용 지역',place(r)],['현재 단계',r.status],['진행·시행',r.effective_label],['적용 일정',r.application_label],['적용 대상',r.scope]];
    const related=sorted((r.related_articles||[]).map(x=>state.articles.find(y=>y.id===x)).filter(Boolean));
    const history=(r.history||[]).map(x=>'<div class="history-row"><time>'+esc(niceDate(x.date))+'</time><span>'+esc(x.label)+'</span></div>').join('');
    return '<a href="'+esc(state.lastList||'#/regulations')+'" class="detail-back" data-back="1">‹ 목록으로</a>'+
      '<div class="detail-head"><div class="detail-tags"><span class="detail-tag">'+esc(r.jurisdiction)+'</span><span class="detail-tag verified">'+esc(r.status)+'</span></div>'+
      tagsFor(r,'detail')+'<h1 class="detail-title">'+esc(r.name)+'</h1><div class="detail-meta"><span>'+esc(r.source||'공식 원문')+'</span><span>최종 확인일 '+esc(niceDate(r.verified_at||state.reviewedAt))+'</span></div></div>'+
      '<div class="detail-section"><h2>적용 정보</h2><div class="detail-list">'+pairs.map(([a,b])=>'<div class="detail-pair"><b>'+esc(a)+'</b><span>'+esc(b||'확인 필요')+'</span></div>').join('')+'</div></div>'+
      '<div class="detail-section"><h2>주요 변경사항</h2><p>'+esc(r.changes||'')+'</p></div>'+
      (r.latest_note?'<div class="detail-section"><h2>확인 사항</h2><p>'+esc(r.latest_note)+'</p></div>':'')+
      (history?'<div class="detail-section"><h2>진행 이력</h2><div class="history">'+history+'</div></div>':'')+
      (related.length?'<div class="detail-section"><h2>관련 발표</h2><div class="cards">'+related.map((x,i)=>articleCard(x,i)).join('')+'</div></div>':'')+
      '<div class="detail-actions">'+link(r.official_url,'공식 원문 보기')+'<button type="button" class="outline-link" data-share-rule="'+esc(r.id)+'">↗ 공유하기</button><button class="outline-link" data-bookmark-rule="'+esc(r.id)+'">'+(state.saved.has('rule:'+r.id)?'★ 저장됨':'☆ 저장하기')+'</button></div><p class="small-note">최종 확인일 이후 내용이 달라질 수 있습니다. 적용 전에 공식 원문을 확인해 주세요.</p>';
  }
  function savedPage(){
    const rows=sorted([
      ...state.articles.filter(r=>state.saved.has(r.id)),
      ...state.regs.filter(r=>state.saved.has('rule:'+r.id)).map(r=>({...r,isRule:true,kind:'regulation',date:r.published_at||r.verified_at||state.reviewedAt}))
    ]);
    return sectionTitle('BOOKMARKS','저장한 자료')+
      '<div class="toolbar"><span class="count">'+rows.length+'건</span></div>'+
      (rows.length?'<div class="cards">'+rows.map((r,i)=>r.isRule?ruleCard(r):articleCard(r,i)).join('')+'</div>':
      empty('저장한 자료가 없습니다','뉴스·정책·인사이트를 열고 ‘저장하기’를 누르면 여기에 모입니다.'));
  }
  const sourceGroups=[
    ['정부·규제 기관',[
      ['금융위원회','https://www.fsc.go.kr/'],['EFRAG','https://www.efrag.org/'],
      ['EU Commission','https://finance.ec.europa.eu/'],['IFRS / ISSB','https://www.ifrs.org/'],
      ['U.S. SEC','https://www.sec.gov/'],['California CARB','https://ww2.arb.ca.gov/'],
      ['U.S. EPA','https://www.epa.gov/'],['U.S. Department of Labor','https://www.dol.gov/']]],
    ['컨설팅',[
      ['McKinsey','https://www.mckinsey.com/'],['BCG','https://www.bcg.com/'],
      ['Bain','https://www.bain.com/'],['Deloitte','https://www.deloitte.com/'],
      ['PwC','https://www.pwc.com/'],['KPMG','https://kpmg.com/'],
      ['EY','https://www.ey.com/'],['Kearney','https://www.kearney.com/'],
      ['Frost & Sullivan','https://www.frost.com/'],
      ['Accenture','https://www.accenture.com/'],['Oliver Wyman','https://www.oliverwyman.com/'],
      ['Roland Berger','https://www.rolandberger.com/'],['Strategy&','https://www.strategyand.pwc.com/'],
      ['L.E.K. Consulting','https://www.lek.com/'],['Arthur D. Little','https://www.adlittle.com/'],
      ['ERM','https://www.erm.com/'],['Capgemini Invent','https://www.capgemini.com/']]],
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
    const latest=state.articles.map(recordDay).filter(Boolean).sort().pop();
    const lines=items=>'<ul class="about-list">'+items.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';
    return sectionTitle('ABOUT','소개','고려대 KMBA ESG 동아리 E-SQUARE가 매일 아침 전하는 ESG 브리핑')+
      '<div class="about-section"><h2>이런 자료를 모읍니다</h2>'+lines([
        '뉴스: 국내외 ESG 주요 소식을 날짜별로 정리합니다.',
        '정책: 법률과 정부 발표, 국제기구의 합의·권고를 다룹니다.',
        '인사이트: 컨설팅사·연구기관·경영 매체의 보고서를 소개합니다.'])+
      '<p class="small-note">등록 자료 '+(state.articles.length+state.regs.length)+'건'+(latest?' · 최근 자료 '+esc(niceDate(latest)):'')+'</p></div>'+
      '<div class="about-section"><h2>자료는 이렇게 고릅니다</h2>'+lines([
        '정부·국제기구·발행기관의 공식 자료를 우선합니다.',
        '언론 보도를 바탕으로 한 뉴스는 ‘언론 보도 확인’으로 표시합니다.',
        '요약은 참고용이므로, 중요한 판단에는 원문을 확인해 주세요.'])+'</div>'+
      '<div class="about-section"><h2>주요 발행처</h2>'+sourceGroups.map(([title,links])=>'<div class="detail-section"><h2>'+esc(title)+'</h2><div class="source-cloud">'+links.map(([label,url])=>'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+' ↗</a>').join('')+'</div></div>').join('')+'</div>'+
      '<p class="small-note">E-SQUARE 학생들이 운영하며, 고려대학교 공식 홈페이지가 아닙니다.</p>';
  }
  function updateNav(page,id){
    const record=page==='article'?state.articles.find(r=>r.id===id):null;
    const origin=page==='article'||page==='rule'?(state.lastList||(page==='rule'?'#/regulations':record?homeOf(record):'#/search')).slice(2).split(/[?/]/)[0]:page;
    const target=origin==='daily'||origin==='briefings'?'home':origin;
    document.querySelectorAll('[data-nav]').forEach(a=>{
      if(a.dataset.nav===target)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
    });
  }
  function render(){
    if(!state.loaded){app.innerHTML=state.error?empty('자료를 불러오지 못했습니다',state.error):'<div class="loading">자료를 불러오는 중…</div>';return;}
    const {page,id}=route();
    updateNav(page,id);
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
    const isDetail=hash=>hash.startsWith('#/article/')||hash.startsWith('#/rule/');
    const returning=isDetail(prior)&&next===state.lastList;
    // Opening an item must not shrink the list behind it, or the way back loses its place.
    if(!returning&&!isDetail(next))state.visible=12;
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
    if(b.hasAttribute('data-share-article')){shareArticle(b.dataset.shareArticle,b);return;}
    if(b.hasAttribute('data-share-rule')){shareRule(b.dataset.shareRule,b);return;}
    if(b.hasAttribute('data-share-day')){shareBrief(b.dataset.shareDay,b);return;}
    if(b.hasAttribute('data-open-date')){const v=$('#briefDate')?.value;if(v)go('#/daily/'+v);return;}
    if(b.hasAttribute('data-role-reset')){
      state.selectedRoles=[];try{localStorage.setItem(roleStoreKey,JSON.stringify([]));}catch(_){}
      render();$('#roleMulti')?.setAttribute('open','');return;
    }
    if(b.hasAttribute('data-week-shift')){
      const start=state.newsWeekAnchor||weekStart(state.newsDay||yesterday());
      state.newsWeekAnchor=shiftDay(start,Number(b.dataset.weekShift));render();return;
    }
    if(b.hasAttribute('data-news-day')){
      state.newsDay=b.dataset.newsDay;render();return;
    }
    if(b.hasAttribute('data-consulting-sub')){state.consultingSub=b.dataset.consultingSub;state.consultingFirm='all';state.visible=12;render();return;}
    if(b.hasAttribute('data-group')){state.group=b.dataset.group;state.consultingSub='all';state.consultingFirm='all';state.legalFirm='all';state.visible=12;render();return;}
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
    if(e.target.hasAttribute('data-interest-role')){
      const id=roles.roleId(e.target.dataset.interestRole);
      const selected=new Set(state.selectedRoles);
      if(e.target.checked)selected.add(id);else selected.delete(id);
      state.selectedRoles=roles.normalize([...selected]);
      try{localStorage.setItem(roleStoreKey,JSON.stringify(state.selectedRoles));}catch(_){}
      const open=$('#roleMulti')?.open;
      state.visible=12;render();
      if(open)$('#roleMulti')?.setAttribute('open','');
      return;
    }
    if(e.target.id==='reportYear'){state.reportYear=e.target.value;state.consultingFirm='all';state.legalFirm='all';state.visible=12;render();return;}
    if(e.target.id==='legalFirm'){state.legalFirm=e.target.value;state.visible=12;render();return;}
    if(e.target.id==='consultingFirm'){state.consultingFirm=e.target.value;state.visible=12;render();return;}
    if(e.target.id==='newsDatePicker'){
      const v=e.target.value;
      if(/^\d{4}-\d{2}-\d{2}$/.test(v)){
        state.newsDay=v;state.newsWeekAnchor=weekStart(v);render();
      }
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
  function renderSearchResultsOnly(){const area=$('#resultsArea');if(area)area.innerHTML=searchResults();}
  function exportResults(){
    const list=v=>Array.isArray(v)?v.join(', '):v;
    const columns=[['발행일',recordDay],['분류',r=>category(r.kind)],['ESG',r=>list(r.esg_pillars)],['주제',r=>list(r.esg_topics)],
      ['발행처',r=>r.publisher],['제목',recordTitle],['원문 제목',r=>r.title],['요약',r=>r.summary],['시사점',r=>r.implication],['원문 링크',r=>r.url]];
    const rows=matchedSearch();
    const csv=[columns.map(c=>c[0]).join(','),...rows.map(r=>columns.map(([,value])=>{
      let s=String(value(r)??'');
      if(/^[=+\-@]/.test(s.trimStart()))s="'"+s;
      return '"'+s.replaceAll('"','""')+'"';
    }).join(','))].join('\r\n');
    const u=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=u;a.download='KMBA_ESG_'+kstDate()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
  }
  function shareLink(url,title,text,button){
    const fallback=()=>{
      if(navigator.clipboard?.writeText){
        navigator.clipboard.writeText(url).then(()=>{
          const prior=button.dataset.label||(button.dataset.label=button.textContent);button.textContent='✓ 링크 복사됨';
          setTimeout(()=>{if(button.isConnected)button.textContent=prior;},2200);
        }).catch(()=>window.prompt('링크를 복사해 주세요',url));
      }else window.prompt('링크를 복사해 주세요',url);
    };
    if(navigator.share){
      navigator.share({title,text,url}).catch(e=>{if(e?.name!=='AbortError')fallback();});
    }else fallback();
  }
  // Each item has its own static page (scripts/social_preview.py) with its title and card.
  const shareItem=(folder,id,title,button)=>
    shareLink(new URL('./'+folder+'/'+encodeURIComponent(id)+'/',window.location.href).href,title,title,button);
  function shareArticle(id,button){
    const article=state.articles.find(r=>r.id===id);
    if(article)shareItem('article',id,recordTitle(article),button);
  }
  function shareRule(id,button){
    const rule=state.regs.find(r=>r.id===id);
    if(rule)shareItem('policy',id,rule.name,button);
  }
  // Static page per day (scripts/social_preview.py) carries that day's preview card.
  function shareBrief(day,button){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return;
    const d=new Date(day+'T00:00:00Z');
    const title='KMBA E-SQUARE ESG Issue Brief · '+(d.getUTCMonth()+1)+'월 '+d.getUTCDate()+'일 ('+'일월화수목금토'[d.getUTCDay()]+')';
    shareLink(new URL('./brief/'+day+'/',window.location.href).href,title,title,button);
  }
  const shareBriefButton=day=>'<button type="button" class="share-brief-btn" data-share-day="'+esc(day)+'" aria-label="'+esc(niceDate(day))+' 브리핑 전체 공유">↗ 브리핑 공유</button>';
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
      state.error='잠시 후 새로고침해 주세요.';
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