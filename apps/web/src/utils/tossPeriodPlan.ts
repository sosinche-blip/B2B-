// Local review only. No seller API, scheduler, credentials or store settings.
export type PeriodRow = {
  productId: string; optionId: string; name: string; regular: number; promo: number;
  start: string; end: string; status: "active" | "scheduled";
};
export type PeriodSnapshot = {
  version: 1; shop: string; checkedOn: string; from: string; to: string;
  activeComplete: boolean; scheduledComplete: boolean; rows: PeriodRow[];
};
export type Review = {
  row: PeriodRow; key: string; start: string; end: string; remaining: number;
  state: "review" | "later" | "scheduled" | "hold" | "expired"; reason: string;
};
const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, "0");
export function kstDateTime(ms: number): string {
  const d = new Date(ms + 9 * 3_600_000);
  if (!Number.isFinite(d.getTime())) throw Error("유효하지 않은 날짜");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}
export function time(s: unknown): number {
  if (typeof s !== "string" || !/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(s)) throw Error("KST 날짜·시간 형식 오류");
  const v = Date.parse(`${s}:00+09:00`);
  if (!Number.isFinite(v) || kstDateTime(v) !== s) throw Error("존재하지 않는 날짜·시간");
  return v;
}
function date(s: unknown): s is string {
  if (typeof s !== "string" || !/^20\d\d-\d\d-\d\d$/.test(s)) return false;
  try { time(`${s}T00:00`); return true; } catch { return false; }
}
function record(x: unknown): Record<string, unknown> {
  if (!x || typeof x !== "object" || Array.isArray(x)) throw Error("자료 형식 오류");
  return x as Record<string, unknown>;
}
function id(s: unknown): s is string { return typeof s === "string" && /^\d{1,30}$/.test(s); }
function money(n: unknown): n is number { return typeof n === "number" && Number.isSafeInteger(n) && n > 0 && n <= 1_000_000_000; }
function clean(s: unknown, limit: number): s is string { return typeof s === "string" && s.trim().length > 0 && s.length <= limit && !/[\x00-\x1f]/.test(s); }
export function parseSnapshot(raw: unknown): PeriodSnapshot {
  const o = record(raw);
  if (o.version !== 1 || !clean(o.shop, 80) || !date(o.checkedOn) || !date(o.from) || !date(o.to) || o.from > o.to || o.to > o.checkedOn || typeof o.activeComplete !== "boolean" || typeof o.scheduledComplete !== "boolean" || !Array.isArray(o.rows) || o.rows.length > 5000) throw Error("조회 기준일, 조회 범위, 상점명, 전체 페이지 확인 여부를 확인하세요.");
  const rows: PeriodRow[] = o.rows.map((rawRow, i) => {
    const r = record(rawRow);
    if (!id(r.productId) || !id(r.optionId) || !clean(r.name, 300) || !money(r.regular) || !money(r.promo) || r.promo >= r.regular || (r.status !== "active" && r.status !== "scheduled") || typeof r.start !== "string" || typeof r.end !== "string" || time(r.end) <= time(r.start)) throw Error(`${i+1}행: 상품·옵션ID, 가격, 상태, 기간 오류`);
    return { productId:r.productId, optionId:r.optionId, name:r.name, regular:r.regular, promo:r.promo, start:r.start, end:r.end, status:r.status };
  });
  // Retain exact duplicate rows, because collapsing them could conceal an overlapping promotion.
  return { version:1, shop:o.shop, checkedOn:o.checkedOn, from:o.from, to:o.to, activeComplete:o.activeComplete, scheduledComplete:o.scheduledComplete, rows };
}
export function review(snapshot: PeriodSnapshot, now: number): Review[] {
  snapshot = parseSnapshot(snapshot);
  const today = kstDateTime(now).slice(0,10);
  const complete = snapshot.activeComplete && snapshot.scheduledComplete && snapshot.to === snapshot.checkedOn;
  const sameDay = snapshot.checkedOn === today;
  return snapshot.rows.flatMap((row, i): Review[] => {
    if (row.status !== "active") return [];
    const endMs = time(row.end), start = row.end, end = kstDateTime(endMs + 30*DAY);
    const key = `${row.productId}/${row.optionId}/${row.start}/${row.end}/${i}`;
    const remaining = Math.ceil((endMs-now)/DAY);
    const result = (state:Review["state"],reason:string): Review => ({ row, key, start, end, remaining, state, reason });
    if (endMs <= now) return [result("expired","종료됨 · 최신 화면으로 다시 조회")];
    if (time(row.start) > now) return [result("hold","진행 중 상태와 시작일 불일치")];
    const siblings = snapshot.rows.filter((x,j) => j !== i && x.optionId === row.optionId);
    if (siblings.some(x=>x.productId!==row.productId || x.status === "active")) return [result("hold","동일 옵션ID에 중복/불일치 자료")];
    const overlapping = siblings.filter(x=>x.status==="scheduled" && time(x.start)<time(end) && time(x.end)>time(start));
    const insideCurrent = siblings.some(x=>x.status==="scheduled" && time(x.start)<endMs && time(x.end)>time(row.start));
    if (insideCurrent || overlapping.length>1) return [result("hold","기존 또는 다음 기간 중복 · 재확인")];
    if (overlapping.length===1) {
      const other=overlapping[0];
      return [result(other.start===start&&other.end===end&&other.regular===row.regular&&other.promo===row.promo?"scheduled":"hold","예약 자료 있음 · 신규 등록 제외")];
    }
    if (!complete) return [result("hold","진행 중/예정 전체 페이지 확인이 필요")];
    if (!sameDay) return [result("hold","지난 조회 자료 · 오늘 판매자센터 재조회 필요")];
    return [remaining<=7 ? result("review","7일 이내 종료 · 수동 갱신 검토") : result("later","종료 7일 전부터 검토")];
  }).sort((a,b)=>time(a.row.end)-time(b.row.end)||a.row.optionId.localeCompare(b.row.optionId));
}
export function reviewCsv(plans: Review[], checkedOn: string): string {
  const quote = (x: string|number) => { let s=String(x); if(typeof x==="string" && /^[\s]*[=+\-@]/.test(s)) s="'"+s; return '"'+s.replace(/"/g,'""')+'"'; };
  const lines: (string|number)[][] = [["조회 기준일","상품ID","옵션ID","상품·옵션","정상 판매가(변경 없음)","기간 판매가(동일)","기존 종료 KST","다음 시작 KST(후보)","다음 종료 KST(후보)","검토 상태","등록 금지"]];
  for (const p of plans) lines.push([checkedOn,p.row.productId,p.row.optionId,p.row.name,p.row.regular,p.row.promo,p.row.end,p.start,p.end,p.reason,"검토용 · 판매자센터 업로드 양식 아님"]);
  return "\ufeff"+lines.map(r=>r.map(quote).join(",")).join("\r\n");
}
export const TSV_HEAD="상품ID\t옵션ID\t상품·옵션\t정상판매가\t기간판매가\t시작(KST)\t종료(KST)\t상태";
export function snapshotTsv(rows: PeriodRow[]): string {
  return [TSV_HEAD,...rows.map(r=>[r.productId,r.optionId,r.name,r.regular,r.promo,r.start,r.end,r.status==="active"?"진행 중":"진행 예정"].join("\t"))].join("\n");
}
export function snapshotFromTsv(meta: Omit<PeriodSnapshot,"rows">, input: string): PeriodSnapshot {
  const lines=input.replace(/^\ufeff/,"").replace(/\r\n/g,"\n").trimEnd().split("\n");
  if(lines.shift()!==TSV_HEAD) throw Error("열 제목이 다릅니다. 지정된 8개 열을 그대로 유지하세요.");
  const rows=lines.map((line,i)=>{
    const a=line.split("\t");
    if(a.length!==8 || !/^\d+$/.test(a[3]) || !/^\d+$/.test(a[4]) || !["진행 중","진행 예정"].includes(a[7])) throw Error(`${i+2}행: 8개 열, 정수 가격, 진행 상태 확인 필요`);
    return {productId:a[0],optionId:a[1],name:a[2],regular:Number(a[3]),promo:Number(a[4]),start:a[5],end:a[6],status:a[7]==="진행 중"?"active":"scheduled"};
  });
  return parseSnapshot({...meta,rows});
}
export type PeriodStore = { current: PeriodSnapshot; previous: PeriodSnapshot | null };
export const PERIOD_KEY = "b2b:toss-period-review:v1";
export function readPeriodStore(storage: Pick<Storage,"getItem">): PeriodStore | null {
  const raw=storage.getItem(PERIOD_KEY); if(raw===null) return null;
  const x=record(JSON.parse(raw)); const current=parseSnapshot(x.current); const previous=x.previous===null?null:parseSnapshot(x.previous);
  if(previous&&(previous.shop!==current.shop||previous.checkedOn>current.checkedOn)) throw Error("저장본 이력 오류");
  return {current,previous};
}
export function savePeriodSnapshot(storage: Pick<Storage,"getItem"|"setItem">, incoming: unknown, now: number): PeriodStore {
  const current=parseSnapshot(incoming), old=readPeriodStore(storage);
  if(current.checkedOn>kstDateTime(now).slice(0,10)) throw Error("미래 조회일은 저장하지 않습니다.");
  if(old && (current.shop!==old.current.shop || current.checkedOn<old.current.checkedOn)) throw Error("상점 불일치 또는 이전 조회 자료: 기존 저장본 유지");
  if(old && JSON.stringify(old.current)===JSON.stringify(current)) return old;
  const next={current,previous:old?.current??null};
  storage.setItem(PERIOD_KEY,JSON.stringify(next));
  return next;
}
