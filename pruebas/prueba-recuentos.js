// Recuentos ⚙️ (16/12/2026): los mismos de Facturación rápida, desde Cobros. Corre el código REAL de la PC con un Monica
// de mentira. Uso: PC="/carpeta con monica_recuentos.py, monica_recuentos_cobros.py…" node prueba-recuentos.js
// npm i playwright-core @supabase/supabase-js@2.119.0 jspdf@2.5.1 ; python3 y pdftotext.
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');
const {chromium}=require('playwright-core'),nube=require('./nube-simulada');
const PC=process.env.PC;if(!PC){console.log('Falta PC=carpeta de los programas de la PC');process.exit(1);}
const EXE=['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'].find(p=>fs.existsSync(p));
const DIR=fs.mkdtempSync(path.join(os.tmpdir(),'rq-')),FOTOS=process.env.FOTOS||DIR;
const ok=(n,c,x)=>{console.log((c?'✅':'❌')+' '+n+(c||x===undefined?'':' → '+JSON.stringify(x)));if(!c)process.exitCode=1;};
const iso=d=>new Date(Date.now()-d*864e5).toLocaleDateString('en-CA'),HOY=iso(0),AYER=iso(1);
const L=(c,d,q,m,p,x)=>[c,d,q,m||'',p,x||0];
const mon={vendedores:[[44,'V4','edwin (san rafael)'],[41,'V1','silvia (quizache)']],notas:[
 {id:1,nro:101,vid:44,cliente:'TIENDA ROSITA',fecha:AYER,total:560,l:[L('05','----coca cola 1lt 12ud',4,'',90,8),L('20','---jugo pulpin 24ud',2,'1 manzana 1 melocoton',50),L('9','---huevo carton',1,'',30),L('7','arroz 1lb',8,'',10)]},
 {id:2,nro:102,vid:44,cliente:'JUAN <PEREZ>',fecha:HOY,total:95.5,l:[L('05','----coca cola 1lt 12ud',.5,'',90),L('30','---tiky vidrio 24ud',1,'',50.5)]},
 {id:3,nro:103,vid:44,cliente:'ANULADA',fecha:HOY,total:900,anulada:1,l:[L('05','----coca cola 1lt 12ud',9,'',100)]}]};
const guardarMon=()=>{const t=DIR+'/monica.json';fs.writeFileSync(t+'.x',JSON.stringify(mon));fs.renameSync(t+'.x',t);};guardarMon();
const reg=()=>JSON.parse(fs.readFileSync(DIR+'/recuentos.json','utf8'));
(async()=>{
 const HTML=fs.readFileSync(path.join(__dirname,'..','control-cobro-app.html'),'utf8'),db=nube.nueva();let sec=0;
 // puerta de la PC a la misma nube en memoria (Postgres pone id, estado y creado_en solo)
 const T=db.tablas,push=T.reportes_pedidos.push.bind(T.reportes_pedidos);T.reportes_pedidos.push=f=>push(Object.assign(f,{id:++sec,estado:'pedido',creado_en:new Date().toISOString()}));
 const srv=http.createServer((q,r)=>{if(q.url==='/'){r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return r.end(HTML);}
  let b='';q.on('data',x=>b+=x);q.on('end',()=>{const u=new URL('http://x'+q.url),t=u.pathname.slice(1),c=b?JSON.parse(b):null,id=u.searchParams.get('id');let out='';if(!T[t]){r.writeHead(404);return r.end();}
   if(q.method==='GET')out=T[t].filter(f=>f.estado==='pedido');
   else if(q.method==='POST'){const e=T[t].find(x=>x.id===c[0].id);e?Object.assign(e,c[0]):T[t].push(c[0]);}
   else if(id){const f=T[t].find(x=>'eq.'+x.id===id);if(f)Object.assign(f,c);}
   r.end(out?JSON.stringify(out):'');});}).listen(0);
 await new Promise(r=>srv.on('listening',r));const PUERTO=srv.address().port;
 let py=null;const prender=()=>{py=cp.spawn('python3',['-B',__dirname+'/pc-recuentos.py',PC,DIR,PUERTO],{stdio:['ignore','pipe','pipe']});py.stdout.on('data',()=>{});py.stderr.on('data',d=>console.log('PC:',d.toString()));};prender();
 const b=await chromium.launch({executablePath:EXE,args:['--no-proxy-server']});
 const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true,acceptDownloads:true});
 const p=await ctx.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
 await nube.conectar(p,db,{jspdf:require.resolve('jspdf/dist/jspdf.umd.min.js')});
 await p.goto(`http://localhost:${PUERTO}/`);await nube.entrar(p);
 const foto=n=>p.screenshot({path:FOTOS+'/rq-'+n+'.png'}),txt=s=>p.innerText(s),hasta=(f,a)=>p.waitForFunction(f,a,{timeout:15000});
 const pdfTxt=async f=>{const d=await f;const r=DIR+'/'+Date.now()+'.pdf';await d.saveAs(r);return {n:d.suggestedFilename(),t:cp.execSync(`pdftotext -layout "${r}" -`).toString()};};
 ok('Sin recuentos abiertos no hay número en el engranaje',!(await p.isVisible('#rqBadge')));
 await p.click('#btnRep');await p.waitForTimeout(300);await foto('0-reportes');
 await p.click('.rp-rq');await hasta(()=>/No hay recuentos abiertos/.test(document.getElementById('rqPanel').innerText));
 // nuevo
 await p.click('.rq-nuevo');await hasta(()=>document.querySelectorAll('#rqVen option').length===3);
 await p.click('#rqBtn');ok('Pide escoger vendedor',/Escogé el vendedor/.test(await txt('#rqEst')));
 await p.selectOption('#rqVen','41');await p.click('#rqBtn');await hasta(()=>/no tiene notas/.test(document.getElementById('rqEst').textContent));ok('Vendedor sin notas: lo dice',true);
 await p.selectOption('#rqVen','44');await p.fill('#rqDe',AYER);await foto('1-nuevo');await p.click('#rqBtn');await hasta(()=>document.getElementById('rqPdfB'));
 let c=await txt('#rqCuerpo');await foto('2-completo');
 ok('Completo: 3 productos con guiones, sin huevos ni arroz ni anuladas',/4\.50/.test(c)&&/coca cola 1lt/.test(c)&&/1 manzana 1 melocoton/.test(c)&&/tiky/.test(c)&&!/huevo|arroz/.test(c)&&/· 3\b/.test(c),c);
 ok('Monto, descuento, neto y venta total',/555\.50/.test(c)&&/−8\.00/.test(c)&&/547\.50/.test(c)&&/Q655\.50/.test(c)&&/4 cajas × Q2\.00 c\/u/.test(c),c);
 ok('Ver no guarda nada',!fs.existsSync(DIR+'/recuentos.json')&&await txt('#rqPdfB')==='PDF y guardar Recuento 1');
 let w=p.waitForEvent('download');await p.click('#rqPdfB');let d=await pdfTxt(w);
 ok('PDF del Recuento 1 con su nombre',/^Rec\. 1 edwin san rafael .*\.pdf$/.test(d.n)&&/Recuento 1/.test(d.t)&&/655\.50/.test(d.t)&&/DISTRIBUIDORA HERNANDEZ/.test(d.t),d.n);
 ok('Quedó guardado en la PC',reg().length===1&&reg()[0].n===1&&reg()[0].docs.length===2&&reg()[0].docs[0].lineas.length===4);
 await p.waitForTimeout(3500);ok('Copia del PDF en la carpeta Recuentos de la PC',fs.readdirSync(DIR+'/Recuentos').join()===d.n,fs.readdirSync(DIR+'/Recuentos'));
 ok('El PDF no se queda ocupando espacio en la nube',!T.reportes_pedidos.some(f=>f.datos&&f.datos.b64));
 w=p.waitForEvent('download');await p.click('#rqPdfB');await w;ok('Volver a sacar el PDF no crea otro',reg().length===1);
 // cambia Monica con el recuento a la vista
 mon.notas[0].l[0][2]=3;mon.notas[0].total=470;mon.notas[0].l[1][3]='2 manzana';mon.notas.push({id:4,nro:104,vid:44,cliente:'TIENDA NUEVA',fecha:HOY,total:200,l:[L('30','---tiky vidrio 24ud',3,'',50),L('44','---agua pura 24ud',2,'',25)]});guardarMon();
 await p.evaluate(()=>rqCargar());await p.waitForTimeout(2500);await p.evaluate(()=>rqCargar());
 await hasta(()=>document.querySelector('#rqPanel .rq-av'));c=await txt('#rqCuerpo');await foto('3-cambios');
 ok('Con el recuento a la vista se actualiza solo y muestra qué cambió',/AGREGAR AL CARRO/i.test(c)&&/\+3\s+tiky/.test(c)&&/\+2\s+agua/.test(c)&&/BAJAR DEL CARRO/i.test(c)&&/−1\s+coca/.test(c)&&/CAMBIÓ EL SABOR/i.test(c),c);
 ok('Notas nuevas y modificadas',/Nuevas \(1\)\s*104 TIENDA NUEVA/.test(c)&&/Modificadas \(1\)\s*101/.test(c),c);
 ok('Número rojo en el engranaje',await p.evaluate(()=>document.getElementById('rqBadge').textContent==='1'));
 await p.click('#rqPanel .pe-cerrar');await p.waitForTimeout(200);await foto('4-lista');ok('El cuadro dice Hay cambios',/Hay cambios/.test(await txt('.rq-t')));
 await p.click('#rqPanel .al-cab [onclick="rqCerrar()"]');await p.waitForTimeout(200);await foto('5-numero');await p.evaluate(()=>rpCerrar());await foto('6-engranaje');
 // otro cambio con la app en la pantalla principal: avisa una sola vez
 mon.notas[3].l[1][2]=5;guardarMon();await p.waitForTimeout(2500);await p.evaluate(()=>rqCargar());await p.waitForTimeout(300);
 ok('Alarma al caer otro cambio',/Recuentos: cambios de edwin/.test(await p.textContent('#toast')));await foto('7-alarma');
 await p.evaluate(()=>{document.getElementById('toast').textContent='';return rqCargar();});ok('No repite la alarma del mismo cambio',(await p.textContent('#toast'))==='');
 // guardar el 2 desde Cambios
 await p.evaluate(()=>{rpAbrir();rqAbrir();});await p.waitForTimeout(2500);await p.click('.rq-t .rq-tx');await hasta(()=>document.getElementById('rqPdfB'));
 ok('Botón PDF y guardar Recuento 2',await txt('#rqPdfB')==='PDF y guardar Recuento 2');
 w=p.waitForEvent('download');await p.click('#rqPdfB');d=await pdfTxt(w);await p.waitForTimeout(4000);await foto('8-guardado2');
 ok('PDF de cambios',/^Rec\. 2 cambios/.test(d.n)&&/AGREGAR AL CARRO/.test(d.t)&&/\+5/.test(d.t)&&/Contra el Recuento 1/.test(d.t),d);
 ok('En la PC: Recuento 2 y sus dos PDF',reg().length===2&&reg()[1].sid===reg()[0].id&&fs.readdirSync(DIR+'/Recuentos').length===3,fs.readdirSync(DIR+'/Recuentos'));
 await p.waitForTimeout(2000);await p.evaluate(()=>rqCargar());ok('Al guardar se apaga el número',!(await p.evaluate(()=>document.getElementById('rqBadge').classList.contains('ver'))));
 // Recuento 3: se ven los pasos de antes
 mon.notas[1].anulada=1;guardarMon();await p.waitForTimeout(2500);await p.evaluate(()=>rqCargar());await hasta(()=>/Antes · Recuento 1 → 2/.test(document.getElementById('rqPanel').innerText));
 c=await txt('#rqCuerpo');ok('Anulada: baja del carro, "Ya no están" y los pasos de antes',/−0\.50\s+coca/.test(c)&&/Ya no están \(1\)\s*102/.test(c)&&/JUAN <PEREZ>/.test(c),c);await foto('9-recuento3');
 await p.click('.rq-tabs button:nth-child(2)');ok('Completo del 3',/coca cola/.test(await txt('#rqCuerpo')));
 await p.click('.rq-chips button:nth-child(1)');await p.waitForTimeout(200);ok('Se puede ver el Recuento 1 (sin borrar, no es el último)',/Q655\.50/.test(await txt('#rqCuerpo'))&&!(await p.isVisible('.rq-borra')));
 await p.click('.rq-chips button:nth-child(2)');await p.waitForTimeout(200);
 await p.click('.rq-borra');await p.waitForTimeout(150);ok('Borrar pide confirmar',/¿Borrar\?/.test(await txt('.rq-borra'))&&reg().length===2);await p.click('.rq-borra');
 await p.waitForTimeout(4500);ok('Borra solo el último y vuelve a comparar con el 1',reg().length===1&&await txt('#rqPdfB')==='PDF y guardar Recuento 2',await txt('#rqPanel'));
 // Monica falla
 mon.falla=1;guardarMon();await p.evaluate(()=>rqAtras());await p.waitForTimeout(3000);await p.evaluate(()=>rqCargar());await p.waitForTimeout(300);ok('Si Monica falla: No se pudo revisar',/No se pudo revisar/.test(await txt('.rq-t')));delete mon.falla;guardarMon();
 // cerrar
 await p.click('.rq-x');await p.waitForTimeout(150);ok('Cerrar pide confirmar',/¿Cerrar\?/.test(await txt('.rq-x'))&&!reg()[0].cerrado);await p.click('.rq-x');await hasta(()=>/No hay recuentos abiertos/.test(document.getElementById('rqPanel').innerText));
 ok('Cerrado en la PC',reg()[0].cerrado===true);
 await p.click('[aria-label="Historial de recuentos"]');await hasta(()=>document.querySelector('.rq-hi'));await foto('10-historial');await p.click('.rq-hi');await hasta(()=>document.getElementById('rqPdfB'));
 ok('Historial: se ve cerrado y solo PDF',/cerrado/.test(await txt('#rqPanel .al-sub'))&&await txt('#rqPdfB')==='PDF'&&!(await p.isVisible('.rq-borra')));
 await p.evaluate(()=>rqAtras());ok('Regresa al historial',await p.isVisible('.rq-hi'));
 // programa viejo en la PC y PC apagada
 py.kill();await p.waitForTimeout(300);
 const viejo=setInterval(()=>T.reportes_pedidos.forEach(f=>{if(f.estado==='pedido')Object.assign(f,{estado:'error',error:'Falta el código del producto'});}),200);
 await p.evaluate(()=>rqAtras());await p.evaluate(()=>rqRefrescar());ok('Si la PC tiene el programa viejo, lo dice',/Falta reiniciar Facturación rápida/.test(await txt('#rqEst')));clearInterval(viejo);
 if(process.env.LENTA){await p.evaluate(()=>rqRefrescar());ok('PC apagada: avisa y cancela el pedido',/La PC no respondió/.test(await txt('#rqEst'))&&!T.reportes_pedidos.some(f=>f.estado==='pedido'));}
 await p.evaluate(()=>{rqCerrar();rpCerrar();});ok('Al cerrar todo se puede mover la pantalla',!(await p.evaluate(()=>document.body.classList.contains('pe-bloqueo'))));
 // el usuario regular no lo ve
 const q=await (await b.newContext({viewport:{width:390,height:844}})).newPage();await nube.conectar(q,db);await q.goto(`http://localhost:${PUERTO}/`);await nube.entrar(q,'tienda','clave-tienda');
 ok('El usuario regular no lo ve ni lo abre',!(await q.isVisible('#btnRep'))&&!(await q.evaluate(()=>{rqAbrir();return !!document.getElementById('rqPanel');})));
 ok('Sin errores de la página',!errs.length,errs);
 await b.close();srv.close();py.kill();process.exit();
})().catch(e=>{console.error('❌',e);process.exit(1);});
