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
  if (matchedTemplates.length !== 1) return {reason:"업체 전용 발주양식 확인 필요"} as const;
  const t = matchedTemplates[0];
  // The legacy Shinsun template feeds the market option ID into the supplier option column.
  if (key === "신선천재") return {reason:"도매 옵션번호 양식 검증 필요"} as const;
  if (!Array.isArray(t.headerRows) || !t.headerRows.length || !Number.isSafeInteger(t.startRow) || t.startRow <= t.headerRows.length || !t.columns) return {reason:"양식 구조 확인 필요"} as const;
  const cols = Object.values(t.columns).filter(Boolean).map(x => x.toUpperCase());
  if (cols.some(x => !/^[A-Z]{1,3}$/.test(x)) || new Set(cols).size !== cols.length || !["orderNo","purchaseQty","receiverName","receiverPhone","address"].every(k=>Boolean(t.columns[k])) || !(t.columns.vendorCode||t.columns.vendorProductName)) return {reason:"양식 필수 열 확인 필요"} as const;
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
