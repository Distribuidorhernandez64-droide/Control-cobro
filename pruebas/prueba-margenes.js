// Márgenes ⚙️ (30/11/2026): buscar un producto igual que en Facturación rápida (kx_catalogo), escogerlo y ver la ficha
// que manda la PC (mg_ficha): Actual resaltado, −2 y −4 puntos, alertas de margen bajo / sin ganancia / P4, y
// "Sin información de costo" cuando no hay compras ingresadas desde el proyecto de facturas. Solo el maestro.
let chromium;try{({chromium}=require('playwright-core'));}catch(e){({chromium}=require('playwright'));}
const http=require('http'),fs=require('fs'),path=require('path');
const HTML=fs.readFileSync(path.join(__dirname,'..','control-cobro-app.html'),'utf8');
const srv=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(HTML);}).listen(8898);
const EXE=['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome','/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find(p=>fs.existsSync(p));
const FAKE=`
window.__DB={reportes_pedidos:[],alertas:[],kardex_pedidos:[],kardex_proveedores:[
 {id:'aje',nombre:'AJE',orden:1,cada_dias:null,entrega_dias:null,reserva:25,existencia:null,productos:[
  {c:'090',fam:'BIG / CIFRUT',k:1,n:'---Big 1.3 cola 9ud'},{c:'033',fam:'BIG / CIFRUT',k:1,n:'---Big 1.3lt cifrut 9ud'},
  {c:'035',fam:'BIG / CIFRUT',k:2,n:'---Big cifrut 500ml 24ud'},{c:'091',fam:'DEPORADE',k:2,n:'---deporade 360ml chicle 24 ud'},
  {c:'999',fam:'DEPORADE',k:1,n:'---producto que no existe'}]},
 {id:'coca',nombre:'Coca-Cola',orden:2,cada_dias:8,entrega_dias:0,reserva:25,existencia:null,productos:[{c:'09',fam:'LATA',k:1,n:'---coca cola lata 24ud'}]},
 {id:'gallo',nombre:'Gallo',orden:4,cada_dias:4,entrega_dias:0,reserva:25,existencia:null,productos:[{c:'346',fam:'SUPER 360ML',k:1,n:'---Super cola 360ml 24ud',surtido:true},
  {c:'m-nar',fam:'SUPER 360ML',k:1,n:'Super naranjada 360ml',manual:true,de:'346'},{c:'m-uva',fam:'SUPER 360ML',k:1,n:'Super uva 360ml',manual:true,de:'346'}]}]};
window.__seq=100;window.__pcViva=true;window.__MON={'090':[21,56],'033':[3,84],'035':[5,28],'091':[30,0],'09':[-3.5,40],'336':[12,70],'346':[10,280]};
function _cp(x){return x==null?x:JSON.parse(JSON.stringify(x));}
setInterval(()=>{if(!window.__pcViva)return;for(const p of window.__DB.reportes_pedidos){if(p.estado!=='pedido')continue;const d=p.datos||{};
  if(p.tipo==='kx_existencia'){const items={};(d.codigos||[]).forEach(c=>{const m=window.__MON[c];if(m)items[c]={ex:m[0],vend:m[1]};});
    p.resultado={ok:true,at:new Date().toISOString(),dias:d.dias,items};}
  else if(p.tipo==='kx_catalogo')p.resultado={ok:true,productos:[{c:'7441029555943',n:'galleta sponch fresa 10un'},{c:'74001200',n:'galleta sponch fresa 90g ud'},{c:'7441029516951',n:'sponch S°more 90g ud'},{c:'336',n:'----pepsi retornable 2lt 8ud'},{c:'SPONCHX',n:'zz otra cosa'},{c:'12',n:'---barrita fresa 5ud'}]};
  else if(p.tipo==='mg_ficha'){const c=d.codigo;
    if(c==='7441029555943')p.resultado={ok:true,codigo:c,nombre:'galleta sponch fresa 10un',p3:26,p4:25,costo:22.83,compra:{fecha:'30/11/2026',nro:36,factura:'2455',proveedor:'¡QUE BUEN...!',cantidad:18},
      filas:[{t:'Actual',venta:26,costo:22.83,margen:12.18,gana:3.17},{t:'−2 pts',venta:25.42,costo:22.83,margen:10.18,gana:2.59},{t:'−4 pts',venta:24.87,costo:22.83,margen:8.19,gana:2.04}],p4m:8.68};
    else if(c==='12')p.resultado={ok:true,codigo:c,nombre:'---barrita fresa 5ud',p3:12.5,p4:0,costo:13,compra:{fecha:'30/11/2026',nro:36,factura:'2455',proveedor:'¡QUE BUEN...!',cantidad:22},filas:[{t:'Actual',venta:12.5,costo:13,margen:-4,gana:-0.5}],p4m:null};
    else p.resultado={ok:true,codigo:c,nombre:'sponch S°more 90g ud',p3:6,p4:0,costo:null,compra:null,filas:[],p4m:null};}
  else if(p.tipo==='kx_ajuste')p.resultado={ok:true,lineas:(d.ajustes||[]).map(a=>{const m=window.__MON[a.codigo];const antes=m[0];m[0]=a.real;return {codigo:a.codigo,ok:true,antes,despues:a.real,kardex:76500};})};
  p.estado='listo';}},500);
window.supabase={createClient:()=>({
 auth:{getSession:async()=>({data:{session:null},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({error:null}),
   signInWithPassword:async()=>({data:{session:{user:{email:'cesar@cobros.local'}}},error:null})},
 rpc(){return Promise.resolve({data:null,error:null});},
 channel(){const c={on(){return c;},subscribe(){return c;}};return c;},removeChannel(){},
 from(t){const st={t,f:[],upd:null,ins:null,del:false,ord:null,lim:null};
  const filas=()=>(window.__DB[t]||[]).filter(r=>st.f.every(([op,k,v])=>op==='eq'?r[k]===v:true));
  const fin=()=>{if(st.ins){const o=Object.assign({id:window.__seq++},t==='reportes_pedidos'?{estado:'pedido'}:{},t==='kardex_pedidos'?{at:new Date().toISOString()}:{},_cp(st.ins));(window.__DB[t]=window.__DB[t]||[]).push(o);return {data:[_cp(o)],error:null};}
    if(st.del){const fs=filas();window.__DB[t]=(window.__DB[t]||[]).filter(r=>!fs.includes(r));return {data:null,error:null};}
    if(st.upd){const fs=filas();fs.forEach(r=>Object.assign(r,_cp(st.upd)));return {data:_cp(fs),error:null};}
    let d=_cp(filas());if(st.ord){const [k,asc]=st.ord;d.sort((a,b)=>(a[k]>b[k]?1:a[k]<b[k]?-1:0)*(asc?1:-1));}if(st.lim)d=d.slice(0,st.lim);return {data:d,error:null};};
  const api={select(){return api;},order(k,o){st.ord=[k,!(o&&o.ascending===false)];return api;},limit(n){st.lim=n;return api;},
   eq(k,v){st.f.push(['eq',k,v]);return api;},neq(){return api;},gte(){return api;},in(){return api;},is(){return api;},
   update(o){st.upd=o;return api;},insert(o){st.ins=o;return api;},delete(){st.del=true;return api;},upsert(){return Promise.resolve({data:null,error:null});},
   maybeSingle(){const d=fin().data;return Promise.resolve({data:d&&d[0]||null,error:null});},single(){return api.maybeSingle();},
   then(res,rej){return Promise.resolve(fin()).then(res,rej);}};
  return api;}})};
`;
(async()=>{
  const b=await chromium.launch(EXE?{executablePath:EXE,args:['--no-proxy-server']}:{});
  const ok=(n,c)=>{console.log((c?'✅':'❌')+' '+n);if(!c)process.exitCode=1;};
  const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true,
    userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'});
  const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.route(u=>!u.href.startsWith('http://localhost'),r=>{const u=r.request().url();if(/@supabase/.test(u))return r.fulfill({status:200,contentType:'application/javascript',body:FAKE});return r.fulfill({status:200,body:''});});
  await p.goto('http://localhost:8898/',{waitUntil:'domcontentloaded'});
  await p.waitForTimeout(800);await p.evaluate(()=>entrarListo({email:'cesar@cobros.local'},null));await p.waitForTimeout(600);
  await p.evaluate(()=>{try{localStorage.removeItem('kxCat');}catch(e){}});
  await p.evaluate(()=>rpAbrir());await p.waitForTimeout(300);
  ok('Reportes en cuadritos: Kardex, Márgenes, Ventas del día y Mapeo por vendedor',await p.$$eval('#rpApps .rp-app b',x=>x.map(e=>e.textContent).join('|'))==='Kardex|Márgenes|Ventas del día|Por vendedor');
  ok('Los formularios de Ventas y Mapeo no se ven hasta tocar su cuadro',!(await p.isVisible('#rpBtnV'))&&!(await p.isVisible('#rpBtnM')));
  await p.screenshot({path:'/tmp/mg-0-reportes.png'});
  await p.click('.rp-ven');await p.waitForTimeout(200);
  ok('Tocar Ventas del día abre solo su formulario',await p.isVisible('#rpBtnV')&&!(await p.isVisible('#rpBtnM'))&&!(await p.isVisible('#rpApps')));
  await p.screenshot({path:'/tmp/mg-0b-ventas.png'});
  await p.click('#rpSec .mg-back');await p.click('.rp-map');await p.waitForTimeout(200);
  ok('Tocar Mapeo abre su formulario (vendedor, fechas, Organic Maps)',await p.isVisible('#rpBtnM')&&await p.isVisible('#rpBtnK')&&await p.isVisible('#rpVen')&&!(await p.isVisible('#rpBtnV')));
  await p.click('#rpSec .mg-back');await p.waitForTimeout(150);
  ok('‹ Reportes regresa a los cuadritos',await p.isVisible('#rpApps'));
  await p.click('.rp-mg');await p.waitForTimeout(1500);
  ok('Abre Márgenes y carga el catálogo de Monica (kx_catalogo)',await p.isVisible('#mgPanel')&&(await p.textContent('#mgBody')).includes('6 productos'));
  await p.fill('#mgQ','sponch');await p.waitForTimeout(200);
  const lst=await p.$$eval('#mgBody .mg-ri',x=>x.map(e=>e.querySelector('code').textContent));
  ok('Busca como al facturar: código que empieza con lo escrito primero, luego por descripción ('+lst.join(',')+')',lst.join(',')==='SPONCHX,7441029555943,74001200,7441029516951');
  await p.fill('#mgQ','fresa 10');await p.waitForTimeout(200);
  ok('Todas las palabras deben estar',(await p.$$eval('#mgBody .mg-ri',x=>x.length))===1);
  await p.fill('#mgQ','7441029555943');await p.waitForTimeout(200);
  ok('Código exacto queda seleccionado',await p.evaluate(()=>MG.act===0&&document.querySelector('#mgBody .mg-ri.on code').textContent==='7441029555943'));
  await p.screenshot({path:'/tmp/mg-1-busqueda.png'});
  await p.press('#mgQ','Enter');await p.waitForTimeout(1600);
  const ped=await p.evaluate(()=>window.__DB.reportes_pedidos.filter(r=>r.tipo==='mg_ficha').map(r=>r.datos.codigo));
  ok('Pide la ficha a la PC solo de ese producto',ped.join()==='7441029555943');
  ok('Título = nombre del producto y código pequeño',(await p.textContent('.mg-n'))==='galleta sponch fresa 10un'&&(await p.textContent('.mg-c'))==='7441029555943');
  const filas=await p.$$eval('.mg-fi:not(.mg-th)',x=>x.map(e=>[...e.children].map(s=>s.textContent).join('|')));
  ok('Columnas Venta · Costo · Margen · Ganancia',(await p.textContent('.mg-th')).replace(/\s+/g,'')==='VentaCostoMargenGanancia');
  ok('Fila Actual resaltada: Q26.00 | Q22.83 | 12.18% | Q3.17',filas[0]==='Actual|Q26.00|Q22.83|12.18%|Q3.17'&&await p.evaluate(()=>document.querySelector('.mg-fi.act')!==null));
  ok('Opciones −2 y −4 puntos',filas[1]==='−2 pts|Q25.42|Q22.83|10.18%|Q2.59'&&filas[2]==='−4 pts|Q24.87|Q22.83|8.19%|Q2.04');
  ok('Dice de qué compra sale el costo',(await p.textContent('.mg-pie')).includes('¡QUE BUEN...!')&&(await p.textContent('.mg-pie')).includes('ingresado 30/11/2026'));
  await p.screenshot({path:'/tmp/mg-2-ficha.png'});
  await p.click('#mgBody .mg-back');await p.waitForTimeout(200);
  ok('Buscar otro regresa a la lista',(await p.$$eval('#mgBody .mg-ri',x=>x.length))===1);
  await p.fill('#mgQ','more');await p.waitForTimeout(200);await p.click('#mgBody .mg-ri');await p.waitForTimeout(1600);
  ok('Sin compras de aquí: "Sin información de costo"',(await p.textContent('#mgBody')).includes('Sin información de costo')&&!(await p.$('.mg-tab')));
  await p.screenshot({path:'/tmp/mg-3-sin.png'});
  await p.click('#mgBody .mg-back');await p.fill('#mgQ','barrita');await p.waitForTimeout(200);await p.click('#mgBody .mg-ri');await p.waitForTimeout(1600);
  ok('Sin ganancia: fila en rojo y aviso',await p.evaluate(()=>!!document.querySelector('.mg-fi.act.mal'))&&(await p.textContent('#mgBody')).includes('No tienes ganancia'));
  await p.screenshot({path:'/tmp/mg-4-perdida.png'});
  await p.evaluate(()=>mgCerrar());await p.waitForTimeout(200);
  ok('Cerrar quita el panel',!(await p.isVisible('#mgPanel .kx-cab')));
  await p.evaluate(()=>{sesion.rol='rutero';});await p.evaluate(()=>mgAbrir());await p.waitForTimeout(200);
  ok('Un usuario que no es maestro no lo abre',!(await p.isVisible('#mgPanel .kx-cab')));
  ok('Sin errores de página',errs.length===0);if(errs.length)console.log(errs);
  await b.close();srv.close();
})();
