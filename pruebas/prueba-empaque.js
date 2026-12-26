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
async function rpc(correo,fn,a={}){const k=Object.keys(a);const arr=v=>Array.isArray(v)&&!['emp_asignar','emp_fuera'].includes(fn)?JSON.stringify(v):v!==null&&typeof v==='object'&&!Array.isArray(v)?JSON.stringify(v):v;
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
 106:['IRMA',[L('soy','salsa soya ina 5oz ud',3,5.5)]],107:['ANULADO',[L('soy','salsa soya ina 5oz ud',1,5.5)]],108:['MIXTO',[L('coc','----coca cola 1lt 12ud',3,72),L('soy','salsa soya ina 5oz ud',1,5.5)]]};
const V={101:'silvia (quizache)',102:'silvia (quizache)',103:'silvia (quizache)',104:'brenda (pueblo)',105:'brenda (pueblo)',106:'evelin (pueblo)',107:'evelin (pueblo)',108:'edwin (morelia)'},ANU={};
const HOY=new Date().toLocaleDateString('en-CA',{timeZone:'America/Guatemala'});
// Como la PC: sube la nota por su función (trae precios a propósito: la base no los debe guardar)
const sube=(n,f)=>rpc(PC,'emp_pc_pedidos',{p_notas:[{nro:+n,fecha:f||HOY,hora:'08:00',cliente:N[n][0],vendedor_id:1,vendedor:V[n],anulada:!!ANU[n],detalle:N[n][1]}]});
const monica=(n,f)=>{f(N[n][1]);return sube(n);};
(async()=>{
  await pool.query("truncate empaque_pedidos,empaque_codigo,empaque_registro,empaque_grupos,empaque_marcas,empaque_notas,empaque_catalogo,puente restart identity cascade");await pool.query("alter table pendientes_entrega disable trigger all;delete from pendientes_entrega;alter table pendientes_entrega enable trigger all");
  for(const n of [101,104])await pool.query("insert into pendientes_entrega(nro,fecha,hora,cliente,vendedor,vendedor_id,total,detalle) values($1,emp_hoy(),'08:00',$2,'brenda (pueblo)',42,999.99,$3)",[n,N[n][0],JSON.stringify(N[n][1])]);
  for(const n in N)await sube(n);
  await pool.query("insert into puente(id,latido) values('facturacion',1)");await pool.query("delete from auth.users where email like '%@empaque.local';delete from empaque_personas where correo like '%@empaque.local' and nombre not in ('Leslie','Brenda','Yesi');delete from empaque_extras; insert into empaque_extras(nombre) values('sal'),('papel'),('maíz'),('detergente')");
  // ---- Permisos ----
  const niega=async(c,s)=>{try{const r=await como(c,s);return r.length===0;}catch(e){return true;}};
  for(const t of ['pendientes_entrega','dias','respaldos','alertas','reportes_pedidos','puente','notas_tiendas','kardex_pedidos','empaque_marcas'])
    ok(`Leslie no puede leer ${t}`,await niega('leslie@empaque.local',`select * from ${t}`));
  ok('Leslie no puede cambiar notas de Cobros',await (async()=>{try{await como('leslie@empaque.local',"update pendientes_entrega set total=1");}catch(e){}return +(await pool.query('select min(total) t from pendientes_entrega')).rows[0].t===999.99;})());
  ok('Leslie no puede agregar notas de Cobros',await (async()=>{try{await como('leslie@empaque.local',"insert into pendientes_entrega(nro,fecha) values(9,now())");return false;}catch(e){return true;}})());
  ok('Cobros (César, tienda, PC) sigue leyendo igual',(await Promise.all(['cesar','tienda','facturacion'].map(u=>como(u+'@cobros.local','select nro from pendientes_entrega')))).every(r=>r.length===2));
  ok('PC de Cobros sigue escribiendo',(await como(PC,"update pendientes_entrega set hora='08:01' where nro=104 returning nro")).length===1);
  ok('tienda@cobros.local no entra a Empaque',await niega('tienda@cobros.local','select emp_leer(null)'));
  ok('Otro correo @empaque.local sin alta no entra',await niega('otro@empaque.local','select emp_leer(null)'));
  const todo=await rpc('yesi@empaque.local','emp_leer',{p_desde:null});
  ok('A Empaque no llegan precios ni totales, ni se guardan',!/"p"|total|72|4\.5|999/.test(JSON.stringify(todo.pedidos))&&!/"p"|"x"/.test(JSON.stringify((await pool.query('select detalle from empaque_pedidos')).rows)));
  ok('Llegan las notas de las rutas que no están en Cobros',todo.pedidos.length===8&&(await pool.query('select count(*) n from pendientes_entrega')).rows[0].n==='2');
  ok('Mandar lo mismo no cuenta como cambio',(await sube(101))===0);ok('Solo la PC puede subir notas',await niega('leslie@empaque.local',"select emp_pc_pedidos('[]')"));
  const l101=todo.pedidos.find(p=>p.n===101).l.map(x=>x.c).sort();
  ok('Laky, azúcar y sal sí van; coca y huevos no',JSON.stringify(l101)==='["azu","can","chi","lak"]'&&todo.pedidos.find(p=>p.n===102).l.some(x=>x.c==='SALARROBA')&&todo.pedidos.find(p=>p.n===105).l.length===0,l101);
  ok('Yesi no puede asignarle a otra persona',await (async()=>{try{await rpc('yesi@empaque.local','emp_asignar',{p_notas:[101],p_para:'Brenda'});return false;}catch(e){return /encargada/.test(e.message);}})());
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
  const todoMarcar=async p=>{const n=await p.locator('.f').count();for(let i=0;i<n;i++){const c=await p.locator('.f').nth(i).getAttribute('class');if(!/ ok| pa/.test(' '+c))await p.locator('.f').nth(i).locator('.c').click();await p.waitForTimeout(60);}};
  const le=await tel('leslie'),je=await tel('yesi'),bre=await tel('brenda');
  ok('Contraseña mala: avisa',le.malo==='Usuario o contraseña incorrectos',le.malo);
  const tejas=p=>p.$$eval('.rts button',a=>a.map(x=>x.querySelector('b').textContent+' '+x.querySelector('span').textContent));
  ok('Pendientes por ruta (la de solo gaseosa no cuenta)',JSON.stringify(await tejas(le))==='["Brenda Pueblo 1","Edwin Morelia 1","Evelin Pueblo 2","Silvia Quizache 3"]',await tejas(le));
  const RU=n=>V[n].replace(/[()]/g,'').replace(/(^|\s)\S/g,c=>c.toUpperCase());
  const entra=async(p,n)=>{if(await p.locator('[data-a=atras]').count())await T(p,'[data-a=atras]').click();await T(p,`[data-a=ruta][data-v$="|${RU(n)}"]`).click();};
  await entra(je,106);ok('Yesi entra a una ruta y ve sus clientes',(await je.locator('[data-a=sel]').count())===2&&(await je.textContent('h1'))==='Evelin Pueblo');
  // Brenda y Yesi escogen a la vez el mismo pedido
  await entra(bre,106);await T(bre,'[data-a=sel][data-v="106"]').click();await T(je,'[data-a=sel][data-v="106"]').click();await T(je,'[data-a=sel][data-v="107"]').click();await foto(je,'11-escoger');
  await T(je,'[data-a=tomar]').click();await je.waitForTimeout(500);ok('Yesi toma 2: empieza a sacar de una vez',(await je.locator('[data-a=listo]').count())===1&&(await je.textContent('h1'))==='Evelin Pueblo');
  await T(bre,'[data-a=tomar]').click();await bre.waitForTimeout(500);ok('Brenda ya no puede tomar el mismo: avisa y la ruta se quita',(await bre.textContent('#aviso')).includes('ya está asignada')&&!(await tejas(bre)).some(x=>x.startsWith('Evelin')),await tejas(bre));
  await le.evaluate(()=>traer());await le.waitForTimeout(300);ok('Leslie ve quién los tomó y ya no los puede dar',(await le.textContent('.ren')).includes('Yesi')&&(await le.textContent('.ren')).includes('Evelin Pueblo')&&!(await tejas(le)).some(x=>x.startsWith('Evelin')));await foto(le,'12-tomados');
  // Devolver un solo pedido
  await f(je,'salsa soya').locator('.c').click();await je.waitForTimeout(300);await T(je,'[data-a=devo]').click();await foto(je,'14-devolver');ok('Yesi no puede pasarlo a otra persona, solo devolverlo',await (async()=>{await T(je,'[data-a=dev1][data-v="107"]').click();return !(await je.locator('[data-a=dev3]').count());})());await foto(je,'15-devolver');
  await T(je,'[data-a=dev2]').click();await je.waitForTimeout(500);await le.evaluate(()=>traer());await le.waitForTimeout(300);
  ok('Devuelve solo uno: regresa a pendientes y el otro sigue con ella',(await tejas(le)).includes('Evelin Pueblo 1')&&(await je.textContent('.cab p'))==='IRMA'&&(await le.textContent('.ren')).includes('Yesi'));
  ok('Lo que ya había sacado de más sale en rojo',(await f(je,'salsa soya').textContent()).includes('Ahora van 3 · sacado 4'),await f(je,'salsa soya').textContent());
  await le.locator('.ren[data-a=sacar]').click();await T(le,'[data-a=devo]').click();await T(le,'[data-a=dev3][data-v="106|Brenda"]').click();await le.waitForTimeout(500);await bre.evaluate(()=>traer());await bre.waitForTimeout(300);await je.evaluate(()=>traer());await je.waitForTimeout(300);
  ok('Leslie se lo pasa a Brenda: a Yesi se le quita y a Brenda le sale nuevo',(await bre.locator('.tag').count())===1&&(await bre.textContent('.g')).includes('IRMA')&&(await je.locator('.avz').count())===1&&!(await je.locator('[data-a=sacar]').count()));
  ok('Yesi no puede devolver lo de Brenda',await (async()=>{try{await rpc('yesi@empaque.local','emp_devolver',{p_nro:106});return false;}catch(e){return /lo devuelve la encargada/.test(e.message);}})());
  await T(bre,'[data-a=sacar]').click();await T(bre,'[data-a=devo]').click();await T(bre,'[data-a=dev2]').click();await je.waitForTimeout(200);await je.waitForTimeout(500);await le.evaluate(()=>traer());await le.waitForTimeout(300);ok('Los suelta: quedan libres otra vez',(await tejas(le)).includes('Evelin Pueblo 2'));
  await pool.query("truncate empaque_grupos,empaque_marcas,empaque_notas restart identity cascade");for(const p of [le,je,bre]){await p.evaluate(()=>traer(true));await p.waitForTimeout(300);}
  await foto(le,'1-inicio');
  const asigna=async(ns,w)=>{await entra(le,ns[0]);for(const n of ns)await T(le,`[data-a=sel][data-v="${n}"]`).click();await T(le,'[data-a=asignar]').click();await T(le,`[data-a=dar][data-v=${w}]`).click();await le.waitForTimeout(400);};
  await asigna([101,102,103],'Yesi');await asigna([106],'Yesi');await asigna([104],'Brenda');
  await sinc(je);await sinc(bre);ok('Yesi ve sus grupos marcados "Nuevo"',(await je.locator('.tag').count())===2&&(await je.textContent('#aviso')).includes('Pedidos nuevos'));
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
  ok('Mientras saca uno, le avisa del otro',(await je.textContent('.nue1')).includes('Evelin Pueblo'),await je.textContent('.nue1').catch(()=>''));await foto(je,'2-sacar');await todoMarcar(je);
  await monica(103,d=>{d[1].q=3;});await sinc(je);
  ok('Monica cambió mientras saca: en rojo',(await f(je,'tortrix').textContent()).includes('Ahora van 3 · sacado 2'));
  await f(je,'tortrix').locator('.c').click();
  // No encontró 2 productos: puede terminar igual
  await f(je,'salsa soya').locator('.c').click();await num(je,'sal x arroba','0');await T(je,'[data-a=listo]').click();ok('Terminar con productos sin marcar: avisa cuáles',(await je.textContent('.hoja')).includes('1 producto sin marcar')&&(await je.textContent('.hoja')).includes('salsa soya'),await je.textContent('.hoja').catch(()=>''));await foto(je,'2b-sin-marcar');
  await T(je,'[data-a=listo2]').click();await je.waitForTimeout(400);
  // Empacar (Leslie)
  await sinc(le);ok('Leslie lo ve listo, con 2 sin encontrar',(await le.textContent('.g.listo')).includes('Silvia Quizache')&&(await le.textContent('.g.listo')).includes('2 no encontrados'));
  const tx=async(p=le)=>(await p.textContent('.co')).replace(/\s+/g,' '),hj=async(p=le)=>((await p.textContent('#capa'))||'').replace(/\s+/g,' '),pie=(p=le)=>p.textContent('.pie').then(x=>x),w=t=>le.waitForTimeout(t),q=async(c,v)=>(await pool.query(c,v)).rows;
  const falla=async(u,fn,a,re)=>{try{await rpc(u,fn,a);return false;}catch(e){return re.test(e.message)||e.message;}},LE='leslie@empaque.local';
  const ce=await tel('cesar');await T(ce,'[data-a=menu]').click();await T(ce,'[data-a=accesos]').click();ok('Personas: avisa que falta la contraseña',(await hj(ce)).includes('LeslieFalta contraseña')&&(await hj(ce)).includes('YesiFalta contraseña'),await hj(ce));
  await T(ce,'[data-a=pers][data-v=Leslie]').click();await T(ce,'[data-a=clave]').click();await ce.fill('#pc','corta');await T(ce,'[data-a=pok]').click();await w(400);ok('Contraseña corta: no',(await ce.locator('#pc').count())===1);await ce.fill('#pc','clave-leslie-1');await T(ce,'[data-a=pok]').click();await w(700);
  await T(ce,'[data-a=cod]').click();await ce.fill('#cod','4826');await T(ce,'[data-a=cod2]').click();await w(600);ok('César le pone contraseña y código a Leslie',(await hj(ce)).includes('Con código')&&(await hj(ce)).includes('Usuario para entrar: leslie'),await hj(ce));await foto(ce,'9-persona');
  await T(ce,'.hoja [data-a=accesos]').click();await T(ce,'[data-a=nueva]').click();await ce.fill('#pn','maría josé');await ce.fill('#pc','clave-maria-1');await T(ce,'[data-a=pok]').click();await w(700);ok('+ Agregar persona',(await hj(ce)).includes('María José')&&(await hj(ce)).includes('mariajose'),await hj(ce));await T(ce,'.hoja [data-a=accesos]').click();await foto(ce,'9-personas');
  // Entrar de verdad: el servidor de sesiones oficial de Supabase
  if(process.env.GOTRUE){const en=async(u,p)=>{const r=await fetch(process.env.GOTRUE+'/token?grant_type=password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:u+'@empaque.local',password:p})});const j=await r.json();return {s:r.status,j,mail:j.access_token&&JSON.parse(Buffer.from(j.access_token.split('.')[1],'base64url')).email,role:j.access_token&&JSON.parse(Buffer.from(j.access_token.split('.')[1],'base64url')).role};};
    const a=await en('leslie','clave-leslie-1'),b=await en('mariajose','clave-maria-1'),m=await en('leslie','otra');ok('Supabase deja entrar con esa contraseña',a.s===200&&a.mail==='leslie@empaque.local'&&a.role==='authenticated'&&b.s===200,[a.j,b.j]);ok('Con otra no',m.s===400,m.j);
    const rf=await fetch(process.env.GOTRUE+'/token?grant_type=refresh_token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({refresh_token:a.j.refresh_token})});ok('La sesión se renueva sola',rf.status===200);
    await rpc('cesar@cobros.local','emp_persona',{p_nombre:'Leslie',p_clave:'clave-leslie-2'});ok('Cambiar contraseña: la vieja ya no, la nueva sí',(await en('leslie','clave-leslie-1')).s===400&&(await en('leslie','clave-leslie-2')).s===200);
    await rpc('cesar@cobros.local','emp_persona_quitar',{p_nombre:'María José'});ok('Quitar persona: ya no entra',(await en('mariajose','clave-maria-1')).s===400&&await niega('mariajose@empaque.local','select emp_leer(null)'));
    await rpc('cesar@cobros.local','emp_persona',{p_nombre:'María José',p_clave:'clave-maria-3',p_nueva:true});ok('Volver a agregarla sirve',(await en('mariajose','clave-maria-3')).s===200);await rpc('cesar@cobros.local','emp_persona_quitar',{p_nombre:'María José'});}
  ok('Solo César agrega, cambia o quita personas',await falla(LE,'emp_persona',{p_nombre:'Ana',p_clave:'123456',p_nueva:true},/Solo César/)===true&&await falla(LE,'emp_persona',{p_nombre:'Brenda',p_clave:'123456'},/Solo César/)===true&&await falla(LE,'emp_persona_quitar',{p_nombre:'Brenda'},/Solo César/)===true&&await niega(LE,"select empaque_login('leslie@empaque.local','abcdef1')"));
  ok('No se puede tocar a los usuarios de Cobros',await falla('cesar@cobros.local','emp_persona',{p_nombre:'César',p_clave:'123456'},/desconocida/)===true&&await falla('cesar@cobros.local','emp_persona_quitar',{p_nombre:'Leslie'},/no se puede quitar/)===true);
  ok('Leslie no se puede dar acceso sola',await falla(LE,'emp_poner_codigo',{p_nombre:'Leslie',p_codigo:'1234'},/Solo César/)===true);
  ok('El código queda cifrado y no se repite entre personas',!(await q('select hash from empaque_codigo'))[0].hash.includes('4826')&&await falla('cesar@cobros.local','emp_poner_codigo',{p_nombre:'Brenda',p_codigo:'4826'},/otra persona/)===true);
  await sinc(le);await T(le,'[data-a=empacar]').click();await w(400);
  ok('Sin nada marcado no hay botón',(await pie()).includes('Marcar lo que va')&&!(await le.locator('.pie .btn').count()));
  ok('Laky: pide 2 y solo sacaron 1.5 → sale 1.5',(await f(le,'laky').locator('.q').textContent())==='1.5'&&(await f(le,'laky').textContent()).includes('Pide 2 · en la mesa hay 1.5'));
  await f(le,'can can').locator('.c').click();ok('Con uno marcado ya sale "Modificar en Monica"',(await pie()).includes('Modificar en Monica')&&(await pie()).includes('3 productos sin marcar: no van'),await pie());await foto(le,'3-empacar');
  await f(le,'laky').locator('.c').click();ok('Un toque marca 1.5, sin teclado',!(await hj())&&(await f(le,'laky').textContent()).includes('Van 1.5 de 2'));
  // Teclado: 7 8 9 / 4 5 6 / 1 2 3 / 0 . y borrar + listo, nada más
  await f(le,'laky').locator('[data-a=num]').click();const te=await le.$$eval('.tec button',a=>a.map(x=>{const r=x.getBoundingClientRect();return [x.dataset.v||'ok',Math.round(r.x/80),Math.round(r.y)];})),col=v=>te.find(x=>x[0]===v)[1];
  ok('Teclado: solo números, borrar y listo; el 0 bajo el 8 y el punto bajo el 9',te.length===13&&col('0')===col('8')&&col('.')===col('9')&&!/juana|No hay|Todo/.test(await hj()),te);await foto(le,'2-teclado');
  await T(le,'[data-a=tec][data-v="0"]').click();await T(le,'[data-a=tec][data-v="."]').click();await T(le,'[data-a=tec][data-v="5"]').click();await T(le,'[data-a=tec][data-v="←"]').click();await T(le,'[data-a=tec][data-v="5"]').click();ok('Escribe 0.5',(await le.textContent('.vis'))==='0.5');await T(le,'[data-a=nok]').click();
  await num(le,'azucar','8');await T(le,'[data-a=mas]').click();await le.fill('#busp','chich');await T(le,'[data-a=agr]').click();await T(le,'[data-a=nok]').click();await w(150);ok('Agregó chicharrón',(await f(le,'chicharron').textContent()).includes('Agregado'));
  // Cuadro de cambios (chiky sin marcar = se elimina)
  await T(le,'[data-a=modi]').click();let h=await hj();ok('Cuadro: elimina chiky, 6→8, 2→0.5, agrega chicharrón',/Se elimina ?galleta chiky/.test(h)&&h.includes('6 → 8')&&h.includes('2 → 0.5')&&/Se agrega ?chicharron/.test(h),h);
  ok('Avisa que chiky sí se sacó y no se marcó',h.includes('Yesi sí lo sacó y no se marcó'),h);await foto(le,'5-cuadro');
  await le.fill('#cod','1111');await T(le,'[data-a=modi2]').click();await w(500);ok('Código malo: avisa y no cierra el pedido',(await le.textContent('#ce'))==='Código incorrecto'&&!(await q('select cerrada_en c from empaque_notas where nro=101'))[0].c);
  // Monica cambia mientras ella ve el cuadro
  await monica(101,d=>{d.find(x=>x.c==='azu').q=7;});await le.fill('#cod','4826');await T(le,'[data-a=modi2]').click();await w(600);ok('Si Monica cambió mientras aprobaba: no se hace, se vuelve a ver',!(await hj())&&!(await q('select cerrada_en c from empaque_notas where nro=101'))[0].c&&(await f(le,'azucar').textContent()).includes('Monica cambió: ahora 7'),await le.textContent('#app'));
  await monica(101,d=>{d.find(x=>x.c==='azu').q=6;});await sinc(le);
  await T(le,'[data-a=modi]').click();await le.fill('#cod','4826');await T(le,'[data-a=modi2]').click();await w(700);ok('Aprobado: abre bolsas y cajas de una vez, con botón Imprimir',(await le.locator('#b_bolsa').count())===1&&(await T(le,'[data-a=bok]').textContent())==='Imprimir');
  await le.fill('#b_bolsa','1');await le.fill('#b_caja','2');await le.fill('#b_color','negra');await T(le,'[data-a=tam][data-v="G"]').click();await T(le,'[data-a=tam][data-v="M"]').click();await T(le,'[data-a=tam][data-v="M"]').click();ok('Tamaño de caja: un toque llena el cuadrito, otro lo quita',(await le.locator('.tam.on').count())===1&&(await le.textContent('.tam.on'))==='Grande');ok('Notas: 2 cuadritos listos (cantidad y nombre) y un +',(await le.locator('.ex').count())===2&&(await le.textContent('[data-a=exo]')).includes('+'));
  await le.fill('#x_0','2');await le.fill('#y_0','det');const rec=await le.$$eval('#rec .n',a=>a.map(x=>x.textContent));ok('Al escribir "det" sale detergente',rec.join()==='detergente',rec);await T(le,'#rec .n').click();ok('Se pone en su cuadrito y conserva el 2 y las cajas',(await le.inputValue('#x_0'))==='2'&&(await le.inputValue('#y_0'))==='detergente'&&(await le.inputValue('#b_caja'))==='2');
  await le.fill('#x_1','3');await le.fill('#y_1','Quintales maíz');await T(le,'[data-a=exo]').click();ok('+ pone otro cuadrito',(await le.locator('.ex').count())===3);await le.fill('#y_2','harina');await le.locator('#rec [data-a=exz][data-v="papel"]').click().catch(()=>{});await le.fill('#y_2','');await le.locator('#rec [data-a=exz][data-v="papel"]').click();await le.fill('#x_2','1');await le.fill('#y_2','harina');ok('La X borra papel de la lista',!(await le.textContent('#rec')).includes('papel'));await foto(le,'4-extras');
  await T(le,'[data-a=bok]').click();await w(800);ok('Imprimir: pasa solo al siguiente pedido',(await le.textContent('.chips .on')).includes('DON MATEO')&&!(await hj()),await le.textContent('.chips'));
  ok('Quedan guardados harina y quintales maíz; papel no',(await q("select nombre from empaque_extras where not oculto order by 1")).map(x=>x.nombre).join()==='detergente,harina,maíz,quintales maíz,sal');
  const c1=await rpc(PC,'emp_pc_cola'),c2=await rpc(PC,'emp_pc_cola');ok('La PC recibe modificar una sola vez, y todavía no imprime',c1.modificar.length===1&&c1.modificar[0].final.find(x=>x.c==='azu').a===8&&c1.modificar[0].final.find(x=>x.c==='chi').a===0&&c1.modificar[0].por==='Leslie'&&!c2.modificar.length&&!c1.imprimir.length&&!c2.imprimir.length,[c1,c2]);
  await rpc(PC,'emp_pc_modificada',{p_nro:101,p_error:'Monica no contesta'});await sinc(le);ok('Si falla: barra roja en cualquier pantalla, y no imprime',(await le.textContent('.alar')).includes('juana: no se modificó')&&!(await rpc(PC,'emp_pc_cola')).imprimir.length);await foto(le,'6-alarma');
  await T(le,'.alar').click();ok('Ver: dice el error y se repite',(await tx()).includes('Monica no contesta')&&await T(le,'[data-a=modi]').isVisible());
  // Alguien la modifica mal a mano
  await monica(101,d=>{d.splice(0,1);d.find(x=>x.c==='lak').q=1;d.find(x=>x.c==='azu').q=8;d.push(L('CHICH','chicharron bolsa 12ud',1,12));});await sinc(le);
  ok('Mal modificada: alarma con las dos cantidades',(await tx()).includes('No coincide')&&(await tx()).includes('Empacado 0.5 · Monica 1'),await tx());
  await T(le,'[data-a=modi]').click();await le.fill('#cod','4826');await T(le,'[data-a=modi2]').click();await w(700);ok('Conserva las bolsas ya escritas',(await le.inputValue('#b_caja'))==='2');await T(le,'[data-a=bok]').click();await w(700);
  const c3=await rpc(PC,'emp_pc_cola');await rpc(PC,'emp_pc_modificada',{p_nro:101});const c4=await rpc(PC,'emp_pc_cola'),c5=await rpc(PC,'emp_pc_cola');ok('Al terminar de modificar se imprime sola, una vez',c3.modificar.length===1&&!c3.imprimir.length&&c4.imprimir.join()==='101'&&!c5.imprimir.length,[c3.imprimir,c4.imprimir,c5.imprimir]);
  const nt=c3.notas.find(x=>x.n===101);ok('La PC tiene bolsas, cajas, extras, empacó y revisó',nt.bultos.bolsa==='1'&&nt.bultos.G==='X'&&!nt.bultos.M&&nt.bultos.caja==='2'&&nt.empaco==='Leslie'&&nt.reviso==='Leslie'&&JSON.stringify(nt.bultos.ex)==='[["2","detergente"],["3","quintales maíz"],["1","harina"]]',nt);
  await monica(101,d=>{d.find(x=>x.c==='lak').q=0.5;});await rpc(PC,'emp_pc_impresa',{p_nro:101,p_det:N[101][1]});await sinc(le);await T(le,'[data-a=ped][data-v="101"]').click();ok('Impresa y coincide: verde, sin alarma',(await tx()).includes('Impresa')&&!(await tx()).includes('No coincide')&&!(await le.locator('.alar').count()),await tx());
  await monica(101,d=>{d.find(x=>x.c==='azu').q=9;});await sinc(le);ok('Si alguien la cambia después: alarma otra vez',(await le.textContent('.alar')).includes('no coincide con Monica'));await pool.query("update empaque_notas set modif_hecha=modif_hecha-interval '5 minutes',modif_en=modif_en-interval '5 minutes' where nro=101");
  ok('No deja imprimir si no coincide',await falla(LE,'emp_imprimir',{p_nro:101},/no coincide/)===true);await monica(101,d=>{d.push(L('NUE','producto nuevo',1,5));});ok('Si agregaron algo en Monica: no lo pisa',await falla(LE,'emp_modificar',{p_nro:101,p_codigo:'4826'},/Agregaron producto nuevo/)===true);await monica(101,d=>{d.pop();d.find(x=>x.c==='azu').q=8;});await sinc(le);
  // Segundo: lo que nadie encontró, y apareció
  await T(le,'[data-a=ped][data-v="102"]').click();ok('Dice quién no lo marcó y quién dijo que no hay',(await f(le,'salsa soya').textContent()).includes('Yesi no lo marcó')&&(await f(le,'sal x').textContent()).includes('No hay, según Yesi'));await foto(le,'3b-faltan');
  await f(le,'salsa soya').locator('.c').click();ok('Yesi no lo marcó y Leslie lo toca: se marca completo, sin teclado',!(await hj())&&/ ok/.test(await f(le,'salsa soya').getAttribute('class'))&&(await f(le,'salsa soya').locator('.q').textContent())==='6');
  await f(le,'chiky').locator('.c').click();await T(le,'[data-a=modi]').click();ok('Solo falta la sal',/Se elimina ?sal x/.test(await hj())&&!/chiky|soya/.test(await hj()),await hj());await le.fill('#cod','4826');await T(le,'[data-a=modi2]').click();await w(700);await le.fill('#b_caja','1');await T(le,'[data-a=bok]').click();await w(700);
  ok('No se puede terminar el grupo con uno pendiente',await falla(LE,'emp_grupo',{p_grupo:1,p_accion:'cerrar'},/Falta cerrar/)===true);
  // Tercero: va completo → directo a bolsas e imprimir, sin código
  ok('Sigue charuc',(await le.textContent('.chips .on')).includes('charuc'));await todoMarcar(le);ok('Completo: el botón es Imprimir',(await T(le,'.pie .btn').textContent())==='Imprimir');await T(le,'.pie .btn').click();await le.fill('#b_bolsa','1');await T(le,'[data-a=bok]').click();await w(800);
  h=await hj();ok('Último: en la mesa debe quedar 1 chiky y 1 laky',h.includes('1 galleta chiky')&&h.includes('1 sopa laky')&&!/salsa|azucar|tortrix/.test(h),h);await foto(le,'7-mesa');await T(le,'[data-a=vacia]').click();await w(600);ok('Grupo terminado, regresa al inicio',(await le.locator('.avz').count())===1);
  ok('Completa: sale a imprimir directo',(await rpc(PC,'emp_pc_cola')).imprimir.join()==='103');await rpc(PC,'emp_pc_impresa',{p_nro:103,p_det:[N[103][1][0]]});await sinc(le);await T(le,'[data-a=cor]').click();ok('Si lo impreso no es lo empacado, no queda en verde',(await le.locator('.co',{hasText:'103'}).textContent()).includes('Por imprimir'));await foto(le,'8-lista');
  await le.locator('.co',{hasText:'103'}).locator('[data-a=abrir_n]').click();await w(600);ok('Abrir para corregir: vuelve a empacar solo ese',(await le.textContent('h1'))==='Silvia Quizache'&&(await le.textContent('.chips .on')).includes('charuc'));
  // Brenda: sin acceso; saca y empaca
  await sinc(bre);ok('Brenda sin código no ve "Modificar e imprimir"',!(await bre.locator('[data-a=cor]').count()));await T(bre,'[data-a=sacar]').click();await f(bre,'can can').locator('[data-a=num]').click();await T(bre,'[data-a=tec][data-v="3"]').click();ok('Al sacar: no deja de más',(await hj(bre)).includes('Solo hay que sacar 2')&&await T(bre,'[data-a=nok]').isDisabled().catch(()=>false),await hj(bre));await T(bre,'.nh [data-a=cerrar]').click();await todoMarcar(bre);await T(bre,'[data-a=listo]').click();await w(500);
  await bre.locator('[data-a=empacar]',{hasText:'PEDRO'}).click();ok('Quien sacó y quiere empacar: aviso',(await hj(bre)).includes('Es mejor que empaque otra persona'));await T(bre,'[data-a=igual]').click();await w(400);await num(bre,'can can','1');await todoMarcar(bre);await T(bre,'.pie .btn').click();ok('Brenda: "Cerrar pedido", sin código',(await hj(bre)).includes('2 → 1')&&!(await bre.locator('#cod').count()));await T(bre,'[data-a=cierra]').click();await w(700);await bre.fill('#b_caja','1');ok('Guarda, no imprime',(await T(bre,'[data-a=bok]').textContent())==='Guardar');await T(bre,'[data-a=bok]').click();await w(700);await T(bre,'[data-a=vacia]').click();await w(600);
  ok('Brenda no puede modificar ni imprimir',await falla('brenda@empaque.local','emp_modificar',{p_nro:104},/Sin acceso/)===true&&await falla('brenda@empaque.local','emp_imprimir',{p_nro:104},/Sin acceso/)===true);
  await sinc(le);await T(le,'[data-a=atras]').click();await T(le,'[data-a=cor]').click();ok('A Leslie le queda pendiente la de Brenda',(await le.locator('.co',{hasText:'104'}).textContent()).includes('Por modificar'));
  await rpc('cesar@cobros.local','emp_poner_codigo',{p_nombre:'Brenda',p_codigo:'7711'});await sinc(bre);ok('César le da acceso: aparece',(await bre.locator('[data-a=cor]').count())===1);
  ok('El código de Leslie no le sirve a Brenda',(await rpc('brenda@empaque.local','emp_modificar',{p_nro:104,p_codigo:'4826'})).ok===false);
  await rpc('cesar@cobros.local','emp_poner_codigo',{p_nombre:'Brenda',p_codigo:null});await sinc(bre);ok('Se lo quita: se va',!(await bre.locator('[data-a=cor]').count()));
  for(let i=0;i<5;i++)await rpc(LE,'emp_modificar',{p_nro:104,p_codigo:'0000'});ok('5 códigos malos: espera 10 minutos',/Demasiados/.test((await rpc(LE,'emp_modificar',{p_nro:104,p_codigo:'4826'})).msg));
  const reg=(await q("select quien||' '||que r from empaque_registro where nro=101 order by id")).map(x=>x.r);ok('Registro: quién autorizó qué',reg.includes('Leslie autorizó modificar')&&reg.includes('Leslie autorizó imprimir'),reg);
  // Anulada; y pedido donde no hay nada de abarrote pero sí gaseosa
  await rpc(LE,'emp_asignar',{p_notas:[107],p_para:'Brenda'});ANU[107]=1;await sube(107);await rpc(LE,'emp_asignar',{p_notas:[108],p_para:'Yesi'});
  for(const [n,u] of [[107,'brenda'],[108,'yesi']]){const g=(await q('select grupo_id g from empaque_notas where nro=$1',[n]))[0].g;await rpc(u+'@empaque.local','emp_grupo',{p_grupo:g,p_accion:'listo'});await rpc(LE,'emp_grupo',{p_grupo:g,p_accion:'empacar'});}
  await sinc(le);await T(le,'[data-a=atras]').click();await le.locator('[data-a=empacar]',{hasText:'ANULADO'}).click();await w(400);ok('Anulada en Monica: avisa y el grupo se puede terminar',(await le.textContent('#app')).includes('Nota anulada en Monica'));await T(le,'[data-a=cerrar_g]').click();await T(le,'[data-a=vacia]').click();await w(500);
  await le.locator('[data-a=empacar]',{hasText:'MIXTO'}).click();await w(400);await num(le,'salsa soya','0');await T(le,'.pie .btn').click();ok('Solo queda la gaseosa: deja quitar la soya',/Se elimina ?salsa soya/.test(await hj())&&(await le.locator('[data-a=modi2]').count())===1,await hj());await pool.query('update empaque_codigo set hasta=null');await le.fill('#cod','4826');await T(le,'[data-a=modi2]').click();await w(600);ok('Y la base lo acepta',(await le.locator('#b_caja').count())===1);await T(le,'[data-a=bok]').click();await w(600);await T(le,'[data-a=vacia]').click();await w(600);
  await sinc(je);ok('Yesi: sus empacados en verde abajo y lo nuevo arriba',(await je.locator('[data-a=hechos]').count())===1&&(await je.textContent('h2')).includes('Por sacar'));await foto(je,'10-yesi');await T(je,'[data-a=hechos]').click();const he=(await je.$$eval('.ren',a=>a.map(x=>x.textContent)));ok('Yesi ve que su cliente ya se modificó e imprimió',he.some(x=>/^juana.*101.*✓ Modificado.*Impreso/.test(x))&&he.every(x=>!/PEDRO/.test(x)),he);await foto(je,'16-empacados');await T(je,'[data-a=nota]').click();await T(je,'[data-a=atras]').click();ok('Regresa a Empacados',(await je.textContent('h1'))==='Empacados');await T(je,'[data-a=atras]').click();
  await je.evaluate(()=>{fuera=Date.now()-60000;volver();});await je.waitForTimeout(500);ok('Al volver a la app se actualiza sola',(await je.textContent('#aviso')).includes('Actualizado'));
  // Cancelar
  await sinc(le);await le.locator('[data-a=sacar]',{hasText:'Evelin Pueblo'}).click();await T(le,'[data-a=devo]').click();await T(le,'[data-a=dev2]').click();await le.waitForTimeout(500);ok('Quitar la asignación: Irma regresa a Sin asignar',(await tejas(le)).includes('Evelin Pueblo 1'));
  // Feriado: hoy 0 notas de ayer, pero sí de hace 3 días
  const h3=new Date(Date.now()-3*864e5).toLocaleDateString('en-CA',{timeZone:'America/Guatemala'});N[90]=['VIEJA',[L('soy','salsa soya ina 5oz ud',1,5)]];V[90]='edwin (san rafael)';await sube(90,h3);await le.evaluate(()=>traer(true));await le.waitForTimeout(400);
  ok('Después de un feriado se ven los pedidos del último día, aparte',(await le.locator('[data-a=ayer]').count())===1&&!(await tejas(le)).some(x=>x.includes('Rafael')));await T(le,'[data-a=ayer]').click();ok('Al tocarlo se abren',(await tejas(le)).includes('Edwin San Rafael 1'));await foto(le,'13-inicio');
  // Ya salió en ruta (Cobros) sin cerrarse en Empaque: se quita solo del grupo y no regresa a pendientes
  await sube(101);N[91]=['YA SALIO',[L('soy','salsa soya ina 5oz ud',1,5)]];V[91]='lesli';N[92]=['SIGUE',[L('soy','salsa soya ina 5oz ud',1,5)]];V[92]='lesli';N[93]=['A MANO',[L('soy','salsa soya ina 5oz ud',1,5)]];V[93]='lesli';for(const n of [91,92,93])await sube(n);
  await pool.query("insert into pendientes_entrega(nro,fecha,hora,cliente,vendedor,vendedor_id,total,detalle) values(91,emp_hoy(),'08:00','YA SALIO','lesli',48,1,'[]')");
  await rpc(LE,'emp_asignar',{p_notas:[91,92],p_para:'Yesi'});await sinc(je);const con=(await je.textContent('#app')).includes('YA SALIO');
  await pool.query("alter table pendientes_entrega disable trigger user;update pendientes_entrega set estado='enviada',cambiado_en=clock_timestamp() where nro=91;alter table pendientes_entrega enable trigger user");await rpc(PC,'emp_pc_cola');await sinc(je);await sinc(le);const tj=await je.textContent('#app');
  ok('Salió en ruta: se quita solo y el otro pedido sigue',con&&!tj.includes('YA SALIO')&&tj.includes('SIGUE')&&(await tejas(le)).includes('Lesli 1'),[con,tj.slice(0,300),await tejas(le)]);
  ok('Y no se puede volver a asignar',await falla(LE,'emp_asignar',{p_notas:[91],p_para:'Yesi'},/ya no se puede asignar/)===true);
  await entra(le,93);await T(le,'[data-a=sel][data-v="93"]').click();await T(le,'[data-a=fuera]').click();await T(le,'[data-a=fuera2]').click();await w(500);ok('Empacado a mano: Leslie lo quita de pendientes',(await le.locator('.avz').count())===1&&!(await tejas(le)).some(x=>x.startsWith('Lesli'))&&(await q('select fuera from empaque_pedidos where nro=93'))[0].fuera);await sube(93);ok('Y no regresa aunque la PC vuelva a mandar la nota',(await q('select fuera from empaque_pedidos where nro=93'))[0].fuera);
  ok('Brenda no puede quitar pedidos',await falla('brenda@empaque.local','emp_fuera',{p_notas:[92]},/encargada/)===true);
  // Escoger de varias rutas a la vez
  for(const n of [94,95,96]){N[n]=['CLIENTE '+n,[L('soy','salsa soya ina 5oz ud',n-93,5)]];V[n]=n===94?'silvia (pueblo)':'brenda (pueblo)';await sube(n);}await sinc(le);if(await le.locator('[data-a=atras]').count())await T(le,'[data-a=atras]').click();
  await entra(le,94);await T(le,'[data-a=sel][data-v="94"]').click();await entra(le,95);ok('Entra a otra ruta y conserva lo escogido',(await pie()).includes('Asignar 1 pedido'));await T(le,'[data-a=sel][data-v="95"]').click();await T(le,'[data-a=sel][data-v="96"]').click();await T(le,'[data-a=atras]').click();
  ok('En el inicio se ve cuántos escogió de cada ruta',(await pie()).includes('Asignar 3 pedidos')&&(await tejas(le)).some(x=>x.startsWith('Silvia Pueblo 11 escogido'))&&(await tejas(le)).some(x=>x.startsWith('Brenda Pueblo')&&x.endsWith('2 escogidos')),await tejas(le));await foto(le,'17-varias');
  await T(le,'[data-a=nosel]').click();ok('Quitar selección',!(await le.locator('.pie').count()));
  for(const n of [94,95,96]){await entra(le,n);await T(le,`[data-a=sel][data-v="${n}"]`).click();}await T(le,'[data-a=asignar]').click();await T(le,'[data-a=dar][data-v=Yesi]').click();await w(500);await sinc(je);if(await je.locator('[data-a=atras]').count())await T(je,'[data-a=atras]').click();
  const gm=(await q('select max(id) i from empaque_grupos'))[0].i;ok('Un solo grupo con las dos rutas',(await q('select notas from empaque_grupos where id=$1',[gm]))[0].notas.length===3&&(await je.textContent('#app')).includes('Silvia Pueblo + Brenda Pueblo'),(await je.textContent('#app')).slice(0,300));
  await je.locator('[data-a=sacar]',{hasText:'Silvia Pueblo'}).click();ok('Consolidado de las dos rutas: 1+2+3',(await f(je,'salsa soya').locator('.q').textContent())==='6');await todoMarcar(je);await T(je,'[data-a=listo]').click();await w(400);
  // Empacando: cerrar uno y devolver todos los demás
  await sinc(le);if(await le.locator('[data-a=atras]').count())await T(le,'[data-a=atras]').click();await le.locator('[data-a=empacar]',{hasText:'Silvia Pueblo'}).click();await w(400);await foto(le,'18-mixto');ok('Al empacar dice de qué ruta es cada cliente',(await le.textContent('.chips')).includes('Silvia Pueblo')&&(await le.textContent('.chips')).includes('Brenda Pueblo'));
  await T(le,'[data-a=ped][data-v="94"]').click();await todoMarcar(le);await T(le,'.pie .btn').click();await T(le,'[data-a=bok]').click();await w(700);
  await T(le,'[data-a=devo]').click();await foto(le,'19-todos');await T(le,'[data-a=cancelar]').click();ok('Avisa que el ya empacado se queda',(await hj()).includes('Los ya empacados se quedan')&&!(await hj()).includes('CLIENTE 94'),await hj());await T(le,'[data-a=cancelar2]').click();await w(1800);
  const gf=(await q('select estado,notas from empaque_grupos where id=$1',[gm]))[0];ok('Devolver todos empacando: 2 regresan, el empacado queda y el grupo termina',gf.estado==='cerrado'&&gf.notas.map(Number).join()==='94'&&(await tejas(le)).some(x=>x.startsWith('Brenda Pueblo')),[gf,await tejas(le)]);
  // Sin nada empacado: se cancela completo
  await entra(le,95);for(const n of [95,96])await T(le,`[data-a=sel][data-v="${n}"]`).click();await T(le,'[data-a=asignar]').click();await T(le,'[data-a=dar][data-v=Leslie]').click();await w(400);if(await le.locator('[data-a=atras]').count())await T(le,'[data-a=atras]').click();await le.locator('[data-a=sacar]',{hasText:'Brenda Pueblo'}).first().click();await todoMarcar(le);await T(le,'[data-a=listo]').click();await w(400);
  const g2=(await q('select max(id) i from empaque_grupos'))[0].i;await T(le,`[data-a=empacar][data-v="${g2}"]`).click();await w(400);if(await le.locator('[data-a=igual]').count())await T(le,'[data-a=igual]').click();await w(300);await T(le,'[data-a=devo]').click();await T(le,'[data-a=cancelar]').click();await T(le,'[data-a=cancelar2]').click();await w(1500);
  ok('Devolver todos sin empacar ninguno: grupo cancelado y pedidos en pendientes',(await q('select estado from empaque_grupos where id=$1',[g2]))[0].estado==='cancelado'&&(await q('select count(*) n from empaque_notas where nro in (95,96)'))[0].n==='0'&&(await le.locator('.avz').count())===1);
  // Datos que baja un teléfono sin cambios
  await pool.query('select pg_sleep(9)');await sinc(je);const una=JSON.stringify(await rpc('yesi@empaque.local','emp_leer',{p_desde:new Date(Date.now()-8000).toISOString()})).length;ok('Sin cambios baja muy poco (<400 letras por consulta)',una<400,una);
  // Recargar: la sesión queda
  await je.reload();await je.waitForSelector('.yo');ok('Al volver a abrir no pide contraseña',true);
  ok('Nada se sale de la pantalla',(await le.evaluate(()=>document.documentElement.scrollWidth))===390);
  ok('Sin errores en las pantallas',![le,je,bre].some(p=>p.errs.length),[le,je,bre].map(p=>p.errs));
  console.log(fallas?`\n${fallas} fallas`:'\nTodo bien');await br.close();srv.close();await pool.end();process.exit(fallas?1:0);
})().catch(e=>{console.log('❌',e.message.slice(0,600));process.exit(1);});
