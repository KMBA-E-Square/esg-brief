/* E-SQUARE interest-area ranking: deterministic, on-device, explainable.
   No personal data is sent to the site or to a third party.
   The same date's complete article set is retained; only order changes. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object' && module.exports)module.exports=api;
  if(root)root.ESGRole=api;
})(typeof window!=='undefined'?window:typeof globalThis!=='undefined'?globalThis:null,function(){
  'use strict';
  const roles=Object.freeze([
    {id:'all',label:'전체 직무',description:'모든 ESG 주요 이슈를 기본 순서로 봅니다.'},
    {id:'strategy',label:'전략·기획',description:'ESG 전략, 시장 변화, 공급망과 경영 이슈'},
    {id:'finance',label:'재무·회계',description:'공시, 탄소비용과 기업가치에 관한 이슈'},
    {id:'people',label:'인사·조직',description:'인권·노동, 인적자본, 안전과 조직 이슈'},
    {id:'procurement',label:'구매·공급망',description:'공급망 실사, 핵심광물, 협력사 이슈'},
    {id:'operations',label:'생산·환경·안전',description:'에너지, 탄소, 자원순환과 안전 이슈'},
    {id:'legal',label:'법무·준법',description:'규제, 공시, 윤리·준법 및 실사 의무'},
    {id:'ir',label:'IR·공시',description:'공시기준, 주주·이사회, 투자자 대응'},
    {id:'brand',label:'마케팅·브랜드',description:'지속가능 소비, 사회·지역사회와 평판'},
    {id:'technology',label:'IT·데이터',description:'AI 거버넌스, ESG 데이터와 디지털 전환'}
  ]);
  // Each matched topic is a reviewed or auto-tagged content label, NOT a claim that the
  // article has been independently assessed for an individual's profession.
  const weights=Object.freeze({
    strategy:{'지속가능경영':5,'주요 동향':3,'거버넌스':3,'공급망':3,'공시·기준':3,'기후·탄소':2,'에너지':2,'AI':2,'핵심광물':2,'배터리':2,'지역사회':1},
    finance:{'공시·기준':5,'기후·탄소':3,'거버넌스':2,'지속가능경영':3,'탄소가격':5,'금융':4,'ESG 투자':4,'에너지':1},
    people:{'인권·노동':5,'인적자본':5,'인재·교육':5,'다양성·포용':5,'안전·보건':4,'지역사회':3,'사회 일반':2},
    procurement:{'공급망':5,'핵심광물':5,'인권·노동':4,'배터리':4,'자원순환':3,'생물다양성':2,'윤리·준법':2},
    operations:{'에너지':5,'기후·탄소':5,'자원순환':5,'안전·보건':5,'배터리':4,'핵심광물':3,'환경 일반':2,'생물다양성':2},
    legal:{'공시·기준':5,'윤리·준법':5,'인권·노동':4,'거버넌스':4,'공급망':3,'기후·탄소':2,'배터리':1},
    ir:{'공시·기준':5,'거버넌스':5,'기후·탄소':3,'지속가능경영':3,'주요 동향':2,'윤리·준법':2,'ESG 투자':4},
    brand:{'지역사회':5,'지속가능경영':4,'생물다양성':3,'인권·노동':3,'공급망':2,'주요 동향':2,'소비자':5,'그린워싱':5},
    technology:{'AI':5,'AI 거버넌스':5,'ESG 데이터':5,'공시·기준':3,'거버넌스':2,'에너지':1,'지속가능경영':1}
  });
  const roleId=id=>roles.some(r=>r.id===id)?id:'all';
  const label=id=>(roles.find(r=>r.id===id)||roles[0]).label;
  const normalize=ids=>{
    const list=Array.isArray(ids)?ids:[ids];
    return [...new Set(list.map(roleId).filter(id=>id!=='all'))];
  };
  const topicsFor=record=>Array.isArray(record&&record.esg_topics)?record.esg_topics.filter(x=>typeof x==='string'):[];
  function matchOne(record,id){
    const active=roleId(id);
    if(active==='all')return {matched:false,score:0,topics:[]};
    const dict=weights[active]||{};
    const hits=[...new Set(topicsFor(record))].filter(t=>dict[t]>0);
    const score=hits.length?Math.max(...hits.map(t=>dict[t]))*10+hits.length:0;
    return {matched:score>0,score,topics:hits};
  }
  function match(record,ids){
    const active=normalize(ids);
    if(!active.length)return {matched:false,score:0,topics:[]};
    const hits=active.map(id=>matchOne(record,id));
    const score=hits.length?Math.max(...hits.map(h=>h.score)):0;
    const matchedTopics=[...new Set(hits.flatMap(h=>h.topics))];
    return {matched:score>0,score,topics:matchedTopics};
  }
  function rank(records,ids){
    const active=normalize(ids);
    const rows=Array.isArray(records)?records.slice():[];
    if(!active.length)return rows;
    return rows.map((record,index)=>({record,index,score:match(record,active).score}))
      .sort((a,b)=>b.score-a.score||a.index-b.index).map(x=>x.record);
  }
  function count(records,ids){return (records||[]).filter(r=>match(r,ids).matched).length}
  return Object.freeze({roles,roleId,label,normalize,match,rank,count});
});
