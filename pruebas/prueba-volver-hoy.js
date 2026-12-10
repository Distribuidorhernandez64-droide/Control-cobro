// "Volver a hoy" después de ver un día anterior, y app abierta de un día para otro (10/12/2026). Nube simulada.
const {chromium}=require('playwright-core');
const http=require('http'),fs=require('fs'),path=require('path');
const nube=require('./nube-simulada');
const ROOT=path.join(__dirname,'..');
const srv=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(fs.readFileSync(path.join(ROOT,'control-cobro-app.html')));}).listen(8892);
let fallas=0;const ok=(n,c,x)=>{console.log((c?'✅ ':'❌ ')+n+(c||x===undefined?'':'  → '+JSON.stringify(x)));if(!c)fallas++;};
const dia=off=>{const d=new Date();d.setDate(d.getDate()+off);return d.toLocaleDateString('en-CA');};
const HOY=dia(0),AYER=dia(-1);
const viajeAyer=(id,rutero,cerrado)=>({id,uid:'u'+id,rutero,cerrado,entradaLista:true,pedidosListos:true,horaSalida:AYER+'T19:05:00',envases:'',envOk:false,
  pedidos:[{id:id*10,nombre:'Cliente '+rutero,total:cerrado?154:213.75,estado:'pagado',devolucion:0,descuento:0,vuelto:0}],mod:1});
(async()=>{
  const db=nube.nueva();
  db.tablas.dias.push({fecha:AYER,estado:{ruteros:['Keny','Milton'],viajes:[viajeAyer(1,'Keny',false),viajeAyer(2,'Milton',true)],auditoria:[],idv:3,idp:30,cargas:[]}});
  db.tablas.puente.push({id:'facturacion',latido:1});
  const b=await chromium.launch({executablePath:process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
  const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await nube.conectar(p,db);await p.goto('http://localhost:8892/',{waitUntil:'load'});await p.waitForTimeout(1000);await nube.entrar(p);
  ok('Hoy sin datos: sin ruteros ni viajes', await p.evaluate(()=>viajes.length===0&&ruteros.length===0));
  await p.evaluate(d=>verDia(d),AYER);await p.waitForTimeout(600);
  ok('Viendo ayer: Keny en ruta y Milton', await p.evaluate(()=>viajes.length===2&&modoLectura&&document.getElementById('bannerHist').style.display==='block'));
  await p.click('#bannerHist span');await p.waitForTimeout(800);
  const st=await p.evaluate(()=>({v:viajes.length,r:ruteros.length,ml:modoLectura,ban:document.getElementById('bannerHist').style.display,txt:document.getElementById('zona')?document.getElementById('zona').textContent:document.body.textContent}));
  ok('Volver a hoy: ya no aparece lo de ayer', st.v===0&&st.r===0&&!st.ml&&st.ban==='none',st);
  ok('No aparece Keny en la pantalla de hoy', !/Keny/.test(st.txt));
  // Algo que guarde hoy no debe llevar lo de ayer
  await p.evaluate(async()=>{await guardarAhora('prueba');});await p.waitForTimeout(300);
  const hoyNube=db.tablas.dias.find(x=>x.fecha===HOY);
  ok('En la nube, hoy no tiene los viajes de ayer', !hoyNube||!(hoyNube.estado.viajes||[]).some(v=>v.uid==='u1'||v.uid==='u2'),hoyNube&&hoyNube.estado.viajes);
  ok('Ayer sigue intacto en la nube', db.tablas.dias.find(x=>x.fecha===AYER).estado.viajes.length===2);
  // Con datos de hoy: volver a hoy los muestra
  db.tablas.dias=db.tablas.dias.filter(x=>x.fecha!==HOY);
  db.tablas.dias.push({fecha:HOY,estado:{ruteros:['Pedro'],viajes:[Object.assign(viajeAyer(5,'Pedro',false),{uid:'uh5'})],auditoria:[],idv:6,idp:60,cargas:[]}});
  await p.evaluate(d=>verDia(d),AYER);await p.waitForTimeout(500);
  await p.click('#bannerHist span');await p.waitForTimeout(800);
  ok('Con datos de hoy: aparece Pedro (hoy) y no Keny (ayer)', await p.evaluate(()=>viajes.length===1&&viajes[0].rutero==='Pedro'&&ruteros.join()==='Pedro'));
  // Sin internet al volver: se queda viendo el día anterior en solo lectura (no mezcla)
  await p.evaluate(d=>verDia(d),AYER);await p.waitForTimeout(500);
  await p.route('**/rest/v1/dias**',r=>r.abort());
  await p.click('#bannerHist span');await p.waitForTimeout(800);
  await p.waitForFunction(()=>(document.getElementById('toast').textContent||'').includes('No se pudo cargar hoy'),null,{timeout:15000}).catch(()=>{});
  ok('Sin internet: sigue en solo lectura con el aviso, sin mezclar', await p.evaluate(()=>modoLectura&&document.getElementById('bannerHist').style.display==='block'&&(document.getElementById('toast').textContent||'').includes('No se pudo cargar hoy')));
  await p.unroute('**/rest/v1/dias**');
  ok('Sin errores', !errs.length,errs);
  await ctx.close();
  // App abierta de un día para otro: al volver a verla se recarga en el día nuevo
  const ctx2=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const p2=await ctx2.newPage();
  const ayerNoche=new Date();ayerNoche.setDate(ayerNoche.getDate()-1);ayerNoche.setHours(23,58,0,0);
  await p2.clock.install({time:ayerNoche});
  await nube.conectar(p2,db);await p2.goto('http://localhost:8892/',{waitUntil:'load'});await p2.waitForTimeout(1500);await nube.entrar(p2);
  ok('Abierta anoche: trabaja en el día de ayer', await p2.evaluate(a=>HOY===a,AYER));
  let recargo=false;p2.on('framenavigated',f=>{if(f===p2.mainFrame())recargo=true;});
  await p2.clock.fastForward('05:00');
  await p2.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await p2.waitForTimeout(2500);
  ok('Al pasar la medianoche y verla otra vez, se recarga', recargo);
  ok('Después de recargar trabaja en el día nuevo', await p2.evaluate(h=>HOY===h,HOY).catch(()=>false));
  await b.close();srv.close();console.log(fallas?`\n${fallas} fallas`:'\nTodo bien');process.exit(fallas?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
