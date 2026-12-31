// Hoja de carga (8/12/2026). Nube simulada en memoria (nube-simulada.js), dos aparatos a la vez.
// Necesita: npm i playwright-core @supabase/supabase-js@2.119.0 jspdf@2.5.1
const {chromium}=require('playwright-core');
const http=require('http'),fs=require('fs'),path=require('path');
const nube=require('./nube-simulada');
const ROOT=path.join(__dirname,'..'),SHOTS=path.join(__dirname,'capturas');fs.mkdirSync(SHOTS,{recursive:true});
const JSPDF=process.env.JSPDF||require.resolve('jspdf/dist/jspdf.umd.min.js');
const srv=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(fs.readFileSync(path.join(ROOT,'control-cobro-app.html')));}).listen(8897);
let fallas=0;const ok=(n,c,extra)=>{console.log((c?'✅ ':'❌ ')+n+(c||extra===undefined?'':'  → '+JSON.stringify(extra)));if(!c)fallas++;};
const hoy=new Date().toLocaleDateString('en-CA');
const L=(c,d,q,p,m)=>({c,d,q,p,x:0,m:m||''});
const tot=det=>Math.round(det.reduce((s,l)=>s+l.q*l.p,0)*100)/100;
const nota=(nro,cliente,det)=>({nro,fecha:hoy,hora:'08:00',cliente,codigo_cliente:'10',vendedor:'lesli',vendedor_id:48,total:tot(det),lineas:det.length,envases:[],detalle:det,
  estado:'pendiente',anulada:false,regresada:false,pospuesta_hasta:null,monica_cambio:false});
// Las 3 notas de la foto (el reparto entre notas es de prueba)
const A=[L('1lt','----coca cola 1lt 12ud',1,72),L('12o','----coca-cola 12onz 24ud',1,90),L('mlt','----coca cola 1/2lt 24ud',1,85),L('3lt','----coca cola 3lt 1x4',1,80),
  L('d6f','---deporade 625ml fresa 24ud',.5,110),L('pp1','---jugos pulpin 145ml melocoton 24ud',.5,60),L('te','---te frio del monte 450ml 24 ud',.5,100),L('az','azucar 1lb',2,5),L('SALARROBA','---sal x arroba (25lb)',2,29),L('gal','galleta maria 1ud',3,2)];
const B=[L('ret','----coca retornable 1x8',.5,60),L('12o','----coca-cola 12onz 24ud',1,90),L('pep','----pepsi 1/2lt 24ud',.5,85),L('3lt','----coca cola 3lt 1x4',1,80),
  L('d6u','---deporade 625ml uva 24ud',.5,110),L('rap','---raptor lata 473ml 24ud',1,140)];
const C=[L('1lt','----coca cola 1lt 12ud',1,72),L('mlt','----coca cola 1/2lt 24ud',.5,85),L('25','----coca cola 2.5lt 6ud',1,95),L('d36','---deporade 360ml uva 24 ud',.5,90),
  L('p25','---jugos pulp 250ml melocoton 24ud',1,75),L('pp1','---jugos pulpin 145ml melocoton 24ud',.5,60)];
(async()=>{
  const db=nube.nueva();
  db.tablas.pendientes_entrega.push(nota(23887,'ANDREA TIÑO',A),nota(23904,'CLTE GCO. montana',B),nota(23858,'ANA VICENTE',C),
    nota(23910,'TIENDA LA ESPERANZA',[L('1lt','----coca cola 1lt 12ud',1,72)]),nota(23911,'TIENDA EL CARMEN',[L('25','----coca cola 2.5lt 6ud',1,95)]));
  db.tablas.puente.push({id:'facturacion',latido:1});
  const br=await chromium.launch({executablePath:process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
  const nuevoAparato=async(usr,clave)=>{
    const ctx=await br.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,acceptDownloads:true});
    await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:'http://localhost:8897'});
    const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
    await nube.conectar(p,db,{jspdf:JSPDF});
    await p.goto('http://localhost:8897/',{waitUntil:'load'});await p.waitForTimeout(1200);
    await nube.entrar(p,usr,clave);await p.evaluate(()=>{try{cerrarModalPk();}catch(e){}peCargar();});await p.waitForTimeout(500);
    return p;};
  const p=await nuevoAparato();
  const filas=pg=>pg.$$eval('#peVista .cg-f',a=>a.map(x=>({q:x.querySelector('.cg-q').textContent,n:x.querySelector('.cg-n').textContent,s:(x.className.match(/st-(\w+)/)||[])[1],sub:(x.querySelector('.cg-sub')||{}).textContent||''})));
  const fila=async(pg,nombre)=>(await filas(pg)).find(f=>f.n===nombre);
  const idx=async(pg,nombre)=>{const i=(await filas(pg)).findIndex(f=>f.n===nombre);if(i<0)throw new Error('No está la fila '+nombre);return i;};
  // 13/12/2026: se marca deslizando a la derecha (desde el número) y se quita con el círculo
  const deslizar=async(pg,nombre,frac=0.9)=>{const row=pg.locator('#peVista .cg-f').nth(await idx(pg,nombre));await row.scrollIntoViewIfNeeded();
    const rb=await row.boundingBox(),nb=await row.locator('.cg-n mark').boundingBox(),w=Math.max(nb.width,rb.width*.5);
    const x0=rb.x+12,y=rb.y+Math.min(rb.height/2,30);await pg.mouse.move(x0,y);await pg.mouse.down();
    for(let k=1;k<=8;k++)await pg.mouse.move(x0+w*frac*k/8,y);await pg.mouse.up();await pg.waitForTimeout(350);};
  const cerrarConf=async pg=>{if(await pg.isVisible('#cgConf.open')){await pg.click('#cgConf');await pg.waitForTimeout(200);}};
  const tocar=async(pg,nombre)=>{const f=await fila(pg,nombre);
    if(['no','bad','mov'].includes(f.s)){await deslizar(pg,nombre);await cerrarConf(pg);}
    else{await pg.locator('#peVista .cg-f').nth(await idx(pg,nombre)).locator('.cg-tk').click();await pg.waitForTimeout(250);}};
  const numero=async(pg,nombre)=>{await pg.locator('#peVista .cg-f').nth(await idx(pg,nombre)).locator('.cg-q').click();await pg.waitForTimeout(300);};
  const enNube=()=>((db.tablas.dias[0]||{}).estado||{}).cargas||[];
  const esperarGuardado=async pg=>{await pg.waitForTimeout(900);await pg.waitForFunction(()=>!CG.guardando&&!CG.tg||true);await pg.waitForTimeout(900);};

  // 1) Por entregar → Consolidado → Empezar a cargar
  await p.evaluate(()=>peAbrir());await p.waitForTimeout(500);
  for(const n of ['ANDREA','montana','ANA VICENTE'])await p.click(`.pe-card:has-text("${n}")`);
  await p.click('#peConsBtn');await p.waitForTimeout(500);
  ok('Consolidado: botón "Empezar a cargar"', await p.isVisible('.cs-emp'));
  await p.screenshot({path:SHOTS+'/hc1-consolidado.png'});
  await p.click('.cs-emp');await p.waitForTimeout(400);
  const f0=await filas(p);
  ok('Hoja de carga: los 14 productos de la foto en el orden del consolidado', JSON.stringify(f0.map(f=>f.q+' '+f.n))===JSON.stringify(['2.00 coca cola 1lt 12ud','0.50 coca retornable 1x8','2.00 coca-cola 12onz 24ud','1.50 coca cola 1/2lt 24ud','0.50 pepsi 1/2lt 24ud','1.00 coca cola 2.5lt 6ud','2.00 coca cola 3lt 1x4','0.50 deporade 360ml uva 24 ud','0.50 deporade 625ml fresa 24ud','0.50 deporade 625ml uva 24ud','1.00 jugos pulp 250ml melocoton 24ud','1.00 jugos pulpin 145ml melocoton 24ud','1.00 raptor lata 473ml 24ud','0.50 te frio del monte 450ml 24 ud']),f0.map(f=>f.q+' '+f.n));
  ok('Sin azúcar (no lleva guiones)', !f0.some(f=>/azucar/.test(f.n)));
  ok('Sin arroba de sal (aunque lleva guiones)', !f0.some(f=>/\bsal\b/.test(f.n)));
  const marcaVieja=await p.evaluate(()=>{const c=cgActual(),m=c.m;c.m={SALARROBA:{q:2,t:1,n:'sal x arroba (25lb)',br:{}}};const D=cgDatos(c);c.m=m;return {sal:D.filas.some(r=>r.k==='SALARROBA'),bad:D.bad,marc:D.marc};});
  ok('Una arroba de sal marcada antes del cambio no sale como error', !marcaVieja.sal&&marcaVieja.bad===0&&marcaVieja.marc===0,marcaVieja);
  ok('Solo abrir no aparta las notas', (await p.evaluate(()=>cargas.length))===0&&(await p.evaluate(()=>pePendientes().length))===5);
  await p.screenshot({path:SHOTS+'/hc2-hoja-nueva.png'});
  // 2) Un toque = cargado; otro toque = se quita; deshacer / rehacer
  await p.locator('#peVista .cg-f').nth(0).locator('.cg-tx').click();await p.waitForTimeout(250);
  ok('Tocar el nombre no marca', (await fila(p,'coca cola 1lt 12ud')).s==='no');
  await p.locator('#peVista .cg-f').nth(0).locator('.cg-tk').click();await p.waitForTimeout(250);
  ok('Tocar el círculo tampoco marca (solo quita)', (await fila(p,'coca cola 1lt 12ud')).s==='no'&&(await p.textContent('#toast')).includes('deslizá a la derecha'));
  const caja=await p.locator('#peVista .cg-f').nth(0).locator('.cg-tk').boundingBox();
  ok('La zona del círculo tiene margen (≥ 70 px de ancho y todo el alto)', caja.width>=70&&caja.height>=50,caja);
  await deslizar(p,'coca cola 1lt 12ud',0.25);
  ok('Deslizar poquito no marca', (await fila(p,'coca cola 1lt 12ud')).s==='no'&&!(await p.isVisible('#cgConf.open')));
  await deslizar(p,'coca cola 1lt 12ud');
  ok('Deslizar desde el número: no sale ningún cuadro', !(await p.isVisible('#cgConf.open')));
  let r=await fila(p,'coca cola 1lt 12ud');
  ok('Queda resaltado "Cargado · César"', r.s==='ok'&&/^Cargado · César/.test(r.sub),r);
  ok('No se abrió el cuadro de cantidad por empezar en el número', !(await p.isVisible('#cgM.open')));
  await deslizar(p,'coca cola 1lt 12ud');
  ok('Deslizar otra vez no lo quita', (await fila(p,'coca cola 1lt 12ud')).s==='ok');
  ok('Al primer toque empieza la carga y las 3 notas quedan apartadas', (await p.evaluate(()=>cargas.length))===1&&(await p.evaluate(()=>pePendientes().map(f=>f.nro).sort().join(',')))==='23910,23911');
  await tocar(p,'coca cola 1lt 12ud');r=await fila(p,'coca cola 1lt 12ud');
  ok('El círculo: se quita la marca', r.s==='no',r);
  await p.click('#peVista .cg-ib[aria-label="Deshacer"]');await p.waitForTimeout(250);r=await fila(p,'coca cola 1lt 12ud');
  ok('Deshacer: vuelve a estar cargado', r.s==='ok',r);
  await p.click('#peVista .cg-ib[aria-label="Rehacer"]');await p.waitForTimeout(250);r=await fila(p,'coca cola 1lt 12ud');
  ok('Rehacer: otra vez sin marcar', r.s==='no',r);
  for(const n of ['coca cola 1lt 12ud','coca retornable 1x8','coca-cola 12onz 24ud','pepsi 1/2lt 24ud'])await tocar(p,n);
  // 3) Tocar el número: No se va / otra cantidad con nota
  await numero(p,'coca cola 1/2lt 24ud');
  ok('Cantidad: Completo y No se va', await p.isVisible('#cgM .cg-rap .si')&&await p.isVisible('#cgM .cg-rap .no'));
  await p.screenshot({path:SHOTS+'/hc3-cantidad.png'});
  await p.click('#cgM .cg-rap .no');await p.waitForTimeout(400);r=await fila(p,'coca cola 1/2lt 24ud');
  ok('No se va: "No se fue · Monica 1.50"', r.s==='pa'&&r.sub.startsWith('No se fue · Monica 1.50'),r);
  await numero(p,'coca cola 1/2lt 24ud');await p.click('#cgM .cg-step button[aria-label="Más"]');
  await p.click('#cgM .cg-mas summary');await p.fill('#cgMn','faltó en bodega');
  await p.click('#cgM .pv-btn');await p.waitForTimeout(400);r=await fila(p,'coca cola 1/2lt 24ud');
  ok('Otra cantidad: "Se fue 0.50 de 1.50 · … · “faltó en bodega”"', r.s==='pa'&&/^Se fue 0\.50 de 1\.50 · César .* · “faltó en bodega”$/.test(r.sub),r);
  await esperarGuardado(p);
  const cn=enNube();
  ok('La carga está en la nube con quién y la nota', cn.length===1&&cn[0].m.mlt.q===0.5&&cn[0].m.mlt.u==='César'&&cn[0].m.mlt.nota==='faltó en bodega',cn[0]&&cn[0].m.mlt);
  ok('Tocar la carga no deja copias de respaldo', db.tablas.respaldos.length===0,db.tablas.respaldos.length);
  // Escribir la cantidad (0.75): se toca el número del medio
  await numero(p,'coca cola 3lt 1x4');await p.fill('#cgMq','0.75');await p.click('#cgM .pv-btn');await p.waitForTimeout(400);
  r=await fila(p,'coca cola 3lt 1x4');
  ok('Escribir 0.75: "Se fue 0.75 de 2.00"', r.s==='pa'&&r.sub.startsWith('Se fue 0.75 de 2.00'),r);
  await numero(p,'coca cola 3lt 1x4');await p.click('#cgM .cg-step button[aria-label="Menos"]');
  ok('Después de escribir, − / + sigue de 0.5 en 0.5 (0.75 → 0.25)', (await p.inputValue('#cgMq'))==='0.25');
  await p.click('#cgM .cg-lnk.rojo');await p.waitForTimeout(400);
  ok('Quitar marca desde la ventana', (await fila(p,'coca cola 3lt 1x4')).s==='no');
  // 4) Monica cambia una fila ya marcada
  const n7=db.tablas.pendientes_entrega.find(f=>f.nro===23887);
  n7.detalle=n7.detalle.map(l=>l.c==='12o'?Object.assign({},l,{q:.5}):l);n7.total=tot(n7.detalle);
  await p.evaluate(()=>peCargar());await p.waitForTimeout(700);
  r=await fila(p,'coca-cola 12onz 24ud');
  ok('Monica cambió: "Monica cambió · ahora 1.50 · en el carro 2.00"', r.s==='bad'&&r.sub.startsWith('Monica cambió · ahora 1.50 · en el carro 2.00'),r);
  ok('Aviso arriba: "Monica cambió 1 producto que ya marcaste"', (await p.textContent('#peVista .cg-av.mal')).includes('Monica cambió 1 producto que ya marcaste'));
  await p.screenshot({path:SHOTS+'/hc4-monica-cambio.png'});
  await tocar(p,'coca-cola 12onz 24ud');r=await fila(p,'coca-cola 12onz 24ud');
  ok('Tocarla: queda cargada con lo de Monica (1.50)', r.s==='ok'&&r.q==='1.50',r);
  // 5) Agregar y quitar pedido (⋯)
  await p.click('#peVista .cg-ib[aria-label="Más opciones"]');await p.waitForTimeout(300);
  await p.click('#cgM .pm-op:has-text("Agregar pedido")');await p.waitForTimeout(300);
  await p.click('#cgM .cg-ar:has-text("LA ESPERANZA")');await p.click('#cgM .pv-btn');await p.waitForTimeout(500);
  r=await fila(p,'coca cola 1lt 12ud');
  ok('Agregar pedido: la fila ya cargada dice "Subir 1.00 · en el carro 2.00" (azul)', r.s==='mov'&&r.q==='3.00'&&r.sub.startsWith('Subir 1.00 · en el carro 2.00'),r);
  await tocar(p,'coca cola 1lt 12ud');
  await p.click('#peVista .cg-ib[aria-label="Más opciones"]');await p.waitForTimeout(300);
  await p.click('#cgM .pm-op:has-text("Quitar pedido")');await p.waitForTimeout(300);
  await p.click('#cgM .cg-ar:has-text("23910") .cg-qb');await p.waitForTimeout(400);await p.evaluate(()=>cgMCerrar());await p.waitForTimeout(300);
  r=await fila(p,'coca cola 1lt 12ud');
  ok('Quitar pedido ya cargado: "Bajar 1.00 · en el carro 3.00" (azul)', r.s==='mov'&&r.sub.startsWith('Bajar 1.00 · en el carro 3.00'),r);
  ok('La nota quitada regresa a Por entregar', (await p.evaluate(()=>pePendientes().some(f=>f.nro===23910))));
  await p.screenshot({path:SHOTS+'/hc5-bajar.png'});
  await tocar(p,'coca cola 1lt 12ud');r=await fila(p,'coca cola 1lt 12ud');
  ok('Tocarla: bajó del carro y cuadra (2.00)', r.s==='ok'&&r.q==='2.00',r);
  await esperarGuardado(p);
  // 6) Segundo aparato (tienda): ve la carga en Por entregar y marca
  const t=await nuevoAparato('tienda','clave-tienda');
  await t.evaluate(()=>peAbrir());await t.waitForTimeout(600);
  ok('Otro aparato: tarjeta "En carga · 3 notas" en Por entregar', (await t.textContent('.cg-card')).includes('En carga · 3 notas'));
  ok('Otro aparato: las notas en carga se ven en su grupo, en verde con candado', await t.isVisible('.pe-card.carga:has-text("ANDREA") .pe-cand')&&(await t.$$('.pe-card.carga')).length===3);
  ok('Grupo: dice "3 en carga"', (await t.textContent('.pe-grupo:has(.pe-card.carga) .pe-gtx')).includes('3 en carga'));
  await t.click('.pe-card.carga:has-text("ANDREA")');await t.waitForTimeout(500);
  ok('Tocar una nota en carga no la escoge: abre la hoja de carga', (await t.evaluate(()=>PE.sel.size))===0&&(await t.evaluate(()=>PE.vista))==='carga');
  await t.evaluate(()=>peVerCerrar());await t.waitForTimeout(300);
  ok('Al cerrar con pendientes: aviso corto "Falta N por marcar"', /^Falta [\d.]+ por marcar/.test(await t.textContent('#toast')));
  await t.screenshot({path:SHOTS+'/hc6-otro-por-entregar.png'});
  await t.click('.cg-card');await t.waitForTimeout(500);
  r=await fila(t,'coca cola 1/2lt 24ud');
  ok('Otro aparato: ve lo marcado por César', r.s==='pa'&&r.sub.includes('César'),r);
  await tocar(t,'coca cola 2.5lt 6ud');await esperarGuardado(t);
  await p.evaluate(()=>cgSinc());await p.waitForTimeout(800);
  r=await fila(p,'coca cola 2.5lt 6ud');
  ok('El primero ve lo que marcó Tienda', r.s==='ok'&&r.sub.includes('Tienda'),r);
  // A la vez: cada uno marca una fila distinta y no se pisan
  await tocar(p,'coca cola 3lt 1x4');await tocar(t,'deporade 360ml uva 24 ud');
  await p.waitForTimeout(3500);await p.evaluate(()=>cgSinc());await t.evaluate(()=>cgSinc());await p.waitForTimeout(800);
  const m2=enNube()[0].m;
  ok('Dos aparatos a la vez: quedan las dos marcas en la nube', m2['3lt']&&m2['3lt'].q===2&&m2['d36']&&m2['d36'].q===0.5,Object.keys(m2));
  await t.close();
  // 7) Mandar a rutero desde la hoja
  ok('Botón "Mandar a rutero"', await p.isVisible('#peVista .cg-ir'));
  const pf=await p.textContent('#peVista .cg-pf');
  ok('Arriba: "Falta 8" (solo cajas) y un cuadrito por producto', /^Falta [\d.]+$/.test(pf)&&(await p.$$('#peVista .cg-seg i')).length===(await p.$$('#peVista .cg-f')).length,pf);
  await p.click('#peVista .cg-ir');await p.waitForTimeout(400);
  ok('Mandar con pendientes: pregunta "Falta N por marcar"', /^Falta [\d.]+ por marcar/.test(await p.textContent('#cgM .cg-mt b')));
  await p.click('#cgM .pv-btn:has-text("Mandar igual")');await p.waitForTimeout(400);
  await p.click('.pe-rut:has-text("Nuevo rutero")');await p.fill('#peNom','Milton');await p.click('button:has-text("Crear y mandar")');await p.waitForTimeout(1500);
  const vinfo=await p.evaluate(()=>{const v=viajes.find(x=>x.rutero==='Milton');return {n:v.pedidos.length,lig:cargas[0].vuid===v.uid};});
  ok('Las 3 notas van al viaje de Milton y la carga queda con ese viaje', vinfo.n===3&&vinfo.lig,vinfo);
  const chip=await p.textContent('.vhead-open .cg-vb');
  ok('En el viaje: chip "Carga · falta N"', /^Carga · falta [\d.]+$/.test(chip),chip);
  await p.evaluate(()=>{const h=document.querySelector('.vhead-open');window.scrollTo(0,h.getBoundingClientRect().top+window.scrollY-120);});await p.waitForTimeout(300);
  await p.screenshot({path:SHOTS+'/hc7-viaje.png'});await p.evaluate(()=>document.querySelector('.vhead-open').scrollIntoView({block:'center'}));await p.waitForTimeout(300);await p.screenshot({path:SHOTS+'/hc7b-cabeza.png'});
  await p.click('.vhead-open .cg-vb');await p.waitForTimeout(500);
  ok('Desde el viaje abre la misma hoja (Milton · Viaje 1)', (await p.textContent('#peVista .pv-tit span')).startsWith('Milton · Viaje 1 · 3 notas'));
  ok('Botón "Ir al viaje · Enviar ruta"', (await p.textContent('#peVista .cg-ir'))==='Ir al viaje · Enviar ruta');
  await p.click('#csTxt');await p.waitForTimeout(300);
  const txt=await p.evaluate(()=>navigator.clipboard.readText());
  ok('Copiar texto sigue igual (consolidado)', txt.startsWith('*CONSOLIDADO DE CARGA*')&&txt.includes('1.50  coca cola 1/2lt 24ud'),txt.slice(0,120));
  // 19/12/2026: al abrir la hoja sin haber pasado por el consolidado (o con "Solo cajas" apagado en otro), copiaba todo
  for(const v of ['undefined','false']){
    await p.evaluate(v=>{PE.consSolo=v==='false'?false:undefined;},v);
    await p.evaluate(()=>navigator.clipboard.writeText(''));await p.click('#csTxt');await p.waitForTimeout(300);
    const t2=await p.evaluate(()=>navigator.clipboard.readText());
    ok(`Copiar texto desde la hoja = solo lo de la hoja (Solo cajas ${v})`, t2===txt&&!/galleta/.test(t2),t2);
  }
  await p.evaluate(()=>peVerCerrar());await p.waitForTimeout(300);
  // Agregan una nota al viaje (desde el viaje): la carga la toma sola
  await p.evaluate(async()=>{const v=viajes.find(x=>x.rutero==='Milton');PE.sel=new Set([23911]);await peAsignar('Milton',v.id);});await p.waitForTimeout(800);
  await p.click('.vhead-open .cg-vb');await p.waitForTimeout(500);
  r=await fila(p,'coca cola 2.5lt 6ud');
  ok('Nota agregada al viaje: "Subir 1.00" en la fila ya cargada', r.s==='mov'&&r.sub.startsWith('Subir 1.00'),r);
  await p.evaluate(()=>peVerCerrar());await p.waitForTimeout(300);
  // 8) Enviar ruta: solo avisa
  await p.evaluate(async()=>{const v=viajes.find(x=>x.rutero==='Milton');await terminarPedidos(v.id,true);});await p.waitForTimeout(800);
  const av=await p.textContent('#modalRecibeBody');
  ok('Al enviar: aviso "Revisá la carga" con sin marcar y lo que no cuadra', av.includes('Revisá la carga')&&/productos sin marcar/.test(av)&&av.includes('coca cola 1/2lt 24ud')&&av.includes('Enviar igual'),av.slice(0,300));
  await p.screenshot({path:SHOTS+'/hc8-aviso-envio.png'});
  await p.click('#modalRecibeBody button:has-text("Enviar igual")');await p.waitForTimeout(2000);
  const sal=await p.evaluate(()=>{const v=viajes.find(x=>x.rutero==='Milton');const c=cgDeViaje(v);return {env:v.entradaLista,fin:c.fin&&c.fin.tipo,foto:Object.keys(c.salio.foto).length};});
  ok('Se envió igual; la carga quedó guardada como salió (4 notas)', sal.env&&sal.fin==='enviada'&&sal.foto===4,sal);
  ok('En la nube: carga enviada', enNube()[0].fin&&enNube()[0].fin.tipo==='enviada'&&!!enNube()[0].salio);
  const chip2=await p.textContent('.vhead-open .cg-vb.mal');
  ok('En ruta: chip "Carga no cuadra" (Monica cobra más de lo que subió)', chip2==='Carga no cuadra',chip2);
  await p.click('.vhead-open .cg-vb');await p.waitForTimeout(500);
  ok('Hoja del viaje: "La carga no cuadra con Monica · N productos"', /La carga no cuadra con Monica · \d+ productos?/.test(await p.textContent('#peVista .cg-av')));
  ok('Hoja del viaje: solo lectura (sin deshacer ni opciones)', !(await p.isVisible('#peVista .cg-ib:not(.lu)')));
  await p.screenshot({path:SHOTS+'/hc9-historial.png'});
  await p.evaluate(()=>peVerCerrar());await p.waitForTimeout(300);
  // 9) Corrigen Monica (las que no subieron completas): el aviso se quita
  db.tablas.pendientes_entrega.forEach(f=>{if(f.estado==='enviada')f.enviada_en=new Date().toISOString();});
  const pon=(nro,fn)=>{const f=db.tablas.pendientes_entrega.find(x=>x.nro===nro);f.monica_cambio=true;f.monica_detalle=fn(f.detalle.map(l=>Object.assign({},l)));f.monica_total=tot(f.monica_detalle);f.monica_cambio_en=new Date().toISOString();};
  const cuadrar=await p.evaluate(()=>{const v=viajes.find(x=>x.rutero==='Milton');return cgNoCuadra(cgDeViaje(v)).map(r=>({k:r.k,carro:r.o.carro,need:r.o.need}));});
  ok('No cuadran: 1/2lt (se fue 0.50 de 1.50) y 2.5lt (faltó subir 1)', JSON.stringify(cuadrar.map(x=>x.k).sort())==='["25","mlt"]',cuadrar);
  pon(23887,d=>d.map(l=>l.c==='mlt'?Object.assign(l,{q:0}):l));   // 1/2lt: 0.50 que quedan (de ANA VICENTE)
  pon(23911,d=>d.filter(l=>l.c!=='25'));                            // 2.5lt: no se fue a EL CARMEN
  await p.evaluate(()=>peCargar());await p.waitForTimeout(900);
  ok('Monica corregida: ya no sale "Carga no cuadra"', !(await p.isVisible('.vhead-open .cg-vb')));
  await p.click('.vhead-open .vc-b');await p.waitForTimeout(700);
  ok('Consolidado del viaje: pestaña "Carga"', await p.isVisible('.vc-tabs button:has-text("Carga")'));
  await p.click('.vc-tabs button:has-text("Carga")');await p.waitForTimeout(400);
  ok('Hoja del viaje: "Salió … · cuadra con Monica" o marcados', /^Salió /.test(await p.textContent('#peVista .cg-av')));
  await p.evaluate(()=>peVerCerrar());await p.waitForTimeout(300);
  // 10) Cancelar una carga: dos confirmaciones y las notas quedan libres
  await p.evaluate(()=>peAbrir());await p.waitForTimeout(500);
  await p.click('.pe-card:has-text("LA ESPERANZA")');await p.click('#peConsBtn');await p.waitForTimeout(400);await p.click('.cs-emp');await p.waitForTimeout(300);
  await tocar(p,'coca cola 1lt 12ud');
  ok('Nueva carga: la nota queda apartada', !(await p.evaluate(()=>pePendientes().some(f=>f.nro===23910))));
  await p.click('#peVista .cg-ib[aria-label="Más opciones"]');await p.waitForTimeout(300);
  await p.click('#cgM .pm-op:has-text("Cancelar carga")');await p.waitForTimeout(300);
  ok('Cancelar pide confirmar', (await p.textContent('#cgM')).includes('¿Cancelar la carga?'));
  await p.click('#cgM .cg-rojo');await p.waitForTimeout(300);
  ok('Y otra vez', (await p.textContent('#cgM')).includes('Esto no se puede deshacer'));
  await p.click('#cgM .cg-rojo');await p.waitForTimeout(600);
  ok('Cancelada: la nota vuelve a Por entregar', await p.evaluate(()=>pePendientes().some(f=>f.nro===23910)));
  await esperarGuardado(p);
  ok('En la nube: carga cancelada', enNube().some(c=>c.fin&&c.fin.tipo==='cancelada'));
  // 11) Juntar copias
  const mez=await p.evaluate(()=>{const a={id:'x',nros:[1],tn:5,m:{a:{q:1,t:10},b:{q:2,t:30}}},b={id:'x',nros:[1,2],tn:9,m:{a:{q:null,t:20},b:{q:1,t:25},c:{q:3,t:5}}};
    const r=cgUnir([a],[b])[0];return {n:r.nros,a:r.m.a.q,b:r.m.b.q,c:r.m.c.q};});
  ok('Juntar dos copias: gana lo más nuevo por producto y no se pierde nada', JSON.stringify(mez)==='{"n":[1,2],"a":null,"b":2,"c":3}',mez);
  ok('Sin errores en la página', p.errs.length===0,p.errs);
  await br.close();srv.close();
  console.log(fallas?`\n${fallas} fallas`:'\nTodo bien');process.exit(fallas?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
