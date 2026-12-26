// 26/12/2026 — El dinero recibido en un teléfono sale solo en el otro (≈10 s), aunque ahí se esté armando otra ruta;
// si no cambió nada la pantalla no se vuelve a pintar, y mientras el dedo desliza tampoco ("temblor").
// Uso: node prueba-dia-al-dia.js   (HTML=/ruta/otra-version.html para comparar)
const {chromium}=require('playwright-core');
const http=require('http'),fs=require('fs'),path=require('path');
const nube=require('./nube-simulada');
const HTML=process.env.HTML||path.join(__dirname,'..','control-cobro-app.html');
const srv=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(fs.readFileSync(HTML));}).listen(8897);
let fallas=0;const ok=(n,c,x)=>{console.log((c?'✅ ':'❌ ')+n+(c||x===undefined?'':'  → '+JSON.stringify(x)));if(!c)fallas++;};
const hoy=new Date().toLocaleDateString('en-CA');
const nota=(nro,cliente,t)=>({nro,fecha:hoy,hora:'08:00',cliente,codigo_cliente:'10',vendedor:'lesli',vendedor_id:48,total:t,lineas:1,envases:[],detalle:[{c:'05',d:'----coca cola 1lt 12ud',q:1,p:t,x:0,m:''}],estado:'pendiente',anulada:false,regresada:false,pospuesta_hasta:null,monica_cambio:false,creado_en:new Date().toISOString()});
(async()=>{
  const db=nube.nueva();
  for(let i=0;i<40;i++)db.tablas.pendientes_entrega.push(nota(23000+i,'CLIENTE '+i,100+i));
  db.tablas.puente.push({id:'facturacion',latido:1});
  const b=await chromium.launch({executablePath:process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
  const abrir=async()=>{const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
    await nube.conectar(p,db);
    // Como la nube de verdad: la hora vuelve con +00:00 y los campos en otro orden
    await p.goto('http://localhost:8897/',{waitUntil:'load'});await p.waitForTimeout(1000);await nube.entrar(p);return p;};
  const comoNube=()=>{const d=db.tablas.dias[0];if(!d)return;d.actualizado_en=String(d.actualizado_en).replace(/Z$/,'+00:00');
    const vol=x=>Array.isArray(x)?x.map(vol):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,vol(x[k])])):x;d.estado=vol(d.estado);};
  const est=()=>db.tablas.dias[0].estado;
  const A=await abrir(),B=await abrir();   // A = César, B = quien recibe
  // B manda la ruta de Milton; A arma otra (sin enviar)
  await B.evaluate(async()=>{await peCargar();PE.sel=new Set([23000,23001]);await peAsignar('Milton');const v=viajes.find(x=>x.rutero==='Milton');await terminarPedidos(v.id,true);});
  await B.waitForTimeout(2500);comoNube();
  await A.evaluate(async()=>{await actualizarYa();});await A.waitForTimeout(500);
  await A.evaluate(async()=>{await peCargar();PE.sel=new Set([23002]);await peAsignar('Pedro');});
  await A.waitForTimeout(2500);comoNube();
  await A.evaluate(()=>abrirVendedor('Milton'));await A.waitForTimeout(500);
  ok('A ve la ruta de Milton en la calle', await A.evaluate(()=>{const v=viajes.find(x=>x.rutero==='Milton');return v.entradaLista&&!v.cerrado;}));
  ok('A está armando otra ruta', await A.evaluate(()=>viajes.some(v=>v.rutero==='Pedro'&&!v.entradaLista&&!v.cerrado)));
  const ef=()=>A.textContent('#tEfectivo');const antes=await ef();
  // ---- B recibe el dinero ----
  await B.evaluate(async()=>{await actualizarYa();const v=viajes.find(x=>x.rutero==='Milton');v.cerrado=true;v.horaRecibido=new Date().toISOString();v.recibidoPor='Lesli';tocar(v);await guardarAhora('DINERO RECIBIDO de Lesli');});
  comoNube();const t0=Date.now();let vio=null;
  while(Date.now()-t0<25000){if((await ef())!==antes){vio=(Date.now()-t0)/1000;break;}await A.waitForTimeout(200);}
  ok('El dinero recibido por B sale solo en A en menos de 12 s'+(vio?' ('+vio.toFixed(1)+' s)':''), vio!==null&&vio<12,{antes,ahora:await ef()});
  ok('A dice Q201.00 y la tarjeta "Recibido · Lesli"', (await ef())==='Q201.00'&&/Recibido[\s\S]*201\.00/i.test(await A.innerText('#zona'))&&/Lesli/.test(await A.innerText('#zona')),await ef());
  ok('La ruta que A estaba armando sigue igual', await A.evaluate(()=>{const v=viajes.find(x=>x.rutero==='Pedro');return !!v&&!v.entradaLista&&v.pedidos.length===1&&v.pedidos[0].total===102;}));

  // ---- Sin cambios: no se repinta y no se baja el día completo ----
  await A.evaluate(()=>{vistaDetalle=false;renderZona();window.__n=0;new MutationObserver(m=>{window.__n+=m.length;}).observe(document.getElementById('zona'),{childList:true,subtree:true});});
  db.log.length=0;await A.waitForTimeout(21500);
  ok('Lista de vendedores quieta: 0 repintadas en 21 s', await A.evaluate(()=>window.__n)===0,await A.evaluate(()=>window.__n));
  ok('Sin cambios no se baja el día completo', !db.log.some(l=>/GET dias.*select=estado/.test(l)),db.log.filter(l=>/dias/.test(l)));
  // Un guardado propio no hace bajar todo otra vez
  await A.evaluate(async()=>{const v=viajes.find(x=>x.rutero==='Pedro');tocar(v);await guardarAhora('prueba');});comoNube();
  db.log.length=0;await A.evaluate(()=>diaSinc());await A.waitForTimeout(500);
  ok('Después de guardar yo, no vuelvo a bajar lo mío', !db.log.some(l=>/GET dias.*select=estado/.test(l)));

  // ---- Por entregar ----
  await A.evaluate(()=>peAbrir());await A.waitForTimeout(900);
  await A.evaluate(()=>{document.getElementById('peLista').scrollTop=600;});await A.waitForTimeout(400);
  await A.evaluate(()=>{peRenderPanel();window.__c=document.querySelector('.pe-card');});
  await A.evaluate(()=>peCargar());await A.waitForTimeout(700);
  ok('Por entregar: sin cambios, las tarjetas son las mismas (no se redibujan)', await A.evaluate(()=>document.querySelector('.pe-card')===window.__c));
  // Llega un pedido nuevo mientras se desliza: espera a que se quede quieta
  db.tablas.pendientes_entrega.push(nota(23090,'CLIENTE NUEVO',55));
  await A.evaluate(async()=>{window.__fin=false;window.__cambioEnMov=false;const L=document.getElementById('peLista'),c0=document.querySelector('.pe-card');
    const t0=Date.now();const id=setInterval(()=>{if(Date.now()-t0>2500){clearInterval(id);window.__pos=L.scrollTop;window.__fin=true;return;}
      if(document.querySelector('.pe-card')!==c0)window.__cambioEnMov=true;L.scrollTop+=1;},16);
    setTimeout(()=>peCargar(),300);});
  await A.waitForFunction(()=>window.__fin);
  ok('Mientras se desliza no se redibuja', await A.evaluate(()=>!window.__cambioEnMov));
  await A.waitForTimeout(900);
  ok('Al quedarse quieta aparece el pedido nuevo, sin saltar', await A.evaluate(()=>!!document.querySelector('.pe-card[data-nro="23090"]')&&Math.abs(document.getElementById('peLista').scrollTop-window.__pos)<=1),
    await A.evaluate(()=>[!!document.querySelector('.pe-card[data-nro="23090"]'),document.getElementById('peLista').scrollTop,window.__pos]));
  await A.evaluate(()=>peCerrar());

  // ---- Escribiendo: no se borra lo escrito y al terminar aparece lo del otro ----
  await A.evaluate(()=>{selRutero='Pedro';vistaDetalle=true;const v=viajes.find(x=>x.rutero==='Pedro');v.pedidosListos=false;tocar(v);renderZona();});
  const pid=await A.evaluate(()=>viajes.find(x=>x.rutero==='Pedro').id);
  await A.fill('#in-nom-'+pid,'Doña Marta');
  await B.evaluate(async()=>{await actualizarYa();if(!ruteros.includes('Keny'))ruteros.push('Keny');viajes.push({id:nuevoId(),uid:uid(),rutero:'Keny',pedidos:[{id:nuevoId(),nombre:'X',total:50,estado:'pagado',devolucion:0,descuento:0,vuelto:0}],cerrado:true,entradaLista:true,pedidosListos:true,horaSalida:new Date().toISOString(),horaRecibido:new Date().toISOString(),recibidoPor:'César',mod:Date.now()});await guardarAhora('DINERO RECIBIDO de César');});
  comoNube();await A.evaluate(()=>peCargar());await A.waitForTimeout(1500);
  ok('Mientras escribo, lo escrito sigue ahí', await A.inputValue('#in-nom-'+pid)==='Doña Marta');
  await A.evaluate(()=>document.activeElement.blur());await A.waitForTimeout(2500);
  ok('Al soltar el teclado el efectivo ya cuenta lo de Keny (Q251.00) y no se borró lo escrito', (await ef())==='Q251.00'&&await A.inputValue('#in-nom-'+pid)==='Doña Marta',[await ef(),await A.inputValue('#in-nom-'+pid)]);

  // ---- El guardado siguiente de A no deshace nada ----
  await A.evaluate(async()=>{await guardarAhora('otra cosa');});
  ok('En la nube: Milton y Keny siguen recibidos y la ruta de Pedro está', ['Milton','Keny'].every(r=>est().viajes.find(v=>v.rutero===r).cerrado===true)&&est().viajes.some(v=>v.rutero==='Pedro'));
  // ---- A recibe un viaje mientras B guarda: sigue el candado del dinero ----
  await A.evaluate(()=>{const v=viajes.find(x=>x.rutero==='Pedro');v.pedidosListos=true;v.entradaLista=true;v.horaSalida=new Date().toISOString();tocar(v);renderZona();});
  await A.evaluate(async()=>{await guardarAhora('ruta enviada');});comoNube();
  await B.evaluate(()=>diaSinc());await B.waitForTimeout(500);
  const ref=await B.evaluate(()=>{window.__v=viajes.find(x=>x.rutero==='Pedro');return window.__v.entradaLista&&!window.__v.cerrado;});
  ok('B ve salir la ruta de Pedro', ref);
  await A.evaluate(async()=>{const v=viajes.find(x=>x.rutero==='Pedro');v.cerrado=true;v.horaRecibido=new Date().toISOString();v.recibidoPor='César';tocar(v);await guardarAhora('DINERO RECIBIDO de César');});comoNube();
  await B.evaluate(()=>diaSinc());await B.waitForTimeout(500);
  ok('B lo ve recibido y es el mismo viaje (no una copia)', await B.evaluate(()=>window.__v.cerrado===true&&viajes.includes(window.__v)));
  ok('Los dos teléfonos dicen el mismo efectivo', (await ef())===(await B.textContent('#tEfectivo')),[await ef(),await B.textContent('#tEfectivo')]);
  ok('Sin errores', !A.errs.length&&!B.errs.length,[...A.errs,...B.errs]);
  await b.close();srv.close();console.log(fallas?`\n${fallas} fallas`:'\nTodo bien');process.exit(fallas?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
