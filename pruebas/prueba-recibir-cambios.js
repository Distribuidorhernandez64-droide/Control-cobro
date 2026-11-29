// Recordatorio al recibir dinero si en Monica cambiaron notas después de salir (29/11/2026). Nube simulada.
const {chromium}=require('playwright-core');
const http=require('http'),fs=require('fs'),path=require('path');
const nube=require('./nube-simulada');
const ROOT=path.join(__dirname,'..'),SHOTS=path.join(__dirname,'capturas');fs.mkdirSync(SHOTS,{recursive:true});
const srv=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(fs.readFileSync(path.join(ROOT,'control-cobro-app.html')));}).listen(8894);
let fallas=0;const ok=(n,c,x)=>{console.log((c?'✅ ':'❌ ')+n+(c||x===undefined?'':'  → '+JSON.stringify(x)));if(!c)fallas++;};
const hoy=new Date().toLocaleDateString('en-CA');
const L=(c,d,q,p,m)=>({c,d,q,p,x:0,m:m||''});
const tot=det=>Math.round(det.reduce((s,l)=>s+l.q*l.p-(l.x||0),0)*100)/100;
const nota=(nro,cliente,det)=>({nro,fecha:hoy,hora:'08:00',cliente,codigo_cliente:'10',vendedor:'lesli',vendedor_id:48,total:tot(det),lineas:det.length,envases:[],detalle:det,estado:'pendiente',anulada:false,regresada:false,pospuesta_hasta:null,monica_cambio:false});
(async()=>{
  const db=nube.nueva();
  db.tablas.pendientes_entrega.push(
    nota(23001,'TIENDA MARIA JOSE',[L('05','----coca cola 1lt 12ud',3,72),L('333','----pepsi 1/2lt 24ud',1,85)]),
    nota(23002,'CLTE GCO. dorcas zelada',[L('023','---jugo de la granja 500ml 12ud',2,50)]),
    nota(23003,'DANIELA XIA',[L('05','----coca cola 1lt 12ud',1,72)]),
    nota(23004,'CLTE GCO. carmen santos',[L('748','Nachos diana 12ud',2,10.25)]),
    nota(23010,'TIENDA SIN CAMBIOS',[L('05','----coca cola 1lt 12ud',1,72)]));
  db.tablas.puente.push({id:'facturacion',latido:1});
  const b=await chromium.launch({executablePath:process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
  const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await nube.conectar(p,db);await p.goto('http://localhost:8894/',{waitUntil:'load'});await p.waitForTimeout(1000);await nube.entrar(p);
  await p.evaluate(async()=>{await peCargar();
    PE.sel=new Set([23001,23002,23003,23004]);await peAsignar('Milton');let v=viajes.find(x=>x.rutero==='Milton');await terminarPedidos(v.id,true);
    PE.sel=new Set([23010]);await peAsignar('Pedro');v=viajes.find(x=>x.rutero==='Pedro');await terminarPedidos(v.id,true);});
  await p.waitForTimeout(1200);
  const ahora=new Date().toISOString();
  const cam=(nro,o)=>Object.assign(db.tablas.pendientes_entrega.find(f=>f.nro===nro),{monica_cambio:true,monica_cambio_en:ahora},o);
  db.tablas.pendientes_entrega.forEach(f=>{if(!f.enviada_en)f.enviada_en=ahora;});
  cam(23001,{monica_detalle:[L('05','----coca cola 1lt 12ud',1,72),L('333','----pepsi 1/2lt 24ud',1,85),L('900','---agua pura bolsa',2,12)],monica_total:72+85+24});   // −2 coca, +2 agua
  cam(23002,{monica_detalle:[],monica_total:0,monica_anulada:true});                                                                   // anulada
  cam(23004,{monica_detalle:[L('748','Nachos diana 12ud',2,10.25)],monica_total:20.5});                                                 // solo la abrieron
  await p.evaluate(()=>peCargar());await p.waitForTimeout(800);
  await p.evaluate(()=>abrirVendedor('Milton'));await p.waitForTimeout(400);
  await p.click('#rec-'+await p.evaluate(()=>viajes.find(x=>x.rutero==='Milton').id));await p.waitForTimeout(400);
  ok('Sale la ventana "Cambios después de la salida"', (await p.textContent('#modalRecibeBody .rdm-tit'))==='Cambios después de la salida');
  const notas=await p.$$eval('.rdm-n',a=>a.map(n=>[...n.querySelectorAll('.rdm-c, .rdm-l')].map(x=>[...x.childNodes].map(c=>c.textContent.trim()).filter(Boolean).join(' ')).join(' | ')));
  ok('MARIA JOSE: Eliminado −2 coca · Agregado +2 agua; dorcas: anulada', JSON.stringify(notas)===JSON.stringify(['TIENDA MARIA JOSE Nota 23001 | Eliminado −2 coca cola 1lt 12ud −Q144.00 | Agregado +2 agua pura bolsa +Q24.00','CLTE GCO. dorcas zelada Nota 23002 | Nota anulada Q100.00']),notas);
  ok('No sale la nota que solo abrieron ni las que no cambiaron', !(await p.textContent('.rdm-lista')).includes('carmen')&&!(await p.textContent('.rdm-lista')).includes('DANIELA'));
  ok('Solo un botón: Aceptar', (await p.$$eval('#modalRecibeBody button',a=>a.map(x=>x.textContent)))+''==='Aceptar');
  await p.screenshot({path:SHOTS+'/rb1-recordatorio.png'});
  await p.click('.rdm-ok');await p.waitForTimeout(300);
  ok('Con Ok sigue a "Recibió el dinero:"', (await p.textContent('#modalRecibeBody')).includes('Recibió el dinero:')&&!(await p.$('#modalRecibeBody.rdm-card')));
  await p.screenshot({path:SHOTS+'/rb2-quien.png'});
  await p.click('#modalRecibeBody button:has-text("César")');await p.waitForTimeout(1500);
  ok('Recibido y guardado como siempre', await p.evaluate(()=>{const v=viajes.find(x=>x.rutero==='Milton');return v.cerrado&&v.recibidoPor==='César';}));
  // Ruta sin cambios: directo a quién recibió
  await p.evaluate(()=>abrirVendedor('Pedro'));await p.waitForTimeout(400);
  await p.click('#rec-'+await p.evaluate(()=>viajes.find(x=>x.rutero==='Pedro').id));await p.waitForTimeout(400);
  ok('Ruta sin cambios en Monica: va directo a "Recibió el dinero:"', (await p.textContent('#modalRecibeBody')).includes('Recibió el dinero:')&&!(await p.$('.rdm-tit')));
  ok('Sin errores', !errs.length,errs);
  await b.close();srv.close();console.log(fallas?`\n${fallas} fallas`:'\nTodo bien');process.exit(fallas?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
