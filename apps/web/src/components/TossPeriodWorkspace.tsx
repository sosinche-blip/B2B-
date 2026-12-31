import React, { useEffect, useState } from "react";
import { kstDateTime, parseSnapshot, PERIOD_KEY, readPeriodStore, review, reviewCsv, savePeriodSnapshot, snapshotFromTsv, snapshotTsv, TSV_HEAD, type PeriodStore, type PeriodSnapshot, type Review } from "../utils/tossPeriodPlan";
import "./tossPeriodWorkspace.css";

const sellerUrl="https://shopping-seller.toss.im/promotion/sale-price";
const inquiryUrl="https://discord.com/channels/1474426926952354034/1587382565571141732";
const money=(n:number)=>n.toLocaleString("ko-KR")+"원";
const display=(s:string)=>s.replace("T"," ");
const label:Record<Review["state"],string>={review:"갱신 검토",later:"대기",scheduled:"예약 자료 있음",hold:"확인 필요",expired:"종료"};
function download(name:string, value:string, type:string) {
  const url=URL.createObjectURL(new Blob([value],{type})); const a=document.createElement("a");
  a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function err(e:unknown){return e instanceof Error?e.message:"자료를 확인할 수 없습니다.";}
export default function TossPeriodWorkspace() {
  const [store,setStore]=useState<PeriodStore|null>(null),[problem,setProblem]=useState(""),[notice,setNotice]=useState("");
  const [now,setNow]=useState(()=>Date.now()),[onlyDue,setOnlyDue]=useState(false),[editing,setEditing]=useState(false);
  const [meta,setMeta]=useState<Omit<PeriodSnapshot,"rows">>(()=>({version:1,shop:"",checkedOn:kstDateTime(Date.now()).slice(0,10),from:"",to:"",activeComplete:false,scheduledComplete:false}));
  const [tsv,setTsv]=useState(TSV_HEAD);
  function refresh() {setNow(Date.now());try {setStore(readPeriodStore(localStorage)); setProblem("");}catch(e){setStore(null);setProblem(`저장본 접근 오류: ${err(e)}`);}}
  useEffect(()=>{refresh(); const changed=(e:StorageEvent)=>{if(e.key===PERIOD_KEY||e.key===null)refresh();};window.addEventListener("storage",changed);window.addEventListener("focus",refresh);return()=>{window.removeEventListener("storage",changed);window.removeEventListener("focus",refresh);};},[]);
  function save(raw:unknown) {
    try {
      const snapshot=parseSnapshot(raw),previous=readPeriodStore(localStorage);
      if(previous && JSON.stringify(previous.current)!==JSON.stringify(snapshot) && !window.confirm(`현재 조회 자료(${previous.current.checkedOn}, ${previous.current.rows.length}행)를 교체하시겠습니까? 직전 조회 자료는 보존됩니다. 토스 가격은 변경되지 않습니다.`)) return;
      const next=savePeriodSnapshot(localStorage,snapshot,Date.now());setStore(next);setNow(Date.now());setProblem("");setNotice("조회 자료 저장 완료 · 실제 기간판매가 등록 없음");setEditing(false);
    } catch(e){setNotice(`저장하지 않음: ${err(e)}`);}
  }
  const current=store?.current,plans=current?review(current,now):[];
  const due=plans.filter(p=>p.remaining<=7&&p.remaining>0).length;
  const holds=plans.filter(p=>p.state==="hold"||p.state==="expired").length;
  const shown=onlyDue?plans.filter(p=>p.remaining<=7):plans;
  function startEdit() {
    const day=kstDateTime(Date.now()).slice(0,10);
    setMeta({version:1,shop:current?.shop||"",checkedOn:current?.checkedOn||day,from:current?.from||"",to:current?.to||day,activeComplete:false,scheduledComplete:false});
    setTsv(current?snapshotTsv(current.rows):TSV_HEAD);setEditing(true);setNotice("");
  }
  return <section className="info-box toss-period-workspace" aria-label="토스 기간판매가 관리">
    <div className="toss-period-head"><div><h2>토스 기간판매가 관리</h2><p className="muted">기존 기간판매가와 동일한 금액으로 다음 30일을 검토합니다. 상시 판매가는 변경하지 않습니다.</p></div><span className="toss-period-tag">자동 등록 보류</span></div>
    <div className="toss-period-actions"><a className="btn-api" href={sellerUrl} target="_blank" rel="noreferrer">토스 기간판매가 열기</a><a href={inquiryUrl} target="_blank" rel="noreferrer">개발자센터 문의</a><button type="button" className="btn-check" onClick={refresh}>저장자료 다시 보기</button></div>
    <p className="toss-period-warning">공식 자동 갱신 방법 확인 전에는 등록하지 않습니다. 이 화면은 조회본 기준의 검토만 제공합니다. 실제 복제·등록 전 토스에서 진행 중/예정 목록과 판매가를 다시 확인하세요.</p>
    <div className="toss-period-actions"><label className="toss-period-file">조회 JSON 불러오기<input type="file" accept=".json,application/json" aria-label="토스 조회 JSON 불러오기" onChange={async e=>{const file=e.target.files?.[0];e.target.value="";if(!file)return;if(file.size>5_000_000){setNotice("5MB 이하의 조회 JSON만 지원합니다.");return;}try{save(JSON.parse((await file.text()).replace(/^\ufeff/,"")));}catch(error){setNotice(`불러오기 실패: ${err(error)}`);}}}/></label><button type="button" className="btn-check" onClick={startEdit}>조회자료 직접 입력</button>{current&&<><button type="button" className="btn-check" onClick={()=>download(`toss-period-${current.checkedOn}.json`,JSON.stringify(current,null,2),"application/json")}>현재 자료 백업</button>{store?.previous&&<button type="button" className="btn-check" onClick={()=>download(`toss-period-previous-${store.previous!.checkedOn}.json`,JSON.stringify(store.previous,null,2),"application/json")}>이전 자료 백업</button>}</>}</div>
    {notice&&<p role="status">{notice}</p>}{problem&&<p role="alert" className="toss-period-warning">{problem}. 기존 자료는 임의 초기화하지 않습니다.</p>}
    {editing&&<div className="toss-period-editor"><h3>판매자센터 조회 자료 입력</h3><p>현재/예정 전체 페이지를 직접 대조한 자료만 입력하세요. 날짜는 한국시간입니다. 아래 8개 열은 탭으로 구분하며 가격은 원 단위 정수입니다.</p><div className="toss-period-fields"><label>상점명<input value={meta.shop} onChange={e=>setMeta({...meta,shop:e.target.value})}/></label><label>조회 기준일<input type="date" value={meta.checkedOn} onChange={e=>setMeta({...meta,checkedOn:e.target.value})}/></label><label>수정일 조회 시작<input type="date" value={meta.from} onChange={e=>setMeta({...meta,from:e.target.value})}/></label><label>수정일 조회 끝<input type="date" value={meta.to} onChange={e=>setMeta({...meta,to:e.target.value})}/></label></div><div className="toss-period-actions"><label><input type="checkbox" checked={meta.activeComplete} onChange={e=>setMeta({...meta,activeComplete:e.target.checked})}/> 진행 중 전체 페이지 대조</label><label><input type="checkbox" checked={meta.scheduledComplete} onChange={e=>setMeta({...meta,scheduledComplete:e.target.checked})}/> 진행 예정 전체 페이지 대조</label></div><textarea aria-label="탭 구분 기간판매가 조회자료" rows={7} value={tsv} onChange={e=>setTsv(e.target.value)}/><p className="muted">시작/종료 예: 2027-01-13T00:00 · 상태: 진행 중 / 진행 예정. 예약 0건이라면 예약 행은 추가하지 않습니다.</p><div className="toss-period-actions"><button type="button" className="btn-check" onClick={()=>{try{save(snapshotFromTsv(meta,tsv));}catch(e){setNotice(`자료 오류: ${err(e)}`);}}}>조회 자료 저장</button><button type="button" onClick={()=>setEditing(false)}>입력 취소</button></div></div>}
    {!current?<p className="muted">저장된 토스 조회 자료가 없습니다. 확인한 진행 중 및 진행 예정 자료를 먼저 불러오세요.</p>:<>
      <p className="muted">{current.shop} · 조회 기준 {current.checkedOn} · 수정일 {current.from} ~ {current.to} · 브라우저 로컬 저장 (다른 PC와 자동 동기화되지 않음)</p>
      <div className="toss-period-summary"><div><span>조회 진행 중</span><strong>{plans.length}개</strong></div><div><span>조회 진행 예정</span><strong>{current.rows.filter(x=>x.status==="scheduled").length}개</strong></div><div><span>7일 이내 종료</span><strong>{due}개</strong></div><div><span>확인·종료</span><strong>{holds}개</strong></div></div>
      <div className="toss-period-actions"><label><input type="checkbox" checked={onlyDue} onChange={e=>setOnlyDue(e.target.checked)}/> 종료 7일 이내 및 종료된 옵션만 보기</label><button type="button" className="btn-check" disabled={!plans.length} onClick={()=>download(`toss-period-review-${current.checkedOn}.csv`,reviewCsv(review(current,Date.now()),current.checkedOn),"text/csv;charset=utf-8")}>전체 갱신 검토표 다운로드</button></div>
      <div className="table-wrap data-table-wrap"><table><thead><tr><th>상품·옵션 / ID</th><th>정상 판매가</th><th>기간 판매가</th><th>현재 종료 (KST)</th><th>다음 30일 후보 (KST)</th><th>검토 상태</th></tr></thead><tbody>{shown.map(p=><tr key={p.key}><td><strong>{p.row.name}</strong><small>상품 {p.row.productId} / 옵션 {p.row.optionId}</small></td><td>{money(p.row.regular)}</td><td>{money(p.row.promo)}<small>할인 {money(p.row.regular-p.row.promo)}</small></td><td>{display(p.row.end)}<small>{p.remaining>0?`약 ${p.remaining}일 남음`:"종료"}</small></td><td>{display(p.start)}<small>~ {display(p.end)}</small></td><td><span className={`toss-period-state ${p.state}`}>{label[p.state]}</span><small>{p.reason}</small></td></tr>)}</tbody></table>{!shown.length&&<p className="muted">표시할 갱신 후보가 없습니다.</p>}</div>
      {current.rows.some(r=>r.status==="scheduled")&&<details><summary>조회한 진행 예정 자료</summary><div className="table-wrap"><table><thead><tr><th>상품·옵션 / ID</th><th>예정 할인가</th><th>예정 기간</th></tr></thead><tbody>{current.rows.filter(r=>r.status==="scheduled").map((r,i)=><tr key={i}><td>{r.name}<small>{r.productId} / {r.optionId}</small></td><td>{money(r.promo)}</td><td>{display(r.start)} ~ {display(r.end)}</td></tr>)}</tbody></table></div></details>}
    </>}
  </section>;
}
