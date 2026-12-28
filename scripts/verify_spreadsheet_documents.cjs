const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict'),ts=require('typescript');const root=path.resolve(__dirname,'../apps/web/src/utils');
function compile(file,extras={}){const ctx={exports:{},require:n=>{if(n==='./fileOperations')return core;throw Error(n)},Blob,console,...extras};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,ctx);return ctx.exports}const core=compile('fileOperations.ts');
let count=0;async function test(n,f){await f();count++;console.log('PASS '+n)}
(async()=>{
 await test('Customer data headers excluded from persistent product originals',()=>{assert.equal(core.customerHeaders(['상품코드','상품상세주소']).length,0);assert.equal(core.customerHeaders(['상품코드','수령인명','배송주소']).length,2)});
 const csv={name:'rows.csv',type:'text/csv',text:async()=>'\nID,내용\n001,"첫줄\n둘째줄"'};
 const doc=compile('spreadsheet.ts',{window:{}});
 await test('Public legacy reader default and new template row retention',async()=>{assert.equal((await doc.readSpreadsheetRows(csv)).length,2);assert.equal((await doc.readSpreadsheetDocument(csv,{preserveEmptyRows:true})).rows.length,3)});
 await test('TSV files accepted without MIME clues',()=>assert(doc.isSpreadsheetFile({name:'list.tsv',type:'application/octet-stream'})));
 await test('Bad encoding rejected instead of saving corrupted product names',async()=>assert.rejects(doc.readSpreadsheetRows({...csv,text:async()=>'코드,\uFFFD'})));
 const workbook={SheetNames:['공식양식','안내'],vbaraw:new Uint8Array([1]),Sheets:{'공식양식':{'!merges':[{}],A1:{t:'n',v:1234567890123456},B2:{t:'n',v:1,f:'1+1'}},'안내':{}}};const xlsx={read:()=>workbook,utils:{sheet_to_json:()=>[['ID','메모'],['1234567890123456','값']]}};
 const sheets=compile('spreadsheet.ts',{window:{XLSX:xlsx}}),file={name:'official.xlsx',type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',arrayBuffer:async()=>new ArrayBuffer(1)};
 await test('Original sheet name retained and unsupported templates flagged',async()=>{const r=await sheets.readSpreadsheetDocument(file);assert.equal(r.sheetName,'공식양식');for(const k of ['매크로','복수 시트','병합 셀','수식'])assert(r.templateWarnings.includes(k))});
 await test('16+ digit numeric Excel identifier columns identified',async()=>assert.equal((await sheets.readSpreadsheetDocument(file)).unsafeNumericColumns[0],0));
 let script,timer,removes=0;const win={setTimeout:f=>{timer=f;return 1},clearTimeout:()=>{}},dom={querySelector:()=>null,createElement:()=>({dataset:{},remove:()=>removes++}),head:{appendChild:s=>{script=s}}};const retry=compile('spreadsheet.ts',{window:win,document:dom});
 await test('XLSX library failure permits a safe retry',async()=>{const a=retry.readSpreadsheetRows(file);script.onerror();await assert.rejects(a);const b=retry.readSpreadsheetRows(file);win.XLSX=xlsx;script.onload();await b;assert(removes>0)});
 const timeoutWin={setTimeout:f=>{timer=f;return 1},clearTimeout:()=>{}},timeoutLib=compile('spreadsheet.ts',{window:timeoutWin,document:dom});
 await test('XLSX CDN timeout fails instead of waiting forever',async()=>{const a=timeoutLib.readSpreadsheetRows(file);timer();await assert.rejects(a)});
 console.log('Verified '+count+' spreadsheet/document boundary cases. No actual external file uploads.');
})().catch(e=>{console.error(e);process.exitCode=1});
