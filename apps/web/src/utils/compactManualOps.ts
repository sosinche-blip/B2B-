// V5.12: pure guards for the compact manual/Excel path. Existing API automation is not touched.
export const compactText = (value: unknown) => typeof value === "string" ? value.trim() : "";
const aliases: string[][] = [
  ["최고집", "최고집홀세일"], ["신선천재", "신천천재", "신선천재김사장", "신선천재2", "신천천재2"],
  ["늘푸른", "늘푸른우리"], ["pbf", "pbfcompany", "피비에프컴퍼니"],
  ["꿈틀", "꿈을담는틀"], ["팜플로우", "farmflow"], ["진과", "진과유통"],
  ["프레쉬센터", "프레시센터", "freshcenter"], ["대봉유통", "대봉"],
];
export function compactVendorKey(value: unknown) {
  const s = compactText(value).normalize("NFKC").toLowerCase().replace(/주식회사|\(주\)|㈜|[\s._-]/g, "");
  return aliases.find(group => group.includes(s))?.[0] || s;
}
export function compactVendorRelated(a: unknown, b: unknown) {
  const x = compactVendorKey(a), y = compactVendorKey(b);
  return Boolean(x && y && (x === y || (Math.min(x.length, y.length) >= 3 && (x.includes(y) || y.includes(x)))));
}
export function compactSafeUrl(url: unknown) {
  try { const u = new URL(compactText(url)); return u.protocol === "https:" && !u.username && !u.password; } catch { return false; }
}
export function compactMarketOrderKey(row: {channel?: unknown; orderNo?: unknown}) {
  return JSON.stringify([compactText(row.channel), compactText(row.orderNo)]);
}
export function compactHistoryMatches(row:{channel:unknown;orderNo:unknown}, history:{channel?:unknown;orderNo?:unknown}) {
  return Boolean(compactText(row.orderNo)&&compactText(row.orderNo)===compactText(history.orderNo)&&(!compactText(history.channel)||compactText(row.channel)===compactText(history.channel)));
}
export type CompactOrderIdentity = {channel: string; orderNo: string; optionId: string; shipmentBoxId?: string; orderProductId?: string; qty: number};
const numeric = (value: unknown) => /^\d+$/.test(compactText(value));
export function compactOrderIdentity(row: CompactOrderIdentity) {
  if (!numeric(row.orderNo) || !numeric(row.optionId)) return "";
  if (row.channel === "쿠팡" && numeric(row.shipmentBoxId)) return JSON.stringify([row.channel,row.orderNo,row.shipmentBoxId,row.optionId]);
  if (row.channel === "토스" && numeric(row.orderProductId) && Number.isSafeInteger(Number(row.orderProductId))) return JSON.stringify([row.channel,row.orderNo,row.orderProductId,row.optionId]);
  return "";
}
export function compactAckUnit(row: CompactOrderIdentity) {
  if (!compactOrderIdentity(row)) return "";
  return JSON.stringify([row.channel,row.channel === "쿠팡" ? row.shipmentBoxId : row.orderProductId]);
}
type VendorName = {vendorName: string; label?: string; accountId?: string};
type VendorLink = VendorName & {enabled: boolean; url: string};
type VendorTemplate = VendorName & {enabled: boolean; columns: Record<string,string>; headerRows: string[][]; startRow: number};
// sample.mgb2bmall.xlsx, A1:L1. No market identifiers in supplier files.
const mangoHeaders = ["상호명","상호 연락처","주문상품명(옵션포함)","수량","수령인","수령인 휴대전화","수령인 주소","수령인 우편번호","배송메세지","발주일","택배사","운송장번호"];
const mangoCols = {senderName:"A",senderPhone:"B",vendorProductName:"C",purchaseQty:"D",receiverName:"E",receiverPhone:"F",address:"G",zip:"H",memo:"I",channel:"",orderNo:"",optionId:"",vendorCode:"",cost:"",senderAddress:"",senderZip:"",senderAddress2:""};
const mangoId = "compact-mgb2bmall-5152";
export function compactMangoSheet(template:{id:string;vendorName:string},rows:Array<Array<string|number>>,now=Date.now()){
  if(template.id!==mangoId||compactVendorKey(template.vendorName)!=="망고컴퍼니"||rows.length<2||JSON.stringify(rows[0])!==JSON.stringify(mangoHeaders))throw Error("망고컴퍼니 공식 양식 확인 필요");
  const day=new Date(now+9*3600000).toISOString().slice(0,10);
  return {name:"ssssjang_20241127_10_d888",rows:[mangoHeaders.slice(),...rows.slice(1).map(r=>{
    if(r.length!==12||[0,1,2,4,5,6,7].some(i=>!compactText(r[i]))||!compactValidQty(r[3] as number)||!/^\d{5}$/.test(String(r[7]))||r.slice(9).some(v=>v!==""))throw Error("망고컴퍼니 상호·연락처·상품·수량·배송정보 확인 필요");
    return [...r.slice(0,9),day,"",""];
  })]};
}
// Only the exact historical Choigozip layout. Never persist derived columns.
export const choigozipHeader518=["업체주문번호","품목명","수량","주문자성명","주문자전화번호","받는분성명","받는분전화번호","받는분우편번호","받는분주소(전체, 분할)","배송메세지1","공급가","택배사","송장번호","코드","고객주문번호"];
export const choigozipColumns518:Record<string,string>={orderNo:"A",vendorProductName:"B",purchaseQty:"C",senderName:"D",senderPhone:"E",receiverName:"F",receiverPhone:"G",zip:"H",address:"I",memo:"J",cost:"K",vendorCode:"N"};
function choigozip518<T extends VendorTemplate>(t:T,url:string){
  const hdr=t.headerRows[0];
  if(new URL(url).origin!=="https://partner.choigozip.co.kr"||t.startRow!==2||t.headerRows.length!==1||!Array.isArray(hdr)||hdr.length!==15||
    !choigozipHeader518.every((x,i)=>compactText(hdr[i]).replace(/\s/g,"")===x.replace(/\s/g,"")))return {reason:"최고집 주소 또는 발주양식 확인 필요 · 첫 행 A~O 15열, 입력 시작 2행"} as const;
  // Reuse the desktop layout atomically. Never copy stale destinations into the sheet.
  const columns:Record<string,string>={};
  const issues:string[]=[];
  const extra:Record<string,string>={channel:"채널",optionId:"옵션ID",senderZip:"발송인 우편번호",senderAddress:"발송인 주소",senderAddress2:"발송인 상세주소"};
  for(const [key,raw] of Object.entries(t.columns)){
    const col=compactText(raw).toUpperCase();
    if(raw!=null && (typeof raw!=="string" || (col && !/^[A-O]$/.test(col)))){
      issues.push(Object.hasOwn(choigozipColumns518,key)?choigozipHeader518[choigozipColumns518[key].charCodeAt(0)-65]+" 열 문자 오류":"추가 열 문자 오류");
    }else if(col&&!Object.hasOwn(choigozipColumns518,key)){
      issues.push((Object.hasOwn(extra,key)?extra[key]:"추가 항목")+" "+col+"열");
    }else if(col&&key==="cost"&&col!==choigozipColumns518[key]){
      issues.push("공급가 K열");
    }
  }
  if(issues.length)return {reason:"최고집 양식 확인 · "+issues.join(", ")} as const;
  for(const [key,letter] of Object.entries(choigozipColumns518)){
    const optional=key==="cost"||key==="vendorCode";
    columns[key]=optional&&!compactText(t.columns[key])?"":letter;
  }
  return {reason:"",template:{...t,columns}} as const;
}

type SheetOrder520={orderNo:string;receiverName:string;receiverPhone:string;address:string;zip:string;memo?:string;qty:number};
type SheetMap520={vendorProductName:string;baseQty:number;cost?:number;vendorCode?:string};
export function choigozipIssues520(cells:unknown[],row:SheetOrder520,map:SheetMap520,cols:Record<string,string>,sender:{name:string;phone:string}){
  if(!Array.isArray(cells)||cells.length!==15)return "최고집 발주 파일 15열 확인 필요";
  // The desktop writer emits an empty cell for an absent code. Never substitute a market ID.
  const code=cols.vendorCode?(map.vendorCode??""):"";
  const expected=[row.orderNo,map.vendorProductName,row.qty*map.baseQty,sender.name,sender.phone,
    row.receiverName,row.receiverPhone,row.zip,row.address,row.memo??"",cols.cost?map.cost:"","","",code,""];
  const bad:string[]=[];
  expected.forEach((value,i)=>{
    const actual=i===9?(cells[i]??""):cells[i];
    if(actual!==value||(i<9&&i!==2&&!compactText(value))||(i===2&&!compactValidQty(Number(value)))||
      (i===7&&!/^\d{5}$/.test(String(value)))||(i===10&&cols.cost&&!(Number.isFinite(map.cost)&&Number(map.cost)>0))||
      (i===13&&cols.vendorCode&&code!==""&&!compactText(code)))bad.push(choigozipHeader518[i]+" "+String.fromCharCode(65+i)+"열");
  });
  return bad.length?"최고집 출력 확인 · "+bad.join(", "):"";
}
export function compactManualRoute<L extends VendorLink,T extends VendorTemplate>(vendor: string, accounts: VendorName[], rules: VendorName[], links: L[], templates: T[], needTemplate = true, verifiedAccount = false) {
  const key = compactVendorKey(vendor);
  if (!key) return {reason:"업체 미확인"} as const;
  if (["진과","프레쉬센터","대봉유통"].includes(key)) return {reason:"미사용 업체"} as const;
  if (!verifiedAccount && [...accounts,...rules].some(a => compactVendorRelated(vendor,a.vendorName) || compactVendorRelated(vendor,a.label))) return {reason:"API 연결 업체 (자동화 중지·오류 포함)"} as const;
  const matchedLinks = links.filter(a => compactVendorKey(a.vendorName) === key);
  if (matchedLinks.length !== 1 || matchedLinks[0].enabled !== true || !compactSafeUrl(matchedLinks[0].url)) return {reason:"활성 업체 주소 확인 필요"} as const;
  // Aliased/unregistered AdminPlus accounts cannot be safely distinguished using a website URL alone.
  if (!verifiedAccount && /(^|\.)adminplus\.co\.kr$/i.test(new URL(matchedLinks[0].url).hostname)) return {reason:"AdminPlus API 미연결 여부 확인 필요"} as const;
  if (!needTemplate) return {reason:"",link:matchedLinks[0],template:undefined} as const;
  const matchedTemplates = templates.filter(a => compactVendorKey(a.vendorName) === key && a.enabled === true);
  if (key==="망고컴퍼니") {
    if(!verifiedAccount||new URL(matchedLinks[0].url).origin!=="https://mgb2bmall.adminplus.co.kr")return {reason:"망고컴퍼니 API 계정·공식 주소 확인 필요"} as const;
    const existing=templates.filter(t=>compactVendorKey(t.vendorName)===key);
    if(existing.length){
      if(matchedTemplates.length!==1)return {reason:"망고컴퍼니 기존 양식 비활성 또는 중복 확인 필요"} as const;
      const t=matchedTemplates[0];
      if(t.startRow!==2||JSON.stringify(t.headerRows)!==JSON.stringify([mangoHeaders])||!t.columns||
         Object.entries(mangoCols).some(([k,v])=>(t.columns[k]||"")!==v)||Object.keys(t.columns).some(k=>!(k in mangoCols)&&t.columns[k]))
        return {reason:"망고컴퍼니 기존 양식과 공식 12열 불일치 · 확인 필요"} as const;
    }
    const template={id:mangoId,vendorName:vendor,enabled:true,startRow:2,headerRows:[mangoHeaders.slice()],columns:{...mangoCols}};
    return {reason:"",link:matchedLinks[0],template} as const;
  }
  if (matchedTemplates.length !== 1) return {reason:"업체 전용 발주양식 확인 필요"} as const;
  const t = matchedTemplates[0];
  // The legacy Shinsun template feeds the market option ID into the supplier option column.
  if (key === "신선천재") return {reason:"도매 옵션번호 양식 검증 필요"} as const;
  if (!Array.isArray(t.headerRows) || !t.headerRows.length || !Number.isSafeInteger(t.startRow) || t.startRow <= t.headerRows.length || !t.columns) return {reason:"양식 구조 확인 필요"} as const;
  if(key==="최고집"&&(new URL(matchedLinks[0].url).hostname==="partner.choigozip.co.kr"||t.headerRows[0]?.length===15)){
    const result=choigozip518(t,matchedLinks[0].url);
    if(!result.template)return {reason:result.reason} as const;
    return {reason:"",link:matchedLinks[0],template:result.template} as const;
  }
  const cols = Object.values(t.columns).filter(Boolean).map(x => compactText(x).toUpperCase());
  if(cols.some(x=>!/^[A-Z]{1,3}$/.test(x)))return {reason:"발주 양식 열 문자 오류"} as const;
  const dup=cols.find((x,i)=>cols.indexOf(x)!==i);
  if(dup)return {reason:"발주 양식 "+dup+"열 중복 지정"} as const;
  const missing=Object.entries({orderNo:"주문번호",purchaseQty:"수량",receiverName:"수령인",receiverPhone:"수령인 전화",address:"주소"}).filter(([k])=>!t.columns[k]).map(([,v])=>v);
  if(!t.columns.vendorCode&&!t.columns.vendorProductName)missing.push("상품코드 또는 품목명");
  if(missing.length)return {reason:"발주 양식 미지정 · "+missing.join(", ")} as const;
  return {reason:"",link:matchedLinks[0],template:t} as const;
}
export function compactExactMapping<M extends {channel:string;optionId:string}>(row: CompactOrderIdentity,maps: M[]) {
  if (!compactOrderIdentity(row)) return undefined;
  const matches=maps.filter(m=>m.channel===row.channel && compactText(m.optionId)===row.optionId);
  return matches.length===1?matches[0]:undefined;
}
export function compactCompleteUnits<T extends CompactOrderIdentity>(all:T[],selected:T[]) {
  const keys=selected.map(compactOrderIdentity);
  if(keys.some(k=>!k)||new Set(keys).size!==keys.length)return false;
  const keySet=new Set(keys);
  const units=new Set(selected.map(compactAckUnit));
  // A legacy Coupang acknowledgement updates the entire shipment box, not only one product.
  return [...units].every(unit=>unit&&all.filter(row=>compactAckUnit(row)===unit).length>0 && all.filter(row=>compactAckUnit(row)===unit).every(row=>keySet.has(compactOrderIdentity(row)))) && keys.every(k=>all.filter(row=>compactOrderIdentity(row)===k).length===1);
}
export function compactValidQty(value:unknown) { return typeof value==="number" && Number.isSafeInteger(value) && value>0; }
export function compactLiveResult(result: {ok?:boolean; externalApiExecuted?:boolean;summary?:Record<string,unknown>}, channel:string, pageLimit:number) {
  const s=result.summary;
  if(result.ok!==true||result.externalApiExecuted!==true||!s||s.ok!==true||!Array.isArray(s.sampleOrders)||s.normalizedRows!==s.sampleOrders.length||!Array.isArray(s.diagnostics))return false;
  if(s.diagnostics.some((d:any)=>!d||["오류","실패","확인필요"].includes(d.status)||/최대.*도달|반복.*cursor|페이지.*중단|시간 초과|부분.*조회/i.test(String(d.detail||""))))return false;
  if(channel==="토스"&&(s.hasNextCursor!==false||!Number.isSafeInteger(s.pages)||Number(s.pages)>=pageLimit))return false;
  // The Coupang collector has a fixed cap of 50 per page. A saturated day is conservatively held.
  if(channel==="쿠팡"&&s.diagnostics.some((d:any)=>/표준 주문행\s+(\d+)건/.test(String(d.detail||""))&&Number(String(d.detail).match(/표준 주문행\s+(\d+)건/)?.[1])>=50*pageLimit))return false;
  return true;
}
type Ledger = Record<string, {at:string;kind:"purchase"|"shipment"}>;
const journalPrefix="b2b.compact512.";
export function compactReadJournal(storage:Pick<Storage,"getItem">,scope:string):Ledger {
  const raw=storage.getItem(journalPrefix+scope);
  if(raw===null)return {};
  const value=JSON.parse(raw);
  if(!value||typeof value!=="object"||Array.isArray(value)||Object.values(value).some((v:any)=>!v||!Number.isFinite(Date.parse(v.at))||!["purchase","shipment"].includes(v.kind)))throw Error("간편운영 처리이력 확인 필요");
  return value;
}
export function compactRemember(storage:Pick<Storage,"getItem"|"setItem">,scope:string,keys:string[],kind:"purchase"|"shipment") {
  const before=compactReadJournal(storage,scope);
  if(!keys.length||keys.some(k=>!k||before[k]))throw Error("기존 파일 생성 또는 등록 시도 이력 확인 필요");
  const after={...before};
  for(const k of keys)after[k]={at:new Date().toISOString(),kind};
  storage.setItem(journalPrefix+scope,JSON.stringify(after));
  if(keys.some(k=>compactReadJournal(storage,scope)[k]?.kind!==kind))throw Error("처리이력 저장 확인 실패");
}
