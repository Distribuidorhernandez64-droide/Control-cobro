// Empaque (24/12/2026): tres teléfonos a la vez contra la base REAL (Postgres con todos los .sql del repo), sin Supabase.
// Necesita: npm i playwright-core @supabase/supabase-js@2.119.0 pg  y Postgres local:
//   PGURL=postgres://postgres@127.0.0.1:55440/postgres  (roles anon/authenticated, esquema auth con auth.jwt(); ver LEEME)
const {chromium}=require('playwright-core'),{Pool}=require('pg'),http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..'),SHOTS=path.join(__dirname,'capturas');fs.mkdirSync(SHOTS,{recursive:true});
const pool=new Pool({connectionString:process.env.PGURL||'postgres://postgres@127.0.0.1:55440/postgres',max:8});
const UMD=fs.readFileSync(require.resolve('@supabase/supabase-js/dist/umd/supabase.js'),'utf8');
let fallas=0;const ok=(n,c,x)=>{console.log((c?'✅ ':'❌ ')+n+(c||x===undefined?'':'  → '+JSON.stringify(x)));if(!c)fallas++;};
const srv=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(fs.readFileSync(path.join(ROOT,'empaque/index.html')));}).listen(8896);
// Como PostgREST: cada llamada con el rol authenticated y el correo de la sesión
async function como(correo,sql,vals){const c=await pool.connect();try{await c.query('begin');await c.query('set local role authenticated');await c.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({email:correo,role:'authenticated'})]);
  const r=await c.query(sql,vals);await c.query('commit');return r.rows;}catch(e){await c.query('rollback');throw e;}finally{c.release();}}
async function rpc(correo,fn,a={}){const k=Object.keys(a);const arr=v=>Array.isArray(v)&&fn!=='emp_asignar'?JSON.stringify(v):v!==null&&typeof v==='object'&&!Array.isArray(v)?JSON.stringify(v):v;
  return (await como(correo,`select ${fn}(${k.map((x,i)=>`${x} => $${i+1}`).join(',')}) as r`,k.map(x=>arr(a[x]))))[0].r;}
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const CLAVES={'leslie@empaque.local':'l','brenda@empaque.local':'b','yesi@empaque.local':'y','cesar@cobros.local':'c'};
const PC='facturacion@cobros.local';
const L=(c,d,q,p,m)=>({c,d,q,p,x:0,m:m||''});
const N={101:['CLTE GCO. juana',[L('chi','galleta chiky 12ud',1,9),L('can','galleta can can extra 12ud',1,10),L('lak','---sopa laky men sobre camaron 24ud',2,46),L('azu','---azucar caña real 500g ud',6,4.5),L('coc','----coca cola 1lt 12ud',3,72)]],
 102:['TIENDA DON MATEO',[L('chi','galleta chiky 12ud',2,9),L('soy','salsa soya ina 5oz ud',6,5.5),L('SALARROBA','---sal x arroba (25lb)',1,29)]],
 103:['charuc',[L('chi','galleta chiky 12ud',1,9),L('tor','tortrix surtido 12un',2,21,'1 limon 1 barbacoa')]],
 104:['PEDRO',[L('can','galleta can can extra 12ud',2,10),L('azu','---azucar caña real 500g ud',12,4.5)]],
 105:['SOLO GASEOSA',[L('coc','----coca cola 1lt 12ud',3,72),L('hue','---huevos medianos',1,30)]],
 106:['IRMA',[L('soy','salsa soya ina 5oz ud',3,5.5)]]};
const monica=(n,f)=>{const d=N[n][1];f(d);return pool.query('update pendientes_entrega set detalle=$2 where nro=$1',[n,JSON.stringify(d)]);};
(async()=>{
  await pool.query("truncate empaque_codigo,empaque_grupos,empaque_marcas,empaque_notas,empaque_catalogo,puente restart identity cascade");await pool.query("alter table pendientes_entrega disable trigger all;delete from pendientes_entrega;alter table pendientes_entrega enable trigger all");
  for(const n in N)await pool.query("insert into pendientes_entrega(nro,fecha,hora,cliente,vendedor,vendedor_id,total,detalle) values($1,emp_hoy(),'08:00',$2,'brenda (pueblo)',42,999.99,$3)",[n,N[n][0],JSON.stringify(N[n][1])]);
  await pool.query("insert into puente(id,latido) values('facturacion',1)");
  // ---- Permisos ----
  const niega=async(c,s)=>{try{const r=await como(c,s);return r.length===0;}catch(e){return true;}};
  for(const t of ['pendientes_entrega','dias','respaldos','alertas','reportes_pedidos','puente','notas_tiendas','kardex_pedidos','empaque_marcas'])
    ok(`Leslie no puede leer ${t}`,await niega('leslie@empaque.local',`select * from ${t}`));
  ok('Leslie no puede cambiar notas de Cobros',await (async()=>{try{await como('leslie@empaque.local',"update pendientes_entrega set total=1");}catch(e){}return +(await pool.query('select min(total) t from pendientes_entrega')).rows[0].t===999.99;})());
  ok('Leslie no puede agregar notas de Cobros',await (async()=>{try{await como('leslie@empaque.local',"insert into pendientes_entrega(nro,fecha) values(9,now())");return false;}catch(e){return true;}})());
  ok('Cobros (César, tienda, PC) sigue leyendo igual',(await Promise.all(['cesar','tienda','facturacion'].map(u=>como(u+'@cobros.local','select nro from pendientes_entrega')))).every(r=>r.length===6));
  ok('PC de Cobros sigue escribiendo',(await como(PC,"update pendientes_entrega set hora='08:01' where nro=106 returning nro")).length===1);
  ok('tienda@cobros.local no entra a Empaque',await niega('tienda@cobros.local','select emp_leer(null)'));
  ok('Otro correo @empaque.local sin alta no entra',await niega('otro@empaque.local','select emp_leer(null)'));
  const todo=await rpc('yesi@empaque.local','emp_leer',{p_desde:null});
  ok('A Empaque no llegan precios ni totales',!/"p"|total|72|4\.5|999/.test(JSON.stringify(todo.pedidos)));
  const l101=todo.pedidos.find(p=>p.n===101).l.map(x=>x.c).sort();
  ok('Laky, azúcar y sal sí van; coca y huevos no',JSON.stringify(l101)==='["azu","can","chi","lak"]'&&todo.pedidos.find(p=>p.n===102).l.some(x=>x.c==='SALARROBA')&&todo.pedidos.find(p=>p.n===105).l.length===0,l101);
  ok('Yesi no puede asignar',await (async()=>{try{await rpc('yesi@empaque.local','emp_asignar',{p_notas:[101],p_para:'Yesi'});return false;}catch(e){return /encargada/.test(e.message);}})());
  await rpc(PC,'emp_pc_catalogo',{p_productos:[['CHICH','chicharron bolsa 12ud'],['ACH','achiote'],...Array.from({length:120},(_,i)=>['X'+i,'relleno '+i])]});

  // ---- Tres teléfonos ----
  const br=await chromium.launch({executablePath:process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
  const tel=async(correo)=>{const ctx=await br.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}),p=await ctx.newPage();p.setDefaultTimeout(6000);p.errs=[];p.red=true;p.bytes=0;p.on('pageerror',e=>p.errs.push(e.message));
    await p.route('**/cdn.jsdelivr.net/**',r=>r.fulfill({contentType:'application/javascript',body:UMD}));await p.route('**/fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
    await p.route('https://shlolncjhfzqmcllwjrk.supabase.co/**',async r=>{if(!p.red)return r.abort();const u=new URL(r.request().url()),j=(s,b)=>{const t=JSON.stringify(b);p.bytes+=t.length;return r.fulfill({status:s,contentType:'application/json',body:t});};
      if(u.pathname==='/auth/v1/token'){const d=JSON.parse(r.request().postData());if(d.password&&CLAVES[d.email]!==d.password)return j(400,{code:400,error_code:'invalid_credentials',msg:'Invalid login credentials'});const now=Math.floor(Date.now()/1000);const user={id:'u',aud:'authenticated',role:'authenticated',email:d.email};
        return j(200,{access_token:b64({alg:'HS256'})+'.'+b64({email:d.email,exp:now+3600})+'.x',token_type:'bearer',expires_in:3600,expires_at:now+3600,refresh_token:'r',user});}
      if(u.pathname.startsWith('/rest/v1/rpc/')){const quien=JSON.parse(Buffer.from(r.request().headers().authorization.split('.')[1],'base64url')).email;
        try{return j(200,await rpc(quien,u.pathname.split('/').pop(),JSON.parse(r.request().postData()||'{}')));}catch(e){return j(400,{code:e.code||'P0001',message:e.message});}}
      return j(200,{});});
    await p.goto('http://localhost:8896/');await p.fill('#lu',correo);await p.fill('#lp','mala');await p.click('#fl button');await p.waitForTimeout(300);p.malo=await p.textContent('#le');
    await p.fill('#lp',correo[0]);await p.click('#fl button');await p.waitForSelector('.yo');return p;};
  const T=(p,s)=>p.locator(s).first(),sinc=p=>p.evaluate(()=>traer()).then(()=>p.waitForTimeout(250)),foto=(p,n)=>p.screenshot({path:`${SHOTS}/emp-${n}.png`});
  const f=(p,t)=>p.locator('.f',{hasText:t}).first();
  const num=async(p,t,q)=>{await f(p,t).locator('[data-a=num]').click();for(const c of q)await T(p,`[data-a=tec][data-v="${c}"]`).click();await T(p,'[data-a=nok]').click();await p.waitForTimeout(80);};
  const desliza=async(p,t)=>{const x=f(p,t);await x.evaluate(e=>e.scrollIntoView({block:'center'}));const b=await x.boundingBox();await p.mouse.move(b.x+80,b.y+20);await p.mouse.down();for(let k=1;k<9;k++)await p.mouse.move(b.x+80+k*25,b.y+20);await p.mouse.up();await p.waitForTimeout(100);};
  const todoMarcar=async p=>{const n=await p.locator('.f').count();for(let i=0;i<n;i++){const c=await p.locator('.f').nth(i).getAttribute('class');if(!/ ok| pa/.test(c))await p.locator('.f').nth(i).locator('.c').click();await p.waitForTimeout(60);}};
  const le=await tel('leslie'),je=await tel('yesi'),bre=await tel('brenda');
  ok('Contraseña mala: avisa',le.malo==='Usuario o contraseña incorrectos',le.malo);
  ok('Leslie ve 5 pedidos (el de solo gaseosa no)',(await le.locator('[data-a=sel]').count())===5);
  ok('Yesi no ve "Sin asignar"',!(await je.locator('[data-a=sel]').count())&&(await je.textContent('#app')).includes('Sin pedidos por sacar'));
  await foto(le,'1-inicio');
  const asigna=async(ns,w)=>{for(const n of ns)await T(le,`[data-a=sel][data-v="${n}"]`).click();await T(le,'[data-a=asignar]').click();await T(le,`[data-a=dar][data-v=${w}]`).click();await le.waitForTimeout(400);};
  await asigna([101,102,103],'Yesi');await asigna([106],'Yesi');await asigna([104],'Brenda');
  await sinc(je);await sinc(bre);
  ok('Yesi tiene 2 grupos; Brenda solo el suyo',(await je.locator('[data-a=sacar]').count())===2&&(await bre.locator('[data-a=sacar]').count())===1);
  ok('La misma nota no se puede asignar dos veces',await (async()=>{try{await rpc('leslie@empaque.local','emp_asignar',{p_notas:[101],p_para:'Brenda'});return false;}catch(e){return /ya está asignada/.test(e.message);}})());
  // Sacar
  await T(je,'[data-a=sacar]').click();const filas=await je.$$eval('.f',a=>a.map(x=>x.querySelector('.q').textContent+' '+x.querySelector('mark').textContent));
  ok('Consolidado suma bien (4 chiky, 6 soya, 1 sal…)',JSON.stringify(filas)===JSON.stringify(['6 azucar caña real 500g ud','1 galleta can can extra 12ud','4 galleta chiky 12ud','6 salsa soya ina 5oz ud','1 sal x arroba (25lb)','2 sopa laky men sobre camaron 24ud','2 tortrix surtido 12un'].sort((a,b)=>a.replace(/^\S+ /,'').localeCompare(b.replace(/^\S+ /,''),'es'))),filas);
  ok('Se ve el sabor',(await f(je,'tortrix').textContent()).includes('1 limon 1 barbacoa'));
  await desliza(je,'azucar');ok('Deslizar marca',/ ok/.test(await f(je,'azucar').getAttribute('class')));
  je.red=false;await f(je,'chiky').locator('.c').click();await je.waitForTimeout(300);ok('Sin internet: se ve marcado y avisa',/ ok/.test(await f(je,'chiky').getAttribute('class'))&&(await je.textContent('#franja')).includes('1 marca por enviar'),await je.textContent('#franja'));
  je.red=true;await je.evaluate(()=>mandar());await je.waitForTimeout(400);ok('Al volver, se manda sola',+(await pool.query("select q from empaque_marcas where paso='sac' and codigo='chi'")).rows[0].q===4);
  await num(je,'laky','1.5');ok('Escribir 1.5 de 2',(await f(je,'laky').textContent()).includes('Sacado 1.5 de 2'));
  await foto(je,'2-sacar');await todoMarcar(je);
  await monica(103,d=>{d[1].q=3;});await sinc(je);
  ok('Monica cambió mientras saca: en rojo',(await f(je,'tortrix').textContent()).includes('Monica cambió: ahora 3 · sacado 2')&&await T(je,'[data-a=listo]').isDisabled());
  await f(je,'tortrix').locator('.c').click();await T(je,'[data-a=listo]').click();await je.waitForTimeout(400);
  // Empacar (Leslie)
  await sinc(le);ok('Leslie lo ve listo',(await le.textContent('#app')).includes('listo para empacar'));
  await T(le,'[data-a=empacar]').click();await le.waitForTimeout(400);
  ok('No alcanza: laky 2 y en la mesa 1.5',(await f(le,'laky').textContent()).includes('No alcanza: en la mesa hay 1.5'));
  await num(le,'laky','0.5');await num(le,'chiky','0');await num(le,'azucar','8');await f(le,'can can').locator('.c').click();
  await T(le,'[data-a=mas]').click();await le.fill('#busp','chich');await T(le,'[data-a=agr]').click();await T(le,'[data-a=nok]').click();await le.waitForTimeout(150);
  ok('Agregó chicharrón',(await f(le,'chicharron').textContent()).includes('Agregado'));
  await foto(le,'3-empacar');await T(le,'[data-a=bul]').click();await le.fill('#b_bolsa','1');await le.fill('#b_caja','2');await le.fill('#b_color','negra');await le.fill('#b_G','1');await T(le,'[data-a=exm][data-v=sal]').click();await T(le,'[data-a=exm][data-v=papel]').click();await le.fill('#x_1','2');await foto(le,'4-bultos');await T(le,'[data-a=bok]').click();await le.waitForTimeout(400);
  for(let i=0;i<2;i++){await T(le,'.pie [data-a=ped]').click();await todoMarcar(le);await T(le,'.pie [data-a=bul]').click();await le.fill('#b_caja','1');await T(le,'[data-a=bok]').click();await le.waitForTimeout(400);}
  await sinc(je);ok('Yesi ve que Leslie empaca',(await je.textContent('#app')).includes('Leslie está empacando'));
  await T(le,'[data-a=cerrar_g]').click();const c=await le.textContent('.hoja');ok('Mesa: deben quedar 1 chiky y 1 laky',c.includes('1 galleta chiky')&&c.includes('1 sopa laky'),c);
  await T(le,'[data-a=vacia]').click();await le.waitForTimeout(600);
  const co=n=>le.locator('.co',{hasText:'Nota de entrega '+n});const tx=async n=>(await co(n).textContent()).replace(/\s+/g,' ');
  ok('Notas por cerrar: la lista exacta de Juana',/chiky 12ud ?Eliminar/.test(await tx(101))&&(await tx(101)).includes('2 → 0.5')&&(await tx(101)).includes('6 → 8')&&(await tx(101)).includes('Agregar 1')&&(await tx(101)).includes('Por modificar'),await tx(101));
  ok('Las completas van directo a Imprimir',(await tx(102)).includes('Por imprimir')&&(await tx(103)).includes('Por imprimir'));await foto(le,'5-cerrar');
  // La modifican mal en Monica
  await monica(101,d=>{d.splice(0,1);d.find(x=>x.c==='lak').q=1;d.find(x=>x.c==='azu').q=8;d.push(L('CHICH','chicharron bolsa 12ud',1,12));});await sinc(le);
  ok('Mal modificada: alarma con las dos cantidades',(await tx(101)).includes('No coincide')&&(await tx(101)).includes('Empacado 0.5 · Monica 1'),await tx(101));await foto(le,'6-nocoincide');
  ok('No deja imprimir si no coincide',await (async()=>{try{await rpc('leslie@empaque.local','emp_imprimir',{p_nro:101});return false;}catch(e){return /no coincide/.test(e.message);}})());
  await monica(101,d=>{d.find(x=>x.c==='lak').q=0.5;});await sinc(le);ok('Corregida: pasa a Por imprimir',(await tx(101)).includes('Por imprimir'),await tx(101));
  await co(101).locator('[data-a=impr]').click();await le.waitForTimeout(500);
  const cola=await rpc(PC,'emp_pc_cola'),cola2=await rpc(PC,'emp_pc_cola');ok('La PC recibe el pedido una sola vez',JSON.stringify(cola.imprimir)==='[101]'&&cola2.imprimir.length===0,{cola,cola2});
  const nt=cola.notas.find(x=>x.n===101);ok('La PC recibe bolsas, cajas, quién empacó y revisó',nt.bultos.bolsa==='1'&&nt.bultos.caja==='2'&&nt.empaco==='Leslie'&&nt.reviso==='Leslie'&&nt.bultos.ex[1][0]==='2',nt);
  await rpc(PC,'emp_pc_impresa',{p_nro:101,p_det:N[101][1]});await sinc(le);ok('Impresa y coincide: verde',(await tx(101)).includes('Impresa')&&(await tx(101)).includes('Coincide con Monica'),await tx(101));
  await rpc(PC,'emp_pc_impresa',{p_nro:102,p_det:[...N[102][1].slice(0,1)]});await sinc(le);ok('Si lo impreso no es lo empacado, no queda en verde',(await tx(102)).includes('Por imprimir'));
  await monica(101,d=>{d.find(x=>x.c==='azu').q=9;});await sinc(le);ok('Si alguien la cambia después: alarma otra vez',(await tx(101)).includes('No coincide'));await monica(101,d=>{d.find(x=>x.c==='azu').q=8;});await sinc(le);
  // Modificar desde el teléfono con código
  await monica(101,d=>{d.find(x=>x.c==='azu').q=6;});await sinc(le);const modi=async cod=>{await co(101).locator('[data-a=modi]').click();await le.fill('#cod',cod);await T(le,'[data-a=modi2]').click();await le.waitForTimeout(500);};
  await modi('1111');ok('Sin código puesto por César: no modifica',(await le.textContent('#ce')).includes('César todavía no'));await T(le,'.btn[data-a=cerrar]').click();
  ok('Leslie no puede poner el código',await (async()=>{try{await rpc('leslie@empaque.local','emp_poner_codigo',{p_codigo:'1234'});return false;}catch(e){return /Solo César/.test(e.message);}})());
  await rpc('cesar@cobros.local','emp_poner_codigo',{p_codigo:'4826'});ok('El código queda cifrado',!(await pool.query('select hash from empaque_codigo')).rows[0].hash.includes('4826'));
  await modi('1111');ok('Código malo: avisa',(await le.textContent('#ce'))==='Código incorrecto',await le.textContent('#ce'));await foto(le,'8-codigo');
  await le.fill('#cod','4826');await T(le,'[data-a=modi2]').click();await le.waitForTimeout(500);ok('Código bueno: "Modificando en Monica…"',(await tx(101)).includes('Modificando en Monica'),await tx(101));
  const q1=await rpc(PC,'emp_pc_cola'),q2=await rpc(PC,'emp_pc_cola');ok('La PC recibe la modificación una sola vez, con lo empacado',q1.modificar.length===1&&q1.modificar[0].final.find(x=>x.c==='azu').a===8&&q1.modificar[0].por==='Leslie'&&!q2.modificar.length,q1.modificar);
  await rpc(PC,'emp_pc_modificada',{p_nro:101,p_error:'Monica no contesta'});await sinc(le);ok('Si Monica falla: se ve el error y se puede repetir',(await tx(101)).includes('Monica no contesta')&&await co(101).locator('[data-a=modi]').isVisible());
  await rpc('leslie@empaque.local','emp_modificar',{p_nro:101,p_codigo:'4826'});await rpc(PC,'emp_pc_cola');await monica(101,d=>{d.find(x=>x.c==='azu').q=8;});await rpc(PC,'emp_pc_modificada',{p_nro:101});await sinc(le);
  ok('Modificada: dice quién y ya coincide',(await tx(101)).includes('Modificó Leslie')&&(await tx(101)).includes('Coincide con Monica'),await tx(101));
  await monica(101,d=>{d.push(L('NUE','producto nuevo',1,5));});ok('Si agregaron algo en Monica después: no lo pisa',await (async()=>{try{await rpc('leslie@empaque.local','emp_modificar',{p_nro:101,p_codigo:'4826'});return false;}catch(e){return /Agregaron producto nuevo/.test(e.message);}})());await monica(101,d=>{d.pop();});
  for(let i=0;i<5;i++)await rpc('leslie@empaque.local','emp_modificar',{p_nro:101,p_codigo:'0000'});ok('5 códigos malos: espera 10 minutos',/Demasiados/.test((await rpc('leslie@empaque.local','emp_modificar',{p_nro:101,p_codigo:'4826'})).msg));
  ok('Yesi no puede modificar',await (async()=>{try{await rpc('yesi@empaque.local','emp_modificar',{p_nro:101,p_codigo:'4826'});return false;}catch(e){return /encargada/.test(e.message);}})());await sinc(le);
  // Reabrir, anulada, quien saca empaca
  await T(le,'[data-a=home]').click();await T(le,'[data-a=fin]').click();await T(le,'[data-a=reabrir]').click();await le.waitForTimeout(500);ok('Abrir para corregir: vuelve a empacar',(await le.textContent('h1')).startsWith('Empacar grupo 1'));
  await T(le,'[data-a=home]').click();await sinc(bre);await T(bre,'[data-a=sacar]').click();await todoMarcar(bre);await T(bre,'[data-a=listo]').click();await bre.waitForTimeout(400);
  await bre.locator('[data-a=empacar]',{hasText:'PEDRO'}).click();ok('Quien sacó y quiere empacar: aviso',(await bre.textContent('.hoja')).includes('Es mejor que empaque otra persona'));await T(bre,'[data-a=igual]').click();await bre.waitForTimeout(400);
  await pool.query('update pendientes_entrega set anulada=true where nro=104');await sinc(bre);ok('Anulada en Monica: avisa y no se empaca',(await bre.textContent('#app')).includes('Nota anulada en Monica'));await foto(bre,'7-anulada');
  await T(bre,'[data-a=cerrar_g]').click();await T(bre,'[data-a=vacia]').click();await bre.waitForTimeout(400);ok('Grupo con nota anulada se puede terminar',(await pool.query("select estado from empaque_grupos where num=3")).rows[0].estado==='cerrado');
  // Cancelar
  await sinc(le);await le.locator('[data-a=sacar]',{hasText:'IRMA'}).click();await T(le,'[data-a=cancelar]').click();await T(le,'[data-a=cancelar2]').click();await le.waitForTimeout(500);ok('Quitar la asignación: Irma regresa a Sin asignar',(await le.locator('[data-a=sel][data-v="106"]').count())===1);
  // Datos que baja un teléfono sin cambios
  await pool.query('select pg_sleep(9)');await sinc(je);const una=JSON.stringify(await rpc('yesi@empaque.local','emp_leer',{p_desde:new Date(Date.now()-8000).toISOString()})).length;ok('Sin cambios baja muy poco (<400 letras por consulta)',una<400,una);
  // Recargar: la sesión queda
  await je.reload();await je.waitForSelector('.yo');ok('Al volver a abrir no pide contraseña',true);
  ok('Nada se sale de la pantalla',(await le.evaluate(()=>document.documentElement.scrollWidth))===390);
  ok('Sin errores en las pantallas',![le,je,bre].some(p=>p.errs.length),[le,je,bre].map(p=>p.errs));
  console.log(fallas?`\n${fallas} fallas`:'\nTodo bien');await br.close();srv.close();await pool.end();process.exit(fallas?1:0);
})().catch(e=>{console.log('❌',e.message.slice(0,600));process.exit(1);});
