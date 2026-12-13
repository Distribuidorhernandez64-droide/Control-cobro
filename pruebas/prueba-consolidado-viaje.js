// Consolidado y Recuento desde el viaje (28/11/2026). Nube simulada en memoria (nube-simulada.js).
// Necesita: npm i playwright-core @supabase/supabase-js@2.119.0 jspdf@2.5.1   (pdftotext para leer el PDF)
const {chromium}=require('playwright-core');
const http=require('http'),fs=require('fs'),path=require('path'),{execSync}=require('child_process');
const nube=require('./nube-simulada');
const ROOT=path.join(__dirname,'..'),SHOTS=path.join(__dirname,'capturas');fs.mkdirSync(SHOTS,{recursive:true});
const JSPDF=process.env.JSPDF||require.resolve('jspdf/dist/jspdf.umd.min.js');
const srv=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(fs.readFileSync(path.join(ROOT,'control-cobro-app.html')));}).listen(8896);
let fallas=0;const ok=(n,c,extra)=>{console.log((c?'✅ ':'❌ ')+n+(c||extra===undefined?'':'  → '+JSON.stringify(extra)));if(!c)fallas++;};
const hoy=new Date().toLocaleDateString('en-CA');
const L=(c,d,q,p,m,x)=>({c,d,q,p,x:x||0,m:m||''});
const tot=det=>Math.round(det.reduce((s,l)=>s+l.q*l.p-(l.x||0),0)*100)/100;
const nota=(nro,cliente,det)=>({nro,fecha:hoy,hora:'08:00',cliente,codigo_cliente:'10',vendedor:'lesli',vendedor_id:48,total:tot(det),lineas:det.length,envases:[],detalle:det,
  estado:'pendiente',anulada:false,regresada:false,pospuesta_hasta:null,monica_cambio:false});
const D1=[L('05','----coca cola 1lt 12ud',2,72,'',4),L('023','---jugo de la granja 500ml 12ud',1,50,'durazno'),L('748','Nachos diana 12ud',1,10.25),L('h1','---huevo 30ud',1,35)];
const D2=[L('333','----pepsi 1/2lt 24ud',1,85,'4 seven 4 mirinda'),L('05','----coca cola 1lt 12ud',1,72)];
const D3=[L('900','---bonificacion pepsi 1/2lt',1,0),L('333','----pepsi 1/2lt 24ud',0.5,85,'solo seven')];
(async()=>{
  const db=nube.nueva();
  db.tablas.pendientes_entrega.push(nota(22801,'CLIENTE wendy charuc',D1),nota(22802,'TIENDA EBEN EZER',D2),nota(22803,'CLTE GCO. dorcas zelada',D3),nota(22804,'TIENDA LA ESPERANZA',[L('05','----coca cola 1lt 12ud',1,72)]));
  db.tablas.puente.push({id:'facturacion',latido:1});
  const b=await chromium.launch({executablePath:process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
  const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,acceptDownloads:true});
  await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:'http://localhost:8896'});
  const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await nube.conectar(p,db,{jspdf:JSPDF});
  await p.goto('http://localhost:8896/',{waitUntil:'load'});await p.waitForTimeout(1200);
  await nube.entrar(p);
  await p.evaluate(()=>peCargar());await p.waitForTimeout(500);
  // Mandar dos notas a Milton (viaje preparando)
  await p.evaluate(async()=>{PE.sel=new Set([22801,22802]);await peAsignar('Milton');abrirVendedor('Milton');});
  await p.waitForTimeout(800);
  ok('El viaje preparando tiene el botón Consolidado', await p.isVisible('.vhead-open .vc-b'));
  ok('Sin recuento todavía: sin puntito', !(await p.isVisible('.vc-b.aviso')));
  await p.screenshot({path:SHOTS+'/rv1-viaje-boton.png'});
  await p.click('.vhead-open .vc-b');await p.waitForTimeout(900);
  const filas=await p.$$eval('#peVista .cs-l',a=>a.map(x=>x.querySelector('.cs-q').textContent+' '+x.querySelector('.cs-n').textContent));
  ok('Consolidado del viaje: mismas reglas (solo guiones, sin Nachos)', JSON.stringify(filas)===JSON.stringify(['3.00 coca cola 1lt 12ud','1.00 pepsi 1/2lt 24ud','1.00 huevo 30ud','1.00 jugo de la granja 500ml 12ud']),filas);
  ok('Título con el viaje y el rutero', (await p.textContent('#peVista .pv-tit b'))==='Viaje 1 · Milton');
  await p.screenshot({path:SHOTS+'/rv2-consolidado.png'});
  const rc1=await p.evaluate(()=>{const v=viajes.find(x=>x.rutero==='Milton');return (v.rcs||[]).length;});
  ok('Al sacar el consolidado queda guardado el Recuento 1', rc1===1);
  const enNube=JSON.parse(JSON.stringify(db.tablas.dias[0]||{}));const vn=((enNube.estado||{}).viajes||[]).find(x=>x.rutero==='Milton');
  ok('El Recuento 1 está en la nube (dentro del viaje)', !!(vn&&vn.rcs&&vn.rcs.length===1&&vn.rcs[0].docs.length===2));
  ok('Se guarda solo lo de cajas (sin Nachos)', !!(vn&&!JSON.stringify(vn.rcs).includes('Nachos')));
  await p.click('#csTxt');await p.waitForTimeout(400);
  const txt=await p.evaluate(()=>navigator.clipboard.readText());
  ok('Copiar texto lleva "Ruta: Milton · Viaje 1"', txt.startsWith('*CONSOLIDADO DE CARGA*\nRuta: Milton · Viaje 1\n'),txt.slice(0,80));
  ok('Sin pestaña Recuento (sin hoja de carga no hay pestañas)', !(await p.isVisible('.vc-tabs'))&&!(await p.textContent('#peVista')).includes('Recuento'));
  await p.evaluate(()=>peVerCerrar());await p.waitForTimeout(300);
  // Cambian en Monica: 22801 baja 1 coca y cambia el sabor del jugo; y se agrega la 22803 al viaje
  const n1=db.tablas.pendientes_entrega.find(f=>f.nro===22801);
  n1.detalle=[L('05','----coca cola 1lt 12ud',1,72,'',2),L('023','---jugo de la granja 500ml 12ud',1,50,'manzana'),L('748','Nachos diana 12ud',1,10.25),L('h1','---huevo 30ud',1,35)];n1.total=tot(n1.detalle);
  await p.evaluate(async()=>{await peCargar();PE.sel=new Set([22803]);await peAsignar('Milton');abrirVendedor('Milton');});
  await p.waitForTimeout(500);await p.evaluate(()=>peCargar());await p.waitForTimeout(900);
  ok('Cambió después del consolidado: puntito rojo en Consolidado', await p.isVisible('.vc-b.aviso'));
  const tst=await p.textContent('#toast');
  ok('Aviso: "Viaje 1 · Milton: cambió después del consolidado"', /Viaje 1 · Milton: cambió después del consolidado/.test(tst),tst);
  await p.screenshot({path:SHOTS+'/rv4-puntito.png'});
  await p.click('.vhead-open .vc-b');await p.waitForTimeout(900);
  const cam=await p.textContent('.vc-cam');
  ok('Recuadro: "Cambió después del consolidado" con +0.50 pepsi, +1 bonificación, −1 coca y sabor del jugo', cam.includes('Cambió después del consolidado')&&cam.includes('+0.50 pepsi 1/2lt 24ud')&&cam.includes('+1 bonificacion pepsi 1/2lt')&&cam.includes('−1 coca cola 1lt 12ud')&&cam.includes('Sabor: jugo de la granja 500ml 12ud'),cam);
  ok('El consolidado ya muestra lo de ahora (coca 2)', (await p.$$eval('#peVista .cs-l',a=>a.map(x=>x.querySelector('.cs-q').textContent+' '+x.querySelector('.cs-n').textContent))).includes('2.00 coca cola 1lt 12ud'));
  await p.screenshot({path:SHOTS+'/rv5-consolidado-cambio.png'});
  await p.click('.vc-cam button');await p.waitForTimeout(800);
  ok('"Entendido": se quita el recuadro y el puntito', !(await p.isVisible('.vc-cam'))&&!(await p.isVisible('.vc-b.aviso')));
  ok('Queda guardado cómo está ahora (2 copias en la nube)', ((((db.tablas.dias[0]||{}).estado||{}).viajes||[]).find(x=>x.rutero==='Milton').rcs||[]).length===2);
  await p.evaluate(()=>peVerCerrar());await p.waitForTimeout(300);
  // Enviar la ruta y cambiar en Monica después de salir
  await p.evaluate(async()=>{const v=viajes.find(x=>x.rutero==='Milton');await terminarPedidos(v.id,true);});await p.waitForTimeout(1500);
  ok('Ruta enviada: notas en "enviada"', db.tablas.pendientes_entrega.filter(f=>[22801,22802,22803].includes(f.nro)).every(f=>f.estado==='enviada'));
  ok('En ruta: sigue el botón Consolidado, sin puntito', await p.isVisible('.vhead-open .vc-b')&&!(await p.isVisible('.vc-b.aviso')));
  const n2=db.tablas.pendientes_entrega.find(f=>f.nro===22802);
  n2.monica_cambio=true;n2.monica_detalle=[L('333','----pepsi 1/2lt 24ud',1,85,'4 seven 4 mirinda')];n2.monica_total=85;n2.monica_cambio_en=new Date().toISOString();n2.enviada_en=new Date().toISOString();
  db.tablas.pendientes_entrega.forEach(f=>{if(!f.enviada_en&&f.estado==='enviada')f.enviada_en=new Date().toISOString();});
  await p.evaluate(()=>peCargar());await p.waitForTimeout(1200);
  ok('Después de salir, cambio en Monica → puntito otra vez', await p.isVisible('.vc-b.aviso'));
  await p.click('.vhead-open .vc-b');await p.waitForTimeout(900);
  ok('Recuadro: −1 coca (la quitaron de EBEN EZER)', (await p.textContent('.vc-cam')).includes('−1 coca cola 1lt 12ud'));
  await p.screenshot({path:SHOTS+'/rv8-en-ruta.png'});
  await p.evaluate(()=>peVerCerrar());
  // Dos aparatos: los recuentos de las dos copias se juntan y no pisan el cobro
  const mezcla=await p.evaluate(()=>{
    const base={uid:'u1',rutero:'X',pedidos:[{id:1,nombre:'a',total:10,estado:'pagado'}],mod:100};
    const mio=JSON.parse(JSON.stringify(base));mio.rcs=[{id:'r1',t:'2026-11-28T10:00:00Z',docs:[]}];
    const otro=JSON.parse(JSON.stringify(base));otro.mod=200;otro.pedidos[0].estado='credito';otro.rcs=[{id:'r2',t:'2026-11-28T11:00:00Z',docs:[]}];
    const r=combinarViajes([mio],[otro])[0];
    const mio2=JSON.parse(JSON.stringify(base));mio2.rcs=[{id:'r1',t:'2026-11-28T10:00:00Z',docs:[]}];   // mismo mod (recuento guardado sin tocar)
    const nubeV=JSON.parse(JSON.stringify(base));nubeV.pedidos[0].estado='credito';
    const r2=combinarViajes([mio2],[nubeV])[0];
    return {rcs:r.rcs.map(x=>x.id),est:r.pedidos[0].estado,rcs2:(r2.rcs||[]).map(x=>x.id),est2:r2.pedidos[0].estado};});
  ok('Dos aparatos: se juntan los recuentos (r1 y r2) y gana el cobro más nuevo', JSON.stringify(mezcla.rcs)==='["r1","r2"]'&&mezcla.est==='credito',mezcla);
  ok('Guardar un recuento no pisa el cobro del otro aparato', JSON.stringify(mezcla.rcs2)==='["r1"]'&&mezcla.est2==='credito',mezcla);
  // Por entregar sigue igual
  await p.evaluate(async()=>{await peCargar();peAbrir();});await p.waitForTimeout(600);
  await p.click('.pe-card:has-text("ESPERANZA")');await p.waitForTimeout(200);await p.click('#peConsBtn');await p.waitForTimeout(500);
  ok('Por entregar: Consolidado igual que antes (título y notas)', (await p.textContent('#peVista .pv-tit b'))==='Consolidado de carga'&&!(await p.isVisible('.vc-tabs')));
  await p.click('#csTxt');await p.waitForTimeout(300);
  const t3=await p.evaluate(()=>navigator.clipboard.readText());
  ok('Por entregar: texto sin línea de ruta', /^\*CONSOLIDADO DE CARGA\*\n\d+\/\d+\/\d{4} \d\d:\d\d\n1 nota: LA ESPERANZA\n\n1\.00  coca cola 1lt 12ud$/.test(t3),t3);
  const [dl3]=await Promise.all([p.waitForEvent('download'),p.click('#peVista .cs-btns .pv-btn:not(.quitar)')]);
  ok('Por entregar: PDF "Consolidado 22804.pdf"', dl3.suggestedFilename()==='Consolidado 22804.pdf',dl3.suggestedFilename());
  ok('Sin errores en la página', errs.length===0,errs);
  await b.close();srv.close();
  console.log(fallas?`\n${fallas} fallas`:'\nTodo bien');process.exit(fallas?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
