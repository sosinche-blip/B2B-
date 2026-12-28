/** Local file preparation only. This module never changes mappings or sends orders. */
export type CatalogRow = {
  vendor: string; code: string; optionCode: string; name: string; option: string; category: string; origin: string;
  price: number | null; extra: number | null; priceMode: "final" | "base";
  shipping: number | null; shippingConfirmed: boolean; shippingRule: string; shippingMode: "order" | "unit" | "unknown";
  weightG: number | null; declaredWeight: string; grade: string; size: string;
  status: string; url: string; source: string; checkedAt: string;
  firstPrice: number | null; previousPrice: number | null; missing: boolean;
};
export type FileMapping = {
  id: string; channel: string; optionId: string; vendor: string;
  code: string; optionCode: string; productName: string; saleName: string;
  baseQty: number; baseline: number; shipping: number; apiManaged: boolean;
};
export type FileOrder = {
  channel: string; orderNo: string; itemNo: string; optionId: string; status: string;
  qty: number | null; productName: string; receiver: string; phone: string;
  zip: string; address: string; address2: string; memo: string;
  carrier: string; trackingNo: string; b2bOrderNo: string; shipmentBoxId: string;
};
export type FileHistory = { channel: string; orderNo: string; optionId: string };
export type PlanRow = { row: FileOrder; mapping?: FileMapping; product?: CatalogRow; quantity: number | null; cost: number | null; reasons: string[]; current?: FileOrder };
export type ColumnMap = Record<string, string>;
export const catalogFields = ["code", "optionCode", "name", "option", "category", "origin", "price", "extra", "shipping", "shippingRule", "weightG", "declaredWeight", "grade", "size", "status", "url"] as const;
export const catalogLabels: Record<string, string> = { code:"상품코드",optionCode:"옵션코드",name:"상품명",option:"옵션명",category:"품목·카테고리",origin:"원산지",price:"공급가격",extra:"옵션 추가가격",shipping:"배송비",shippingRule:"배송조건",weightG:"실중량(g)",declaredWeight:"표기중량",grade:"등급",size:"크기·과수",status:"판매상태",url:"상세주소" };
export const orderFields = ["channel", "orderNo", "itemNo", "optionId", "status", "qty", "productName", "receiver", "phone", "zip", "address", "address2", "memo", "carrier", "trackingNo", "b2bOrderNo", "shipmentBoxId"] as const;
export const orderLabels: Record<string, string> = {channel:"판매채널",orderNo:"주문번호",itemNo:"상품주문번호",optionId:"판매 옵션ID",status:"주문상태",qty:"주문수량",productName:"상품명",receiver:"수령인",phone:"연락처",zip:"우편번호",address:"주소",address2:"상세주소",memo:"배송메모",carrier:"택배사",trackingNo:"운송장번호",b2bOrderNo:"B2B 발주번호",shipmentBoxId:"배송번호"};
const aliases: Record<string, string[]> = {
 category:["품목","카테고리","분류"],origin:["원산지","생산지"],
 code:["상품코드","도매상품코드","B2B 상품코드","업체상품코드"], optionCode:["옵션코드","도매옵션코드","B2B 옵션코드"], name:["상품명","도매상품명"], option:["옵션명","도매옵션명"],
 price:["공급가","공급가격","도매가","판매단가"], extra:["옵션추가가격","옵션추가금액"], shipping:["배송비","택배비"], shippingRule:["배송조건","수량별배송비조건"], weightG:["실중량g","실중량(g)"], declaredWeight:["표기중량","중량표기"], grade:["등급","품질등급"], size:["크기","과수","크기과수"], status:["판매상태","재고","주문상태","발주상태"], url:["상세페이지주소","상품URL","상세주소"],
 channel:["판매채널","채널","마켓"],orderNo:["주문번호","판매채널주문번호"],itemNo:["상품주문번호","상품주문ID"],optionId:["판매옵션ID","옵션ID","옵션번호","vendorItemId"],qty:["주문수량","수량"],productName:["상품명","판매상품명"],receiver:["수령인","수령인명","수취인명"],phone:["연락처","수령인전화","수취인전화번호"],zip:["우편번호","수령인우편번호"],address:["주소","주소1","수취인주소"],address2:["상세주소","주소2"],memo:["배송메모","배송메시지"],carrier:["택배사","택배사명"],trackingNo:["운송장번호","송장번호"],b2bOrderNo:["B2B발주번호","도매발주번호"],shipmentBoxId:["배송번호","shipmentBoxId"],
};
export const text = (v: unknown) => String(v ?? "").trim();
const headerKey = (v: unknown) => text(v).replace(/[\s_·()]/g, "").toLowerCase();
export function customerHeaders(headers:string[]){return headers.filter(h=>/^(수령인|수령인명|수취인|수취인명|주문자|주문자명|구매자|구매자명|연락처|수령인전화|수취인전화번호|전화번호|우편번호|주소|주소1|주소2|배송주소|수취인주소|상세주소|receiver|receivername|shippingaddress|buyername|phone|email)$/i.test(headerKey(h)));}
export function suggestColumns(headers: string[], fields: readonly string[]): ColumnMap {
 return Object.fromEntries(fields.map(f=>{const choices=headers.map((h,i)=>({h:headerKey(h),i})).filter(x=>(aliases[f]||[f]).some(a=>headerKey(a)===x.h));return [f,choices.length===1?String(choices[0].i):""]}));
}
export function cell(row: string[], map: ColumnMap, field: string) { return map[field] === "" || map[field] == null ? "" : text(row[Number(map[field])]); }
export function money(v: unknown): number | null {
 const s=text(v).replace(/[,₩원\s]/g, "");
 if(!s||!/^\d+(?:\.\d+)?$/.test(s))return null;
 const n=Number(s);return Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER?n:null;
}
export function identifierProblem(v: string) { return !v || /^[+-]?\d+(?:\.\d+)?e[+-]?\d+$/i.test(v) || /^\d+\.\d+$/.test(v); }
export const catalogKey = (r: Pick<CatalogRow,"vendor"|"code"|"optionCode">) => JSON.stringify([r.vendor, r.code, r.optionCode]);
export const orderKey = (r: FileHistory) => JSON.stringify([r.channel,r.orderNo,r.optionId]);
export function unitPrice(r: CatalogRow): number | null { if(r.price===null || (r.priceMode==="base"&&r.extra===null))return null;const p=r.price+(r.priceMode==="base"?r.extra!:0);return Number.isFinite(p)&&p>=0&&p<=Number.MAX_SAFE_INTEGER?p:null; }
export function landed(r: CatalogRow): number | null { const p=unitPrice(r);if(p===null||r.shipping===null||!r.shippingConfirmed)return null;const total=p+r.shipping;return Number.isFinite(total)&&total<=Number.MAX_SAFE_INTEGER?total:null; }
export function perWeight(r: CatalogRow,g: number): number | null { const c=landed(r);return c===null||!r.weightG?null:Math.round(c/r.weightG*g*100)/100; }
export function unavailable(status: string) { return /품절|판매\s*(?:중지|종료|중단|불가)|단종|재고\s*(?:없|부족|[:：]?\s*0\b)|sold.?out|inactive|unavailable/i.test(status); }
export function isPaid(status: string) { return ["결제완료","신규주문","발주확인전","PAYED","PAYMENT_COMPLETED","PAYMENT_COMPLETE","ACCEPT"].includes(text(status).toUpperCase()); }
export function isPreparing(status: string) { return ["상품준비중","배송준비중","PREPARING","PREPARING_PRODUCT","INSTRUCT","DEPARTURE_WAIT"].includes(text(status).toUpperCase()); }
export function invalidated(status: string) { return /취소|반품|환불|교환|CANCEL|RETURN|REFUND|EXCHANGE/i.test(status); }
export function catalogFromRows(rows:string[][], map:ColumnMap, vendor:string, source:string, at:string, priceMode:"final"|"base", shippingConfirmed:boolean,shippingMode:CatalogRow["shippingMode"]="unknown"):CatalogRow[] {
 if(!vendor.trim())throw Error("도매처를 선택하세요.");
 if(!rows.length||rows.length>50000)throw Error("상품 행 수는 1~50,000개여야 합니다.");
 const seen=new Set<string>();return rows.filter(r=>r.some(v=>text(v))).map((r,i)=>{
  const get=(k:string)=>cell(r,map,k),code=get("code"),name=get("name"),optionCode=get("optionCode");
  if(identifierProblem(code)||!name)throw Error(`${i+1}번째 상품의 코드·상품명을 확인하세요. 지수표기 코드는 사용할 수 없습니다.`);
  if(optionCode&&identifierProblem(optionCode))throw Error(`${i+1}번째 옵션코드는 텍스트로 보존해야 합니다.`);
  const x:CatalogRow={vendor:vendor.trim(),code,optionCode,name,option:get("option"),category:get("category"),origin:get("origin"),price:money(get("price")),extra:money(get("extra")),priceMode,shipping:money(get("shipping")),shippingConfirmed,shippingMode,shippingRule:get("shippingRule"),weightG:money(get("weightG")),declaredWeight:get("declaredWeight"),grade:get("grade"),size:get("size"),status:get("status"),url:get("url"),source,checkedAt:at,firstPrice:null,previousPrice:null,missing:false};
  const k=catalogKey(x);if(seen.has(k))throw Error(`상품·옵션코드 중복: ${code} / ${optionCode||"옵션코드 없음"}. 옵션별 고유 코드를 지정하세요.`);seen.add(k);return x;
 });
}
export function mergeCatalog(old:CatalogRow[], incoming:CatalogRow[], full:boolean) {
 if(!incoming.length)throw Error("저장할 상품이 없습니다.");
 const vendors=new Set(incoming.map(r=>r.vendor));if(vendors.size!==1)throw Error("한 번에 한 업체만 갱신하세요.");
 const vendor=incoming[0].vendor, oldMap=new Map(old.map(r=>[catalogKey(r),r])),next=new Map(oldMap),seen=new Set<string>();let added=0,changed=0,missing=0;
 for(const r of incoming){const k=catalogKey(r);if(seen.has(k))throw Error("상품코드 중복");seen.add(k);const prev=oldMap.get(k),p=unitPrice(r),q=prev?unitPrice(prev):null;
  if(!prev)added++;else if(q!==p||prev.shipping!==r.shipping||prev.status!==r.status)changed++;
  next.set(k,{...r,firstPrice:prev?.firstPrice??(prev?unitPrice(prev):p),previousPrice:prev?unitPrice(prev):null,missing:false});
 }
 if(full)for(const [k,r]of next)if(r.vendor===vendor&&!seen.has(k)){if(!r.missing)missing++;next.set(k,{...r,missing:true});}
 return {rows:[...next.values()],added,changed,missing};
}
export function matchCatalog(mapping:FileMapping, products:CatalogRow[]) {
 const all=products.filter(r=>r.vendor===mapping.vendor&&r.code===mapping.code&&!r.missing);
 // Blank option code is matched only when the original supplier file has a single optionless row.
 const hits=mapping.optionCode?all.filter(r=>r.optionCode===mapping.optionCode):all.filter(r=>!r.optionCode);
 return hits.length===1&&(!mapping.optionCode?all.length===1:true)?hits[0]:undefined;
}
export function ordersFromRows(rows:string[][],map:ColumnMap,channel:string):FileOrder[] {
 return rows.filter(r=>r.some(v=>text(v))).map(r=>{const get=(k:string)=>cell(r,map,k);return {channel:get("channel")||channel,orderNo:get("orderNo"),itemNo:get("itemNo"),optionId:get("optionId"),status:get("status"),qty:money(get("qty")),productName:get("productName"),receiver:get("receiver"),phone:get("phone"),zip:get("zip"),address:get("address"),address2:get("address2"),memo:get("memo"),carrier:get("carrier"),trackingNo:get("trackingNo"),b2bOrderNo:get("b2bOrderNo"),shipmentBoxId:get("shipmentBoxId")}});
}
export function batchPlan(input:FileOrder[],mappings:FileMapping[],catalog:CatalogRow[],history:FileHistory[],currentOrders:FileOrder[],kind:"purchase"|"invoice",sourceVendor=""):PlanRow[] {
 const counts=new Map<string,number>();for(const r of input)counts.set(orderKey(r),(counts.get(orderKey(r))||0)+1);
 const past=new Set(history.map(orderKey));
 return input.map(row=>{const reasons:string[]=[];
  if(!["쿠팡","토스"].includes(row.channel)||identifierProblem(row.orderNo)||identifierProblem(row.optionId))reasons.push("채널·주문번호·판매 옵션ID 확인 필요");
  if((counts.get(orderKey(row))||0)>1)reasons.push("파일 내 동일 채널·주문·옵션 중복: 전체 보류");
  if(invalidated(row.status))reasons.push("취소·교환·반품·환불 제외");
  const ms=mappings.filter(m=>m.channel===row.channel&&m.optionId===row.optionId),mapping=ms.length===1?ms[0]:undefined;
  if(!mapping)reasons.push(ms.length?"중복 매핑: 확정 연결 확인 필요":"기존 매핑 없음");
  const now=currentOrders.filter(r=>orderKey(r)===orderKey(row)),current=now.length===1?now[0]:undefined;
  if(now.length>1)reasons.push("현재 주문 식별 충돌");
  if(current&&invalidated(current.status))reasons.push("현재 주문 취소·반품·환불 제외");
  if(current&&row.shipmentBoxId&&current.shipmentBoxId&&row.shipmentBoxId!==current.shipmentBoxId)reasons.push("배송번호 불일치");
   if(current?.trackingNo)reasons.push("기등록 송장 제외");
  const product=mapping?matchCatalog(mapping,catalog):undefined;
  let quantity:number|null=null,cost:number|null=null;
  if(kind==="purchase"){
   if(!isPaid(row.status)||current&&!isPaid(current.status))reasons.push("신규 결제완료 상태가 아님: 기존 발주 확인 필요");
   if(past.has(orderKey(row)))reasons.push("기존 발주 이력 제외");
   if(mapping?.apiManaged)reasons.push("기존 API 처리 대상 제외: 실행 대상 분리 필요");
   if(!row.receiver||!row.phone||!row.address)reasons.push("배송 필수정보 누락");
   if(!Number.isSafeInteger(row.qty)||row.qty!<=0||!mapping||!Number.isSafeInteger(mapping.baseQty)||mapping.baseQty<=0)reasons.push("주문수량·기본 발주수량 확인 필요");
   else{quantity=row.qty!*mapping.baseQty;if(!Number.isSafeInteger(quantity)){quantity=null;reasons.push("발주수량 범위 초과");}}
   if(!product)reasons.push("정확한 도매 상품·옵션코드의 최신 상품목록 없음");
   else{
    if(unavailable(product.status))reasons.push("품절·판매중지 제외");
    else if(!/^(판매중|판매 중|정상|판매|정상판매|판매가능|판매 가능|ACTIVE|ON_SALE|AVAILABLE)$/i.test(product.status))reasons.push("판매·재고 상태 미확인");
    const p=unitPrice(product);
    if(p===null||product.shipping===null||!product.shippingConfirmed)reasons.push("현재 공급가격·배송비 확인 필요");
    if(quantity!==1&&(product.shippingRule.trim()||!product.shippingMode||product.shippingMode==="unknown"))reasons.push("복수 수량 배송조건 재확인 필요");
    if(p!==null&&product.shipping!==null&&product.shippingConfirmed&&quantity!==null){cost=p*quantity+product.shipping*(product.shippingMode==="unit"?quantity:1);if(!Number.isFinite(cost)||cost>Number.MAX_SAFE_INTEGER){cost=null;reasons.push("계산 금액 범위 초과: 확인 필요");}}
   }
  }else{
   if(!Number.isSafeInteger(row.qty)||row.qty!<=0)reasons.push("주문수량 확인 필요");
   if(!current)reasons.push("앱의 현재 주문과 일치 확인 필요");
   else{
    if(!isPreparing(current.status))reasons.push("현재 상품준비중 상태가 아님");
    if(!row.itemNo||identifierProblem(row.itemNo)||row.itemNo!==current.itemNo)reasons.push("상품주문번호 불일치·누락");
    if(!row.qty||row.qty!==current.qty)reasons.push("상품 수량 불일치·누락");
    if(row.channel==="쿠팡"&&(!current.shipmentBoxId||identifierProblem(current.shipmentBoxId)))reasons.push("쿠팡 배송번호 미확인");
   }
   if(current?.b2bOrderNo&&current.b2bOrderNo!==row.b2bOrderNo)reasons.push("B2B 발주번호 불일치");
   if(!row.b2bOrderNo||identifierProblem(row.b2bOrderNo))reasons.push("B2B 발주번호 필요");
   if(!past.has(orderKey(row)))reasons.push("기존 발주 이력 대조 필요");
   if(!sourceVendor||sourceVendor!==mapping?.vendor)reasons.push("공식 송장파일의 도매처와 기존 매핑 연결 확인 필요");
   if(row.trackingNo&&input.some(x=>x!==row&&x.trackingNo===row.trackingNo&&x.orderNo!==row.orderNo))reasons.push("다른 주문과 같은 송장 · 합배송 확인 필요");
   if(!row.carrier||!/^\d{8,20}$/.test(row.trackingNo))reasons.push("택배사·운송장번호 확인 필요");
   quantity=row.qty;
  }
  return {row,mapping,product,quantity,cost,reasons,current};
 });
}
export function templateValue(p:PlanRow,field:string) {
 const r=p.row,m=p.mapping;
 const values:Record<string,string|number>={...r,qty:p.quantity??"",code:m?.code||"",optionCode:m?.optionCode||"",vendor:m?.vendor||"",b2bProductName:p.product?.name||m?.productName||"",shipping:p.product?.shipping??"",unitPrice:p.product?unitPrice(p.product)??"":"",total:p.cost??"",shipmentBoxId:p.current?.shipmentBoxId||r.shipmentBoxId};
 return values[field]??"";
}
export function templateRows(grid:string[][],headerIndex:number,columns:string[],required:boolean[],plans:PlanRow[]) {
 if(!grid[headerIndex]?.length||columns.length!==grid[headerIndex].length)throw Error("공식 양식의 헤더 행과 열 수를 확인하세요.");
 if(!plans.length)throw Error("생성할 주문이 없습니다.");
 if(plans.some(p=>p.reasons.length))throw Error("보류 주문은 공식 양식에 넣을 수 없습니다.");
 const body=plans.map(p=>columns.map((f,i)=>{const v=templateValue(p,f);if(required[i]&&(v===""||v===null))throw Error(`필수 열 ${grid[headerIndex][i]||i+1} 값이 없습니다.`);return v}));
 // Only the original header/preamble is retained. Supplier example orders never enter output.
 return [...grid.slice(0,headerIndex+1),...body];
}
export function requiredTemplateFields(kind:"purchase"|"invoice",channel:string){
 return kind==="purchase"?["orderNo","code","qty","receiver","phone","address"]:channel==="쿠팡"?["shipmentBoxId","optionId","carrier","trackingNo"]:["itemNo","carrier","trackingNo"];
}
export function csvText(rows:Array<Array<string|number>>) {
 return "\uFEFF"+rows.map(r=>r.map(v=>{const s=String(v??"");return '"'+(typeof v==="string"&&/^[=+@-]/.test(s)?"'"+s:s).replace(/"/g,'""')+'"'}).join(",")).join("\r\n");
}
export function parseDelimited(input:string):string[][]{
 const raw=input.replace(/^\uFEFF/,""),first=raw.split(/\r?\n/,1)[0];
 let quoted=false,commas=0,tabs=0;for(let i=0;i<first.length;i++){if(first[i]==='"'){if(quoted&&first[i+1]==='"')i++;else quoted=!quoted}else if(!quoted){if(first[i]===',')commas++;if(first[i]==='\t')tabs++;}}
 const delimiter=tabs>commas?'\t':',',rows:string[][]=[];let row:string[]=[],v="",q=false;
 for(let i=0;i<raw.length;i++){const c=raw[i];if(c==='"'){if(q&&raw[i+1]==='"'){v+='"';i++}else q=!q}else if(!q&&c===delimiter){row.push(v.trim());v=""}else if(!q&&(c==='\n'||c==='\r')){if(c==='\r'&&raw[i+1]==='\n')i++;row.push(v.trim());rows.push(row);row=[];v=""}else v+=c;}
 if(q)throw Error("CSV의 따옴표가 닫히지 않았습니다. 원본 파일을 확인하세요.");
 if(v||row.length){row.push(v.trim());rows.push(row)}return rows;
}
