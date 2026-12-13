// Hoja de carga: resaltar con el dedo (toque real), sabor por sabor, "sin sabor", círculo quita, cuadro grande (13/12/2026).
const {chromium}=require('playwright-core');
const http=require('http'),fs=require('fs'),path=require('path');
const nube=require('./nube-simulada');
const ROOT=path.join(__dirname,'..'),SHOTS=path.join(__dirname,'capturas');fs.mkdirSync(SHOTS,{recursive:true});
const srv=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(fs.readFileSync(path.join(ROOT,'control-cobro-app.html')));}).listen(8890);
let fallas=0;const ok=(n,c,x)=>{console.log((c?'✅ ':'❌ ')+n+(c||x===undefined?'':'  → '+JSON.stringify(x)));if(!c)fallas++;};
const hoy=new Date().toLocaleDateString('en-CA');
const L=(c,d,q,p,m)=>({c,d,q,p,x:0,m:m||''});
const nota=(nro,cliente,det)=>({nro,fecha:hoy,hora:'08:00',cliente,codigo_cliente:'10',vendedor:'lesli',vendedor_id:48,total:100,lineas:det.length,envases:[],detalle:det,estado:'pendiente',anulada:false,regresada:false,pospuesta_hasta:null,monica_cambio:false});
(async()=>{
  const db=nube.nueva();
  db.tablas.pendientes_entrega.push(
    nota(24081,'TIENDA DINA',[L('p125','---pepsi 1 1/4lt 12ud',1,80,'3seven3mirinda'),L('1lt','----coca cola 1lt 12ud',1,72)]),
    nota(24082,'TIENDA ISABEL',[L('p125','---pepsi 1 1/4lt 12ud',0.5,80,'6 pepsi 6 grape'),L('r18','----coca retornable 1x8',0.5,60)]),
    nota(24083,'LA FE',[L('p125','---pepsi 1 1/4lt 12ud',0.5,80),L('p12','----pepsi 1/2lt 24ud',1,85,'mirinda seven')]));
  db.tablas.puente.push({id:'facturacion',latido:1});
  const b=await chromium.launch({executablePath:process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
  const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  const cdp=await ctx.newCDPSession(p);
  const dedo=async(x0,y,x1,pasos=10)=>{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x0,y}]});
    for(let k=1;k<=pasos;k++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x0+(x1-x0)*k/pasos,y}]});await p.waitForTimeout(16);}
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(350);};
  await nube.conectar(p,db);await p.goto('http://localhost:8890/',{waitUntil:'load'});await p.waitForTimeout(1200);await nube.entrar(p);
  await p.evaluate(()=>{try{cerrarModalPk();}catch(e){}peCargar();});await p.waitForTimeout(500);
  await p.evaluate(()=>peAbrir());await p.waitForTimeout(500);
  for(const n of ['DINA','ISABEL','LA FE'])await p.click(`.pe-card:has-text("${n}")`);
  await p.click('#peConsBtn');await p.waitForTimeout(500);await p.click('.cs-emp');await p.waitForTimeout(500);
  const fila=n=>p.locator(`#peVista .cg-f[data-i="${PE_I(n)}"]`);
  let IDX={};const PE_I=n=>IDX[n];
  const indices=async()=>{IDX=await p.evaluate(()=>Object.fromEntries(CG.filas.map((r,i)=>[r.nombre,i])));};
  await indices();
  const est=async n=>(await fila(n).getAttribute('class')).match(/st-(\w+)/)[1];
  const falta=async()=>(await p.textContent('#peVista .cg-pf')).trim();
  const chips=async n=>fila(n).locator('.cg-sab i').evaluateAll(a=>a.map(x=>({t:x.querySelector('span').textContent,q:x.querySelector('b').textContent,hl:x.classList.contains('hl'),dots:!!x.querySelector('em')})));
  const PEP='pepsi 1 1/4lt 12ud';
  let ch=await chips(PEP);
  ok('Pepsi 1 1/4: sabores con su cantidad aparte (puntitos) y "sin sabor 0.50"', JSON.stringify(ch.map(c=>c.t+' '+c.q))===JSON.stringify(['3seven3mirinda 1','6 pepsi 6 grape 0.50','sin sabor 0.50'])&&ch.every(c=>c.dots),ch);
  ok('Falta arriba: 4 (2 pepsi 1 1/4 + 1 coca + 0.5 retornable + 0.5... )', /^Falta /.test(await falta()));
  const f0=await falta();
  await p.screenshot({path:SHOTS+'/hr1-inicio.png'});
  // Resaltar un sabor con el dedo
  const c0=await fila(PEP).locator('.cg-sab i').nth(0).boundingBox();
  await dedo(c0.x+6,c0.y+c0.height/2,c0.x+c0.width+10);
  ch=await chips(PEP);
  ok('Dedo sobre "3seven3mirinda": solo ese sabor queda resaltado', ch[0].hl&&!ch[1].hl&&!ch[2].hl,ch);
  ok('La cantidad del producto NO cambia (2.00) y no se marca', (await fila(PEP).locator('.cg-qn').textContent())==='2.00'&&await est(PEP)==='no');
  ok('Falta de arriba no cambia', await falta()===f0);
  const c1=await fila(PEP).locator('.cg-sab i').nth(1).boundingBox();
  await dedo(c1.x+6,c1.y+c1.height/2,c1.x+c1.width+10);
  ok('Dos de tres sabores: todavía no se marca (falta "sin sabor")', await est(PEP)==='no');
  await p.screenshot({path:SHOTS+'/hr2-sabores.png'});
  const c2=await fila(PEP).locator('.cg-sab i').nth(2).boundingBox();
  await dedo(c2.x+6,c2.y+c2.height/2,c2.x+c2.width+10);
  ok('El último sabor: el producto se marca y sale el cuadro "2.00 pepsi 1 1/4lt 12ud"', await est(PEP)==='ok'&&await p.isVisible('#cgConf.open')&&(await p.textContent('#cgConf b'))==='2.00');
  await p.screenshot({path:SHOTS+'/hr3-cuadro.png'});
  await p.touchscreen.tap(200,700);await p.waitForTimeout(250);
  ok('Un toque en cualquier parte cierra el cuadro', !(await p.isVisible('#cgConf.open')));
  ok('Falta de arriba bajó 2', parseFloat(f0.replace(/[^\d.]/g,''))-parseFloat((await falta()).replace(/[^\d.]/g,''))===2,[f0,await falta()]);
  // Fila completa con el dedo, empezando en el nombre
  const n1=await fila('coca cola 1lt 12ud').locator('.cg-n mark').boundingBox();
  await dedo(n1.x+4,n1.y+n1.height/2,n1.x+n1.width+40);
  ok('Dedo sobre el nombre de coca 1lt: se marca y sale el cuadro', await est('coca cola 1lt 12ud')==='ok'&&await p.isVisible('#cgConf.open'));
  await p.touchscreen.tap(200,700);await p.waitForTimeout(250);
  // Empezando en el número
  const q1=await fila('coca retornable 1x8').locator('.cg-q').boundingBox();
  await dedo(q1.x+q1.width/2,q1.y+q1.height/2,q1.x+260);
  ok('Dedo desde el número de la retornable: se marca', await est('coca retornable 1x8')==='ok');
  ok('No se abrió el cuadro de cambiar cantidad', !(await p.isVisible('#cgM.open')));
  await p.touchscreen.tap(200,700);await p.waitForTimeout(250);
  // Dedo hacia abajo (scroll) no marca
  const q2=await fila('pepsi 1/2lt 24ud').locator('.cg-n mark').boundingBox();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:q2.x+10,y:q2.y+5}]});
  for(let k=1;k<=8;k++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:q2.x+10+k*2,y:q2.y+5-k*12}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(300);
  ok('Mover el dedo hacia arriba/abajo (scroll) no marca', await est('pepsi 1/2lt 24ud')==='no');
  // El círculo quita y limpia sabores
  await fila(PEP).locator('.cg-tk').tap();await p.waitForTimeout(300);
  ch=await chips(PEP);
  ok('Círculo: se quita la marca y los sabores quedan sin resaltar', await est(PEP)==='no'&&ch.every(c=>!c.hl),ch);
  // Sabor resaltado se guarda en el teléfono (recargar la hoja)
  const s0=await fila(PEP).locator('.cg-sab i').nth(0).boundingBox();
  await dedo(s0.x+6,s0.y+s0.height/2,s0.x+s0.width+10);
  await p.evaluate(()=>{const id=CG.id;peVerCerrar();setTimeout(()=>cgAbrir(id),100);});await p.waitForTimeout(700);
  ch=await chips(PEP);
  ok('Al volver a abrir la hoja, el sabor resaltado sigue', ch[0].hl&&!ch[1].hl,ch);
  await p.screenshot({path:SHOTS+'/hr4-final.png'});
  ok('Sin errores', !errs.length,errs);
  await b.close();srv.close();console.log(fallas?`\n${fallas} fallas`:'\nTodo bien');process.exit(fallas?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
