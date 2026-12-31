// Hoja de carga: dos cargas al mismo viaje (César, 31/12/2026). Las marcas de la segunda se suman a la primera.
// Datos inventados. Incluye una Coca Zero que se quita en Monica antes de enviar.
const {chromium}=require('playwright-core');
const http=require('http'),fs=require('fs'),path=require('path');
const nube=require('./nube-simulada');
const ROOT=path.join(__dirname,'..'),SHOTS=path.join(__dirname,'capturas');fs.mkdirSync(SHOTS,{recursive:true});
const JSPDF=process.env.JSPDF||require.resolve('jspdf/dist/jspdf.umd.min.js');
const srv=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(fs.readFileSync(process.env.APP||path.join(ROOT,'control-cobro-app.html')));}).listen(8898);
let fallas=0;const ok=(n,c,extra)=>{console.log((c?'✅ ':'❌ ')+n+(c||extra===undefined?'':'  → '+JSON.stringify(extra)));if(!c)fallas++;};
const hoy=new Date().toLocaleDateString('en-CA');
const L=(c,d,q,p)=>({c,d:'---'+d,q,p,x:0,m:''});
const tot=det=>Math.round(det.reduce((s,l)=>s+l.q*l.p,0)*100)/100;
const nota=(nro,cliente,det)=>({nro,fecha:hoy,hora:'08:00',cliente,codigo_cliente:'10',vendedor:'lesli',vendedor_id:48,total:tot(det),lineas:det.length,envases:[],detalle:det,
  estado:'pendiente',anulada:false,regresada:false,pospuesta_hasta:null,monica_cambio:false});
(async()=>{
  const db=nube.nueva();
  db.tablas.pendientes_entrega.push(
    nota(101,'CLIENTE 1',[L('333','pepsi 1/2lt 24ud',.5,85),L('10','raptor lata 473ml 24ud',1,121)]),
    nota(102,'CLIENTE 2',[L('05','coca cola 1lt 12ud',1,72),L('176','coca retornable 1x8',1,82)]),
    nota(103,'CLIENTE 3',[L('09','coca cola lata 24ud',1,115),L('023','jugos pulp 250ml manzana 24ud',.5,54),L('032','jugos pulp 250ml melocoton 24ud',.5,54)]),
    nota(104,'CLIENTE 4',[L('332','pepsi 1 1/4lt 12ud',2,64.5),L('05','coca cola 1lt 12ud',2,72),L('176','coca retornable 1x8',2,82),L('01','coca-cola 12onz 24ud',2,82),
      L('333','pepsi 1/2lt 24ud',1,85),L('08','coca cola 2.5lt 6ud',1,102.5),L('331','pepsi 3lt pack 6ud',1,86)]),
    nota(105,'CLIENTE 5',[L('335','coca cola 450ml 12ud',1,58.5),L('057','jugo de la granja 500ml 12ud',1,75),L('310','refresco boopi dif sabores 48ud',1,19.5),L('403','te frio del monte 450ml 24 ud',1,130)]),
    nota(106,'CLIENTE 6',[L('08','coca cola 2.5lt 6ud',.5,102.5),L('zero','coca zero 600ml 12ud',.5,70)]),
    nota(107,'CLIENTE 7',[L('08','coca cola 2.5lt 6ud',1,102.5)]));
  db.tablas.puente.push({id:'facturacion',latido:1});
  const br=await chromium.launch({executablePath:process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
  const aparato=async(usr,clave)=>{const ctx=await br.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
    const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
    await nube.conectar(p,db,{jspdf:JSPDF});await p.goto('http://localhost:8898/',{waitUntil:'load'});await p.waitForTimeout(1200);
    await nube.entrar(p,usr,clave);await p.evaluate(()=>{try{cerrarModalPk();}catch(e){}peCargar();});await p.waitForTimeout(500);return p;};
  const p=await aparato();
  // Empieza una carga con esas notas, marca (todo menos lo que se diga) y la manda a Rutero A
  const cargar=async(nros,menos=[],antes)=>{
    await p.evaluate(n=>{PE.consNros=n;PE.vista=null;cgEmpezar();},nros);await p.waitForTimeout(300);
    await p.evaluate(menos=>{for(const r of cgDatos(cgActual()).filas.slice()){if(menos.includes(r.k))continue;const i=CG.filas.findIndex(x=>x.k===r.k);cgTap(i);}},menos);
    await p.waitForTimeout(1500);if(antes)await antes();
    await p.evaluate(async()=>{const c=cgActual(),n=c.nros.slice();peVerCerrar();PE.sel=new Set(n);await peAsignar('Rutero A');});await p.waitForTimeout(1500);};
  const est=pg=>pg.evaluate(()=>{const v=viajes.find(x=>x.rutero==='Rutero A'),c=cgDeViaje(v),D=cgDatos(c);
    return {notas:D.nros.length,sin:D.filas.filter(r=>!r.o.mk).map(r=>r.k),mal:D.filas.filter(r=>r.o.mk&&r.o.s!=='ok').map(r=>r.k+':'+r.o.s+':'+cgSubTxt(r)),marc:D.marc,tot:D.tot,q08:c.m['08']&&c.m['08'].q,id:c.id,pb:!!cgProblemas(c)};});
  await cargar([101,102,103,104]);
  let e=await est(p);const id1=e.id;
  ok('Primera carga: todo marcado', !e.pb&&e.sin.length===0,e);
  let idC2;
  await cargar([105,106],['zero'],async()=>{idC2=await p.evaluate(()=>cgActual().id);});
  e=await est(p);
  ok('Segunda carga al mismo viaje: una sola hoja con las 6 notas', e.notas===6&&e.id===id1,e);
  ok('Solo falta la Coca Zero; lo de las dos cargas sigue marcado', JSON.stringify(e.sin)==='["zero"]'&&e.mal.length===0,e);
  ok('Coca 2.5 (en las dos cargas): 1 + 0.5 = 1.5 en el carro', e.q08===1.5,e.q08);
  const n=db.tablas.pendientes_entrega.find(f=>f.nro===106);n.detalle=n.detalle.filter(l=>l.c!=='zero');n.total=tot(n.detalle);
  await p.evaluate(()=>peCargar());await p.waitForTimeout(700);e=await est(p);
  ok('Quitan la Coca Zero en Monica: todo cuadra', !e.pb&&e.marc===e.tot,e);
  ok('Quien tenía abierta la segunda hoja ve la del viaje', await p.evaluate(x=>{CG.id=x;return cgActual().id;},idC2)===id1);
  await p.evaluate(id=>cgAbrir(id),id1);await p.waitForTimeout(500);
  ok('Hoja: "Todo cargado", sin aviso azul', (await p.textContent('#peVista .cg-pf'))==='Todo cargado'&&!(await p.isVisible('#peVista .cg-av')));
  await p.screenshot({path:SHOTS+'/dc1-hoja.png'});await p.evaluate(()=>peVerCerrar());
  const t=await aparato('tienda','clave-tienda');e=await est(t);
  ok('El otro teléfono ve lo mismo', !e.pb&&e.id===id1&&e.marc===e.tot,e);
  // Una nota que se quita del viaje y se vuelve a cargar no cuenta doble
  const dob=await p.evaluate(()=>cgSumaMarca({q:3,t:1,n:'x',br:{1:1,2:2}},{q:2,t:5,n:'x',br:{2:2}}).q);
  ok('Nota repetida en las dos cargas: no se suma dos veces (3, no 5)', dob===3,dob);
  const par=await p.evaluate(()=>{const m=cgSumaMarca({q:1,t:1,n:'x',br:{1:2}},{q:1,t:5,n:'x',br:{2:1}});const o=cgEst({m:{x:m}},'x',{1:2,2:1},new Set(['1','2']));return o.s+o.carro+'/'+o.need;});
  ok('Lo que se fue incompleto sigue avisando (2 de 3)', par==='pa2/3',par);
  // Enviar: sin aviso de carga
  await p.evaluate(async()=>{const v=viajes.find(x=>x.rutero==='Rutero A');await terminarPedidos(v.id,true);});await p.waitForTimeout(1500);
  const s=await p.evaluate(()=>{const v=viajes.find(x=>x.rutero==='Rutero A');return {env:v.entradaLista,chip:cgChipViaje(v),au:auditoria.find(a=>/^Salió/.test(a.detalle||''))};});
  ok('Enviar ruta: sale directo, sin "Revisá la carga" ni "Carga no cuadra"', s.env&&s.chip==='',s);
  ok('Queda registrado todo marcado', /: (\d+) de \1 marcados$/.test(s.au&&s.au.detalle),s.au);
  // Después de salir, otra carga al mismo rutero es un viaje nuevo, aparte
  await cargar([107]);
  const v2=await p.evaluate(()=>{const l=viajes.filter(x=>x.rutero==='Rutero A');return {n:l.length,dist:cgDeViaje(l[0]).id!==cgDeViaje(l[1]).id,q:cgDeViaje(l[1]).m['08'].q};});
  ok('Con la ruta ya enviada: viaje nuevo con su propia carga', v2.n===2&&v2.dist&&v2.q===1,v2);
  // Ruta enviada que se abre para corregir y se le agrega otra carga
  db.tablas.pendientes_entrega.push(nota(108,'CLIENTE 8',[L('08','coca cola 2.5lt 6ud',2,102.5),L('10','raptor lata 473ml 24ud',1,121)]));
  await p.evaluate(async()=>{const v=viajes.filter(x=>x.rutero==='Rutero A')[1];await terminarPedidos(v.id,true);});await p.waitForTimeout(1500);
  await p.evaluate(()=>{reabrirEntrada(viajes.filter(x=>x.rutero==='Rutero A')[1].id);return peCargar();});await p.waitForTimeout(700);
  await cargar([108]);
  await p.evaluate(()=>cgAbrir(cgDeViaje(viajes.filter(x=>x.rutero==='Rutero A')[1]).id));await p.waitForTimeout(1200);   // al abrirla lee las notas que ya salieron
  const rc=await p.evaluate(()=>{const v=viajes.filter(x=>x.rutero==='Rutero A')[1],c=cgDeViaje(v);return {n:v.pedidos.length,q:c.m['08'].q,pb:!!cgProblemas(c),fin:!!c.fin};});
  ok('Ruta corregida con otra carga: 1 + 2 = 3 y cuadra', rc.n===2&&rc.q===3&&!rc.pb&&!rc.fin,rc);
  ok('Sin errores en la página', !p.errs.length&&!t.errs.length,[p.errs,t.errs]);
  await br.close();srv.close();console.log(fallas?`\n${fallas} fallas`:'\nTodo bien');process.exit(fallas?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
