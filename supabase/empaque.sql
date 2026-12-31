-- Empaque (24/12/2026): asignar, sacar, empacar y cerrar las notas de entrega.
-- Solo agrega cosas nuevas (tablas empaque_*, funciones emp_*). No cambia datos de Cobros.
-- Usuarios: César los crea en la app (Personas): leslie, brenda, yesi y los que agregue → nombre@empaque.local.
-- Todo usuario @empaque.local queda SIN acceso a las tablas de Cobros (dinero, precios, rutas…): solo usa las funciones emp_*.
-- Se puede correr más de una vez.

-- 1) Quién es quién
create table if not exists public.empaque_personas (
  correo text primary key,
  nombre text not null,
  rol    text not null check (rol in ('encargada','empaca','maestro','pc'))
);
insert into public.empaque_personas(correo,nombre,rol) values
  ('leslie@empaque.local','Leslie','encargada'),
  ('brenda@empaque.local','Brenda','empaca'),
  ('yesi@empaque.local','Yesi','empaca'),
  ('cesar@cobros.local','César','maestro'),
  ('facturacion@cobros.local','Facturación','pc')
on conflict (correo) do nothing;
alter table public.empaque_personas add column if not exists activo boolean not null default true;   -- quitada = no entra

-- 2) Grupos de pedidos, marcas y notas
create table if not exists public.empaque_grupos (
  id        bigint generated always as identity primary key,
  fecha     date not null,
  num       integer not null,                 -- Grupo 1, 2, 3… del día
  asignado  text not null,
  notas     bigint[] not null,
  estado    text not null default 'sacar' check (estado in ('sacar','listo','empacar','cerrado','cancelado')),
  creado_por text, creado_en timestamptz not null default now(),
  listo_en  timestamptz,
  empaca    text,
  cerrado_en timestamptz,
  cuadre    text,                             -- qué sobró o faltó en la mesa
  upd       timestamptz not null default now(),
  unique (fecha, num)
);
alter table public.empaque_grupos add column if not exists remod_en timestamptz;   -- quien sacó cambió algo después de darle Listo (27/12)
create table if not exists public.empaque_marcas (
  grupo_id bigint not null references public.empaque_grupos(id) on delete cascade,
  paso     text not null check (paso in ('sac','emp')),
  nro      bigint not null default 0,         -- 0 al sacar (es el consolidado); la nota al empacar
  codigo   text not null,
  q        numeric(12,3),                     -- null = se quitó la marca
  pide     numeric(12,3),                     -- lo que pedía Monica al marcar
  agregado text,                              -- descripción, si el producto no estaba en la nota
  por      text, upd timestamptz not null default now(),
  primary key (grupo_id, paso, nro, codigo)
);
create table if not exists public.empaque_notas (
  nro       bigint primary key,               -- una nota solo puede estar en un grupo
  grupo_id  bigint not null references public.empaque_grupos(id) on delete cascade,
  bultos    jsonb,                            -- {bolsa,caja,color,G,M,P,ex:[[cantidad,nota]]}
  final     jsonb,                            -- lo que de verdad se empacó: [{c,d,de,a}]
  cerrada_en timestamptz,
  pedida_en timestamptz, pedida_por text, tomada_en timestamptz,   -- impresión pedida desde el teléfono
  impresa_en timestamptz, impresa_ok boolean, impresa_error text,
  modif_en  timestamptz, modif_por text, modif_tomada timestamptz, modif_error text,   -- "Modificar" pedido desde el teléfono
  modif_hecha timestamptz,
  upd       timestamptz not null default now()
);
alter table public.empaque_notas add column if not exists sin_imp boolean not null default false;   -- guardada sin imprimir
alter table public.empaque_notas add column if not exists lista_en timestamptz;   -- cuándo Monica quedó igual a lo empacado
alter table public.empaque_notas add column if not exists hecho jsonb;            -- lo ya eliminado o cambiado en Monica desde Empaque [{c,d,de,a}]: no se olvida al "Abrir para corregir" (27/12)
alter table public.empaque_notas add column if not exists cerrada_por text;       -- quien la empacó de último: sale en "empacó" ("revisó" es quien sacó) · César, 27/12
alter table public.empaque_notas add column if not exists monica_en timestamptz;  -- después la cambiaron en Monica: vale lo de Monica, no es error
create table if not exists public.empaque_codigo (     -- quién puede modificar e imprimir, con su propio código (cifrado). Lo da y lo quita César
  correo text primary key references public.empaque_personas(correo) on delete cascade, hash text not null, fallos int not null default 0, hasta timestamptz
);
create table if not exists public.empaque_extras (     -- notas extras ya usadas (sal, papel, detergente…) para no volver a escribirlas
  nombre text primary key, usos int not null default 0, oculto boolean not null default false, upd timestamptz not null default now()
);
insert into public.empaque_extras(nombre) values ('sal'),('papel'),('maíz'),('detergente') on conflict do nothing;
create table if not exists public.empaque_registro (   -- quién autorizó qué
  id bigint generated always as identity primary key, en timestamptz not null default now(), quien text not null, que text not null, nro bigint, detalle jsonb
);
alter table public.empaque_registro add column if not exists vendedor text;
alter table public.empaque_registro add column if not exists cliente text;   -- nombre de la tienda: queda para el historial cuando la nota se borra (20 días)
create index if not exists empaque_registro_en on public.empaque_registro(en) where que='cerró';
create table if not exists public.empaque_catalogo (   -- productos de Monica (sin precios) para "Agregar producto"
  codigo text primary key, d text not null
);
create table if not exists public.empaque_pedidos (    -- notas de entrega de TODAS las rutas (sin precios). Las sube la PC, aparte de Cobros
  nro bigint primary key, fecha date not null, hora text, cliente text, vendedor_id int, vendedor text,
  detalle jsonb not null default '[]', anulada boolean not null default false, cambiado_en timestamptz not null default now()
);
alter table public.empaque_pedidos add column if not exists codigo text;   -- código del cliente en Monica: se escribe en la bolsa
alter table public.empaque_pedidos add column if not exists nivel int;    -- con qué precio (1-4) se le factura
alter table public.empaque_pedidos add column if not exists total numeric;   -- total de la nota en Monica: solo lo suma Carga para el maestro
alter table public.empaque_pedidos add column if not exists esp jsonb;    -- sus precios especiales {código: precio}
alter table public.empaque_catalogo add column if not exists p numeric[]; -- precios 1 a 4; solo los lee emp_precio
alter table public.empaque_pedidos add column if not exists fuera boolean not null default false;   -- se empacó a mano o ya salió (lo marca Leslie o César)
create index if not exists empaque_pedidos_fecha on public.empaque_pedidos(fecha);
create index if not exists empaque_marcas_upd on public.empaque_marcas(upd);
create index if not exists pendientes_entrega_cambiado on public.pendientes_entrega(cambiado_en);
alter table public.empaque_personas enable row level security;
alter table public.empaque_grupos   enable row level security;
alter table public.empaque_marcas   enable row level security;
alter table public.empaque_notas    enable row level security;
alter table public.empaque_catalogo enable row level security;
alter table public.empaque_codigo   enable row level security;
alter table public.empaque_extras   enable row level security;
alter table public.empaque_registro enable row level security;
alter table public.empaque_pedidos enable row level security;
revoke all on public.empaque_personas, public.empaque_grupos, public.empaque_marcas, public.empaque_notas, public.empaque_catalogo, public.empaque_codigo, public.empaque_extras, public.empaque_registro, public.empaque_pedidos from anon, authenticated;

-- 3) Los usuarios @empaque.local no pueden leer ni cambiar ninguna otra tabla
create or replace function public.es_empaque() returns boolean language sql stable set search_path = public as $$
  select coalesce(auth.jwt()->>'email','') ilike '%@empaque.local' $$;
do $$
declare t record;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
           where n.nspname='public' and c.relkind='r' and c.relrowsecurity and c.relname not like 'empaque\_%' loop
    execute format('drop policy if exists sin_empaque on public.%I', t.relname);
    execute format('create policy sin_empaque on public.%I as restrictive for all to authenticated using (not (select public.es_empaque())) with check (not (select public.es_empaque()))', t.relname);
  end loop;
end $$;

-- Archivos (las rutas de Organic Maps): tampoco
do $$ begin
  if to_regclass('storage.objects') is not null then
    drop policy if exists sin_empaque on storage.objects;
    create policy sin_empaque on storage.objects as restrictive for all to authenticated using (not (select public.es_empaque())) with check (not (select public.es_empaque()));
  end if;
exception when insufficient_privilege then raise warning 'No se pudo proteger storage.objects';
end $$;

-- 4) Ayudas
create or replace function public.emp_quien() returns public.empaque_personas
language plpgsql stable security definer set search_path = public as $$
declare p public.empaque_personas;
begin
  select * into p from empaque_personas where correo = lower(coalesce(auth.jwt()->>'email','')) and activo;
  if p.correo is null then raise exception 'Este usuario no es de Empaque'; end if;
  return p;
end $$;
create or replace function public.emp_hoy() returns date language sql stable as $$ select (now() at time zone 'America/Guatemala')::date $$;
-- ¿Va en la lista de empaque? DOS ÁREAS: carga (gaseosas) y empaque. Todo producto sale en una y solo una: lo que se quita del
-- consolidado de carga (CS_EXCLUIR de Cobros y CONS_EXCLUIR de Facturación rápida) aparece aquí. Al cambiar allá, cambiar aquí
-- (pruebas/prueba-areas.js lo revisa con todo el catálogo).
create or replace function public.emp_va(d text) returns boolean language sql immutable as $$
  select not (ltrim(coalesce(d,'')) like '-%' and not (k ~ 'laky|azucar|acticlor|cloro|ilgua|detergente|huevo|papel chipp?er 48' or k ~ '^sal\y.*\yarroba\y'))
  from (select regexp_replace(translate(lower(coalesce(d,'')),'áéíóúüñ','aeiouun'),'^[\s\-_.*]+','') as k) x $$;
-- ¿Puede empacar, modificar e imprimir? César y la encargada siempre; quien saca, solo si César le puso código
create or replace function public.emp_acceso(p empaque_personas) returns boolean language sql stable security definer set search_path = public as $$
  select p.rol in ('maestro','encargada') or exists(select 1 from empaque_codigo where correo=p.correo) $$;
-- Revisa el código de la persona: null = correcto (a César y a la encargada no se les pide). 5 fallos = 10 minutos
create or replace function public.empaque_codigo_malo(yo empaque_personas, p_codigo text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare k empaque_codigo;
begin
  if yo.rol in ('maestro','encargada') then return null; end if;
  select * into k from empaque_codigo where correo=yo.correo for update;
  if k.correo is null then return 'Sin código. Lo da César'; end if;
  if k.hasta>now() then return 'Demasiados intentos. Esperar 10 minutos'; end if;
  if k.hash<>crypt(coalesce(p_codigo,''),k.hash) then
    update empaque_codigo set fallos=case when fallos>=4 then 0 else fallos+1 end,hasta=case when fallos>=4 then now()+interval '10 minutes' end where correo=yo.correo;
    return 'Código incorrecto'; end if;
  update empaque_codigo set fallos=0,hasta=null where correo=yo.correo;
  return null;
end $$;
revoke execute on function public.empaque_codigo_malo(empaque_personas,text) from public, anon, authenticated;
-- Productos de la nota para empaque: sumados por código, con sus comentarios y el precio de la nota (César, 27/12; si el mismo código va a dos precios, van los dos)
create or replace function public.emp_det(det jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(jsonb_build_object('c',c,'d',d,'q',q,'m',m)||case when p is null then '{}'::jsonb else jsonb_build_object('p',p) end order by lower(d),c),'[]'::jsonb) from (
    select x->>'c' as c, regexp_replace(min(x->>'d'),'^[\s\-_.*]+','') as d, sum((x->>'q')::numeric) as q,
           coalesce(string_agg(nullif(btrim(x->>'m'),''),' · '),'') as m,
           jsonb_agg(distinct (x->>'p')::numeric) filter (where (x->>'p')::numeric>0) as p
    from jsonb_array_elements(case when jsonb_typeof(det)='array' then det else '[]'::jsonb end) x
    where public.emp_va(x->>'d') group by x->>'c' having sum((x->>'q')::numeric) > 0) s $$;
-- ¿La nota lleva otros productos que no son de empaque (gaseosas)?
create or replace function public.emp_otros(det jsonb) returns boolean language sql immutable as $$
  select exists(select 1 from jsonb_array_elements(case when jsonb_typeof(det)='array' then det else '[]'::jsonb end) x where not public.emp_va(x->>'d') and (x->>'q')::numeric>0) $$;
-- ¿La PC está modificando esta nota, o la acaba de modificar (Cobros tarda unos segundos en enterarse)?
-- ¿Ya cuadró una vez con lo empacado? Desde ahí, si la cambian en Monica es a propósito: Empaque no la vuelve a modificar (César, 26/12)
create or replace function public.emp_lista(e empaque_notas) returns boolean language sql stable as $$
  select e.final is not null and (e.lista_en is not null or (coalesce(e.impresa_ok,false) and coalesce(e.modif_hecha<now()-interval '90 seconds',true))) $$;
create or replace function public.emp_en_modif(e empaque_notas) returns boolean language sql stable as $$
  select e.modif_en is not null and e.modif_error is null and coalesce(e.modif_hecha,e.modif_en)>now()-interval '90 seconds' $$;
create or replace function public.emp_det_nota(p_nro bigint) returns jsonb language sql stable security definer set search_path = public as $$
  select emp_det(detalle) from empaque_pedidos where nro=p_nro $$;
-- Primer día que se muestra: el último día anterior con notas (así, después de un feriado, no se pierden los pedidos)
create or replace function public.emp_desde() returns date language sql stable security definer set search_path = public as $$
  select coalesce((select max(fecha) from empaque_pedidos where fecha<emp_hoy() and fecha>=emp_hoy()-5),emp_hoy()-1) $$;
-- ¿Estos productos (Monica o la hoja impresa) son exactamente lo que se empacó?
create or replace function public.emp_coincide(p_det jsonb, p_final jsonb) returns boolean language sql immutable as $$
  select p_final is not null and not exists (
    select 1 from (select x->>'c' c,(x->>'q')::numeric q from jsonb_array_elements(p_det) x) a
    full join (select x->>'c' c,(x->>'a')::numeric q from jsonb_array_elements(p_final) x where (x->>'a')::numeric<>0) b using (c)
    where a.q is distinct from b.q) $$;

-- 5) Leer: solo lo que cambió desde la última vez
create or replace function public.emp_leer(p_desde timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare yo empaque_personas := emp_quien(); d date := emp_desde();
begin
  if yo.rol = 'pc' then raise exception 'No permitido'; end if;
  return jsonb_build_object('ahora',now(),'hoy',emp_hoy(),'desde',d,'acceso',emp_acceso(yo),'cod_emp',true,'bus2',true,'sac2',true,'hist',yo.rol='maestro','carga',yo.rol in ('maestro','encargada') and to_regclass('public.empaque_cargas') is not null,'accesos',case when yo.rol='maestro' then (select coalesce(jsonb_agg(p.nombre),'[]') from empaque_codigo c join empaque_personas p using (correo)) end,
    'extras',case when p_desde is null or exists(select 1 from empaque_extras where upd>p_desde) then (select coalesce(jsonb_agg(nombre order by usos desc,upd desc),'[]') from (select * from empaque_extras where not oculto order by usos desc,upd desc limit 40) x) end,
    'edad',(select extract(epoch from now()-visto_en)::int from puente where id='facturacion'),'yo',jsonb_build_object('nombre',yo.nombre,'rol',yo.rol),
    'personas',(select jsonb_agg(nombre order by case rol when 'encargada' then 1 else 0 end,nombre) from empaque_personas where rol in ('empaca','encargada') and activo),
    'gente',case when yo.rol='maestro' then (select jsonb_agg(jsonb_build_object('n',p.nombre,'u',split_part(p.correo,'@',1),'jefa',p.rol='encargada','clave',exists(select 1 from auth.users u where u.email=p.correo),'codigo',exists(select 1 from empaque_codigo c where c.correo=p.correo)) order by p.rol='encargada' desc,p.nombre) from empaque_personas p where p.rol in ('empaca','encargada') and p.activo) end,
    'pedidos',(select coalesce(jsonb_agg(jsonb_build_object('n',p.nro,'f',p.fecha,'c',p.cliente,'k',coalesce(p.codigo,''),'v',p.vendedor,'an',p.anulada,'sal',coalesce(c.estado='enviada',false) or p.fuera,'o',emp_otros(p.detalle),'l',emp_det(p.detalle))),'[]')
      from empaque_pedidos p left join pendientes_entrega c on c.nro=p.nro
      where p.fecha>=d and (p_desde is null or p.cambiado_en>p_desde or c.cambiado_en>p_desde)
        and (p_desde is not null or (c.estado is distinct from 'enviada' and not p.fuera) or exists(select 1 from empaque_notas e where e.nro=p.nro))),
    'grupos',(select coalesce(jsonb_agg((to_jsonb(g)-'creado_por'-'creado_en'-'upd')||jsonb_build_object('tomo',coalesce(g.creado_por=g.asignado,false))),'[]') from empaque_grupos g where g.fecha>=d and (p_desde is null or g.upd>p_desde)),
    'marcas',(select coalesce(jsonb_agg(jsonb_build_array(m.grupo_id,m.paso,m.nro,m.codigo,m.q,m.pide,m.agregado,m.por,case when m.agregado is not null then emp_precio(m.codigo,m.nro) end)),'[]') from empaque_marcas m join empaque_grupos g on g.id=m.grupo_id
        where g.fecha>=d and g.estado<>'cancelado' and (p_desde is null or m.upd>p_desde)),
    'notas',(select coalesce(jsonb_agg(to_jsonb(n)-'upd'),'[]') from empaque_notas n join empaque_grupos g on g.id=n.grupo_id where g.fecha>=d and (p_desde is null or n.upd>p_desde)));
end $$;

-- 6) Asignar
create or replace function public.emp_asignar(p_notas bigint[], p_para text) returns bigint
language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := emp_quien(); v_id bigint; v_num int; mala bigint;
begin
  if yo.rol='pc' or (yo.rol='empaca' and p_para is distinct from yo.nombre) then raise exception 'Solo la encargada asigna a otra persona'; end if;   -- cada quien puede tomar los suyos
  if coalesce(array_length(p_notas,1),0)=0 then raise exception 'Escoja al menos un pedido'; end if;
  if not exists(select 1 from empaque_personas where nombre=p_para and activo and rol in ('empaca','encargada')) then raise exception 'Persona desconocida'; end if;
  perform pg_advisory_xact_lock(20261224);
  select n into mala from unnest(p_notas) n where exists(select 1 from empaque_notas e where e.nro=n) limit 1;
  if mala is not null then raise exception 'La nota % ya está asignada',mala; end if;
  select n into mala from unnest(p_notas) n left join empaque_pedidos p on p.nro=n left join pendientes_entrega c on c.nro=n where p.nro is null or p.anulada or p.fuera or c.estado='enviada' limit 1;
  if mala is not null then raise exception 'La nota % ya no se puede asignar',mala; end if;
  select coalesce(max(num),0)+1 into v_num from empaque_grupos where fecha=emp_hoy();
  insert into empaque_grupos(fecha,num,asignado,notas,creado_por) values(emp_hoy(),v_num,p_para,(select array_agg(distinct n) from unnest(p_notas) n),yo.nombre) returning id into v_id;
  insert into empaque_notas(nro,grupo_id) select distinct n,v_id from unnest(p_notas) n;
  return v_id;
end $$;

-- 7) Marcar (p_q null = quitar la marca)
create or replace function public.emp_marcar(p_grupo bigint, p_paso text, p_nro bigint, p_codigo text, p_q numeric, p_pide numeric default null, p_agregado text default null) returns void
language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := emp_quien(); g empaque_grupos;
begin
  select * into g from empaque_grupos where id=p_grupo for update;
  if g.id is null then raise exception 'Ese grupo ya no existe'; end if;
  if p_q is not null and (p_q<0 or p_q>9999) then raise exception 'Cantidad no válida'; end if;
  if p_paso='sac' then
    -- Después de Listo se puede corregir ("Modificar") solo mientras nadie lo haya empezado a empacar (César, 27/12)
    if g.estado='empacar' then raise exception 'Ya no se puede modificar: % lo está empacando',coalesce(g.empaca,'alguien'); end if;
    if g.estado not in ('sacar','listo') then raise exception 'Ese pedido ya se terminó de empacar'; end if;
    if yo.nombre<>g.asignado and yo.rol not in ('encargada','maestro') then raise exception 'Ese grupo es de %',g.asignado; end if;
    p_nro:=0;
    if g.estado<>'sacar' and (select m.q from empaque_marcas m where m.grupo_id=g.id and m.paso='sac' and m.nro=0 and m.codigo=p_codigo) is distinct from round(p_q,2) then
      update empaque_grupos set remod_en=clock_timestamp(),upd=clock_timestamp() where id=g.id;
      insert into empaque_registro(quien,que,detalle) values(yo.nombre,'modificó lo que sacó',jsonb_build_object('grupo',g.id,'c',p_codigo,'q',p_q));
    end if;
  elsif p_paso='emp' then
    if not emp_acceso(yo) then raise exception 'Para empacar se necesita código. Lo da César'; end if;
    if exists(select 1 from empaque_notas where nro=p_nro and cerrada_en is not null) then raise exception 'La nota % ya está cerrada. Abrirla para corregir',p_nro; end if;
    if g.estado<>'empacar' then raise exception 'El grupo % no se está empacando',g.num; end if;
    if not (p_nro = any(g.notas)) then raise exception 'La nota % no es de ese grupo',p_nro; end if;
  else raise exception 'Paso desconocido'; end if;
  insert into empaque_marcas(grupo_id,paso,nro,codigo,q,pide,agregado,por,upd) values(g.id,p_paso,p_nro,p_codigo,round(p_q,2),p_pide,p_agregado,yo.nombre,clock_timestamp())
  on conflict (grupo_id,paso,nro,codigo) do update set q=excluded.q,pide=excluded.pide,agregado=excluded.agregado,por=excluded.por,upd=excluded.upd;
end $$;

-- 8) Bolsas, cajas y notas extras
create or replace function public.emp_bultos(p_nro bigint, p_bultos jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := emp_quien();
begin
  if yo.rol='pc' or length(p_bultos::text)>2000 then raise exception 'No permitido'; end if;
  update empaque_notas set bultos=p_bultos,impresa_ok=case when bultos is distinct from p_bultos then false else impresa_ok end,upd=clock_timestamp() where nro=p_nro;
  if not found then raise exception 'La nota % no está en Empaque',p_nro; end if;
  insert into empaque_extras(nombre,usos,upd) select distinct lower(btrim(x->>1)),1,clock_timestamp() from jsonb_array_elements(coalesce(p_bultos->'ex','[]')) x where length(btrim(coalesce(x->>1,''))) between 2 and 30
    on conflict (nombre) do update set usos=empaque_extras.usos+1,oculto=false,upd=clock_timestamp();
end $$;
create or replace function public.emp_extra_quitar(p_nombre text) returns void language plpgsql security definer set search_path = public as $$
begin perform emp_quien(); update empaque_extras set oculto=true,usos=0,upd=clock_timestamp() where nombre=p_nombre; end $$;

-- 9) Cambios de estado del grupo
create or replace function public.emp_grupo(p_grupo bigint, p_accion text, p_cuadre text default null) returns void
language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := emp_quien(); g empaque_grupos; n bigint; jefa boolean := yo.rol in ('encargada','maestro'); t timestamptz := clock_timestamp();
begin
  if yo.rol='pc' then raise exception 'No permitido'; end if;
  select * into g from empaque_grupos where id=p_grupo for update;
  if g.id is null then raise exception 'Ese grupo ya no existe'; end if;
  if p_accion='listo' and g.estado='sacar' and (jefa or yo.nombre=g.asignado) then
    update empaque_grupos set estado='listo',listo_en=t,upd=t where id=g.id;
  elsif p_accion='regresar' and g.estado='listo' and (jefa or yo.nombre=g.asignado) then
    update empaque_grupos set estado='sacar',upd=t where id=g.id;
  elsif p_accion='empacar' and g.estado in ('listo','empacar') then
    if not emp_acceso(yo) then raise exception 'Para empacar se necesita código. Lo da César'; end if;
    update empaque_grupos set estado='empacar',empaca=yo.nombre,upd=t where id=g.id;
  elsif p_accion='cancelar' and g.estado in ('sacar','listo') and (jefa or (g.estado='sacar' and yo.nombre=g.asignado)) then
    update empaque_grupos set estado='cancelado',upd=t where id=g.id;
    delete from empaque_notas where grupo_id=g.id;
  elsif p_accion='cerrar' and g.estado='empacar' then
    foreach n in array g.notas loop
      if (select anulada from empaque_pedidos where nro=n) then update empaque_notas set final=null,cerrada_en=t,upd=t where nro=n and cerrada_en is null;
      elsif not exists(select 1 from empaque_notas where nro=n and cerrada_en is not null) then raise exception 'Falta cerrar el pedido de la nota %',n; end if;
    end loop;
    update empaque_grupos set estado='cerrado',cerrado_en=t,cuadre=nullif(btrim(left(p_cuadre,300)),''),upd=t where id=g.id;
  else raise exception 'El grupo % ya cambió. Actualice la pantalla',g.num; end if;
end $$;

-- 9a0) Empezar a empacar (26/12): solo quien tiene código, y lo escribe. Si ya lo venía empacando la misma persona, no se repite
create or replace function public.emp_empacar(p_grupo bigint, p_codigo text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := emp_quien(); malo text;
begin
  if not emp_acceso(yo) then raise exception 'Para empacar se necesita código. Lo da César'; end if;
  if not exists(select 1 from empaque_grupos where id=p_grupo and estado='empacar' and empaca=yo.nombre) then
    malo:=empaque_codigo_malo(yo,p_codigo); if malo is not null then return jsonb_build_object('ok',false,'msg',malo); end if;
  end if;
  perform emp_grupo(p_grupo,'empacar');
  insert into empaque_registro(quien,que,detalle) values(yo.nombre,'empezó a empacar',to_jsonb(p_grupo));
  return jsonb_build_object('ok',true);
end $$;

-- 9a) Devolver UN pedido: sale del grupo y regresa a pendientes, o pasa a otra persona (p_para, solo Leslie y César)
create or replace function public.emp_devolver(p_nro bigint, p_para text default null) returns void
language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := emp_quien(); g empaque_grupos; jefa boolean := yo.rol in ('encargada','maestro'); t timestamptz := clock_timestamp();
begin
  if yo.rol='pc' then raise exception 'No permitido'; end if;
  select x.* into g from empaque_grupos x join empaque_notas y on y.grupo_id=x.id where y.nro=p_nro for update of x;
  if g.id is null then raise exception 'Ese pedido ya está en pendientes'; end if;
  if exists(select 1 from empaque_notas where nro=p_nro and cerrada_en is not null) then raise exception 'Ese pedido ya se empacó'; end if;
  if not (g.estado in ('sacar','listo','empacar') and (jefa or (g.estado='sacar' and yo.nombre=g.asignado))) then raise exception 'Ese pedido lo devuelve la encargada'; end if;
  if p_para is not null and not jefa then raise exception 'Solo la encargada asigna a otra persona'; end if;
  delete from empaque_marcas where grupo_id=g.id and paso='emp' and nro=p_nro;
  delete from empaque_notas where nro=p_nro;
  if cardinality(array_remove(g.notas,p_nro))=0 then update empaque_grupos set estado='cancelado',upd=t where id=g.id;
  else update empaque_grupos set notas=array_remove(notas,p_nro),upd=t where id=g.id; end if;
  insert into empaque_registro(quien,que,nro,detalle) values(yo.nombre,case when p_para is null then 'devolvió a pendientes' else 'pasó a otra persona' end,p_nro,jsonb_build_object('de',g.asignado,'a',p_para));
  if p_para is not null then perform emp_asignar(array[p_nro],p_para); end if;
end $$;

-- 9a2) Lo que ya salió en ruta (Cobros) o se empacó a mano se quita solo de los grupos, si no se había cerrado aquí
create or replace function public.empaque_salieron() returns void language plpgsql security definer set search_path = public as $$
declare r record; t timestamptz := clock_timestamp();
begin
  for r in select e.nro,g.id from empaque_notas e join empaque_grupos g on g.id=e.grupo_id join empaque_pedidos p on p.nro=e.nro left join pendientes_entrega c on c.nro=e.nro
           where e.cerrada_en is null and g.estado in ('sacar','listo','empacar') and (p.fuera or c.estado='enviada') loop
    perform 1 from empaque_grupos where id=r.id for update;
    delete from empaque_marcas where grupo_id=r.id and paso='emp' and nro=r.nro;
    delete from empaque_notas where nro=r.nro and cerrada_en is null; if not found then continue; end if;
    update empaque_grupos set notas=case when cardinality(notas)>1 then array_remove(notas,r.nro) else notas end,estado=case when cardinality(notas)>1 then estado else 'cancelado' end,upd=t where id=r.id;
    insert into empaque_registro(quien,que,nro) values('Sistema','salió sin cerrarse en Empaque',r.nro);
  end loop;
end $$;
revoke execute on function public.empaque_salieron() from public, anon, authenticated;
create or replace function public.emp_fuera(p_notas bigint[]) returns void language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := emp_quien(); begin
  if yo.rol not in ('encargada','maestro') then raise exception 'Solo la encargada'; end if;
  update empaque_pedidos set fuera=true,cambiado_en=clock_timestamp() where nro=any(p_notas) and not exists(select 1 from empaque_notas e where e.nro=empaque_pedidos.nro);
  insert into empaque_registro(quien,que,nro) select yo.nombre,'marcó ya empacado',n from unnest(p_notas) n; end $$;

-- 9b) Cerrar UN pedido (los demás del grupo pueden seguir pendientes) y abrirlo para corregir
-- Lo que no se marcó NO va (0). p_vio = lo que la persona vio en la pantalla {código:[pedía,va]}: si Monica u otro teléfono
-- lo cambió mientras tanto, no se cierra; así se modifica exactamente lo que aprobó.
drop function if exists public.emp_cerrar_nota(bigint);
drop function if exists public.emp_imprimir(bigint);
drop function if exists public.emp_modificar(bigint,text);
create or replace function public.emp_cerrar_nota(p_nro bigint, p_vio jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := emp_quien(); g empaque_grupos; e empaque_notas; det jsonb; fin jsonb; t timestamptz := clock_timestamp();
begin
  if yo.rol='pc' then raise exception 'No permitido'; end if;
  if not emp_acceso(yo) then raise exception 'Para empacar se necesita código. Lo da César'; end if;
  select x.* into g from empaque_grupos x join empaque_notas y on y.grupo_id=x.id where y.nro=p_nro for update of x;
  select * into e from empaque_notas where nro=p_nro for update;
  if g.id is null or g.estado<>'empacar' then raise exception 'La nota % no se está empacando',p_nro; end if;
  if e.cerrada_en is not null then return; end if;
  if not exists(select 1 from empaque_marcas m where m.grupo_id=g.id and m.paso='emp' and m.nro=p_nro and m.q is not null) then raise exception 'No hay nada marcado en la nota %',p_nro; end if;
  det:=coalesce(emp_det_nota(p_nro),'[]');
  select coalesce(jsonb_agg(jsonb_build_object('c',c,'d',d,'de',de,'a',a) order by lower(d)),'[]') into fin from (
    select coalesce(x.c,m.codigo) c,coalesce(x.d,m.agregado,m.codigo) d,coalesce(x.q,0) de,coalesce(m.q,0) a
    from (select i->>'c' c,i->>'d' d,(i->>'q')::numeric q from jsonb_array_elements(det) i) x
    full join (select * from empaque_marcas where grupo_id=g.id and paso='emp' and nro=p_nro and q is not null) m on x.c=m.codigo
    where x.c is not null or m.q>0) s;
  if p_vio is distinct from (select coalesce(jsonb_object_agg(x->>'c',jsonb_build_array(x->'de',x->'a')),'{}') from jsonb_array_elements(fin) x) then
    raise exception 'La nota % cambió mientras se empacaba. Revisar y volver a tocar',p_nro; end if;
  update empaque_notas set final=fin,cerrada_en=t,cerrada_por=yo.nombre,lista_en=case when emp_coincide(det,fin) then t end,monica_en=null,upd=t where nro=p_nro;
  insert into empaque_registro(quien,que,nro,detalle) values(yo.nombre,'cerró',p_nro,fin);
end $$;
create or replace function public.emp_abrir_nota(p_nro bigint) returns void
language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := emp_quien(); g empaque_grupos; e empaque_notas; hec jsonb; t timestamptz := clock_timestamp();
begin
  if yo.rol='pc' then raise exception 'No permitido'; end if;
  select x.* into g from empaque_grupos x join empaque_notas y on y.grupo_id=x.id where y.nro=p_nro for update of x;
  select * into e from empaque_notas where nro=p_nro for update;
  if e.cerrada_en is null then return; end if;
  if (e.modif_hecha is not null or e.impresa_en is not null) and not emp_acceso(yo) then raise exception 'Ya se modificó o imprimió. La abre quien tiene el código'; end if;
  -- Si ya se había modificado, se guarda qué se quitó o cambió contra como venía la nota al principio
  if e.lista_en is not null or e.modif_hecha is not null then
    select jsonb_agg(jsonb_build_object('c',c,'d',d,'de',de,'a',a) order by lower(d)) into hec from (
      select coalesce(f.c,h.c) c,coalesce(f.d,h.d) d,coalesce(h.de,f.de) de,coalesce(f.a,h.a) a
      from (select x->>'c' c,x->>'d' d,(x->>'de')::numeric de,(x->>'a')::numeric a from jsonb_array_elements(e.final) x) f
      full join (select x->>'c' c,x->>'d' d,(x->>'de')::numeric de,(x->>'a')::numeric a from jsonb_array_elements(coalesce(e.hecho,'[]')) x) h on h.c=f.c) s where de<>a;
    update empaque_notas set hecho=hec where nro=p_nro;
  end if;
  update empaque_notas set final=null,cerrada_en=null,pedida_en=null,tomada_en=null,impresa_en=null,impresa_ok=null,impresa_error=null,modif_en=null,modif_tomada=null,modif_error=null,modif_hecha=null,sin_imp=false,lista_en=null,monica_en=null,upd=t where nro=p_nro;
  update empaque_grupos set estado='empacar',cerrado_en=null,upd=t where id=g.id and estado='cerrado';
  insert into empaque_registro(quien,que,nro) values(yo.nombre,'abrió para corregir',p_nro);
end $$;

-- 10) Imprimir desde el teléfono (lo hace Facturación rápida en la PC) y agregar producto
-- Guarda bolsas y cajas, cierra el pedido si iba completo y lo manda a imprimir. Si Monica todavía se está modificando,
-- queda en espera y la PC la imprime sola al terminar.
create or replace function public.emp_imprimir(p_nro bigint, p_bultos jsonb default null, p_vio jsonb default null) returns void
language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := emp_quien(); e empaque_notas;
begin
  if not emp_acceso(yo) then raise exception 'Sin acceso para imprimir. Lo da César'; end if;
  if p_vio is not null then perform emp_cerrar_nota(p_nro,p_vio); end if;
  if p_bultos is not null then perform emp_bultos(p_nro,p_bultos); end if;
  select * into e from empaque_notas where nro=p_nro for update;
  if e.final is null then raise exception 'La nota % no está cerrada',p_nro; end if;
  if not emp_coincide(emp_det_nota(p_nro),e.final) and not emp_en_modif(e) and not emp_lista(e) then raise exception 'La nota % no coincide con lo empacado. Primero se modifica en Monica',p_nro; end if;
  update empaque_notas set sin_imp=false,pedida_en=clock_timestamp(),pedida_por=yo.nombre,tomada_en=null,impresa_error=null,upd=clock_timestamp() where nro=p_nro;
  insert into empaque_registro(quien,que,nro) values(yo.nombre,'autorizó imprimir',p_nro);
end $$;
-- Guardar sin imprimir: cierra el pedido con sus bolsas y cajas, y ya no queda pendiente de imprimir
create or replace function public.emp_guardar(p_nro bigint, p_bultos jsonb default null, p_vio jsonb default null) returns void
language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := emp_quien(); e empaque_notas;
begin
  if not emp_acceso(yo) then raise exception 'Para empacar se necesita código. Lo da César'; end if;
  if p_vio is not null then perform emp_cerrar_nota(p_nro,p_vio); end if;
  if p_bultos is not null then perform emp_bultos(p_nro,p_bultos); end if;
  select * into e from empaque_notas where nro=p_nro for update;
  if e.final is null then raise exception 'La nota % no está cerrada',p_nro; end if;
  if not emp_coincide(emp_det_nota(p_nro),e.final) and not emp_en_modif(e) and not emp_lista(e) then raise exception 'La nota % no coincide con lo empacado. Primero se modifica en Monica',p_nro; end if;
  update empaque_notas set sin_imp=true,pedida_en=null,tomada_en=null,impresa_error=null,upd=clock_timestamp() where nro=p_nro;
  insert into empaque_registro(quien,que,nro) values(yo.nombre,'guardó sin imprimir',p_nro);
end $$;

-- 10b) Modificar desde el teléfono. Pide el código de la encargada (5 fallos = 10 minutos de espera). Devuelve {ok,msg}.
--      Lo hace Facturación rápida con los mismos pasos de Monica; solo toca los productos de empaque de esa nota.
create or replace function public.emp_poner_codigo(p_nombre text, p_codigo text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare yo empaque_personas := emp_quien(); q empaque_personas;
begin
  if yo.rol<>'maestro' then raise exception 'Solo César da el acceso'; end if;
  select * into q from empaque_personas where nombre=p_nombre and activo and rol in ('encargada','empaca');
  if q.correo is null then raise exception 'Persona desconocida'; end if;
  if p_codigo is null then delete from empaque_codigo where correo=q.correo;
  else
    if p_codigo !~ '^[0-9]{4,8}$' then raise exception 'El código lleva de 4 a 8 números'; end if;
    if exists(select 1 from empaque_codigo c where c.correo<>q.correo and c.hash=crypt(p_codigo,c.hash)) then raise exception 'Ese código ya lo tiene otra persona'; end if;
    insert into empaque_codigo(correo,hash) values(q.correo,crypt(p_codigo,gen_salt('bf',8))) on conflict (correo) do update set hash=excluded.hash,fallos=0,hasta=null;
  end if;
  insert into empaque_registro(quien,que,detalle) values(yo.nombre,case when p_codigo is null then 'quitó el acceso' else 'dio acceso' end,to_jsonb(q.nombre));
end $$;
create or replace function public.emp_modificar(p_nro bigint, p_codigo text default null, p_vio jsonb default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare yo empaque_personas := emp_quien(); e empaque_notas; p empaque_pedidos; malo text;
begin
  if not emp_acceso(yo) then raise exception 'Sin acceso para modificar. Lo da César'; end if;
  -- El código se pide solo al empezar a empacar (César, 26/12). p_codigo queda por las versiones anteriores de la app
  if p_vio is not null then perform emp_cerrar_nota(p_nro,p_vio); end if;
  select * into e from empaque_notas where nro=p_nro for update; select * into p from empaque_pedidos where nro=p_nro;
  if e.final is null then raise exception 'La nota % no está cerrada',p_nro; end if;
  if p.anulada then raise exception 'La nota % está anulada',p_nro; end if;
  if exists(select 1 from pendientes_entrega where nro=p_nro and estado='enviada') then raise exception 'La nota % ya salió en ruta. La modifica César',p_nro; end if;
  if emp_coincide(emp_det_nota(p_nro),e.final) then return jsonb_build_object('ok',true); end if;
  if emp_lista(e) then raise exception 'La nota % ya se empacó y después la cambiaron en Monica. No se modifica',p_nro; end if;
  if not exists(select 1 from jsonb_array_elements(e.final) x where (x->>'a')::numeric>0) and not emp_otros(p.detalle) then raise exception 'No se empacó nada. La nota la anula César'; end if;
  select x->>'d' into malo from jsonb_array_elements(emp_det_nota(p_nro)) x where not exists(select 1 from jsonb_array_elements(e.final) f where f->>'c'=x->>'c') limit 1;
  if malo is not null then raise exception 'Agregaron % en Monica después de cerrar. Abrir el grupo y revisar',malo; end if;
  if e.modif_en is not null and e.modif_error is null and e.modif_hecha is null and e.modif_en>now()-interval '60 seconds' then return jsonb_build_object('ok',true); end if;
  update empaque_notas set modif_en=clock_timestamp(),modif_por=yo.nombre,modif_tomada=null,modif_error=null,modif_hecha=null,upd=clock_timestamp() where nro=p_nro;
  insert into empaque_registro(quien,que,nro,detalle) values(yo.nombre,'autorizó modificar',p_nro,e.final);
  return jsonb_build_object('ok',true);
end $$;
-- Precio de un producto para el cliente de esa nota, con la misma regla de Monica: su precio especial (lista_cliente) o el de su nivel. null = no se sabe
create or replace function public.emp_precio(p_codigo text, p_nro bigint) returns numeric language sql stable security definer set search_path = public as $$
  select nullif(greatest(coalesce((n.esp->>c.codigo)::numeric,c.p[n.nivel]),0),0) from empaque_pedidos n, empaque_catalogo c where n.nro=p_nro and c.codigo=p_codigo $$;
-- Buscar para "Agregar producto" (27/12): descripción completa, código y precio del cliente, en orden alfabético. Lo de carga sale avisado
drop function if exists public.emp_buscar(text);
create or replace function public.emp_buscar(p_txt text, p_nro bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t text := translate(lower(btrim(coalesce(p_txt,''))),'áéíóúüñ','aeiouun'); pre text; r jsonb;
begin
  perform emp_quien(); if length(t)<2 then return '[]'; end if; pre:=replace(replace(replace(t,'%',''),'_',''),' ','');
  select coalesce(jsonb_agg(jsonb_build_object('c',codigo,'d',d,'p',emp_precio(codigo,p_nro),'va',va) order by k),'[]') into r from (
    select codigo,d,va,row_number() over (order by va desc,(lower(codigo)=t) desc,(pre ~ '[a-z]' and lower(codigo) like pre||'%') desc,inicio desc,lower(d),codigo) k from (
      select codigo,regexp_replace(c.d,'^[\s\-_.*]+','') d,emp_va(c.d) va,
        (select bool_and(' '||regexp_replace(translate(lower(c.d),'áéíóúüñ','aeiouun'),'[^a-z0-9]+',' ','g') like '% '||replace(replace(w,'%',''),'_','')||'%') from regexp_split_to_table(t,'\s+') w) inicio
      from empaque_catalogo c where lower(codigo)=t
        or (select bool_and(translate(lower(c.d),'áéíóúüñ','aeiouun') like '%'||replace(replace(w,'%',''),'_','')||'%' or lower(codigo) like '%'||replace(replace(w,'%',''),'_','')||'%') from regexp_split_to_table(t,'\s+') w)) a) s where k<=60;
  return r;
end $$;

-- 10c) Personas: César las agrega, les pone contraseña y las quita desde la app. Solo toca usuarios @empaque.local.
create or replace function public.empaque_login(p_correo text, p_clave text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare v uuid;
begin
  if p_correo !~ '^[a-z0-9]{2,20}@empaque\.local$' then raise exception 'Usuario no válido'; end if;
  if length(coalesce(p_clave,''))<6 or length(p_clave)>60 then raise exception 'La contraseña lleva 6 letras o números, o más'; end if;
  select id into v from auth.users where email=p_correo;
  if v is not null then
    update auth.users set encrypted_password=crypt(p_clave,gen_salt('bf',10)),updated_at=now() where id=v;
    delete from auth.sessions where user_id=v;   -- con la contraseña cambiada, los teléfonos vuelven a pedir entrar
  else
    v:=gen_random_uuid();
    insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,
        confirmation_token,recovery_token,email_change_token_new,email_change)
      values('00000000-0000-0000-0000-000000000000',v,'authenticated','authenticated',p_correo,crypt(p_clave,gen_salt('bf',10)),now(),'{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','');
    insert into auth.identities(id,user_id,provider_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
      values(gen_random_uuid(),v,v::text,jsonb_build_object('sub',v::text,'email',p_correo,'email_verified',true),'email',now(),now(),now());
  end if;
end $$;
revoke execute on function public.empaque_login(text,text) from public, anon, authenticated;
create or replace function public.emp_persona(p_nombre text, p_clave text, p_nueva boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := emp_quien(); n text := regexp_replace(btrim(coalesce(p_nombre,'')),'\s+',' ','g'); q empaque_personas; c text;
begin
  if yo.rol<>'maestro' then raise exception 'Solo César agrega personas'; end if;
  if p_nueva then
    if n !~ '^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ ]{2,20}$' then raise exception 'Escribir solo el nombre, de 2 a 20 letras'; end if;
    c:=regexp_replace(translate(lower(n),'áéíóúüñ','aeiouun'),'[^a-z]','','g')||'@empaque.local';
    if exists(select 1 from empaque_personas where (correo=c or lower(nombre)=lower(n)) and activo) then raise exception 'Ya hay una persona con ese nombre'; end if;
    insert into empaque_personas(correo,nombre,rol) values(c,n,'empaca') on conflict (correo) do update set nombre=excluded.nombre,activo=true;
  end if;
  select * into q from empaque_personas where (case when p_nueva then correo=c else nombre=p_nombre end) and activo and rol in ('encargada','empaca');
  if q.correo is null then raise exception 'Persona desconocida'; end if;
  perform empaque_login(q.correo,p_clave);
  insert into empaque_registro(quien,que,detalle) values(yo.nombre,case when p_nueva then 'agregó persona' else 'puso contraseña' end,to_jsonb(q.nombre));
  return split_part(q.correo,'@',1);
end $$;
create or replace function public.emp_persona_quitar(p_nombre text) returns void
language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := emp_quien(); q empaque_personas;
begin
  if yo.rol<>'maestro' then raise exception 'Solo César quita personas'; end if;
  select * into q from empaque_personas where nombre=p_nombre and activo and rol in ('empaca','encargada');
  if q.correo is null then raise exception 'Esa persona no se puede eliminar'; end if;
  if exists(select 1 from empaque_grupos where estado='sacar' and asignado=q.nombre and fecha>=emp_hoy()-1) then raise exception '% tiene pedidos por sacar. Primero devolverlos o pasarlos a otra persona',q.nombre; end if;
  update empaque_personas set activo=false where correo=q.correo; delete from empaque_codigo where correo=q.correo;
  delete from auth.users where email=q.correo and email like '%@empaque.local';
  insert into empaque_registro(quien,que,detalle) values(yo.nombre,'quitó persona',to_jsonb(q.nombre));
end $$;
-- Encargada: ve y reparte todo, empaca y no se le pide código. La pone o la quita César
create or replace function public.emp_encargada(p_nombre text, p_si boolean) returns void
language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := emp_quien();
begin
  if yo.rol<>'maestro' then raise exception 'Solo César escoge a la encargada'; end if;
  update empaque_personas set rol=case when p_si then 'encargada' else 'empaca' end where nombre=p_nombre and activo and rol in ('empaca','encargada');
  if not found then raise exception 'Persona desconocida'; end if;
  insert into empaque_registro(quien,que,detalle) values(yo.nombre,case when p_si then 'puso de encargada' else 'quitó de encargada' end,to_jsonb(p_nombre));
end $$;

-- 11) Para la PC (usuario facturacion)
create or replace function public.emp_pc() returns void language plpgsql stable security definer set search_path = public as $$
declare yo empaque_personas := emp_quien(); begin if yo.rol<>'pc' then raise exception 'Solo Facturación rápida'; end if; end $$;
-- Una sola consulta cada 5 s: lo que hay que imprimir y las notas cerradas que cambiaron (la PC las guarda en memoria,
-- así imprimir una nota normal nunca espera al internet)
drop function if exists public.emp_pc_cola();
drop function if exists public.emp_pc_nota(bigint);
create or replace function public.emp_pc_cola(p_desde timestamptz default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare c jsonb; n jsonb; m jsonb; k jsonb; ahora timestamptz := clock_timestamp(); begin perform emp_pc(); perform empaque_salieron();
  select coalesce(jsonb_agg(jsonb_build_object('n',e.nro,'cerrada',e.final is not null,'bultos',e.bultos,'empaco',coalesce(e.cerrada_por,g.empaca),
      'reviso',g.asignado)),'[]') into n
    from empaque_notas e join empaque_grupos g on g.id=e.grupo_id where g.fecha>=emp_hoy()-5 and (p_desde is null or e.upd>p_desde) and (e.final is not null or p_desde is not null);
  with t as (update empaque_notas e set tomada_en=ahora where pedida_en is not null and tomada_en is null and pedida_en>now()-interval '10 minutes'
      and (emp_coincide(emp_det_nota(nro),final) or (modif_hecha>now()-interval '90 seconds' and modif_error is null) or emp_lista(e)) returning nro)
  select coalesce(jsonb_agg(nro order by nro),'[]') into c from t;
  with t as (update empaque_notas set modif_tomada=ahora where modif_en is not null and modif_tomada is null and modif_en>now()-interval '2 minutes' returning nro,final,modif_por)
  select coalesce(jsonb_agg(jsonb_build_object('n',nro,'final',final,'por',modif_por) order by nro),'[]') into m from t;
  if to_regprocedure('public.empaque_carga_cola()') is not null then   -- Carga (carga.sql, 28/12). Si algo falla ahí, Empaque sigue igual
    begin k:=empaque_carga_cola(); c:=c||(k->'imprimir'); exception when others then k:=null; raise warning 'Carga: %',sqlerrm; end; end if;
  return jsonb_build_object('ahora',ahora,'desde',ahora-interval '3 seconds','imprimir',c,'modificar',m,'notas',n,'carga',k-'imprimir'); end $$;
create or replace function public.emp_pc_modificada(p_nro bigint, p_error text default null) returns void language plpgsql security definer set search_path = public as $$
begin perform emp_pc();
  update empaque_notas set modif_error=left(p_error,200),modif_hecha=case when p_error is null then clock_timestamp() end,pedida_en=case when p_error is null then pedida_en end,upd=clock_timestamp() where nro=p_nro; end $$;
create or replace function public.emp_pc_impresa(p_nro bigint, p_det jsonb, p_error text default null) returns void language plpgsql security definer set search_path = public as $$
begin perform emp_pc();
  if to_regprocedure('public.empaque_carga_impresa(bigint,text)') is not null then
    begin perform empaque_carga_impresa(p_nro,p_error); exception when others then raise warning 'Carga: %',sqlerrm; end; end if;
  if p_error is not null then update empaque_notas set impresa_error=left(p_error,200),pedida_en=null,upd=clock_timestamp() where nro=p_nro; return; end if;
  update empaque_notas e set impresa_en=clock_timestamp(),impresa_ok=emp_coincide(emp_det(p_det),final)
      or (emp_lista(e) and emp_coincide(emp_det(p_det),(select jsonb_agg(jsonb_build_object('c',x->'c','a',x->'q')) from jsonb_array_elements(emp_det_nota(p_nro)) x))),pedida_en=null,impresa_error=null,upd=clock_timestamp() where nro=p_nro and final is not null; end $$;
-- Las notas de todas las rutas: la PC manda solo las nuevas o las que cambiaron. Llevan el precio de cada producto; nunca totales ni descuentos.
create or replace function public.emp_pc_pedidos(p_notas jsonb) returns integer language plpgsql security definer set search_path = public as $$
declare n integer; t timestamptz := clock_timestamp(); begin perform emp_pc();
  insert into empaque_pedidos(nro,fecha,hora,cliente,codigo,vendedor_id,vendedor,detalle,anulada,nivel,esp,cambiado_en)
    select (x->>'nro')::bigint,(x->>'fecha')::date,x->>'hora',x->>'cliente',nullif(btrim(x->>'codigo'),''),(x->>'vendedor_id')::int,x->>'vendedor',
      (select coalesce(jsonb_agg(jsonb_build_object('c',l->>'c','d',l->>'d','q',(l->>'q')::numeric,'m',coalesce(l->>'m',''))||case when l->>'p' is null then '{}'::jsonb else jsonb_build_object('p',(l->>'p')::numeric) end||case when (l->>'x')::numeric>0 then jsonb_build_object('x',(l->>'x')::numeric) else '{}'::jsonb end order by k),'[]') from jsonb_array_elements(x->'detalle') with ordinality t(l,k)),
      coalesce((x->>'anulada')::boolean,false),(x->>'nivel')::int,case when jsonb_typeof(x->'esp')='object' then x->'esp' end,clock_timestamp() from jsonb_array_elements(p_notas) x
  on conflict (nro) do update set fecha=excluded.fecha,hora=excluded.hora,cliente=excluded.cliente,codigo=coalesce(excluded.codigo,empaque_pedidos.codigo),vendedor_id=excluded.vendedor_id,vendedor=excluded.vendedor,detalle=excluded.detalle,anulada=excluded.anulada,nivel=coalesce(excluded.nivel,empaque_pedidos.nivel),esp=coalesce(excluded.esp,empaque_pedidos.esp),cambiado_en=excluded.cambiado_en
    where (empaque_pedidos.codigo is distinct from excluded.codigo and excluded.codigo is not null) or (excluded.nivel is not null and (empaque_pedidos.nivel,empaque_pedidos.esp) is distinct from (excluded.nivel,coalesce(excluded.esp,empaque_pedidos.esp))) or (empaque_pedidos.fecha,empaque_pedidos.cliente,empaque_pedidos.vendedor,empaque_pedidos.detalle,empaque_pedidos.anulada) is distinct from (excluded.fecha,excluded.cliente,excluded.vendedor,excluded.detalle,excluded.anulada);
  get diagnostics n = row_count;
  -- El total va aparte: si solo cambia el total no se vuelve a mandar la nota a los teléfonos (x = descuento del renglón, en detalle)
  update empaque_pedidos p set total=(x->>'total')::numeric from jsonb_array_elements(p_notas) x where p.nro=(x->>'nro')::bigint and x ? 'total' and p.total is distinct from (x->>'total')::numeric;
  -- Ya empacadas: si Monica quedó igual a lo empacado, lista; si después la cambian, se anota y no es error
  update empaque_notas e set lista_en=t,monica_en=null,upd=t from empaque_pedidos p where p.nro=e.nro and p.cambiado_en>=t and e.final is not null
    and emp_coincide(emp_det_nota(e.nro),e.final) and (e.lista_en is null or e.monica_en is not null);
  with c as (update empaque_notas e set lista_en=coalesce(e.lista_en,t),monica_en=t,upd=t from empaque_pedidos p where p.nro=e.nro and p.cambiado_en>=t and emp_lista(e)
    and not emp_coincide(emp_det_nota(e.nro),e.final)
    -- solo si cambió la mercadería (no por el precio o el nombre)
    and (select jsonb_object_agg(x->>'c',(x->>'q')::numeric) from jsonb_array_elements(emp_det_nota(e.nro)) x) is distinct from
        (select (select jsonb_object_agg(x->>'c',(x->>'q')::numeric) from jsonb_array_elements(r.detalle) x) from empaque_registro r where r.nro=e.nro and r.quien='Monica' and jsonb_typeof(r.detalle)='array' order by r.id desc limit 1) returning e.nro)
  insert into empaque_registro(quien,que,nro,detalle) select 'Monica','la cambiaron en Monica después de empacar',nro,emp_det_nota(nro) from c;
  update empaque_registro r set cliente=p.cliente,vendedor=p.vendedor from empaque_pedidos p where p.fecha<emp_hoy()-20 and r.nro=p.nro and r.que='cerró' and r.cliente is null;
  delete from empaque_pedidos where fecha<emp_hoy()-20;
  return n; end $$;
create or replace function public.emp_pc_catalogo(p_productos jsonb) returns integer language plpgsql security definer set search_path = public as $$
declare n integer; begin perform emp_pc();
  if jsonb_array_length(p_productos)<100 then raise exception 'Catálogo incompleto'; end if;
  delete from empaque_catalogo where codigo not in (select x->>0 from jsonb_array_elements(p_productos) x);
  insert into empaque_catalogo(codigo,d,p) select distinct on (x->>0) x->>0,x->>1,case when jsonb_typeof(x->2)='array' then (select array_agg(v::numeric order by k) from jsonb_array_elements_text(x->2) with ordinality t(v,k)) end from jsonb_array_elements(p_productos) x where coalesce(x->>0,'')<>''
    on conflict (codigo) do update set d=excluded.d,p=coalesce(excluded.p,empaque_catalogo.p) where (empaque_catalogo.d,empaque_catalogo.p) is distinct from (excluded.d,coalesce(excluded.p,empaque_catalogo.p));
  select count(*) into n from empaque_catalogo; return n; end $$;

-- Mientras la PC arranca con el programa nuevo: lo que Cobros ya tiene de estos días (sin precios)
insert into public.empaque_pedidos(nro,fecha,hora,cliente,vendedor_id,vendedor,detalle,anulada)
  select nro,fecha,hora,cliente,vendedor_id,vendedor,(select coalesce(jsonb_agg(jsonb_build_object('c',l->>'c','d',l->>'d','q',(l->>'q')::numeric,'m',coalesce(l->>'m',''))),'[]')
    from jsonb_array_elements(case when jsonb_typeof(d)='array' then d else '[]' end) l),an
  from (select nro,fecha,hora,cliente,vendedor_id,vendedor,case when monica_cambio and monica_detalle is not null then monica_detalle else detalle end d,coalesce(anulada or monica_anulada,false) an
    from public.pendientes_entrega where fecha>=(now() at time zone 'America/Guatemala')::date-5) t on conflict (nro) do nothing;
-- Código del cliente de las notas que ya estaban: el que Cobros ya tiene de esa misma nota. El resto lo manda la PC
update public.empaque_pedidos p set codigo=btrim(c.codigo_cliente),cambiado_en=clock_timestamp()
  from public.pendientes_entrega c where c.nro=p.nro and p.codigo is null and btrim(coalesce(c.codigo_cliente,''))<>'' and p.fecha>=(now() at time zone 'America/Guatemala')::date-5;

update public.empaque_notas set lista_en=impresa_en where impresa_ok and lista_en is null and final is not null;

update public.empaque_notas n set cerrada_por=(select r.quien from public.empaque_registro r where r.nro=n.nro and r.que='cerró' order by r.id desc limit 1) where cerrada_por is null and final is not null;

-- Las que se abrieron antes de este cambio: se recupera del registro lo que de verdad quedó cambiado en Monica
update public.empaque_notas n set hecho=s.h,upd=clock_timestamp() from (
  select r.nro,(select jsonb_agg(jsonb_build_object('c',x->>'c','d',x->>'d','de',(x->>'de')::numeric,'a',(x->>'a')::numeric) order by lower(x->>'d')) from jsonb_array_elements(r.detalle) x
      where (x->>'de')::numeric<>(x->>'a')::numeric and coalesce((select sum((y->>'q')::numeric) from jsonb_array_elements(p.detalle) y where y->>'c'=x->>'c'),0)=(x->>'a')::numeric) h
  from (select distinct on (nro) * from public.empaque_registro a where que='autorizó modificar' and jsonb_typeof(detalle)='array'
      and exists(select 1 from public.empaque_registro b where b.nro=a.nro and b.que='abrió para corregir' and b.id>a.id) order by nro,id desc) r join public.empaque_pedidos p on p.nro=r.nro) s
  where s.nro=n.nro and s.h is not null and n.hecho is null and n.modif_hecha is null;

-- 11) Historial (solo César): lo que empacó cada quien en un día. Sale del registro, que nadie puede cambiar ni borrar desde la app.
-- Si una nota se cerró varias veces ese día: cómo venía la primera vez contra cómo quedó la última, y quién hizo cada cambio.
create or replace function public.emp_historial(p_dia date default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare yo empaque_personas := emp_quien(); z constant text := 'America/Guatemala'; d date; a timestamptz; b timestamptz;
begin
  if yo.rol<>'maestro' then raise exception 'Solo César ve el historial'; end if;
  d := coalesce(p_dia,(select (max(en) at time zone z)::date from empaque_registro where que='cerró'),emp_hoy());
  a := d::timestamp at time zone z; b := (d+1)::timestamp at time zone z;
  return jsonb_build_object('dia',d,'hoy',emp_hoy(),
    'antes',(select (max(en) at time zone z)::date from empaque_registro where que='cerró' and en<a),
    'despues',(select (min(en) at time zone z)::date from empaque_registro where que='cerró' and en>=b),
    'primero',(select (min(en) at time zone z)::date from empaque_registro where que='cerró'),
    'l',(with r as (select * from empaque_registro where que='cerró' and en>=a and en<b and nro is not null),
      x as (select r.id,r.nro,r.quien,i->>'c' c,i->>'d' d,(i->>'de')::numeric de,(i->>'a')::numeric a from r cross join lateral jsonb_array_elements(case when jsonb_typeof(r.detalle)='array' then r.detalle else '[]' end) i),
      k as (select nro,c,(array_agg(x.d order by id desc))[1] d,(array_agg(de order by id))[1] de,(array_agg(x.a order by id desc))[1] a,(array_agg(quien order by id desc) filter (where de<>x.a))[1] q from x group by nro,c),
      n as (select nro,max(en) en,max(cliente) cliente,max(vendedor) vendedor,jsonb_agg(jsonb_build_array(quien,en) order by id) v from r group by nro)
      select coalesce(jsonb_agg(jsonb_build_object('n',n.nro,'c',coalesce(p.cliente,n.cliente,'Nota '||n.nro),'r',coalesce(p.vendedor,n.vendedor),'v',n.v,'h',n.en,'sac',g.asignado,'imp',e.impresa_en,'mon',e.monica_en,'an',coalesce(p.anulada,false),
          'i',coalesce(c.i,'[]'),'falta',coalesce(c.i is not null and e.cerrada_en is not null and e.lista_en is null and e.modif_hecha is null and not p.anulada,false)) order by n.en desc),'[]')
      from n left join empaque_pedidos p on p.nro=n.nro left join empaque_notas e on e.nro=n.nro left join empaque_grupos g on g.id=e.grupo_id
        left join lateral (select jsonb_agg(jsonb_build_object('d',k.d,'de',k.de,'a',k.a,'q',k.q) order by lower(k.d)) i from k where k.nro=n.nro and k.de<>k.a) c on true));
end $$;

-- 11b) Cómo va el empaque de una nota, para la tarjeta de "Por entregar" en Cobros (César, 28/12): va pegado a la misma lista que Cobros ya pide (select=*,emp:emp_paso),
--      no es otra consulta. 1 = sin sacar · 2 = sacado, falta empacar (o falta modificar/imprimir) · 3 = listo · 4 = no lleva nada de empaque: solo cajas (31/12; antes también 3) · null = anulada o de antes de Empaque. SOLO LEE.
create or replace function public.emp_paso(p public.pendientes_entrega) returns smallint
language sql stable security definer set search_path = public as $$
  select (case when d.anulada then null when coalesce(jsonb_array_length(emp_det(d.detalle)),0)=0 and n.final is null then 4
      when d.fuera or (n.cerrada_en is not null and (n.impresa_ok or n.sin_imp)) then 3
      when n.cerrada_en is not null or g.estado in ('listo','empacar') then 2 else 1 end)::smallint
  from empaque_pedidos d left join empaque_notas n on n.nro=d.nro left join empaque_grupos g on g.id=n.grupo_id where d.nro=p.nro $$;

-- 12) Permisos: solo con sesión, solo por las funciones
do $$
declare f record;
begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and (p.proname like 'emp\_%' or p.proname='es_empaque') loop
    execute format('revoke execute on function %s from public, anon',f.sig);
    execute format('grant execute on function %s to authenticated',f.sig);
  end loop;
  revoke execute on function public.emp_det_nota(bigint) from authenticated;
end $$;

-- 13) Revisión: debe salir  personas 5 · tablas_sin_candado 0 · anon_puede 0 · archivos ok
notify pgrst,'reload schema';
select (select count(*) from public.empaque_personas where activo) as personas,
  (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relname not like 'empaque\_%'
     and not exists(select 1 from pg_policies p where p.schemaname='public' and p.tablename=c.relname and p.policyname='sin_empaque')) as tablas_sin_candado,
  (select count(*) from information_schema.role_routine_grants where grantee='anon' and routine_schema='public' and (routine_name like 'emp\_%' or routine_name='empaque_login')) as anon_puede,
  case when to_regclass('storage.objects') is null or exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='sin_empaque') then 'ok' else 'falta' end as archivos;
