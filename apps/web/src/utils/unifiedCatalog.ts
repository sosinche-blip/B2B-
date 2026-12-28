import {catalogKey,identifierProblem,landed,unitPrice,unavailable,perWeight,type CatalogRow} from "./fileOperations";
export type ApiProduct={accountId:string;accountLabel:string;vendorName:string;productCode:string;name:string;price:number;stock:string;status:string;lastUpdatedAt:string;options:{optionCode:string;optionName:string;stock:string}[]};
export type MappingRef={vendor:string;code:string;optionCode:string;accountId:string;channel:string;optionId:string;apiManaged:boolean};
export type UnifiedRow={key:string;vendor:string;code:string;optionCode:string;name:string;option:string;api?:ApiProduct;apiStock?:string;saved?:CatalogRow;mapping:MappingRef[];warning:string};
const norm=(s:string)=>String(s??"").trim().toLowerCase().replace(/\s+/g,"");
const vendorKey=(v:string)=>{const n=norm(v);return n==="pbf"||n==="pbfcompany"?"pbfcompany":n};
const key=(v:string,c:string,o:string)=>JSON.stringify([vendorKey(v),c,o]);
const match=(r:CatalogRow,q:string)=>q.trim().split(/\s+/).filter(Boolean).every(x=>norm([r.vendor,r.name,r.option,r.code,r.optionCode,r.declaredWeight,r.grade,r.size].join(" ")).includes(norm(x)));
export function joinUnified(api:ApiProduct[],saved:CatalogRow[],query:string,refs:MappingRef[]):UnifiedRow[]{
 if(!query.trim())return [];
 const rows:UnifiedRow[]=[];const ids=new Map<string,UnifiedRow[]>(), seenApi=new Map<string,string>();
 for(const p of api){if(!p.accountId||!p.vendorName||identifierProblem(p.productCode))continue;
  const opts=p.options?.length?p.options:[{optionCode:"",optionName:"",stock:p.stock}];
  for(const [index,o] of opts.entries()){const id=JSON.stringify([p.accountId,p.productCode,o.optionCode]);
   const signature=JSON.stringify([p.name,p.price,p.status,o.optionName,o.stock]); const prev=seenApi.get(id); if(prev===signature&&(o.optionCode||!p.options?.length))continue; seenApi.set(id,signature);
   const r:UnifiedRow={key:"api"+id+":"+rows.length,vendor:p.vendorName,code:p.productCode,optionCode:o.optionCode,name:p.name,option:o.optionName,api:p,apiStock:o.stock,mapping:[],warning:""};
   rows.push(r);if(!identifierProblem(o.optionCode)||!p.options?.length){const k=key(r.vendor,r.code,r.optionCode);ids.set(k,[...(ids.get(k)||[]),r]);}
  }
 }
 // Preserve all stored rows; join only unique exact identity, never product name or guessed option.
 const files=saved.filter(r=>!r.missing&&(match(r,query)||ids.has(key(r.vendor,r.code,r.optionCode))));const counts=new Map<string,number>();
 for(const s of files){const k=key(s.vendor,s.code,s.optionCode);counts.set(k,(counts.get(k)||0)+1)}
 for(const s of files){
  const k=key(s.vendor,s.code,s.optionCode),hits=ids.get(k)||[];
  if(hits.length===1&&counts.get(k)===1&&!identifierProblem(s.code)&&(!s.optionCode||!identifierProblem(s.optionCode))){hits[0].saved=s;continue}
  rows.push({key:"file"+catalogKey(s),vendor:s.vendor,code:s.code,optionCode:s.optionCode,name:s.name,option:s.option,saved:s,mapping:[],warning:hits.length?"동일 코드 후보 복수 · 별도 표시":""});
 }
 for(const r of rows){
  if(r.api&&(ids.get(key(r.vendor,r.code,r.optionCode))?.length!==1||(!r.optionCode&&r.api.options?.length))){r.warning="옵션 또는 계정 식별 확인 필요";continue}
  r.mapping=refs.filter(m=>!identifierProblem(m.code)&&m.code===r.code&&m.optionCode===r.optionCode&&vendorKey(m.vendor)===vendorKey(r.vendor)&&(
   m.apiManaged?!!r.api&&!!m.accountId&&m.accountId===r.api.accountId:!!r.saved&&(!m.optionCode? saved.filter(s=>!s.missing&&vendorKey(s.vendor)===vendorKey(r.saved!.vendor)&&s.code===r.code).length===1:true)
  ));
 }
 return rows;
}
export function unifiedUnavailable(r:UnifiedRow){return r.api?(unavailable([r.api.stock,r.api.status,r.apiStock].join(" "))||[r.api.stock,r.apiStock].some(s=>String(s).trim()==="0")):unavailable(r.saved?.status||"")}
export function unifiedCost(r:UnifiedRow,mode:string):number|null{
 if(!r.saved||unavailable(r.saved.status))return null;
 return mode==="unit"?unitPrice(r.saved):mode==="100"?perWeight(r.saved,100):mode==="1000"?perWeight(r.saved,1000):landed(r.saved);
}
export function sortUnified(rows:UnifiedRow[],mode:string){return [...rows].sort((a,b)=>(unifiedCost(a,mode)??Infinity)-(unifiedCost(b,mode)??Infinity)||a.vendor.localeCompare(b.vendor,"ko")||a.name.localeCompare(b.name,"ko"))}


