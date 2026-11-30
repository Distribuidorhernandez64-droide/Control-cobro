// Agregar pedido al viaje: De Por entregar o Manual, y Regresar a Por entregar (30/11/2026). Nube simulada.
const {chromium}=require('playwright-core');
const http=require('http'),fs=require('fs'),path=require('path');
const nube=require('./nube-simulada');
const ROOT=path.join(__dirname,'..'),SHOTS=path.join(__dirname,'capturas');fs.mkdirSync(SHOTS,{recursive:true});
const srv=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(fs.readFileSync(path.join(ROOT,'control-cobro-app.html')));}).listen(8893);
let fallas=0;const ok=(n,c,x)=>{console.log((c?'✅ ':'❌ ')+n+(c||x===undefined?'':'  → '+JSON.stringify(x)));if(!c)fallas++;};
const hoy=new Date().toLocaleDateString('en-CA');
const L=(c,d,q,p)=>({c,d,q,p,x:0,m:''});
const nota=(nro,cliente,tot)=>({nro,fecha:hoy,hora:'08:00',cliente,codigo_cliente:'10',vendedor:'lesli',vendedor_id:48,total:tot,lineas:1,envases:[],detalle:[L('05','----coca cola 1lt 12ud',tot/72,72)],estado:'pendiente',anulada:false,regresada:false,pospuesta_hasta:null,monica_cambio:false});
(async()=>{
  const db=nube.nueva();
  db.tablas.pendientes_entrega.push(nota(23535,'MARLENY CUEVAS',1152),nota(23536,'DORCAS ZELADA',288),nota(23540,'TIENDA LA BENDICION',216),nota(23541,'BLANCA LOL',144));
  db.tablas.puente.push({id:'facturacion',latido:1});
  const b=await chromium.launch({executablePath:process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
  const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await nube.conectar(p,db);await p.goto('http://localhost:8893/',{waitUntil:'load'});await p.waitForTimeout(1000);await nube.entrar(p);
  // Viaje de Pedro preparando, con 2 notas, y en "anotar" (como la foto de César)
  await p.evaluate(async()=>{await peCargar();PE.sel=new Set([23535,23536]);await peAsignar('Pedro');const v=viajes.find(x=>x.rutero==='Pedro');volverAnotar(v.id);abrirVendedor('Pedro');});
  await p.waitForTimeout(700);
  const vid=await p.evaluate(()=>viajes.find(x=>x.rutero==='Pedro').id);
  ok('Viaje preparando con la barra Cliente · Q · +', await p.isVisible('#in-nom-'+vid)&&await p.isVisible('.anotaadd'));
  await p.click('.anotaadd');await p.waitForTimeout(300);
  ok('El + sin datos pregunta: "Agregar pedido"', (await p.textContent('#modalRecibeBody .pm-cab b'))==='Agregar pedido');
  const ops=await p.$$eval('#modalRecibeBody .pm-op .pm-tx',a=>a.map(x=>x.textContent.trim().replace(/\s+/g,' ')));
  ok('Opciones: De Por entregar (2 notas pendientes) · Manual', JSON.stringify(ops)===JSON.stringify(['De Por entregar2 notas pendientes','ManualCliente y monto']),ops);
  await p.screenshot({path:SHOTS+'/ag1-opciones.png'});
  await p.click('.pm-op:has-text("De Por entregar")');await p.waitForTimeout(700);
  ok('Se abre Por entregar con "Agregar a Pedro · Viaje 1"', (await p.textContent('.pe-para')).includes('Agregar a Pedro · Viaje 1'));
  await p.click('.pe-card:has-text("BENDICION")');await p.waitForTimeout(300);
  ok('Abajo dice "Agregar" (no el + de escoger rutero, ni "No va")', await p.isVisible('.pe-agv')&&!(await p.isVisible('.pe-flota .pe-mas'))&&!(await p.isVisible('.pe-novaf')));
  await p.screenshot({path:SHOTS+'/ag2-por-entregar.png'});
  await p.click('.pe-agv');await p.waitForTimeout(1500);
  const v1=await p.evaluate(()=>{const v=viajes.find(x=>x.rutero==='Pedro');return {id:v.id,ped:v.pedidos.map(x=>x.fac||x.nombre),listos:v.pedidosListos,n:viajes.filter(x=>x.rutero==='Pedro').length};});
  ok('Se agregó al MISMO viaje (sin crear otro) y sigue en anotar', v1.id===vid&&v1.n===1&&JSON.stringify(v1.ped)==='[23535,23536,23540]'&&v1.listos===false,v1);
  ok('En la nube la nota quedó asignada a ese viaje', (()=>{const f=db.tablas.pendientes_entrega.find(x=>x.nro===23540);return f.estado==='asignada'&&f.rutero==='Pedro';})());
  ok('Se cerró Por entregar y se ve el viaje', !(await p.isVisible('.pe-cab'))&&await p.isVisible('#viaje-'+vid));
  await p.screenshot({path:SHOTS+'/ag3-agregada.png'});
  // Manual por el menú
  await p.click('.anotaadd');await p.waitForTimeout(300);await p.click('.pm-op:has-text("Manual")');await p.waitForTimeout(300);
  ok('Manual: se cierra el menú y queda listo para escribir el cliente', !(await p.isVisible('#modalRecibe.open'))&&await p.evaluate(v=>document.activeElement&&document.activeElement.id==='in-nom-'+v,vid));
  await p.fill('#in-nom-'+vid,'DON JUAN');await p.fill('#in-mon-'+vid,'55');await p.click('.anotaadd');await p.waitForTimeout(300);
  ok('Con cliente y monto escritos, el + agrega directo (como siempre)', !(await p.isVisible('#modalRecibe.open'))&&await p.evaluate(()=>viajes.find(x=>x.rutero==='Pedro').pedidos.some(x=>x.nombre==='DON JUAN'&&x.total===55)));
  await p.fill('#in-nom-'+vid,'SOLO NOMBRE');await p.click('.anotaadd');await p.waitForTimeout(300);
  ok('Solo nombre sin monto: avisa "Falta nombre o cantidad" (no abre el menú)', !(await p.isVisible('#modalRecibe.open'))&&(await p.textContent('#toast')).includes('Falta'));
  await p.fill('#in-nom-'+vid,'');
  // Regresar a Por entregar desde el pedido
  const pid=await p.evaluate(()=>viajes.find(x=>x.rutero==='Pedro').pedidos.find(x=>x.fac===23536).id);
  await p.click(`#viaje-${vid} .ped[data-pid="${pid}"]`);await p.waitForTimeout(300);
  ok('Al tocar la nota sale "Regresar a Por entregar"', await p.isVisible(`#pb-${vid}-${pid} .pb-reg`));
  await p.screenshot({path:SHOTS+'/ag4-regresar.png'});
  await p.click(`#pb-${vid}-${pid} .pb-reg`);await p.waitForTimeout(1000);
  ok('Regresó: sale del viaje y queda pendiente en la nube', !(await p.evaluate(()=>viajes.find(x=>x.rutero==='Pedro').pedidos.some(x=>x.fac===23536)))&&db.tablas.pendientes_entrega.find(x=>x.nro===23536).estado==='pendiente');
  ok('Aviso "Nota 23536 regresó a Por entregar"', (await p.textContent('#toast')).includes('Nota 23536 regresó a Por entregar'));
  ok('Deslizar: el botón de una nota de Monica dice "Regresar"; el manual dice "Eliminar"', await p.evaluate(()=>{const t=[...document.querySelectorAll('.peddel')].map(x=>x.textContent);return t.includes('Regresar')&&t.includes('Eliminar');}));
  // Por entregar normal sigue igual
  await p.evaluate(()=>peAbrir());await p.waitForTimeout(500);
  ok('Abriendo Por entregar normal: sin "Agregar a…"', !(await p.isVisible('.pe-para')));
  await p.click('.pe-card:has-text("DORCAS")');await p.waitForTimeout(200);
  ok('Normal: el + naranja y "No va"', await p.isVisible('.pe-flota .pe-mas')&&await p.isVisible('.pe-novaf'));
  await p.evaluate(()=>peCerrar());
  // Quitar el modo agregar desde el aviso
  await p.click('.anotaadd');await p.waitForTimeout(300);await p.click('.pm-op:has-text("De Por entregar")');await p.waitForTimeout(500);
  await p.click('.pe-para button');await p.waitForTimeout(200);await p.click('.pe-card:has-text("DORCAS")');await p.waitForTimeout(200);
  ok('"Quitar" vuelve a Por entregar normal', !(await p.isVisible('.pe-para'))&&await p.isVisible('.pe-flota .pe-mas'));
  await p.evaluate(()=>peCerrar());
  // Si el viaje salió mientras se escogía
  await p.click('.anotaadd');await p.waitForTimeout(300);await p.click('.pm-op:has-text("De Por entregar")');await p.waitForTimeout(500);
  await p.evaluate(v=>{const x=viajes.find(y=>y.id===v);x.entradaLista=true;},vid);
  await p.click('.pe-card:has-text("DORCAS")');await p.waitForTimeout(200);await p.click('.pe-agv');await p.waitForTimeout(600);
  ok('Si ese viaje ya salió: avisa y no la manda a otro lado', (await p.textContent('#toast')).includes('Ese viaje ya salió')&&db.tablas.pendientes_entrega.find(x=>x.nro===23536).estado==='pendiente');
  ok('Sin errores', !errs.length,errs);
  await b.close();srv.close();console.log(fallas?`\n${fallas} fallas`:'\nTodo bien');process.exit(fallas?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
