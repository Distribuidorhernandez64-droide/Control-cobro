// 31/12/2026 — En la ruta que se arma, cada pedido dice si hay que echar empaque: blanca "Pendiente", amarilla "En proceso",
// verde "Listo"; si no lleva, nada. Sin "de Q…" (repetía el monto) ni "Preparando". Datos inventados, nube simulada.
const {chromium}=require('playwright-core');const http=require('http'),fs=require('fs'),path=require('path');const nube=require('./nube-simulada');
const SHOTS=path.join(__dirname,'capturas');fs.mkdirSync(SHOTS,{recursive:true});
const srv=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(fs.readFileSync(path.join(__dirname,'..','control-cobro-app.html')));}).listen(8893);
let fallas=0;const ok=(n,c,x)=>{console.log((c?'✅ ':'❌ ')+n+(c||x===undefined?'':'  → '+JSON.stringify(x)));if(!c)fallas++;};
const hoy=new Date().toLocaleDateString('en-CA');
const nota=(nro,cliente,total,emp)=>({nro,fecha:hoy,hora:'08:00',cliente,codigo_cliente:'10',vendedor:'ruta a',vendedor_id:48,total,lineas:1,envases:[],detalle:[{c:'x',d:'x',q:1,p:total,x:0,m:''}],estado:'pendiente',anulada:false,regresada:false,pospuesta_hasta:null,monica_cambio:false,emp_paso:emp});
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
  const db=nube.nueva();db.tablas.puente.push({id:'facturacion',latido:1});const T=db.tablas.pendientes_entrega;
  T.push(nota(90001,'TIENDA UNO',500.5,3),nota(90002,'TIENDA DOS',820,4),nota(90003,'TIENDA TRES',300.25,2),nota(90004,'TIENDA CUATRO CON NOMBRE LARGO DE PRUEBA',410,1),nota(90005,'TIENDA CINCO',95.75,null));
  const p=await (await b.newContext({viewport:{width:390,height:1000},deviceScaleFactor:2,isMobile:true,hasTouch:true})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await nube.conectar(p,db);await p.goto('http://localhost:8893/',{waitUntil:'load'});await p.waitForTimeout(1000);await nube.entrar(p);
  await p.evaluate(async()=>{await peCargar();[90001,90002,90003,90004,90005].forEach(n=>PE.sel.add(n));await peAsignar('Pedro');abrirVendedor('Pedro');});await p.waitForTimeout(1500);
  const et=()=>p.$$eval('.vcard.abierta .ped',a=>a.map(x=>{const e=x.querySelector('.ped-emp');return e?e.textContent:'';}));
  ok('Listo · nada · En proceso · Pendiente · sin datos',(await et()).join('|')==='Listo||En proceso|Pendiente|Empaque sin datos',await et());
  const tx=await p.innerText('.vcard.abierta');
  ok('Ya no dice "de Q…"',!/\bde Q/.test(tx));ok('Ya no dice "Preparando"',!/preparando/i.test(tx));ok('Sigue la nota y los pedidos',/Nota 90001/.test(tx)&&/5 pedidos/.test(tx));
  await p.screenshot({path:SHOTS+'/viaje-empaque.png'});
  T.find(f=>f.nro===90004).emp_paso=2;await p.evaluate(()=>peCargar());await p.waitForTimeout(700);
  ok('Al avanzar el empaque se actualiza solo, sin salir del viaje',(await et())[3]==='En proceso',await et());
  // Con ajuste, crédito o no entregado sí hay texto (después de salir)
  await p.evaluate(async()=>{const v=viajes.find(x=>x.rutero==='Pedro');await terminarPedidos(v.id,true,true);});await p.waitForTimeout(2300);
  ok('En la calle siguen las bolsitas, como iban al enviarla',(await et()).join('|')==='Listo||En proceso|En proceso|Empaque sin datos',await et());
  await p.screenshot({path:SHOTS+'/viaje-empaque-calle.png'});
  T.find(f=>f.nro===90004).emp_paso=1;db.log.length=0;await p.evaluate(()=>peCargar());await p.waitForTimeout(700);   // Empaque la quitó de su lista: la base diría "Pendiente"
  ok('Lo que salió a medias no regresa a Pendiente',(await et())[3]==='En proceso',await et());
  ok('En ruta: lo dice una sola vez',((await p.innerText('.vcard.abierta .vhead-open')).match(/en ruta/gi)||[]).length===1,await p.innerText('.vcard.abierta .vhead-open'));
  // Falla que encontró César el 31/12: enviada → Corregir → agregar un pedido → la bolsita ya no salía
  {const qs=db.log.map(decodeURIComponent).filter(x=>/emp_paso/.test(x)&&/nro=in/.test(x));ok('En la calle solo pregunta por la nota sin dato',qs.length===1&&/nro=in\.\(90005\)/.test(qs[0]),qs);}
  T.push(nota(90006,'TIENDA SEIS',60,4));
  await p.evaluate(()=>reabrirEntrada(viajes.find(x=>x.rutero==='Pedro').id));await p.waitForTimeout(900);
  ok('Al abrir la ruta para corregir, las bolsitas regresan',(await et()).join('|')==='Listo||En proceso|En proceso|Empaque sin datos',await et());
  await p.evaluate(async()=>{const v=viajes.find(x=>x.rutero==='Pedro');volverAnotar(v.id);PE.para={vid:v.id};PE.sel=new Set([90006]);await peAsignar('Pedro');});await p.waitForTimeout(900);
  await p.evaluate(()=>{const v=viajes.find(x=>x.rutero==='Pedro');v.pedidosListos=true;renderZona();});
  ok('Con el pedido agregado siguen las de antes, y el nuevo sin empaque no lleva',(await et()).join('|')==='Listo||En proceso|En proceso|Empaque sin datos|',await et());
  await p.screenshot({path:SHOTS+'/viaje-empaque-reabierta.png'});
  T.find(f=>f.nro===90003).emp_paso=3;await p.evaluate(()=>peCargar());await p.waitForTimeout(700);ok('Y se ponen al día solas',(await et())[2]==='Listo',await et());
  await p.evaluate(async()=>{const v=viajes.find(x=>x.rutero==='Pedro');await terminarPedidos(v.id,true,true);});await p.waitForTimeout(2300);
  await p.evaluate(()=>{const v=viajes.find(x=>x.rutero==='Pedro');v.pedidos[0].devolucion=50;v.pedidos[1].estado='credito';v.pedidos[2].estado='cancelado';renderZona();});
  const t2=await p.innerText('.vcard.abierta');ok('Devolución, crédito y no entregado se siguen viendo',/devolución Q50\.00/.test(t2)&&/a crédito/.test(t2)&&/no se entregó/.test(t2)&&/Q450\.50/.test(t2),t2);
  await p.screenshot({path:SHOTS+'/viaje-empaque-ruta.png'});
  const vacio=await p.evaluate(()=>{const v=viajes.find(x=>x.rutero==='Pedro');v.cerrado=true;v.recibidoPor='César';v.horaRecibido=new Date().toISOString();viajeAbierto=v.id;renderZona();return document.querySelectorAll('#zona .ped-emp').length+'/'+document.querySelectorAll('#zona .ped').length;});
  ok('Al recibir el dinero se quitan',vacio==='0/6',vacio);
  ok('Nada se sale de la pantalla',(await p.evaluate(()=>document.documentElement.scrollWidth))===390);ok('Sin errores',!errs.length,errs);
  await b.close();srv.close();console.log(fallas?fallas+' fallas':'Todo bien');process.exit(fallas?1:0);})().catch(e=>{console.log('❌',e.message);process.exit(1);});
