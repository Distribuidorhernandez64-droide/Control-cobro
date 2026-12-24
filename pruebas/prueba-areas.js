// Dos áreas (24/12/2026): carga (gaseosas) y empaque. Todo producto del catálogo sale en UNA y solo UNA.
// Lo que se quita del consolidado de carga tiene que aparecer en Empaque. Correr cada vez que cambie una lista.
//   PGURL=... CATALOGO=catalogo.json [["codigo","descripcion"],…]  [PC="/ruta/Facturacion Monica.html"]  node prueba-areas.js
const fs=require('fs'),path=require('path'),{Pool}=require('pg');
const app=fs.readFileSync(path.join(__dirname,'../control-cobro-app.html'),'utf8'),saca=(t,a,z)=>{const i=t.indexOf(a);if(i<0)throw Error('No está '+a);return t.slice(i,t.indexOf(z,i)+z.length);};
const csArmar=new Function([saca(app,'const CS_SAL=','\n'),saca(app,'const CS_EXCLUIR=','\n'),saca(app,'const CS_JUNTOS=','\n];'),saca(app,'function csJuntar(','\n}\n'),saca(app,'const CS_ORDEN=','\n];'),saca(app,'function csNorm(','\n'),saca(app,'const csN=','\n'),saca(app,'const csNombre=','\n'),saca(app,'const csR2=','\n'),saca(app,'function csArmar(','\n}\n'),'return csArmar;'].join('\n'))();
(async()=>{const cat=JSON.parse(fs.readFileSync(process.env.CATALOGO,'utf8')).map((x,i)=>({c:'#'+i,cod:x[0],d:x[1]}));let mal=0;
  const r=csArmar([{detalle:cat.map(x=>({c:x.c,d:x.d,q:1}))}],true),carga=new Set([...r.principal,...r.bonif].map(x=>x.codigo));
  const pool=new Pool({connectionString:process.env.PGURL}),q=await pool.query('select (emp_det($1::jsonb)) r',[JSON.stringify(cat.map(x=>({c:x.c,d:x.d,q:1,m:''})))]);const emp=new Set(q.rows[0].r.map(x=>x.c));await pool.end();
  const dos=cat.filter(x=>carga.has(x.c)&&emp.has(x.c)),nada=cat.filter(x=>!carga.has(x.c)&&!emp.has(x.c));
  console.log(`${cat.length} productos: ${carga.size} en carga, ${emp.size} en empaque, ${dos.length} en las dos, ${nada.length} en ninguna`);
  const ver=l=>l.slice(0,20).forEach(x=>console.log('   ',x.cod,'|',x.d));if(dos.length){console.log('❌ En las dos:');ver(dos);mal=1;}if(nada.length){console.log('❌ En ninguna:');ver(nada);mal=1;}
  const conGuion=cat.filter(x=>x.d.trimStart().startsWith('-')&&emp.has(x.c));console.log(`Con guiones que van a empaque (quitados de carga): ${conGuion.length}`);ver(conGuion);
  if(process.env.PC){const pc=fs.readFileSync(process.env.PC,'utf8'),l=s=>s.slice(s.indexOf('['),s.lastIndexOf(']')+1).replace(/\s/g,''),a=l(saca(app,'const CS_EXCLUIR=','\n')).replace('CS_SAL',saca(app,'const CS_SAL=','\n').split('=').slice(1).join('=').replace(/;\s*$/,'')),b=l(saca(pc,'const CONS_EXCLUIR','\n').split('//')[0]);const ig=a===b;console.log((ig?'✅':'❌')+' Cobros y Facturación rápida quitan lo mismo');if(!ig){console.log(a,b);mal=1;}}
  console.log(mal?'HAY FALLAS':'✅ Todo producto sale en una y solo una');process.exit(mal);})().catch(e=>{console.log('❌',e.message);process.exit(1);});
