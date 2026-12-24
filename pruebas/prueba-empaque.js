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
 106:['IRMA',[L('soy','salsa soya ina 5oz ud',3,5.5)]],107:['ANULADO',[L('soy','salsa soya ina 5oz ud',1,5.5)]]};
const monica=(n,f)=>{const d=N[n][1];f(d);return pool.query('update pendientes_entrega set detalle=$2 where nro=$1',[n,JSON.stringify(d)]);};
(async()=>{
  await pool.query("truncate empaque_codigo,empaque_registro,empaque_grupos,empaque_marcas,empaque_notas,empaque_catalogo,puente restart identity cascade");await pool.query("alter table pendientes_entrega disable trigger all;delete from pendientes_entrega;alter table pendientes_entrega enable trigger all");
  for(const n in N)await pool.query("insert into pendientes_entrega(nro,fecha,hora,cliente,vendedor,vendedor_id,total,detalle) values($1,emp_hoy(),'08:00',$2,'brenda (pueblo)',42,999.99,$3)",[n,N[n][0],JSON.stringify(N[n][1])]);
  await pool.query("insert into puente(id,latido) values('facturacion',1)");
  // ---- Permisos ----
  const niega=async(c,s)=>{try{const r=await como(c,s);return r.length===0;}catch(e){return true;}};
  for(const t of ['pendientes_entrega','dias','respaldos','alertas','reportes_pedidos','puente','notas_tiendas','kardex_pedidos','empaque_marcas'])
    ok(`Leslie no puede leer ${t}`,await niega('leslie@empaque.local',`select * from ${t}`));
  ok('Leslie no puede cambiar notas de Cobros',await (async()=>{try{await como('leslie@empaque.local',"update pendientes_entrega set total=1");}catch(e){}return +(await pool.query('select min(total) t from pendientes_entrega')).rows[0].t===999.99;})());
  ok('Leslie no puede agregar notas de Cobros',await (async()=>{try{await como('leslie@empaque.local',"insert into pendientes_entrega(nro,fecha) values(9,now())");return false;}catch(e){return true;}})());
  ok('Cobros (César, tienda, PC) sigue leyendo igual',(await Promise.all(['cesar','tienda','facturacion'].map(u=>como(u+'@cobros.local','select nro from pendientes_entrega')))).every(r=>r.length===7));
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
  ok('Leslie ve 6 pedidos (el de solo gaseosa no)',(await le.locator('[data-a=sel]').count())===6);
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
  ok('Monica cambió mientras saca: en rojo',(await f(je,'tortrix').textContent()).includes('Monica cambió: ahora 3 · sacado 2'));
  await f(je,'tortrix').locator('.c').click();
  // No encontró 2 productos: puede terminar igual
  await f(je,'salsa soya').locator('.c').click();await num(je,'sal x arroba','0');await T(je,'[data-a=listo]').click();ok('Terminar con productos sin marcar: avisa cuáles',(await je.textContent('.hoja')).includes('1 producto sin marcar')&&(await je.textContent('.hoja')).includes('salsa soya'),await je.textContent('.hoja').catch(()=>''));await foto(je,'2b-sin-marcar');
  await T(je,'[data-a=listo2]').click();await je.waitForTimeout(400);
  // Empacar (Leslie)
  await sinc(le);ok('Leslie lo ve listo, con 2 sin encontrar',(await le.textContent('#app')).includes('listo para empacar')&&(await le.textContent('#app')).includes('2 productos sin encontrar'));
  const tx=async()=>(await le.textContent('.co')).replace(/\s+/g,' ');
  await T(le,'[data-a=empacar]').click();await le.waitForTimeout(400);
  ok('No alcanza: laky 2 y en la mesa 1.5',(await f(le,'laky').textContent()).includes('No alcanza: en la mesa hay 1.5'));
  await num(le,'laky','0.5');await num(le,'chiky','0');await num(le,'azucar','8');await f(le,'can can').locator('.c').click();
  await T(le,'[data-a=mas]').click();await le.fill('#busp','chich');await T(le,'[data-a=agr]').click();await T(le,'[data-a=nok]').click();await le.waitForTimeout(150);
  ok('Agregó chicharrón',(await f(le,'chicharron').textContent()).includes('Agregado'));await foto(le,'3-empacar');
  // Notas extras: 2 + "det" → detergente
  await T(le,'[data-a=bul]').click();await le.fill('#b_bolsa','1');await le.fill('#b_caja','2');await le.fill('#b_color','negra');await le.fill('#b_G','1');
  await le.fill('#otq','2');await le.fill('#otra','det');const rec=await le.$$eval('#rec .n',a=>a.map(x=>x.textContent));ok('Al escribir "det" sale detergente',JSON.stringify(rec)==='["detergente"]',rec);await foto(le,'4-extras');await T(le,'#rec .n').click();
  ok('Queda "2 detergente" y conserva bolsas y cajas',(await le.inputValue('#x_0'))==='2'&&(await le.textContent('.ex')).includes('detergente')&&(await le.inputValue('#b_caja'))==='2');
  await le.fill('#otra','Granos basicos');await le.press('#otra','Enter');await le.locator('#rec [data-a=exz][data-v="papel"]').click();ok('La X borra papel de la lista',!(await le.textContent('#rec')).includes('papel'));
  await T(le,'[data-a=bok]').click();await le.waitForTimeout(700);
  ok('Queda guardado "granos basicos" para la próxima; papel no',(await pool.query("select nombre from empaque_extras where not oculto order by 1")).rows.map(x=>x.nombre).join()==='detergente,granos basicos,maíz,sal',(await pool.query("select nombre from empaque_extras where not oculto order by 1")).rows);
  // Un solo pedido cerrado, los otros pendientes
  ok('Pedido cerrado: sale el cuadro de cambios',/Se elimina ?galleta chiky/.test(await tx())&&/Cambia la cantidad/.test(await tx())&&(await tx()).includes('6 → 8')&&(await tx()).includes('2 → 0.5')&&/Se agrega ?chicharron/.test(await tx()),await tx());
  ok('Los otros 2 siguen pendientes',(await le.textContent('.pie')).includes('2 pedidos pendientes'),await le.textContent('.pie'));
  ok('Sin código de César no hay botón de modificar',!(await le.locator('[data-a=modi]').count())&&(await tx()).includes('por quien tiene el código'));
  ok('Leslie no se puede dar acceso sola',await (async()=>{try{await rpc('leslie@empaque.local','emp_poner_codigo',{p_nombre:'Leslie',p_codigo:'1234'});return false;}catch(e){return /Solo César/.test(e.message);}})());
  const ce=await tel('cesar');await T(ce,'[data-a=accesos]').click();await T(ce,'[data-a=cod][data-v=Leslie]').click();await ce.fill('#cod','4826');await T(ce,'[data-a=cod2]').click();await ce.waitForTimeout(500);ok('César da acceso a Leslie',(await ce.textContent('.hoja')).includes('LeslieCon código')&&(await ce.textContent('.hoja')).includes('BrendaSin acceso'),await ce.textContent('.hoja'));await foto(ce,'9-accesos');
  ok('El código queda cifrado y no se repite entre personas',!(await pool.query('select hash from empaque_codigo')).rows[0].hash.includes('4826')&&await (async()=>{try{await rpc('cesar@cobros.local','emp_poner_codigo',{p_nombre:'Brenda',p_codigo:'4826'});return false;}catch(e){return /otra persona/.test(e.message);}})());
  await sinc(le);await foto(le,'5-pedido');
  const modi=async c=>{await T(le,'[data-a=modi]').click();await le.fill('#cod',c);await T(le,'[data-a=modi2]').click();await le.waitForTimeout(500);};
  await modi('1111');ok('Código malo: avisa',(await le.textContent('#ce'))==='Código incorrecto');await foto(le,'8-codigo');await le.fill('#cod','4826');await T(le,'[data-a=modi2]').click();await le.waitForTimeout(500);ok('Código bueno: "Modificando en Monica…"',(await tx()).includes('Modificando en Monica'),await tx());
  const q1=await rpc(PC,'emp_pc_cola'),q2=await rpc(PC,'emp_pc_cola');ok('La PC lo recibe una sola vez, con lo empacado',q1.modificar.length===1&&q1.modificar[0].final.find(x=>x.c==='azu').a===8&&q1.modificar[0].por==='Leslie'&&!q2.modificar.length,q1.modificar);
  await rpc(PC,'emp_pc_modificada',{p_nro:101,p_error:'Monica no contesta'});await sinc(le);ok('Si Monica falla: se ve el error y se repite',(await tx()).includes('Monica no contesta')&&await T(le,'[data-a=modi]').isVisible());
  // La modifican mal a mano
  await monica(101,d=>{d.splice(0,1);d.find(x=>x.c==='lak').q=1;d.find(x=>x.c==='azu').q=8;d.push(L('CHICH','chicharron bolsa 12ud',1,12));});await sinc(le);
  ok('Mal modificada: alarma con las dos cantidades',(await tx()).includes('No coincide')&&(await tx()).includes('Empacado 0.5 · Monica 1'),await tx());await foto(le,'6-nocoincide');
  ok('No deja imprimir si no coincide',await (async()=>{try{await rpc('leslie@empaque.local','emp_imprimir',{p_nro:101});return false;}catch(e){return /no coincide/.test(e.message);}})());
  await modi('4826');await rpc(PC,'emp_pc_cola');await monica(101,d=>{d.find(x=>x.c==='lak').q=0.5;});await rpc(PC,'emp_pc_modificada',{p_nro:101});await sinc(le);ok('Modificada: dice quién autorizó',(await tx()).includes('autorizó Leslie')&&(await tx()).includes('Por imprimir'),await tx());
  await T(le,'[data-a=impr]').click();await le.waitForTimeout(500);const cola=await rpc(PC,'emp_pc_cola'),cola2=await rpc(PC,'emp_pc_cola');ok('Imprime una sola vez',JSON.stringify(cola.imprimir)==='[101]'&&!cola2.imprimir.length,cola.imprimir);
  const nt=cola.notas.find(x=>x.n===101);ok('La PC recibe bolsas, cajas, extras, quién empacó y revisó',nt.bultos.bolsa==='1'&&nt.bultos.caja==='2'&&nt.empaco==='Leslie'&&nt.reviso==='Leslie'&&nt.bultos.ex[0].join()==='2,detergente',nt);
  await rpc(PC,'emp_pc_impresa',{p_nro:101,p_det:N[101][1]});await sinc(le);ok('Impresa y coincide: verde',(await tx()).includes('Impresa')&&(await tx()).includes('coincide con Monica'),await tx());
  await monica(101,d=>{d.find(x=>x.c==='azu').q=9;});await sinc(le);ok('Si alguien la cambia después: alarma otra vez',(await tx()).includes('No coincide'));await monica(101,d=>{d.push(L('NUE','producto nuevo',1,5));});ok('Si agregaron algo en Monica: no lo pisa',await (async()=>{try{await rpc('leslie@empaque.local','emp_modificar',{p_nro:101,p_codigo:'4826'});return false;}catch(e){return /Agregaron producto nuevo/.test(e.message);}})());await monica(101,d=>{d.pop();d.find(x=>x.c==='azu').q=8;});await sinc(le);
  // El grupo sigue abierto: después el segundo pedido
  await T(le,'[data-a=home]').click();ok('Inicio: 1 empacado y el grupo sigue',/1 de 6 pedidos/.test(await le.textContent('#app'))&&(await le.textContent('#app')).includes('1 de 3 pedidos cerrados'),(await le.textContent('#app')).slice(0,200));
  await T(le,'[data-a=empacar]').click();await le.waitForTimeout(300);await T(le,'[data-a=ped][data-v="102"]').click();
  ok('Dice quién no lo marcó y quién dijo que no hay',(await f(le,'salsa soya').textContent()).includes('Yesi no lo marcó')&&(await f(le,'sal x').textContent()).includes('No hay, según Yesi'));await foto(le,'3b-faltan');
  await f(le,'salsa soya').locator('.c').click();ok('Tocarlo abre el teclado: escribir lo que se encontró',(await le.textContent('.hoja')).includes('Escribir lo que se encontró'));await T(le,'[data-a=tec][data-v="2"]').click();await T(le,'[data-a=nok]').click();
  await num(le,'sal x','0');await f(le,'chiky').locator('.c').click();ok('Encontraron 2 de 6',(await f(le,'salsa soya').textContent()).includes('Van 2 de 6'));
  const cierra=async p=>{await T(p,'[data-a=bul]').click();await p.fill('#b_caja','1');await T(p,'[data-a=bok]').click();await p.waitForTimeout(700);};
  await cierra(le);ok('Sal: se elimina; soya 6 → 2',/Se elimina ?sal x/.test(await tx())&&(await tx()).includes('6 → 2'),await tx());
  ok('No se puede terminar el grupo con uno pendiente',await (async()=>{try{await rpc('leslie@empaque.local','emp_grupo',{p_grupo:1,p_accion:'cerrar'});return false;}catch(e){return /Falta cerrar/.test(e.message);}})());
  await T(le,'[data-a=aemp]').click();await todoMarcar(le);await cierra(le);await T(le,'[data-a=cerrar_g]').click();const c=await le.textContent('.hoja');ok('Mesa: deben quedar 1 chiky y 1 laky',c.includes('1 galleta chiky')&&c.includes('1 sopa laky')&&!/salsa|azucar|tortrix/.test(c),c);
  await T(le,'[data-a=vacia]').click();await le.waitForTimeout(700);const li=(await le.textContent('#app')).replace(/\s+/g,' ');ok('Modificar e imprimir: 2 pendientes y 1 en el historial',li.includes('2 pendientes')&&li.includes('Historial de hoy'),li.slice(0,300));await foto(le,'7-lista');
  await rpc(PC,'emp_pc_impresa',{p_nro:103,p_det:[N[103][1][0]]});await sinc(le);ok('Si lo impreso no es lo empacado, no queda en verde',(await le.locator('.co',{hasText:'Nota de entrega 103'}).textContent()).includes('Por imprimir'));
  // Abrir para corregir
  await le.locator('.co',{hasText:'Nota de entrega 103'}).locator('[data-a=abrir_n]').click();await le.waitForTimeout(600);ok('Abrir para corregir: vuelve a empacar solo ese',(await le.textContent('h1')).startsWith('Empacar grupo 1')&&(await le.textContent('h2')).includes('103'),await le.textContent('h2'));
  // Brenda: sin acceso; saca y empaca
  await sinc(bre);ok('Brenda sin código no ve "Modificar e imprimir"',!(await bre.locator('[data-a=cor]').count()));await T(bre,'[data-a=sacar]').click();await todoMarcar(bre);await T(bre,'[data-a=listo]').click();await bre.waitForTimeout(500);
  await bre.locator('[data-a=empacar]',{hasText:'PEDRO'}).click();ok('Quien sacó y quiere empacar: aviso',(await bre.textContent('.hoja')).includes('Es mejor que empaque otra persona'));await T(bre,'[data-a=igual]').click();await bre.waitForTimeout(400);await num(bre,'can can','1');await todoMarcar(bre);await cierra(bre);
  ok('Brenda cierra, pero no modifica ni imprime',(await bre.textContent('.co')).includes('por quien tiene el código')&&await (async()=>{let n=0;for(const x of ['emp_modificar','emp_imprimir'])try{await rpc('brenda@empaque.local',x,{p_nro:104});}catch(e){n+=/Sin acceso/.test(e.message);}return n===2;})());
  await rpc('cesar@cobros.local','emp_poner_codigo',{p_nombre:'Brenda',p_codigo:'7711'});await sinc(bre);ok('César le da acceso: aparece el botón',await T(bre,'[data-a=modi]').isVisible());
  ok('El código de Leslie no le sirve a Brenda',(await rpc('brenda@empaque.local','emp_modificar',{p_nro:104,p_codigo:'4826'})).ok===false);
  await rpc('cesar@cobros.local','emp_poner_codigo',{p_nombre:'Brenda',p_codigo:null});await sinc(bre);ok('Se lo quita: el botón se va',!(await bre.locator('[data-a=modi]').count()));
  for(let i=0;i<5;i++)await rpc('leslie@empaque.local','emp_modificar',{p_nro:102,p_codigo:'0000'});ok('5 códigos malos: espera 10 minutos',/Demasiados/.test((await rpc('leslie@empaque.local','emp_modificar',{p_nro:102,p_codigo:'4826'})).msg));
  ok('Registro: quién autorizó qué',(await pool.query("select quien||' '||que||' '||coalesce(nro::text,'') r from empaque_registro order by id")).rows.map(x=>x.r).filter(x=>/101/.test(x)).join('|').includes('Leslie autorizó modificar 101|')&&(await pool.query("select count(*) n from empaque_registro where que='autorizó imprimir' and nro=101 and quien='Leslie'")).rows[0].n==='1');
  await rpc('leslie@empaque.local','emp_asignar',{p_notas:[107],p_para:'Brenda'});await pool.query('update pendientes_entrega set anulada=true where nro=107');await sinc(bre);await T(bre,'[data-a=home]').click();
  const g4=(await pool.query('select max(id) i from empaque_grupos')).rows[0].i;await rpc('brenda@empaque.local','emp_grupo',{p_grupo:g4,p_accion:'listo'});await rpc('leslie@empaque.local','emp_grupo',{p_grupo:g4,p_accion:'empacar'});await sinc(le);await T(le,'[data-a=home]').click();await le.locator('[data-a=empacar]',{hasText:'ANULADO'}).click();await le.waitForTimeout(400);ok('Anulada en Monica: avisa y el grupo se puede terminar',(await le.textContent('#app')).includes('Nota anulada en Monica')&&await T(le,'[data-a=cerrar_g]').isVisible());
  await T(le,'[data-a=cerrar_g]').click();await T(le,'[data-a=vacia]').click();await le.waitForTimeout(500);await T(le,'[data-a=home]').click();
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
