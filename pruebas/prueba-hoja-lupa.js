// Lupa de la Hoja de carga (31/12/2026): igual que en Carga de Empaque. Nube simulada.
const {chromium}=require('playwright-core');
const http=require('http'),fs=require('fs'),path=require('path');
const nube=require('./nube-simulada');
const ROOT=path.join(__dirname,'..'),SHOTS=path.join(__dirname,'capturas');fs.mkdirSync(SHOTS,{recursive:true});
const JSPDF=process.env.JSPDF||require.resolve('jspdf/dist/jspdf.umd.min.js');
const srv=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(fs.readFileSync(path.join(ROOT,'control-cobro-app.html')));}).listen(8931);
let fallas=0;const ok=(n,c,x)=>{console.log((c?'✅ ':'❌ ')+n+(c||x===undefined?'':'  → '+JSON.stringify(x)));if(!c)fallas++;};
const hoy=new Date().toLocaleDateString('en-CA'),L=(c,d,q,m)=>({c,d,q,p:50,x:0,m:m||''});
const det=[L('1lt','----coca cola 1lt 12ud',2),L('ret','----coca retornable 1x8',.5),L('pr2','----pepsi retornable 2lt 8ud',2),L('12o','----coca-cola 12onz 24ud',1),L('mlt','----coca cola 1/2lt 24ud',1),L('pep','----pepsi 1/2lt 24ud',2,'surtido piña'),
  L('agb','---agua pura bolsa 24ud',5),L('b13','---Big 1.3 cola 9ud',1),L('25','---coca cola 2.5lt 6ud',3),L('3lt','---coca cola 3lt 1x4',3),L('d6f','---deporade 625ml fresa 24ud',.5),L('d6u','---deporade 625ml uva 24ud',.5),L('rap','---raptor lata 473ml 24ud',1),
  L('p25','---jugos pulp 250ml melocoton 24ud',1),L('pp1','---jugos pulpin 145ml melocoton 24ud',.5),L('te','---te frio del monte 450ml 24 ud',.5)];
(async()=>{
  const db=nube.nueva();
  db.tablas.pendientes_entrega.push({nro:23887,fecha:hoy,hora:'08:00',cliente:'TIENDA DE PRUEBA',codigo_cliente:'10',vendedor:'lesli',vendedor_id:48,total:1200,lineas:det.length,envases:[],detalle:det,estado:'pendiente',anulada:false,regresada:false,pospuesta_hasta:null,monica_cambio:false});
  db.tablas.puente.push({id:'facturacion',latido:1});
  const br=await chromium.launch({executablePath:process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
  const ctx=await br.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}),p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
  await nube.conectar(p,db,{jspdf:JSPDF});await p.goto('http://localhost:8931/',{waitUntil:'load'});await p.waitForTimeout(1200);await nube.entrar(p);await p.evaluate(()=>{try{cerrarModalPk();}catch(e){}peCargar();});await p.waitForTimeout(500);
  const w=t=>p.waitForTimeout(t),V='#peVista ',fil=()=>p.locator(V+'.cg-f'),lista=V+'.cg-lista',inp=V+'.cg-lin input',foto=n=>p.screenshot({path:`${SHOTS}/lupa-${n}.png`});
  const todos=()=>p.$$eval(V+'.cg-f',a=>a.map(x=>x.querySelector('.cg-n').textContent));
  // lo que se ve, de arriba hacia abajo
  const vis=()=>p.$$eval(V+'.cg-f',a=>a.filter(x=>x.offsetHeight).map(x=>[x.getBoundingClientRect().top,x.querySelector('.cg-n').textContent,(x.className.match(/st-(\w+)/)||[])[1]]).sort((x,y)=>x[0]-y[0]).map(x=>x[1]+(x[2]==='no'?'':' *')));
  const desl=async(n,frac=.9)=>{const i=(await todos()).indexOf(n);if(i<0)throw new Error('No está '+n);const r=fil().nth(i);await r.scrollIntoViewIfNeeded();const b=await r.boundingBox(),m=await r.locator('.cg-n mark').boundingBox(),a=Math.max(m.width,b.width*.5),x=b.x+12,y=b.y+Math.min(b.height/2,30);
    await p.mouse.move(x,y);await p.mouse.down();for(let k=1;k<=8;k++)await p.mouse.move(x+a*frac*k/8,y);await p.mouse.up();await w(300);};
  const foco=()=>p.evaluate(()=>document.activeElement===document.querySelector('#peVista .cg-lin input'));
  await p.evaluate(()=>peAbrir());await w(400);await p.click('.pe-card:has-text("PRUEBA")');await p.click('#peConsBtn');await w(400);await p.click('.cs-emp');await w(500);
  const T=await todos();ok('Hoja con 16 productos',T.length===16,T.length);
  ok('La lupa está arriba y el encabezado cabe en una línea',await p.isVisible(V+'.cg-ib.lu')&&await p.evaluate(()=>{const b=document.querySelector('#peVista .pv-tit b');return b.scrollWidth<=b.clientWidth;}));
  for(const n of ['coca cola 1lt 12ud','pepsi retornable 2lt 8ud','agua pura bolsa 24ud'])await desl(n);
  await p.$eval(lista,e=>e.scrollTop=120);await w(80);await foto('1-hoja');const y0=await p.$eval(lista,e=>e.scrollTop);
  await p.click(V+'.cg-ib.lu');await w(150);
  let v=await vis();ok('Al abrirla: salen todos, primero lo que falta y abajo lo marcado',v.length===16&&v.slice(0,13).every(x=>!/\*/.test(x))&&v.slice(13).join()==='coca cola 1lt 12ud *,pepsi retornable 2lt 8ud *,agua pura bolsa 24ud *',v);
  ok('Con el teclado listo y sin lo demás en pantalla',await foco()&&!(await p.isVisible(V+'.pv-pie'))&&!(await p.isVisible(V+'.cg-prog'))&&(await p.$eval(lista,e=>e.scrollTop))===0);await foto('2-abierta');
  const alto=()=>p.$eval('#peVista .pv-hoja',e=>Math.round(e.getBoundingClientRect().height)),h0=await alto();
  await p.keyboard.type('coca');await w(60);v=await vis();ok('Buscar "coca": lo que falta primero, lo marcado al final',v.join()==='coca retornable 1x8,coca-cola 12onz 24ud,coca cola 1/2lt 24ud,coca cola 2.5lt 6ud,coca cola 3lt 1x4,coca cola 1lt 12ud *',v);await foto('3-buscar');
  // llega un dato de Monica mientras escribe
  await p.evaluate(()=>{window.__i=document.querySelector('#peVista .cg-lin input');peRenderVista();peRenderVista();});ok('Si llega un dato, no se cierra el teclado ni se borra lo escrito',await foco()&&(await p.inputValue(inp))==='coca'&&await p.evaluate(()=>window.__i===document.querySelector('#peVista .cg-lin input'))&&(await vis()).length===6);
  await desl('coca cola 2.5lt 6ud');v=await vis();ok('Al marcar no brinca de lugar',v[3]==='coca cola 2.5lt 6ud *'&&v.length===6,v);ok('Y sigue buscando',await p.isVisible(inp)&&(await p.inputValue(inp))==='coca');
  await desl('coca cola 3lt 1x4');await foto('4-marcado');
  await p.fill(inp,'coca c');await w(50);v=await vis();ok('Al escribir otra cosa, lo recién marcado baja',v.slice(-3).every(x=>/\*/.test(x))&&!/\*/.test(v[0]),v);
  await p.fill(inp,'PIÑA');await w(50);ok('También busca por la nota (sin importar tildes ni mayúsculas)',(await vis()).join()==='pepsi 1/2lt 24ud',await vis());
  await p.fill(inp,'melocotones');await w(50);ok('Si no coincide exacto, busca por el principio',(await vis()).length===2,await vis());
  await p.fill(inp,'coca zz');await w(50);ok('Dos palabras: ninguna',(await vis()).length===0&&await p.isVisible(V+'.cg-no'));
  await p.fill(inp,'xyz');await w(50);ok('Sin resultados lo dice, y la hoja no cambia de tamaño',(await p.innerText(V+'.cg-no'))==='No está en esta carga'&&(await alto())===h0,[await alto(),h0]);await foto('5-nada');
  await p.click(V+'.cg-lin button');await w(60);ok('La × borra lo escrito y salen todos otra vez',(await p.inputValue(inp))===''&&(await vis()).length===16&&await foco()&&!(await p.$(V+'.cg-no')));
  // bajar el dedo con la lupa abierta no cierra la hoja
  await p.evaluate(()=>{const f=document.querySelector('#peVista .cg-f.hit'),t=(y)=>[new Touch({identifier:1,target:f,clientX:200,clientY:y})],e=(n,y)=>f.dispatchEvent(new TouchEvent(n,{bubbles:true,cancelable:true,touches:n==='touchend'?[]:t(y),changedTouches:t(y)}));e('touchstart',300);for(let y=310;y<=650;y+=20)e('touchmove',y);e('touchend',650);});await w(350);ok('Bajar el dedo no cierra la hoja',await p.isVisible(inp)&&await p.evaluate(()=>PE.vista==='carga'));
  await p.$eval(lista,e=>e.scrollTop=60);await w(120);ok('Al bajar la lista se guarda el teclado y sigue lo buscado',!(await foco())&&await p.isVisible(inp));
  await p.click(V+'.cg-lce');await w(120);ok('Cerrar regresa a la hoja, donde estaba',!(await p.isVisible(inp))&&await p.isVisible(V+'.pv-pie')&&Math.abs((await p.$eval(lista,e=>e.scrollTop))-y0)<2&&JSON.stringify(await vis().then(a=>a.map(x=>x.replace(' *',''))))===JSON.stringify(T),[await p.$eval(lista,e=>e.scrollTop),y0]);
  ok('Quedó lo marcado',(await vis()).filter(x=>/\*/.test(x)).length===5);
  // quitar con el círculo, desde la lupa
  await p.click(V+'.cg-ib.lu');await p.fill(inp,'2.5');await w(60);await p.locator(V+'.cg-f.hit .cg-tk').click();await w(200);ok('El círculo quita la marca y sigue en la búsqueda',(await vis()).join()==='coca cola 2.5lt 6ud'&&await p.isVisible(inp),await vis());
  // la cantidad: al guardar regresa a la hoja, como "Listo" en Carga
  await p.locator(V+'.cg-f.hit .cg-q').click();await w(300);ok('La cantidad se abre con el teclado guardado',await p.isVisible('#cgM .cg-rap')&&!(await foco()));await p.click('#cgM .no');await w(350);
  ok('Al guardar la cantidad regresa a la hoja',!(await p.isVisible(inp))&&await p.isVisible(V+'.cg-prog'));ok('Y queda anotado que no se va',await p.evaluate(()=>{const r=CG.filas.find(x=>x.k==='25');return r.o.s==='pa'&&r.o.carro===0;}));
  await p.click(V+'.cg-ib.lu');await w(100);v=await vis();ok('Lo anotado distinto también cuenta como marcado (abajo)',v.slice(-5).every(x=>/\*/.test(x))&&v.slice(-5).some(x=>/2\.5lt/.test(x)),v);
  await p.evaluate(()=>peVerCerrar());await w(350);await p.evaluate(()=>cgAbrir(cargas[0].id));await w(400);ok('Al volver a entrar, la hoja abre normal',!(await p.isVisible(inp))&&(await vis()).length===16);
  await desl('raptor lata 473ml 24ud');ok('Y se sigue marcando (un solo gesto por vez)',await p.evaluate(()=>{const c=cgActual(),h=CG.hist[c.id];return CG.filas.find(x=>x.k==='rap').o.s==='ok'&&h.u[h.u.length-1].length===1;}));
  await p.setViewportSize({width:320,height:640});await w(150);ok('En un teléfono angosto nada se sale',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('#peVista .cg-tb button')].every(b=>b.getBoundingClientRect().right<=innerWidth)));await foto('6-angosto');
  ok('Sin errores',!p.errs.length,p.errs);
  await br.close();srv.close();console.log(fallas?`\n${fallas} fallas`:'\nTodo bien');process.exit(fallas?1:0);
})().catch(e=>{console.error('💥',e);process.exit(1);});
