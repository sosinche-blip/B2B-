"use strict";
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),esbuild=require('esbuild'),vm=require('node:vm'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const root=path.resolve(__dirname,'..');
function evaluate(code,ctx={}){const mod={exports:{}};vm.runInNewContext(esbuild.transformSync(code,{loader:'tsx',format:'cjs',target:'node22'}).code,{module:mod,exports:mod.exports,require,console,URL,Date,JSON,Set,Map,Number,Array,Error,React,...ctx});return mod.exports;}
const u=evaluate(fs.readFileSync(path.join(root,'apps/web/src/utils/compactManualOps.ts'),'utf8'));
const app=fs.readFileSync(path.join(root,'apps/web/src/App.tsx'),'utf8');
const cp={channel:'쿠팡',orderNo:'23123456789012',shipmentBoxId:'1234567',optionId:'00101',qty:1};
const ts={channel:'토스',orderNo:'44412345678',orderProductId:'8021',optionId:'00102',qty:2};
const link={vendorName:'최고집 홀세일',enabled:true,url:'https://partner.example.test/'};
const template={id:'t',vendorName:'최고집',enabled:true,startRow:2,headerRows:[['주문번호','상품','수량','성명','연락처','주소']],columns:{orderNo:'A',vendorProductName:'B',purchaseQty:'C',receiverName:'D',receiverPhone:'E',address:'F'}};
const route=(accounts=[],rules=[],links=[link],templates=[template],v='최고집')=>u.compactManualRoute(v,accounts,rules,links,templates);
let count=0;function check(name,fn){fn();count++;console.log('PASS '+name);}
check('exact alias and enabled vendor-specific template',()=>assert.equal(route().reason,''));
check('API account irrespective of enabled state or token',()=>assert.match(route([{vendorName:'최고집홀세일',enabled:false}]).reason,/API/));
check('API rule and alternate label excludes',()=>{assert.match(route([],[{vendorName:'최고집'}]).reason,/API/);assert.match(route([{vendorName:'other',label:'최고집 홀세일 테스트'}]).reason,/API/);});
check('unknown AdminPlus vendor withheld, never assumes manual',()=>assert.match(route([],[],[{...link,url:'https://vendor.adminplus.co.kr/partner/'}]).reason,/API/));
check('inactive/duplicate/unsafe link and missing template held',()=>{assert(route([],[],[{...link,enabled:false}]).reason);assert(route([],[],[link,link]).reason);assert(route([],[],[{...link,url:'javascript:alert(1)'}]).reason);assert(route([],[],[link],[]).reason);});
check('disabled historical vendor remains excluded',()=>assert.match(route([],[],[{...link,vendorName:'진과유통'}],[{...template,vendorName:'진과'}],'진과').reason,/미사용/));
check('legacy supplier option column ambiguity and duplicate template fields held',()=>{assert(route([],[],[{...link,vendorName:'신선천재'}],[{...template,vendorName:'신선천재'}],'신선천재').reason);assert(route([],[],[link],[{...template,columns:{...template.columns,receiverPhone:'D'}}]).reason);});
check('market specific IDs, exact option only, no numeric ID coercion',()=>{assert(u.compactOrderIdentity(cp));assert(u.compactOrderIdentity(ts));assert.equal(u.compactOrderIdentity({...ts,orderProductId:'9999999999999999999'}),'');assert.equal(u.compactOrderIdentity({...cp,shipmentBoxId:''}),'');assert.equal(u.compactExactMapping(cp,[{channel:'토스',optionId:'00101'},{channel:'쿠팡',optionId:'101'}]),undefined);assert.equal(u.compactExactMapping(cp,[{channel:'쿠팡',optionId:'00101'},{channel:'쿠팡',optionId:'00101'}]),undefined);});
check('partial same shipment and duplicated identities blocked',()=>{const second={...cp,optionId:'00103'};assert(!u.compactCompleteUnits([cp,second],[cp]));assert(u.compactCompleteUnits([cp,second],[cp,second]));assert(!u.compactCompleteUnits([cp,cp],[cp]));assert(u.compactCompleteUnits([cp,ts],[ts]));});
check('fractional, zero, overflow qty rejected',()=>{for(const q of [0,-1,1.5,Infinity,Number.MAX_SAFE_INTEGER+1,'1'])assert(!u.compactValidQty(q));assert(u.compactValidQty(1));});
const good={ok:true,externalApiExecuted:true,summary:{ok:true,normalizedRows:0,sampleOrders:[],diagnostics:[],hasNextCursor:false,pages:1}};
check('live read requires actual response, correct count, full cursor, no error',()=>{assert(u.compactLiveResult(good,'토스',20));assert(!u.compactLiveResult({...good,externalApiExecuted:false},'토스',20));for(const patch of [{hasNextCursor:true},{pages:20},{normalizedRows:3},{diagnostics:[{status:'오류'}]}])assert(!u.compactLiveResult({...good,summary:{...good.summary,...patch}},'토스',20));});
const newStore=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),map};};
check('local journal prevents regeneration, no write failure treated as success',()=>{const s=newStore();u.compactRemember(s,'test',['P1'],'purchase');assert.equal(u.compactReadJournal(s,'test').P1.kind,'purchase');assert.throws(()=>u.compactRemember(s,'test',['P1'],'purchase'));assert.throws(()=>u.compactRemember({getItem:()=>null,setItem:()=>{}},'x',['P2'],'purchase'));s.map.set('b2b.compact512.test','bad');assert.throws(()=>u.compactReadJournal(s,'test'));});
const block=app.slice(app.indexOf('  async function compactGenerate512('),app.indexOf('  async function compactShipmentData512('));
assert(block.startsWith('  async function compactGenerate512('));
async function mockGenerate({failBlob=false,failAck=false,change=false,partial=false,api=false,deny=false,extra=false,existing=false}={}){
  const events=[],files=[],messages=[],storage=newStore();
  const row={...cp,id:'mock',raw:{qty:'1'},receiverName:'Test',receiverPhone:'01000000000',zip:'00000',address:'Test Address',memo:'',orderStatus:'ACCEPT'};
  const mapping={vendorName:'최고집',vendorProductName:'Test',vendorCode:'ABC',baseQty:1,cost:1000};
  const purchase={vendorName:'최고집',purchaseQty:1};
  const candidate={api514:api?'A':undefined,row,vendor:'최고집',reason:'',mapping,link,template,purchase};
  if(existing)u.compactRemember(storage,'test',['P'+u.compactMarketOrderKey(row)],'purchase');
  const ctx={...u,reserve514:async()=>{events.push('reserve');if(deny)throw Error('blocked')},compactLock512:{current:false},orderSelectionBusy:false,shipmentUploadBusy:false,adminplusAutomationBusy:false,window:{confirm:()=>true},settingsKey:'test',localStorage:storage,setCompactBusy512:()=>{},setCompactMessage512:x=>messages.push(x),setCompactRows512:()=>{},setPicked513:()=>{},setCollected513:()=>{},compactContext512:async()=>({}),compactReadOrders512:async mode=>mode==='invoice'?[{...row,orderStatus:'INSTRUCT'}]:extra?[row,{...row,orderNo:"9922",shipmentBoxId:"9933"}]:partial?[row,{...row,id:'second',optionId:'00103'}]:[row],compactClassify512:()=>extra?[candidate,{...candidate,row:{...row,orderNo:"9922",shipmentBoxId:"9933"}}]:[change?{...candidate,mapping:{...mapping,baseQty:2}}:candidate],safeFileName:x=>x,purchaseRowsToTemplate:()=>[['fake']],createXlsxBlob:async()=>{events.push('generate');if(failBlob)throw Error('fake workbook failure');return {size:10};},setCompactFiles512:fn=>{const next=fn(files);files.splice(0,files.length,...next);},folderHandles:{},isLikelyMobileDevice:()=>true,saveBlobWithDownload:()=>events.push('download'),setPurchaseHistory:()=>{},setOrders:()=>{},mergePurchaseHistory:x=>x,makePurchaseHistoryRows:()=>[],upsertSelectedOrderRows:()=>({rows:[]}),markOrdersAsPreparing:()=>[],isPreparingStatus:(_c,s)=>s==='INSTRUCT',callApi:async(p,b,o)=>{assert.equal(p,'/api/integrations/orders/acknowledge-execute');assert(o.noGatewayReplay);events.push('ack');if(failAck)throw Error('mock lost reply');return {ok:true,externalApiExecuted:true,summary:{requested:1,succeeded:1}};}};
  const run=evaluate(block+'\nmodule.exports=compactGenerate512;',ctx);await run('최고집',[candidate]);return {events,files,messages,storage};
}
(async()=>{
  
  const apiOk=await mockGenerate({api:true}),denied=await mockGenerate({api:true,deny:true}),broken=await mockGenerate({api:true,failBlob:true});
  check('manual API reserve before download and ack, failed reserve or workbook blocks both',()=>{
    assert.deepEqual(apiOk.events,['generate','reserve','download','ack']);
    assert.deepEqual(denied.events,['generate','reserve']);assert.deepEqual(broken.events,['generate']);
  });
  const subset=await mockGenerate({extra:true});check('selected subset only on fresh query',()=>{assert.equal(subset.files[0].count,1);assert.deepEqual(subset.events,['generate','download','ack'])});const ok=await mockGenerate();check('mock file first, direct download then one acknowledge, actual reread verified',()=>{assert.deepEqual(ok.events,['generate','download','ack']);assert.match(ok.files[0].status,/상품준비중 확인/);});
  const blob=await mockGenerate({failBlob:true});check('workbook failure never acknowledges',()=>assert.deepEqual(blob.events,['generate']));
  const changed=await mockGenerate({change:true});check('fresh changed mapping never generates',()=>assert.deepEqual(changed.events,[]));
  const partial=await mockGenerate({partial:true});check('mixed shipment never generates partial file',()=>assert.deepEqual(partial.events,[]));
  const prior=await mockGenerate({existing:true});check('journal existing attempt never downloads or acknowledges',()=>assert.deepEqual(prior.events,['generate']));
  const doubt=await mockGenerate({failAck:true});check('lost response preserves generated file, no repeat acknowledgement',()=>{assert.deepEqual(doubt.events,['generate','download','ack']);assert.match(doubt.files[0].status,/미확인/);assert.match(doubt.messages.at(-1),/재생성·재전송하지/);});
  const order={...cp,id:'abc',orderStatus:'ACCEPT',receiverName:'Test',receiverPhone:'01000000000',address:'Test Address',zip:'00000',raw:{qty:'1'}};
  const map={channel:'쿠팡',optionId:cp.optionId,vendorName:'최고집',vendorProductName:'Test',vendorCode:'X',baseQty:1,cost:1000};
  const context={maps:[map],accounts:[{vendorName:'마루채움'}],rules:[],links:[link],templates:[template],apiLinks:[],apiHistory:[],history:[]};
  const classifier=evaluate(app.slice(app.indexOf('  function compactClassify512('),app.indexOf('  async function compactLoad512('))+'\nmodule.exports=compactClassify512;', {...u,localStorage:newStore(),settingsKey:'test',isMappingComplete:m=>Boolean(m),isPaymentStatus:(_c,s)=>s==='ACCEPT',isPreparingStatus:(_c,s)=>s==='INSTRUCT',orderTrackingText:r=>r.trackingNo||'',orderCourierText:r=>r.courier||'',buildPurchaseRows:()=>[{vendorName:'최고집'}],validatePurchasePreflight:()=>[]});
  check('actual classifier allows exact manual order only',()=>{assert.equal(classifier([order],context,'purchase')[0].reason,'');assert(classifier([order],{...context,accounts:[{vendorName:'최고집'}]},'purchase')[0].reason);assert(classifier([order],{...context,history:[{orderNo:order.orderNo}]},'purchase')[0].reason);assert(classifier([{...order,orderStatus:'INSTRUCT'}],context,'purchase')[0].reason);assert(classifier([order,{...order,id:'other',optionId:'551'}],context,'purchase')[0].reason);});

  check('API route needs exactly one enabled account and a dedicated template',()=>{
    const account={id:'A',enabled:true,vendorName:'최고집'};
    const run=(accounts,templates=[template])=>classifier([order],{...context,accounts,templates},'purchase')[0];
    assert.equal(run([account]).api514,'A');assert(run([account],[]).reason);assert(run([account,account]).reason);assert(run([{...account,enabled:false}]).reason);
  });
  const prep={...order,orderStatus:'INSTRUCT'};
  check('invoice classifier blocks API history, existing tracking, and changed supplier',()=>{assert.equal(classifier([prep],context,'invoice')[0].reason,'');assert(classifier([prep],{...context,apiHistory:[{channel:'쿠팡',orderNo:order.orderNo}]},'invoice')[0].reason);assert(classifier([{...prep,trackingNo:'1234567890'}],context,'invoice')[0].reason);assert(classifier([prep],{...context,history:[{channel:'쿠팡',orderNo:order.orderNo,vendorName:'other'}]},'invoice')[0].reason);});
  const invoice={vendorName:'최고집',channel:'쿠팡',orderNo:order.orderNo,receiverName:'Test',courier:'CJ대한통운',trackingNo:'123456789012',sourceFile:'fake.xlsx'};
  const invoiceBlock=app.slice(app.indexOf('  async function compactShipmentData512(){'),app.indexOf('  async function compactPreviewShipment512(){'));
  const mockInvoice=async records=>evaluate(invoiceBlock+'\nmodule.exports=compactShipmentData512;', {...u,compactContext512:async()=>context,compactReadOrders512:async()=>[prep],compactClassify512:classifier,temporaryVendorInvoiceRecords:records,matchInvoices:()=>[{id:'inv-preview-abc',channel:'쿠팡',orderNo:order.orderNo,status:'확인필요'}],buildPurchaseRows:()=>[],normalizeName:s=>s})().then(x=>x.readyRows.length);
  const goodInvoice=await mockInvoice([invoice]),wrongNo=await mockInvoice([{...invoice,orderNo:'123'}]),wrongVendor=await mockInvoice([{...invoice,vendorName:'다른업체'}]),wrongName=await mockInvoice([{...invoice,receiverName:'Wrong'}]),duplicates=await mockInvoice([invoice,invoice]);
  check('actual compact invoice matching needs exact order, vendor, receiver and unique record',()=>assert.deepEqual([goodInvoice,wrongNo,wrongVendor,wrongName,duplicates],[1,0,0,0,0]));
  check('legacy desktop path preserved and compact invoice no gateway replay',()=>{assert(app.includes('includeAdminPlusLinkedForManual: false'));assert(app.includes('if(preview.compact512)return compactFinalizeShipment512(preview)'));assert(app.includes('source:"browser_compact512"},{noGatewayReplay:true}'));assert(app.includes('!compactMode512 && ('));});
  const renderPart=app.slice(app.indexOf('  function renderCompact512(){'),app.indexOf('  function renderOrderSelectionPanel()'));
  const view513=(options={})=>evaluate(renderPart+'\nmodule.exports=renderCompact512;', {showApi514:false,picked513:[],collected513:[],invoiceInput513:{current:null},temporaryVendorShipmentFiles:[],shipmentUploadPreview:null,shipmentPreviewMessage:"",compactRows512:[],compactFiles512:[],compactBusy512:false,shipmentUploadBusy:false,orderSelectionBusy:false,adminplusAutomationBusy:false,manual510Busy:false,invalidRange:false,compactMessage512:'',manual510Message:'',orderApiFilter:{startDate:'2026-12-31',endDate:'2026-12-31'},isLikelyMobileDevice:()=>true,folderApiSupported:()=>false,groupBy:()=>({}),temporaryVendorInvoiceRecords:[],renderTemporaryShipmentPanel:()=>null,handleVendorShipmentFilesToPurchase:()=>{},syncManual510:()=>{},...options});const render=view513();
  check('compact mobile static markup shows exactly the three main tasks, no fake actions',()=>{const html=renderToStaticMarkup(React.createElement(render));for(const label of ['1. 주문 수집','2. 도매처별 발주 엑셀','3. 송장 입력','송장 매칭 확인'])assert(html.includes(label));assert(!html.includes('노트북 발주 폴더 선택'));});

  check('no transparent overlay, separate invoice picker and lookup',()=>{
    const html=renderToStaticMarkup(React.createElement(render));
    assert(!html.includes('class="pick"'));assert.match(html,/type="file"[^>]*hidden=""[^>]*display:none;pointer-events:none/);
    let files=0,reads=0;
    const tree=view513({invoiceInput513:{current:{click:()=>files++}},compactLoad512:()=>reads++})();
    function buttons(x){return React.Children.toArray(x).flatMap(v=>v.type==='button'?[v]:v.props?buttons(v.props.children):[])}
    const btn=buttons(tree.props.children);
    btn.find(x=>x.props.children==='쿠팡·토스 주문 조회').props.onClick();assert.deepEqual([reads,files],[1,0]);
    btn.find(x=>x.props.children==='업체송장 선택').props.onClick();assert.deepEqual([reads,files],[1,1]);
  });
  check('same supplier second order excluded until selected and collected',()=>{
    const row=order,candidate=classifier([row],context,'purchase')[0];
    const other={...candidate,row:{...row,orderNo:'9988',shipmentBoxId:'9988',productName:'SECOND'}};
    const key=u.compactMarketOrderKey(row);
    const ui=ids=>renderToStaticMarkup(React.createElement(view513({...u,compactRows512:[candidate,other],picked513:[key],collected513:ids,groupBy:(arr,key)=>Object.groupBy(arr,key)})));
    assert(!ui([]).includes('엑셀 생성 · 상품준비중'));
    const section=ui([key]).split('2. 도매처별 발주 엑셀')[1];assert(section.includes('엑셀 생성 · 상품준비중'));assert(!section.includes('SECOND'));
  });
  check('unmapped sibling on different box holds order',()=>assert(classifier([order,{...order,id:'b',shipmentBoxId:'98765',optionId:'556'}],context,'purchase')[0].reason));
  check('date reset effect follows state initialization',()=>assert(app.indexOf('useEffect(()=>{clearOrderList513()')>app.indexOf('const [orderApiFilter,')));

  const resolve=evaluate(app.slice(app.indexOf('function resolve5141('),app.indexOf('  async function compactReadOrders512('))+'\nmodule.exports=compactIdentity515;');
  const master={productId:"012",stockId:"034",optionId:"056",optionCode:""};
  const make=(rows=[master],ds=["토스 상품목록 1페이지","토스 상품상세 productId=012","토스 옵션목록 productId=012"])=>({ok:true,summary:{rows,options:rows.length,diagnostics:ds.map(step=>({step,status:"정상"}))}});
  const raw={tossProductId:"012",tossStockId:"034"}, order515={raw,optionId:"034"};
  check("exact ID bridge without text code",()=>assert.equal(resolve(order515,make()).optionId,"056"));
  check("stock mismatch held",()=>assert(resolve({...order515,raw:{...raw,tossStockId:"035"}},make()).why));
  check("missing product and code held",()=>assert(resolve({...order515,raw:{tossStockId:"034"}},make()).why));
  check("duplicate identity held",()=>assert(resolve(order515,make([master,master])).why));
  check("partial detail held",()=>assert(resolve(order515,make([master],["토스 상품목록 1페이지"])).why));
  check("explicit option conflict held",()=>assert(resolve({...order515,optionId:"099"},make()).why));
  check("numeric identifier held",()=>assert(resolve(order515,make([{...master,stockId:34}])).why));
  check("failed API response held",()=>assert(resolve(order515,{...make(),ok:false}).why));
  check("other product detail independent",()=>{const input=make();input.summary.diagnostics.push({step:"토스 상품상세 productId=0123",status:"오류"});assert.equal(resolve(order515,input).optionId,"056")});
  const mango="망고컴퍼니",ml={vendorName:mango,url:"https://mgb2bmall.adminplus.co.kr/partner/",enabled:true};
  const mr=(tpl=[],url=ml.url,api=true)=>u.compactManualRoute(mango,[{vendorName:mango}],[],[{...ml,url}],tpl,true,api);
  const mt=mr().template;
  const pick=(name)=>{const i=app.indexOf("function "+name+"(");assert(i>=0);return app.slice(i,app.indexOf("\n}",i)+2)};
  const write=evaluate(["columnToIndex","maxColumnFromLetters","templateForVendor","valueByPurchaseField","purchaseRowsToTemplate"].map(pick).join("\n")+"\nmodule.exports=purchaseRowsToTemplate;",{text:v=>String(v||"").trim(),DEFAULT_BUSINESS_INFO:{name:"테스트",phone:"00000000000"}});
  const mp={vendorName:mango,vendorProductName:"테스트 1kg",purchaseQty:2,receiverName:"테스트",receiverPhone:"01000000000",address:"테스트 주소",zip:"01234",memo:"문앞",orderNo:"DO_NOT_EXPORT"};
  const makeM=(row=mp)=>u.compactMangoSheet(mt,write([row],[mt]),Date.parse("2027-01-01T15:00:00Z"));
  check("Mango official headers and KST, numeric qty, leading zero, no order ID",()=>{
    const out=makeM();assert.equal(out.name,"ssssjang_20241127_10_d888");
    assert.deepEqual(JSON.parse(JSON.stringify(out.rows)),[["상호명","상호 연락처","주문상품명(옵션포함)","수량","수령인","수령인 휴대전화","수령인 주소","수령인 우편번호","배송메세지","발주일","택배사","운송장번호"],["테스트","00000000000","테스트 1kg",2,"테스트","01000000000","테스트 주소","01234","문앞","2027-01-02","",""]])});
  check("Mango disabled, duplicate and conflicting templates held",()=>{assert(mr([{...mt,enabled:false}]).reason);assert(mr([mt,mt]).reason);assert(mr([{...mt,columns:{...mt.columns,orderNo:"J"}}]).reason);assert(!mr([mt]).reason)});
  check("Mango exact domain and account required",()=>{assert(mr([],"https://other.adminplus.co.kr").reason);assert(mr([],ml.url,false).reason)});
  check("Mango missing product, bad zip or qty held before reservation",()=>{for(const change of [{zip:"1234"},{vendorProductName:""},{purchaseQty:0}])assert.throws(()=>makeM({...mp,...change}))});

  const valid516=classifier([order],context,'purchase')[0];
  const held516={row:{...ts,productName:"KIM",optionName:"300g",optionId:""},vendor:"미매핑",reason:"토스 상품·재고 ID 일치 항목 없음"};
  const api516={...valid516,api514:"A",vendor:"망고컴퍼니",row:{...order,orderNo:"7777",productName:"CRAB"}};
  const draw516=(rows,selected=[],extra={})=>view513({...u,compactRows512:rows,picked513:selected,collected513:selected,groupBy:(arr,key)=>Object.groupBy(arr,key),...extra})();
  const key516=c=>u.compactMarketOrderKey(c.row);
  function nodes516(x,type){return React.Children.toArray(x).flatMap(v=>v.type===type?[v]:v.props?nodes516(v.props.children,type):[])}
  check("516 all orders visible including unlinked and API",()=>{
    const h=renderToStaticMarkup(draw516([held516,api516,valid516]));
    assert(h.includes('KIM')&&h.includes('CRAB')&&h.includes('전체 3건')&&!h.includes("제외 사유")&&!h.includes("펼치기"));
  });
  check("516 review selection and collect cannot generate",()=>{
    let picked=[],collected=[];
    const handlers={setPicked513:f=>picked=f(picked),setCollected513:v=>collected=v};
    const cb=nodes516(draw516([held516],[],handlers),'input').find(v=>v.props.type==='checkbox');
    assert(!cb.props.disabled);cb.props.onChange({currentTarget:{checked:true}});
    const btn=nodes516(draw516([held516],[],{...handlers,picked513:picked}),'button').find(v=>String(v.props.children).includes('선택 주문 수집'));
    assert(!btn.props.disabled);btn.props.onClick();assert.equal(collected[0],key516(held516));
    const h=renderToStaticMarkup(draw516([held516],collected));
    assert(h.includes("파일 생성 보류")&&!h.includes("엑셀 생성 · 상품준비중"));
  });
  check("516 mixed review and API export targets only eligible rows",()=>{
    const rows=[held516,api516];let sent;
    const tree=draw516(rows,rows.map(key516),{compactGenerate512:(vendor,items)=>sent=items});
    nodes516(tree,'button').find(v=>v.props.children==='엑셀 생성 · 상품준비중').props.onClick();
    assert.equal(sent.length,1);assert.equal(sent[0],api516);
  });
  check("516 duplicate history stays visible but locked",()=>{
    const x={...valid516,reason:"기존 발주·파일생성 또는 처리 확인 필요"};
    const tree=draw516([x],[key516(x)]);assert(nodes516(tree,'input').find(v=>v.props.type==='checkbox').props.disabled);
    assert(!renderToStaticMarkup(tree).includes("엑셀 생성 · 상품준비중"));
  });
  check("516 bulk selection omits API and review orders",()=>{
    let picks;const tree=draw516([api516,held516,valid516],[],{setPicked513:v=>picks=v,setCollected513:()=>{}});
    nodes516(tree,'button').find(v=>v.props.children==="로그인 업체 전체 선택").props.onClick();
    assert.equal(picks.length,1);assert.equal(picks[0],key516(valid516));
  });

  const directRow={optionId:'2762970515',orderProductId:'123',raw:{tossProductId:'873697293',tossStockId:'2762970515',tossProductItemId:'2734897505'}};
  const directRecord={productId:'873697293',optionId:'2734897505',stockId:'',optionCode:''};
  const directResult=(rows=[directRecord])=>make(rows,['토스 상품목록 1페이지','토스 상품상세 productId=873697293','토스 옵션목록 productId=873697293']);
  check("517 direct item ID with no catalog stock",()=>assert.equal(resolve(directRow,directResult()).optionId,'2734897505'));
  check("517 null and malformed item cannot infer",()=>{for(const v of ['',null,2734897505,'invalid','2734897505x'])assert(resolve({...directRow,raw:{...directRow.raw,tossProductItemId:v}},directResult()).why)});
  check("517 stock, product, duplicates and collisions",()=>{for(const rs of [[{...directRecord,stockId:'3'}],[{...directRecord,productId:'7'}],[directRecord,directRecord],[directRecord,{...directRecord,optionId:'78',stockId:'2762970515'}]])assert(resolve(directRow,directResult(rs)).why)});
  check("517 missing order line and failed item query held",()=>{assert(resolve({...directRow,orderProductId:''},directResult()).why);const data=directResult();data.summary.diagnostics[2].status='오류';assert(resolve(directRow,data).why)});

  const header518=["업체주문번호","품목명","수량","주문자성명","주문자전화번호","받는분성명","받는분전화번호","받는분우편번호","받는분주소(전체, 분할)","배송메세지1","공급가","택배사","송장번호","코드","고객주문번호"];
  const czlink={...link,url:'https://partner.choigozip.co.kr/'};
  const cz={...template,headerRows:[header518],columns:{orderNo:'A',purchaseQty:'C',senderName:'D',senderPhone:'E',receiverName:'F',receiverPhone:'G',zip:'H',address:'I',memo:'J',vendorProductName:'',vendorCode:''}};
  const czroute=(tpl=cz,l=czlink)=>route([],[],[l],[tpl]);
  check('518 recover missing product name only for verified layout without writes',()=>{
    const before=JSON.stringify(cz),r=czroute();assert.equal(r.reason,'');assert.equal(r.template.columns.vendorProductName,'B');assert.equal(JSON.stringify(cz),before);
    const rows=write([{...mp,vendorName:'최고집',orderNo:'0008',vendorProductName:'test 1',purchaseQty:1},{...mp,vendorName:'최고집',orderNo:'0009',vendorProductName:'test 2',purchaseQty:2}],[r.template]);
    assert.equal(rows.length,3);assert.equal(rows[0].length,15);assert.equal(rows[1][0],'0008');assert.equal(rows[1][1],'test 1');assert.equal(rows[2][1],'test 2');assert.equal(rows[2][2],2);assert.equal(rows[1][7],'01234');assert.equal(rows[1][11],'');assert.equal(rows[2][12],'');
  });
  check('518 wrong header, URL, start, disabled or duplicate blocked',()=>{
    assert(czroute({...cz,headerRows:[[...header518].reverse()]}).reason);assert(czroute(cz,link).reason);assert(czroute({...cz,startRow:3}).reason);assert(czroute({...cz,enabled:false}).reason);assert(route([],[],[czlink],[cz,cz]).reason);
  });
  check('518 column conflict and optional settings',()=>{
    assert.equal(czroute({...cz,columns:{...cz.columns,receiverPhone:'E'}}).template.columns.receiverPhone,'G');assert(czroute({...cz,columns:{...cz.columns,optionId:'N'}}).reason);
    const r=czroute({...cz,columns:{...cz.columns,cost:'K',vendorCode:'N'}});assert.equal(r.template.columns.cost,'K');assert.equal(r.template.columns.vendorCode,'N');
  });
  const changed519=fields=>({...cz,columns:{...cz.columns,...fields}});
  check("519 stale delivery assignments corrected without settings changes",()=>{
    for(const zip of "ABCDEFGHIJKLMNO"){
      const t=changed519({zip,address:"J",memo:"K",cost:"K"}),before=JSON.stringify(t);
      const r=czroute(t);assert.equal(r.reason,"");assert.equal(JSON.stringify(t),before);
      const {columns:c}=r.template;assert.deepEqual([c.zip,c.address,c.memo,c.cost],["H","I","J","K"]);
    }
  });
  check("519 distinct delivery rows including leading zero, separate pack sizes",()=>{
    const t=czroute(changed519({zip:"I",address:"H",memo:"H"})).template;
    const data=["01234","56789"].map((zip,i)=>({...mp,vendorName:"최고집",vendorProductName:"300g x "+(i+1),purchaseQty:1,orderNo:"00"+i,zip,address:"addr"+i,memo:"msg"+i}));
    const out=write(data,[t]);assert.equal(out.length,3);
    data.forEach((p,i)=>{const r=out[i+1];assert.deepEqual(r.slice(0,3),[p.orderNo,p.vendorProductName,1]);assert.deepEqual(r.slice(7,10),[p.zip,p.address,p.memo]);assert(r.slice(10).every(x=>x===""));});
  });
  check("519 invalid column and unrelated conflicts remain blocked",()=>{
    for(const fields of [{zip:"Z"},{zip:8},{zip:"I",receiverPhone:"X"},{zip:"I",vendorCode:"Q"},{zip:"I",senderZip:"H"}])assert(czroute(changed519(fields)).reason);
    const t=changed519({zip:"I"});assert(czroute(t,link).reason);assert(czroute({...t,headerRows:[header518.map((v,i)=>i===7?"other":v)]}).reason);
  });
  const sender520={name:"테스트",phone:"00000000000"};
  const stale520=changed519({zip:"I",address:"J",memo:"K",senderName:"J",senderPhone:"D",receiverName:"D",receiverPhone:"E",cost:"K"});
  const orders520=[1,2].map(n=>({...order,...ts,orderNo:"000"+n,orderProductId:"100"+n,optionId:"500"+n,qty:1,zip:"0123"+n,memo:"memo"+n,address:"address"+n}));
  const ctx520={...context,links:[czlink],templates:[stale520],maps:orders520.map((r,i)=>({...map,channel:r.channel,optionId:r.optionId,vendorProductName:"300g x "+(i+1)}))};
  const run520=evaluate(app.slice(app.indexOf("  function compactClassify512("),app.indexOf("  async function compactLoad512("))+"\nmodule.exports=compactClassify512;",{
    ...u,localStorage:newStore(),settingsKey:"test",isMappingComplete:()=>true,isPaymentStatus:()=>true,orderTrackingText:()=>"",
    purchaseRowsToTemplate:write,DEFAULT_BUSINESS_INFO:sender520,validatePurchasePreflight:()=>[],
    buildPurchaseRows:evaluate(pick("buildPurchaseRows")+"\nmodule.exports=buildPurchaseRows;",{buildMappingMap:x=>x,findMappingForOrder:(r,m)=>m[0],displayOrderOptionKey:r=>r.optionId})
  });
  check("520 real desktop writer and compact classifier agree on both Toss packs, no saved edits",()=>{
    const before=JSON.stringify(ctx520);
    const cs=run520(orders520,ctx520,"purchase");assert.equal(cs.length,2);
    for(const [i,c] of cs.entries()){
      assert.equal(c.reason,"");
      const matrix=write([c.purchase],[c.template]);
      const desktop=write([c.purchase],[{...cz,columns:{...u.choigozipColumns518,vendorCode:""}}]);
      assert.deepEqual(matrix,desktop);assert.equal(matrix[1][1],"300g x "+(i+1));assert.equal(matrix[1][2],1);
      assert.deepEqual(matrix[1].slice(3,5),[sender520.name,sender520.phone]);
    }
    assert.equal(JSON.stringify(ctx520),before);
  });
  check("520 all 15 output positions verified before download",()=>{
    const c=run520(orders520,ctx520,"purchase")[0],cols=c.template.columns;
    const cells=write([c.purchase],[c.template])[1];
    for(let i=0;i<15;i++){const bad=cells.slice();bad[i]="wrong";assert(u.choigozipIssues520(bad,c.row,c.mapping,cols,sender520));}
    assert(u.choigozipIssues520(cells.slice(1),c.row,c.mapping,cols,sender520));
  });
  check("520 multiple invalid fields reported together and invalid zip held",()=>{
    const r=run520([{...orders520[0],zip:"1234"}],ctx520,"purchase")[0];assert.match(r.reason,/H열/);
    const reason=czroute(changed519({senderZip:"I",optionId:"O",cost:"C"})).reason;
    for(const term of ["I열","O열","K열"])assert(reason.includes(term));
  });
  check("520 optional code and cost checked when configured, wrong headers held",()=>{
    const configured={...ctx520,templates:[changed519({vendorCode:"N",cost:"K"})]};
    const bad={...configured,maps:configured.maps.map(m=>({...m,vendorCode:"   ",cost:0}))};
    const reason=run520(orders520,bad,"purchase")[0].reason;assert(reason.includes("N열")&&reason.includes("K열"));
    for(let j=0;j<15;j++)assert(czroute({...stale520,headerRows:[header518.map((s,i)=>j===i?"wrong":s)]}).reason);
  });
  check("521 all in-range destinations including stale B route code to N without overwriting other fields",()=>{
    for(const vendorCode of "ABCDEFGHIJKLMNO"){
      const ctx={...ctx520,templates:[{...stale520,columns:{...stale520.columns,vendorCode}}],maps:ctx520.maps.map((m,i)=>({...m,vendorCode:i?"":"00027"}))};
      const before=JSON.stringify(ctx),cs=run520(orders520,ctx,"purchase");
      assert.equal(cs.length,2);
      cs.forEach((c,i)=>{
        assert.equal(c.reason,"");assert.equal(c.template.columns.vendorCode,"N");
        const rows=write([c.purchase],[c.template]);
        assert.deepEqual(rows,write([c.purchase],[{...cz,columns:{...u.choigozipColumns518}}]));
        assert.equal(rows[1][1],"300g x "+(i+1));assert.equal(rows[1][2],1);
        assert.equal(rows[1][13],i?"":"00027");assert.equal(rows[1][14],"");
        rows[1][13]=i?"INVENTED":"";
        assert.match(u.choigozipIssues520(rows[1],c.row,c.mapping,c.template.columns,sender520),/N열/);
      });
      assert.equal(JSON.stringify(ctx),before);
    }
  });
  check("521 two packs with no codes, missing name blocked, no use of Toss IDs",()=>{
    const ctx={...ctx520,templates:[{...stale520,columns:{...stale520.columns,vendorCode:"B"}}],maps:ctx520.maps.map(m=>({...m,vendorCode:undefined}))};
    const cs=run520(orders520,ctx,"purchase");
    assert(cs.every(c=>c.reason===""));
    const out=write(cs.map(c=>c.purchase),[cs[0].template]);
    assert.equal(out.length,3);assert.notEqual(out[1][1],out[2][1]);
    for(const line of out.slice(1))assert.equal(line[13],"");
    ctx.maps[0].vendorProductName="";
    assert.match(run520(orders520,ctx,"purchase")[0].reason,/B열/);
  });
  check("521 no malformed codes, no change outside exact layout or other vendors",()=>{
    for(const vendorCode of [123,"   ",false]){
      const ctx={...ctx520,templates:[changed519({vendorCode:"B"})],maps:ctx520.maps.map(m=>({...m,vendorCode}))};
      assert.match(run520(orders520,ctx,"purchase")[0].reason,/N열/);
    }
    assert(czroute(changed519({vendorCode:"B"}),link).reason);
    assert(czroute({...changed519({vendorCode:"B"}),headerRows:[[...header518].reverse()]}).reason);
    assert(route([],[],[link],[{...template,columns:{...template.columns,vendorCode:"B"}}]).reason);
  });
  console.log(`Verified ${count} compact cases. All transactions mocked; no external network or merchant writes.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
