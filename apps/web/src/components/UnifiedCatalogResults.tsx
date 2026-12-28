import React,{useEffect,useMemo,useState} from "react";
import {loadCatalog,emptyCatalog} from "../utils/catalogStore";
import {landed,perWeight,unitPrice} from "../utils/fileOperations";
import {joinUnified,sortUnified,unifiedUnavailable,type ApiProduct,type MappingRef} from "../utils/unifiedCatalog";
import "./unifiedCatalog.css";
const won=(n:number|null|undefined)=>n==null||!Number.isFinite(n)||n<0?"미확인":n.toLocaleString("ko-KR")+"원";
export default function UnifiedCatalogResults({query,api,refs,busy,onMappings}:{query:string;api:ApiProduct[];refs:MappingRef[];busy:boolean;onMappings?:()=>void}){
 const [state,setState]=useState(emptyCatalog),[error,setError]=useState(""),[loading,setLoading]=useState(true),[revision,reload]=useState(0);
 const [vendor,vendorSet]=useState(""),[stock,stockSet]=useState(true),[source,sourceSet]=useState(""),[order,orderSet]=useState("landed"),[extra,extraSet]=useState(""),[limit,limitSet]=useState(80);
 useEffect(()=>{let active=true;setLoading(true);setError("");loadCatalog().then(s=>{if(active)setState(s)}).catch(e=>{if(active){setState(emptyCatalog());setError(e instanceof Error?e.message:String(e))}}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[query,revision]);
 useEffect(()=>{vendorSet("");sourceSet("");extraSet("");limitSet(80)},[query]);
 const rows=useMemo(()=>joinUnified(api,state.rows,query,refs),[api,state.rows,query,refs]);
 const list=useMemo(()=>sortUnified(rows.filter(r=>(!vendor||r.vendor===vendor)&&(!source||(source==="api"?!!r.api:source==="saved"?!!r.saved:!!r.api&&!!r.saved))&&(!stock||!unifiedUnavailable(r))&&(!extra||[r.name,r.option,r.code,r.optionCode,r.saved?.declaredWeight,r.saved?.grade,r.saved?.size].join(" ").toLowerCase().includes(extra.trim().toLowerCase()))),order),[rows,vendor,source,stock,extra,order]);
 return <section className="unifiedCatalog">
  <h3>API + 저장 엑셀 통합 상품검색</h3>
  <p role="status">{loading?"저장 상품목록 읽는 중":error?"저장 상품 읽기 실패 · "+error:"저장 상품 "+state.rows.filter(r=>!r.missing).length.toLocaleString()+"옵션"}{query?" · API "+rows.filter(r=>r.api).length+"행 · 저장 일치 "+rows.filter(r=>r.saved).length+"행 · 코드 통합 "+rows.filter(r=>r.api&&r.saved).length+"행":""}{busy?" · API 조회 중 (일부 결과)":" · API 검색 결과와 보관 자료는 구분합니다."}</p>
  {query&&<><div className="ucFilters"><label>도매처 <select value={vendor} onChange={e=>{vendorSet(e.target.value);limitSet(80)}}><option value="">전체</option>{[...new Set(rows.map(r=>r.vendor))].sort().map(v=><option key={v}>{v}</option>)}</select></label><label>자료 <select value={source} onChange={e=>{sourceSet(e.target.value);limitSet(80)}}><option value="">모두</option><option value="api">API</option><option value="saved">엑셀 보관</option><option value="both">정확히 코드 일치</option></select></label><label>추가 조건 <input placeholder="중량·등급·과수·코드" value={extra} onChange={e=>{extraSet(e.target.value);limitSet(80)}}/></label><label>가격 정렬 <select value={order} onChange={e=>{orderSet(e.target.value);limitSet(80)}}><option value="landed">저장 배송비 포함</option><option value="unit">저장 공급가</option><option value="100">저장 100g당</option><option value="1000">저장 1kg당</option></select></label><label><input type="checkbox" checked={stock} onChange={e=>{stockSet(e.target.checked);limitSet(80)}}/>품절·중지 제외</label><button type="button" disabled={loading} onClick={()=>reload(n=>n+1)}>저장 목록 다시 읽기</button></div>
  <p>API 기본가격에는 옵션 추가금·배송비가 확인되지 않습니다. 배송비 포함·중량별 정렬은 확인된 저장 엑셀 값만 사용하며 API 단가와 혼합하지 않습니다. 코드가 다른 상품은 임의 통합하지 않습니다.</p>
  <div className="ucTable"><table><thead><tr><th>도매처 / 자료</th><th>상품 · 옵션 / 코드</th><th>API 기본가격</th><th>엑셀 공급가 / 배송비 포함</th><th>100g / 1kg · 규격</th><th>상태 / 갱신일</th><th>확정 매핑 대조</th></tr></thead><tbody>{list.slice(0,limit).map(r=><tr key={r.key}>
  <td><strong>{r.vendor}</strong><small>{r.api&&r.saved?"API + 엑셀":r.api?"API":"저장 엑셀"}{r.warning&&<><br/>{r.warning}</>}</small></td>
  <td><strong>{r.name}</strong><small>{r.option||"옵션명 미확인"}<br/>{r.code} / {r.optionCode||"별도 옵션코드 없음"}</small>{r.saved&&/^https:\/\//i.test(r.saved.url)&&<a href={r.saved.url} target="_blank" rel="noopener noreferrer">상세페이지 ↗</a>}</td>
  <td>{r.api?won(r.api.price):"—"}{r.api&&<small>옵션별 최종가 미확인</small>}</td>
  <td>{r.saved?<><strong>{won(unitPrice(r.saved))} / {won(landed(r.saved))}</strong><small>최초 {won(r.saved.firstPrice)} · 배송비 {r.saved.shippingConfirmed?won(r.saved.shipping):"미확인"}</small></>:"—"}</td>
  <td>{r.saved?<>{won(perWeight(r.saved,100))} / {won(perWeight(r.saved,1000))}<small>{[r.saved.declaredWeight,r.saved.weightG? r.saved.weightG+"g 실중량":"",r.saved.grade,r.saved.size].filter(Boolean).join(" · ")||"규격 미확인"}</small></>:"미확인"}</td>
  <td>{r.api&&<small>API: {[r.api.status,r.apiStock||r.api.stock].filter(Boolean).join(" · ")||"미확인"}<br/>{r.api.lastUpdatedAt||"갱신일 미확인"}</small>}{r.saved&&<small>엑셀: {r.saved.status||"미확인"}<br/>{r.saved.checkedAt}</small>}</td>
  <td>{r.mapping.length?r.mapping.map(m=><small key={m.channel+m.optionId}>{m.channel} · {m.optionId}</small>):"코드 일치 매핑 없음"}{r.mapping.length>0&&onMappings&&<button type="button" onClick={onMappings}>기존 매핑 열기</button>}</td>
  </tr>)}</tbody></table></div><p>{list.length}행 · {Math.min(limit,list.length)}행 표시</p>{list.length>limit&&<button type="button" onClick={()=>limitSet(n=>n+80)}>80행 더 보기</button>}</>}
 </section>
}
