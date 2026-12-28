import { parseDelimited } from "./fileOperations";

declare global {
  interface Window {
    XLSX?: {
      read: (data: ArrayBuffer, options: Record<string, unknown>) => any;
      write: (workbook: unknown, options: Record<string, unknown>) => ArrayBuffer;
      utils: {
        sheet_to_json: (sheet: unknown, options: Record<string, unknown>) => unknown[][];
        aoa_to_sheet: (rows: Array<Array<string | number>>) => unknown;
        book_new: () => unknown;
        book_append_sheet: (workbook: unknown, worksheet: unknown, name: string) => void;
      };
    };
  }
}

let xlsxLoadingPromise: Promise<void> | null = null;

export function isSpreadsheetFile(file: File) {
  const name = file.name.toLowerCase();
  return (
    name.endsWith(".csv") ||
    name.endsWith(".tsv") ||
    name.endsWith(".xlsx") ||
    name.endsWith(".xls") ||
    file.type.includes("csv") ||
    file.type.includes("spreadsheet") ||
    file.type.includes("excel") ||
    file.type.startsWith("text/")
  );
}

function isCsvFile(file: File) {
  const name = file.name.toLowerCase();
  return name.endsWith(".csv") || name.endsWith(".tsv") || file.type.includes("csv") || file.type.startsWith("text/");
}

async function loadXlsxLibrary() {
  if (window.XLSX) return;
  if (!xlsxLoadingPromise) {
    xlsxLoadingPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>('script[data-b2b-xlsx="true"]');
      let managed = existing;
      const fail = () => { window.clearTimeout(timeout); managed?.remove(); xlsxLoadingPromise = null; reject(new Error("엑셀 읽기 라이브러리를 불러오지 못했습니다. 연결을 확인하고 다시 시도하거나 CSV를 사용하세요.")); };
      const done = () => { window.clearTimeout(timeout); resolve(); };
      const timeout = window.setTimeout(fail, 25_000);
      if (existing) {
        existing.addEventListener("load", done, { once: true });
        existing.addEventListener("error", fail, { once: true });
        return;
      }
      const script = document.createElement("script");
      managed = script;
      script.src = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
      script.async = true;
      script.dataset.b2bXlsx = "true";
      script.onload = done;
      script.onerror = () => { script.remove(); fail(); };
      document.head.appendChild(script);
    });
  }
  await xlsxLoadingPromise;
  if (!window.XLSX) { xlsxLoadingPromise = null; document.querySelector('script[data-b2b-xlsx="true"]')?.remove(); throw new Error("엑셀 읽기 라이브러리가 준비되지 않았습니다."); }
}

export async function readSpreadsheetDocument(file: File, options: { preserveEmptyRows?: boolean } = {}): Promise<{ rows:string[][]; sheetName:string; templateWarnings:string[]; unsafeNumericColumns:number[] }> {
  if (!isSpreadsheetFile(file)) {
    throw new Error("엑셀(.xlsx/.xls) 또는 CSV 파일만 가져올 수 있습니다.");
  }

  if (isCsvFile(file)) {
    const text = await file.text();
    if(text.includes("\uFFFD"))throw new Error("CSV 인코딩을 확인하세요. UTF-8 CSV 또는 XLSX로 저장한 파일을 사용하세요.");
    const rows = parseDelimited(text);
    return { rows:options.preserveEmptyRows ? rows : rows.filter(row => row.some(Boolean)), sheetName:"Sheet1",templateWarnings:[],unsafeNumericColumns:[] };
  }

  await loadXlsxLibrary();
  const buffer = await file.arrayBuffer();
  const workbook = window.XLSX!.read(buffer, { type: "array", cellDates: false, raw: false, bookVBA: true });
  const sheetName = workbook.SheetNames?.[0];
  if (!sheetName) return {rows:[],sheetName:"Sheet1",templateWarnings:[],unsafeNumericColumns:[]};
  const worksheet = workbook.Sheets[sheetName];
  const aoa = window.XLSX!.utils.sheet_to_json(worksheet, { header: 1, defval: "", raw: false, blankrows: true, range: 0 });
  const rows = aoa.map((row) => Array.isArray(row) ? row.map((cell) => String(cell ?? "").trim()) : []);
  const templateWarnings:string[]=[];
  if(workbook.vbaraw)templateWarnings.push("매크로");
  if(workbook.SheetNames.length>1)templateWarnings.push("복수 시트");
  if(worksheet["!merges"]?.length)templateWarnings.push("병합 셀");
  if(Object.keys(worksheet).some(k=>!k.startsWith("!")&&(worksheet[k]?.f||worksheet[k]?.F)))templateWarnings.push("수식");
  const unsafe=new Set<number>();
  for(const key of Object.keys(worksheet)){const c=worksheet[key];if(c?.t==="n"&&typeof c.v==="number"&&Math.abs(c.v)>=1e15){const col=key.match(/^[A-Z]+/)?.[0];if(col){let i=0;for(const letter of col)i=i*26+letter.charCodeAt(0)-64;unsafe.add(i-1)}}}
  return {rows:options.preserveEmptyRows ? rows : rows.filter((row) => row.some((cell) => cell.length > 0)),sheetName,templateWarnings,unsafeNumericColumns:[...unsafe]};
}
export async function readSpreadsheetRows(file:File, options:{preserveEmptyRows?:boolean}={}):Promise<string[][]>{return (await readSpreadsheetDocument(file,options)).rows;}

export async function createXlsxBlob(sheets: Array<{ name: string; rows: Array<Array<string | number>> }>) {
  await loadXlsxLibrary();
  const workbook = window.XLSX!.utils.book_new();
  sheets.forEach((sheet) => {
    const worksheet = window.XLSX!.utils.aoa_to_sheet(sheet.rows);
    window.XLSX!.utils.book_append_sheet(workbook, worksheet, sheet.name.slice(0, 31) || "Sheet1");
  });
  const buffer = window.XLSX!.write(workbook, { bookType: "xlsx", type: "array" });
  return new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
