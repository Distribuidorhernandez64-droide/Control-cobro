-- Carga dentro de Empaque (César, 28/12/2026): él marca lo que sube al carro, ruta por ruta, con los MISMOS recuentos de Facturación rápida.
-- Va después de empaque.sql. Solo agrega cosas nuevas (tablas empaque_carga*, funciones emp_carga*). No cambia datos de Cobros ni de Empaque.
-- Solo la usan César y la encargada. Lo que se modifica en Monica lo hace la PC (monica_empaque.py). Se puede correr más de una vez.

create table if not exists public.empaque_cargas (
  id bigint generated always as identity primary key,
  vendedor_id int not null, vendedor text not null, desde date not null,          -- igual que el cuadro de Recuentos: vendedor + fecha "desde", hasta hoy
  estado text not null default 'abierta' check (estado in ('abierta','cerrada')),
  rec int not null default 0, rec_en timestamptz,                                 -- último recuento guardado en Facturación rápida
  pide text check (pide in ('guardar','cerrar')), pide_en timestamptz, pide_tomada timestamptz, pide_error text,   -- lo que la PC tiene que hacer con el recuento
  creada_por text, creada_en timestamptz not null default now(),
  cerrada_por text, cerrada_en timestamptz, borrada boolean not null default false,   -- borrada = la quitó de la lista sin terminarla
  resumen jsonb,                                                                   -- las notas como estaban al cerrar (para el historial)
  upd timestamptz not null default now()
);
alter table public.empaque_cargas add column if not exists fin_en timestamptz;   -- terminó de cargar (César, 29/12): el cuadro se queda en la lista hasta que lo quiten aquí o en la PC
-- cuándo se sacó el Recuento 1 (el de la PC, si se sacó allá): la lista va del último al primero (César, 30/12)
alter table public.empaque_cargas add column if not exists sacado timestamptz;
update public.empaque_cargas set sacado=creada_en where sacado is null;
create unique index if not exists empaque_cargas_abierta on public.empaque_cargas(vendedor_id,desde) where estado='abierta';
create table if not exists public.empaque_carga_marcas (
  carga_id bigint not null references public.empaque_cargas(id) on delete cascade,
  nro bigint not null,                      -- 0 = el producto ya se terminó una vez (lo que llegue después es un agregado)
  codigo text not null, coment text not null default '',                          -- renglón de la nota: producto + su nota (sabor)
  v numeric(12,3), a numeric(12,3),         -- va · lo que pedía al decidir (v null = sin decidir)
  nota text,                                -- nota corregida, si se le quitó a un renglón con sabores
  por text, upd timestamptz not null default now(), primary key (carga_id,nro,codigo,coment)
);
create table if not exists public.empaque_carga_notas (
  carga_id bigint not null references public.empaque_cargas(id) on delete cascade, nro bigint not null,
  cambios jsonb not null, imprimir boolean not null default true,                  -- false = la imprime Empaque al cerrarla
  modif_en timestamptz, modif_por text, modif_tomada timestamptz, modif_hecha timestamptz, modif_error text,
  pedida_en timestamptz, tomada_en timestamptz, impresa_en timestamptz, impresa_error text,
  upd timestamptz not null default now(), primary key (carga_id,nro)
);
create table if not exists public.empaque_carga_registro (   -- historial: quién hizo qué y a qué hora. Nadie lo cambia desde la app
  id bigint generated always as identity primary key, carga_id bigint not null references public.empaque_cargas(id) on delete cascade,
  en timestamptz not null default clock_timestamp(), quien text not null, que text not null, detalle jsonb
);
create index if not exists empaque_carga_registro_c on public.empaque_carga_registro(carga_id,id);
alter table public.empaque_cargas enable row level security;
alter table public.empaque_carga_marcas enable row level security;
alter table public.empaque_carga_notas enable row level security;
alter table public.empaque_carga_registro enable row level security;
revoke all on public.empaque_cargas, public.empaque_carga_marcas, public.empaque_carga_notas, public.empaque_carga_registro from anon, authenticated;

-- Quién y qué rutas: César y la encargada; todas las de Edwin, Silvia (quizache) y las dos de Evelin (Pueblo desde el 31/12). Las demás siguen en Cobros
create or replace function public.empaque_carga_yo() returns public.empaque_personas language plpgsql stable security definer set search_path = public as $$
declare yo empaque_personas := emp_quien(); begin if yo.rol not in ('maestro','encargada') then raise exception 'La carga es solo de César y la encargada'; end if; return yo; end $$;
create or replace function public.empaque_carga_ruta(v text) returns boolean language sql immutable as $$
  select lower(coalesce(v,'')) ~ '^\s*(edwin|evelin|evelyn)' or (lower(coalesce(v,'')) ~ '^\s*silvia' and lower(v) ~ 'qui[zs]ache') $$;
-- Renglones de carga de una nota: los mismos productos del recuento (con guiones, sin lo de empaque ni huevos), por producto y nota
create or replace function public.empaque_carga_det(det jsonb) returns jsonb language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('c',c,'d',d,'q',q,'m',m) order by k),'[]') from (
    select x->>'c' c,regexp_replace(min(x->>'d'),'^[\s\-_.*]+','') d,sum((x->>'q')::numeric) q,btrim(coalesce(x->>'m','')) m,min(o) k
    from jsonb_array_elements(case when jsonb_typeof(det)='array' then det else '[]'::jsonb end) with ordinality t(x,o)
    where not emp_va(x->>'d') group by x->>'c',btrim(coalesce(x->>'m','')) having sum((x->>'q')::numeric)>0) s $$;
-- Dinero de los renglones de carga: [[código, cantidad, precio, descuento del renglón]] (César, 29/12)
create or replace function public.empaque_carga_din(det jsonb) returns jsonb language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_array(x->>'c',(x->>'q')::numeric,(x->>'p')::numeric,coalesce((x->>'x')::numeric,0)) order by o),'[]') from jsonb_array_elements(case when jsonb_typeof(det)='array' then det else '[]'::jsonb end) with ordinality t(x,o)
  where not emp_va(x->>'d') and x->>'p' is not null and (x->>'q')::numeric>0 $$;
create or replace function public.empaque_carga_notas_de(c public.empaque_cargas, p_desde timestamptz default null) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('n',p.nro,'f',p.fecha,'c',p.cliente,'k',coalesce(p.codigo,''),'l',empaque_carga_det(p.detalle),'$',empaque_carga_din(p.detalle),
      'pk',(select coalesce(jsonb_agg(jsonb_build_array(x->'q',x->'d')),'[]') from jsonb_array_elements(emp_det(p.detalle)) x)) order by p.nro),'[]')
  from empaque_pedidos p where p.vendedor_id=c.vendedor_id and p.fecha>=c.desde and not p.anulada and (p_desde is null or p.cambiado_en>p_desde) $$;
create or replace function public.empaque_carga_anota(p_id bigint, p_quien text, p_que text, p_det jsonb default null) returns void language sql security definer set search_path = public as $$
  insert into empaque_carga_registro(carga_id,quien,que,detalle) values(p_id,p_quien,p_que,p_det) $$;
-- El cuadro de Recuentos como lo dejó la PC (tabla puente, cada 30 s si algo cambió)
create or replace function public.empaque_carga_cuadros() returns table(vendedor_id int, vendedor text, desde date, n int, fecha text, notas int, cambio boolean, at timestamptz)
language sql stable security definer set search_path = public as $$
  select (t->>'vendedor_id')::int,t->>'vendedor',(t->>'desde')::date,(t->>'n')::int,t->>'fecha',(t->>'notas')::int,coalesce((t->>'cambio')::boolean,false),(p.info->>'at')::timestamp at time zone 'America/Guatemala'
  from puente p, jsonb_array_elements(case when jsonb_typeof(p.info->'tableros')='array' then p.info->'tableros' else '[]' end) t where p.id='recuentos' $$;

-- Cuántos productos van completos y cuántos son: lo mismo que dice arriba de la hoja ("24 de 34"). Completo = todo lo que piden hoy está marcado y nada sobra (César, 30/12)
create or replace function public.empaque_carga_avance(p_id bigint, p_vendedor int, p_desde date) returns int[] language sql stable security definer set search_path = public as $$
  with r as (select p.nro,x->>'c' c,x->>'m' m,(x->>'q')::numeric q from empaque_pedidos p cross join lateral jsonb_array_elements(empaque_carga_det(p.detalle)) x where p.vendedor_id=p_vendedor and p.fecha>=p_desde and not p.anulada),
    k as (select nro,codigo,coment,v from empaque_carga_marcas where carga_id=p_id and v is not null),
    malo as (select r.c from r left join k on k.nro=r.nro and k.codigo=r.c and k.coment=r.m where k.v is distinct from r.q
      union select k.codigo from k where k.nro<>0 and k.v>0 and not exists(select 1 from r where r.nro=k.nro and r.c=k.codigo and r.m=k.coment)
      union select codigo from k where nro=0 and coment='#t'),
    t as (select c from r union select c from malo)
  select array[(select count(*) from t where c not in (select c from malo))::int,(select count(*) from t)::int] $$;
-- 1) La lista: cuadros abiertos en Facturación rápida + las cargas empezadas, y las rutas con notas para sacar un recuento nuevo
create or replace function public.emp_carga_lista() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare yo empaque_personas := empaque_carga_yo(); begin
  return jsonb_build_object('ahora',now(),'hoy',emp_hoy(),'edad',(select extract(epoch from now()-visto_en)::int from puente where id='facturacion'),
    'l',(select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'vid',coalesce(c.vendedor_id,t.vendedor_id),'v',coalesce(c.vendedor,t.vendedor),'desde',coalesce(c.desde,t.desde),
          'rec',greatest(coalesce(c.rec,0),coalesce(t.n,0)),'pide',c.pide,'error',c.pide_error,'por',c.creada_por,
          'fin',case when not exists(select 1 from empaque_carga_marcas m where m.carga_id=c.id and m.upd>c.fin_en+interval '2 seconds') then c.fin_en end,'cambio',coalesce(t.cambio and (c.rec_en is null or t.at>c.rec_en),false),
          'notas',(select count(*) from empaque_pedidos p where p.vendedor_id=coalesce(c.vendedor_id,t.vendedor_id) and p.fecha>=coalesce(c.desde,t.desde) and not p.anulada),
          'av',empaque_carga_avance(c.id,coalesce(c.vendedor_id,t.vendedor_id),coalesce(c.desde,t.desde)),
          'hechos',(select count(*) from empaque_carga_marcas m where m.carga_id=c.id and m.nro=0 and m.v is not null)) order by coalesce(c.sacado,t.fecha::timestamp at time zone 'America/Guatemala',c.creada_en) desc,coalesce(c.vendedor,t.vendedor)),'[]')   -- el último que se sacó, primero (César, 30/12)
      from (select * from empaque_cargas where estado='abierta') c full join (select q.* from empaque_carga_cuadros() q where empaque_carga_ruta(q.vendedor) and q.desde>=emp_hoy()-15
            -- el que se acaba de cerrar aquí sigue en la PC unos segundos
            and not exists(select 1 from empaque_cargas z where z.vendedor_id=q.vendedor_id and z.desde=q.desde and z.estado='cerrada' and z.cerrada_en>q.at-interval '20 seconds')) t
        on t.vendedor_id=c.vendedor_id and t.desde=c.desde),
    'rutas',(select coalesce(jsonb_agg(jsonb_build_object('id',vendedor_id,'v',v,'f',f) order by v),'[]') from (
      select vendedor_id,max(vendedor) v,jsonb_agg(jsonb_build_array(fecha,n) order by fecha) f from (
        select vendedor_id,max(vendedor) vendedor,fecha,count(*) n from empaque_pedidos where fecha>=emp_hoy()-4 and not anulada and empaque_carga_ruta(vendedor) group by vendedor_id,fecha) x group by vendedor_id) y)); end $$;
-- 2) Abrir (o sacar un recuento nuevo). Si en Facturación rápida no hay cuadro, la PC guarda el Recuento 1
create or replace function public.emp_carga_abrir(p_vendedor int, p_desde date) returns bigint language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := empaque_carga_yo(); v_id bigint; v text; t record; begin
  perform pg_advisory_xact_lock(20261228);
  select id into v_id from empaque_cargas where vendedor_id=p_vendedor and desde=p_desde and estado='abierta'; if v_id is not null then return v_id; end if;
  select * into t from empaque_carga_cuadros() q where q.vendedor_id=p_vendedor and q.desde=p_desde
    and not exists(select 1 from empaque_cargas z where z.vendedor_id=q.vendedor_id and z.desde=q.desde and z.estado='cerrada' and z.cerrada_en>q.at-interval '20 seconds');
  select coalesce(t.vendedor,(select vendedor from empaque_pedidos where vendedor_id=p_vendedor order by nro desc limit 1)) into v;
  if v is null or not empaque_carga_ruta(v) then raise exception 'Esa ruta no va en Carga'; end if;
  if t.n is null and (p_desde>emp_hoy() or p_desde<emp_hoy()-4) then raise exception 'La fecha tiene que ser de los últimos 4 días'; end if;
  if not exists(select 1 from empaque_pedidos where vendedor_id=p_vendedor and fecha>=p_desde and not anulada) then raise exception 'Esa ruta no tiene notas en esas fechas'; end if;
  insert into empaque_cargas(vendedor_id,vendedor,desde,creada_por,sacado,rec,rec_en,pide,pide_en) values(p_vendedor,v,p_desde,yo.nombre,coalesce(t.fecha::timestamp at time zone 'America/Guatemala',now()),coalesce(t.n,0),case when t.n is not null then t.fecha::timestamp at time zone 'America/Guatemala' end,
    case when t.n is null then 'guardar' end,case when t.n is null then now() end) returning id into v_id;
  perform empaque_carga_anota(v_id,yo.nombre,'empezó',jsonb_build_object('rec',coalesce(t.n,1)));
  return v_id; end $$;
-- 3) Leer una carga: todo la primera vez y después solo lo que cambió
create or replace function public.emp_carga_leer(p_id bigint, p_desde timestamptz default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare yo empaque_personas := empaque_carga_yo(); c empaque_cargas; begin
  select * into c from empaque_cargas where id=p_id; if c.id is null then raise exception 'Esa carga ya no existe'; end if;
  return jsonb_build_object('ahora',now(),'hoy',emp_hoy(),'edad',(select extract(epoch from now()-visto_en)::int from puente where id='facturacion'),
    'carga',to_jsonb(c)-'resumen'||jsonb_build_object('rec',greatest(c.rec,coalesce((select q.n from empaque_carga_cuadros() q where q.vendedor_id=c.vendedor_id and q.desde=c.desde and c.estado='abierta'),0)),
      'cambio',c.estado='abierta' and exists(select 1 from empaque_carga_cuadros() q where q.vendedor_id=c.vendedor_id and q.desde=c.desde and q.cambio and (c.rec_en is null or q.at>c.rec_en))),
    'vivos',(select coalesce(jsonb_agg(nro order by nro),'[]') from empaque_pedidos where vendedor_id=c.vendedor_id and fecha>=c.desde and not anulada),
    -- Venta de toda la ruta: solo para el maestro. Vacío mientras falte el total de alguna nota
    'tt',case when yo.rol='maestro' then (select case when count(*)=count(total) then sum(total) end from empaque_pedidos where vendedor_id=c.vendedor_id and fecha>=c.desde and not anulada) end,
    'notas',empaque_carga_notas_de(c,p_desde),
    -- cómo va cada una en Empaque: mesa = la están sacando o empacando · ok = ya se empacó (con sus bolsas y cajas)
    'emp',(select coalesce(jsonb_agg(jsonb_build_array(e.nro,case when e.cerrada_en is null then 'mesa' else 'ok' end,case when e.cerrada_en is not null then e.bultos end)),'[]')
      from empaque_notas e join empaque_pedidos p on p.nro=e.nro where p.vendedor_id=c.vendedor_id and p.fecha>=c.desde),
    'marcas',(select coalesce(jsonb_agg(jsonb_build_array(nro,codigo,coment,v,a,nota,por)),'[]') from empaque_carga_marcas where carga_id=c.id and (p_desde is null or upd>p_desde)),
    'nt',(select coalesce(jsonb_agg(to_jsonb(n)-'upd'-'carga_id'),'[]') from empaque_carga_notas n where carga_id=c.id and (p_desde is null or upd>p_desde))); end $$;
-- 4) Marcar: varias a la vez. [nro, código, nota, va, pedía, nota corregida, nombre]; va null = quitar la marca
create or replace function public.emp_carga_marcar(p_id bigint, p_ops jsonb) returns void language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := empaque_carga_yo(); o jsonb; v numeric; a numeric; t timestamptz := clock_timestamp(); begin
  perform 1 from empaque_cargas where id=p_id and estado='abierta' for update; if not found then raise exception 'Esa carga ya se cerró'; end if;
  if jsonb_array_length(p_ops)>2000 then raise exception 'Demasiadas marcas'; end if;
  for o in select * from jsonb_array_elements(p_ops) loop
    v:=round((o->>3)::numeric,3); a:=round((o->>4)::numeric,3);
    if v is not null and (v<0 or v>9999 or v>coalesce(a,0)) then raise exception 'Cantidad no válida'; end if;
    insert into empaque_carga_marcas(carga_id,nro,codigo,coment,v,a,nota,por,upd) values(p_id,(o->>0)::bigint,o->>1,coalesce(o->>2,''),v,a,left(nullif(btrim(o->>5),''),80),yo.nombre,t)
      on conflict (carga_id,nro,codigo,coment) do update set v=excluded.v,a=excluded.a,nota=excluded.nota,por=excluded.por,upd=excluded.upd;
    if (o->>0)::bigint<>0 then perform empaque_carga_anota(p_id,yo.nombre,case when v is null then 'quitó la marca' when v<a then 'puso menos' else 'marcó' end,
      jsonb_build_object('n',o->0,'c',o->1,'m',o->2,'v',v,'a',a,'nt',o->5,'d',o->6)); end if;
  end loop; end $$;
-- 5) Ya se subió o bajó todo lo que cambió: la PC guarda el recuento siguiente (si no cambió nada, no guarda)
create or replace function public.emp_carga_recuento(p_id bigint) returns void language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := empaque_carga_yo(); begin
  update empaque_cargas set pide='guardar',pide_en=now(),pide_tomada=null,pide_error=null,upd=clock_timestamp() where id=p_id and estado='abierta' and pide is null; end $$;
-- 6) Modificar en Monica. p_vio = lo que la persona vio: {nro:[[código,nota,pedía,va,nota corregida]]}. Si algo cambió mientras tanto, no se modifica nada
create or replace function public.emp_carga_modificar(p_id bigint, p_vio jsonb) returns void language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := empaque_carga_yo(); r record; real jsonb; t timestamptz := clock_timestamp(); c empaque_cargas; begin
  select * into c from empaque_cargas where id=p_id and estado='abierta' for update; if c.id is null then raise exception 'Esa carga ya se cerró'; end if;
  if (select count(*) from jsonb_object_keys(p_vio))=0 then raise exception 'No hay notas por modificar'; end if;
  for r in select key::bigint nro,value l from jsonb_each(p_vio) order by key::bigint loop
    if exists(select 1 from empaque_carga_notas n where n.carga_id=p_id and n.nro=r.nro and n.modif_en>now()-interval '60 seconds' and n.modif_hecha is null and n.modif_error is null) then continue; end if;
    select jsonb_agg(jsonb_build_object('c',m.codigo,'m',m.coment,'a',m.a,'v',m.v,'nt',m.nota,'d',x->>'d') order by m.codigo,m.coment) into real
      from empaque_carga_marcas m join empaque_pedidos p on p.nro=m.nro and not p.anulada and p.vendedor_id=c.vendedor_id cross join lateral jsonb_array_elements(empaque_carga_det(p.detalle)) x
      where m.carga_id=p_id and m.nro=r.nro and x->>'c'=m.codigo and x->>'m'=m.coment and m.v<m.a and m.a=(x->>'q')::numeric;
    if (select jsonb_agg(jsonb_build_array(i->'c',i->'m',(i->>'a')::numeric,(i->>'v')::numeric,coalesce(i->>'nt','')) order by i->>'c',i->>'m') from jsonb_array_elements(coalesce(real,'[]')) i)
       is distinct from (select jsonb_agg(jsonb_build_array(i->0,i->1,(i->>2)::numeric,(i->>3)::numeric,coalesce(i->>4,'')) order by i->>0,i->>1) from jsonb_array_elements(r.l) i) then
      raise exception 'La nota % cambió mientras se revisaba. Revisar y volver a tocar',r.nro; end if;
    insert into empaque_carga_notas(carga_id,nro,cambios,imprimir,modif_en,modif_por,upd) values(p_id,r.nro,real,
        not exists(select 1 from empaque_notas e join empaque_grupos g on g.id=e.grupo_id where e.nro=r.nro and e.cerrada_en is null and g.estado in ('sacar','listo','empacar')),t,yo.nombre,t)
      on conflict (carga_id,nro) do update set cambios=excluded.cambios,imprimir=excluded.imprimir,modif_en=t,modif_por=excluded.modif_por,modif_tomada=null,modif_hecha=null,modif_error=null,pedida_en=null,tomada_en=null,impresa_en=null,impresa_error=null,upd=t;
    perform empaque_carga_anota(p_id,yo.nombre,'autorizó modificar',jsonb_build_object('n',r.nro,'i',real));
  end loop; end $$;
create or replace function public.emp_carga_imprimir(p_id bigint, p_nro bigint) returns void language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := empaque_carga_yo(); begin
  update empaque_carga_notas set imprimir=true,pedida_en=clock_timestamp(),tomada_en=null,impresa_error=null,upd=clock_timestamp() where carga_id=p_id and nro=p_nro and modif_hecha is not null;
  if not found then raise exception 'Esa nota todavía no se modificó'; end if; end $$;
-- Imprimir todas las que ve por imprimir. La que ya se está imprimiendo no se repite
create or replace function public.emp_carga_imprimir_todas(p_id bigint, p_nros jsonb) returns void language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := empaque_carga_yo(); t timestamptz := clock_timestamp(); begin
  update empaque_carga_notas set pedida_en=t,tomada_en=null,impresa_error=null,upd=t where carga_id=p_id and nro in (select v::bigint from jsonb_array_elements_text(p_nros) v)
    and imprimir and modif_hecha is not null and impresa_en is null and (pedida_en is null or pedida_en<now()-interval '75 seconds');
  if not found then raise exception 'Ya no hay notas por imprimir'; end if; end $$;
-- 7) Terminar (o quitar de la lista): queda en el historial 60 días y se cierra también en Facturación rápida
-- Terminar: solo queda anotado. El cuadro sigue abierto, aquí y en Facturación rápida, hasta quitarlo (emp_carga_cerrar, o cerrarlo en la PC)
create or replace function public.emp_carga_terminar(p_id bigint) returns void language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := empaque_carga_yo(); begin
  if exists(select 1 from empaque_carga_notas where carga_id=p_id and modif_en>now()-interval '60 seconds' and modif_hecha is null and modif_error is null) then raise exception 'Todavía se está modificando en Monica. Esperar unos segundos'; end if;
  update empaque_cargas set fin_en=clock_timestamp(),upd=clock_timestamp() where id=p_id and estado='abierta'; if not found then raise exception 'Esta carga ya se cerró'; end if;
  perform empaque_carga_anota(p_id,yo.nombre,'terminó'); end $$;
create or replace function public.emp_carga_cerrar(p_id bigint, p_borrar boolean default false) returns void language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := empaque_carga_yo(); c empaque_cargas; begin
  select * into c from empaque_cargas where id=p_id for update; if c.id is null or c.estado='cerrada' then return; end if;
  if exists(select 1 from empaque_carga_notas where carga_id=p_id and modif_en>now()-interval '60 seconds' and modif_hecha is null and modif_error is null) then raise exception 'Todavía se está modificando en Monica. Esperar unos segundos'; end if;
  update empaque_cargas set estado='cerrada',cerrada_por=yo.nombre,cerrada_en=clock_timestamp(),borrada=p_borrar and fin_en is null,resumen=empaque_carga_notas_de(c),pide='cerrar',pide_en=now(),pide_tomada=null,pide_error=null,upd=clock_timestamp() where id=p_id;
  perform empaque_carga_anota(p_id,yo.nombre,case when p_borrar and c.fin_en is null then 'quitó de la lista sin terminar' else 'cerró el recuento' end);
  delete from empaque_cargas where estado='cerrada' and cerrada_en<now()-interval '60 days'; end $$;
-- 7b) Volver a abrir una ya terminada (César, 29/12): sigue con todo lo marcado y la PC abre otra vez el cuadro del recuento
create or replace function public.emp_carga_reabrir(p_id bigint) returns bigint language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := empaque_carga_yo(); c empaque_cargas; begin
  perform pg_advisory_xact_lock(20261228);
  select * into c from empaque_cargas where id=p_id for update; if c.id is null then raise exception 'Esa carga ya no existe'; end if;
  if c.estado='abierta' then return c.id; end if;
  if c.desde<emp_hoy()-4 then raise exception 'Solo se pueden abrir las de los últimos 4 días'; end if;
  if exists(select 1 from empaque_cargas z where z.vendedor_id=c.vendedor_id and z.estado='abierta') then raise exception 'Esa ruta ya tiene una carga abierta'; end if;
  update empaque_cargas set estado='abierta',cerrada_por=null,cerrada_en=null,fin_en=null,borrada=false,resumen=null,pide='guardar',pide_en=now(),pide_tomada=null,pide_error=null,upd=clock_timestamp() where id=p_id;
  perform empaque_carga_anota(p_id,yo.nombre,'volvió a abrir la carga'); return c.id; end $$;
-- 8) Historial
create or replace function public.emp_carga_historial() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare yo empaque_personas := empaque_carga_yo(); begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'v',vendedor,'desde',desde,'rec',rec,'ini',creada_en,'fin',cerrada_en,'por',cerrada_por,'borrada',borrada,'notas',jsonb_array_length(coalesce(resumen,'[]')),
    'modif',(select count(*) from empaque_carga_notas n where n.carga_id=c.id and n.modif_hecha is not null)) order by cerrada_en desc),'[]') from (select * from empaque_cargas where estado='cerrada' order by cerrada_en desc limit 150) c); end $$;
create or replace function public.emp_carga_ver(p_id bigint) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare yo empaque_personas := empaque_carga_yo(); c empaque_cargas; begin
  select * into c from empaque_cargas where id=p_id; if c.id is null then raise exception 'Esa carga ya no existe'; end if;
  return jsonb_build_object('ahora',now(),'hoy',emp_hoy(),'carga',to_jsonb(c)-'resumen','notas',coalesce(c.resumen,empaque_carga_notas_de(c)),
    'marcas',(select coalesce(jsonb_agg(jsonb_build_array(nro,codigo,coment,v,a,nota,por)),'[]') from empaque_carga_marcas where carga_id=c.id),
    'nt',(select coalesce(jsonb_agg(to_jsonb(n)-'upd'-'carga_id'),'[]') from empaque_carga_notas n where carga_id=c.id),
    'reg',(select coalesce(jsonb_agg(jsonb_build_array(en,quien,que,detalle) order by id),'[]') from empaque_carga_registro where carga_id=c.id)); end $$;

-- 9) Para la PC: viaja dentro de emp_pc_cola (no es otra consulta)
create or replace function public.empaque_carga_cola() returns jsonb language plpgsql security definer set search_path = public as $$
declare m jsonb; i jsonb; r jsonb; t timestamptz := clock_timestamp(); begin
  with x as (update empaque_carga_notas set modif_tomada=t where modif_en is not null and modif_tomada is null and modif_hecha is null and modif_error is null and modif_en>now()-interval '2 minutes' returning carga_id,nro,cambios,modif_por)
    select coalesce(jsonb_agg(jsonb_build_object('id',carga_id,'n',nro,'cambios',cambios,'por',modif_por) order by nro),'[]') into m from x;
  with x as (update empaque_carga_notas set tomada_en=t where pedida_en is not null and tomada_en is null and pedida_en>now()-interval '10 minutes' returning nro) select coalesce(jsonb_agg(nro order by nro),'[]') into i from x;
  with x as (update empaque_cargas set pide_tomada=t where pide is not null and (pide_tomada is null or pide_tomada<now()-interval '1 minute') returning id,vendedor_id,desde,pide)
    select coalesce(jsonb_agg(jsonb_build_object('id',id,'v',vendedor_id,'desde',desde,'que',pide) order by id),'[]') into r from x;
  return jsonb_build_object('modificar',m,'imprimir',i,'recuentos',r); end $$;
-- La PC ya modificó: p_det = los renglones de la nota como quedaron en Monica. Notas y marcas se ponen al día juntas (así no sale como cambio)
create or replace function public.emp_pc_carga_nota(p_id bigint, p_nro bigint, p_det jsonb, p_error text default null) returns void language plpgsql security definer set search_path = public as $$
declare n empaque_carga_notas; i jsonb; q numeric; k text; t timestamptz := clock_timestamp(); begin perform emp_pc();
  select * into n from empaque_carga_notas where carga_id=p_id and nro=p_nro for update; if n.nro is null then return; end if;
  if p_error is not null then
    update empaque_carga_notas set modif_error=left(p_error,200),upd=t where carga_id=p_id and nro=p_nro;
    perform empaque_carga_anota(p_id,'Monica','no se modificó',jsonb_build_object('n',p_nro,'error',left(p_error,200))); return; end if;
  if n.modif_hecha is not null then return; end if;   -- el aviso llegó dos veces
  if p_det is not null then update empaque_pedidos set detalle=p_det,total=null,cambiado_en=t where nro=p_nro; end if;
  for i in select * from jsonb_array_elements(n.cambios) loop
    k:=btrim(coalesce(i->>'nt',i->>'m'));
    update empaque_carga_marcas set v=null,a=null,nota=null,upd=t where carga_id=p_id and nro=p_nro and codigo=i->>'c' and coment=i->>'m';
    if (i->>'v')::numeric>0 then
      q:=null; select (x->>'q')::numeric into q from jsonb_array_elements(empaque_carga_det(coalesce(p_det,'[]'))) x where x->>'c'=i->>'c' and x->>'m'=k;
      q:=coalesce(q,(i->>'v')::numeric); insert into empaque_carga_marcas(carga_id,nro,codigo,coment,v,a,por,upd) values(p_id,p_nro,i->>'c',k,q,q,n.modif_por,t)
        on conflict (carga_id,nro,codigo,coment) do update set v=excluded.v,a=excluded.a,nota=null,por=excluded.por,upd=excluded.upd;
    end if;
  end loop;
  -- El recuento siguiente se guarda solo: así Facturación rápida no da alarma por lo que él mismo quitó
  update empaque_cargas set pide='guardar',pide_en=t,pide_tomada=null,upd=t where id=p_id and estado='abierta' and pide is null;
  -- Modificar NO imprime: él decide después si imprime todas o una por una (César, 29/12)
  update empaque_carga_notas set modif_hecha=t,modif_error=null,pedida_en=null,upd=t where carga_id=p_id and nro=p_nro;
  perform empaque_carga_anota(p_id,'Monica','modificada',jsonb_build_object('n',p_nro)); end $$;
create or replace function public.emp_pc_carga_recuento(p_id bigint, p_que text, p_n int, p_error text default null) returns void language plpgsql security definer set search_path = public as $$
declare c empaque_cargas; begin perform emp_pc(); select * into c from empaque_cargas where id=p_id for update; if c.id is null then return; end if;
  update empaque_cargas set rec=greatest(rec,coalesce(p_n,0)),rec_en=case when p_error is null and p_n is not null then clock_timestamp() else rec_en end,pide=case when pide=p_que then null else pide end,pide_error=left(p_error,200),upd=clock_timestamp() where id=p_id;
  if p_n>c.rec then perform empaque_carga_anota(p_id,'Facturación rápida','guardó recuento',jsonb_build_object('rec',p_n)); end if; end $$;
create or replace function public.empaque_carga_impresa(p_nro bigint, p_error text) returns void language plpgsql security definer set search_path = public as $$
declare r record; begin
  for r in update empaque_carga_notas set impresa_en=case when p_error is null then clock_timestamp() else impresa_en end,impresa_error=left(p_error,200),pedida_en=null,upd=clock_timestamp() where nro=p_nro and pedida_en is not null returning carga_id loop
    perform empaque_carga_anota(r.carga_id,'Impresora',case when p_error is null then 'impresa' else 'no se imprimió' end,jsonb_build_object('n',p_nro,'error',p_error)); end loop; end $$;

-- 10) Ver cambios (César, 29/12): qué se agregó o quitó contra el último recuento y entre los anteriores. No guarda nada.
-- Usa el pedido "vista" que la PC ya atiende para Cobros (tabla reportes_pedidos, monica_recuentos_cobros.py). Contesta en 1 a 5 segundos
create or replace function public.emp_carga_cambios(p_vendedor int, p_desde date) returns bigint language plpgsql security definer set search_path = public as $$
declare yo empaque_personas := empaque_carga_yo(); v_id bigint; d jsonb := jsonb_build_object('rc','vista','vendedor',p_vendedor,'desde',p_desde,'hasta',emp_hoy(),'carga',true); begin
  if not exists(select 1 from empaque_carga_cuadros() q where q.vendedor_id=p_vendedor and q.desde=p_desde and empaque_carga_ruta(q.vendedor)) then raise exception 'Todavía no hay un recuento guardado'; end if;
  select id into v_id from reportes_pedidos where tipo='mg_ficha' and datos=d and estado in ('pedido','tomado') and creado_en>now()-interval '10 seconds' order by id desc limit 1;
  if v_id is null then insert into reportes_pedidos(tipo,datos,pedido_por) values('mg_ficha',d,yo.nombre) returning id into v_id; end if;
  return v_id; end $$;
-- r = recuentos [n, fecha] del primero al último · f = [paso, nota, cliente, código, producto, comentario, antes, ahora, 'nueva' | 'fuera' | '']. Paso i = del recuento i al siguiente; el último paso llega a lo que hay ahora en Monica
create or replace function public.emp_carga_cambios_lee(p_id bigint) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare yo empaque_personas := empaque_carga_yo(); r reportes_pedidos; begin
  select * into r from reportes_pedidos where id=p_id and tipo='mg_ficha' and datos->>'carga'='true'; if r.id is null then raise exception 'Ese pedido ya no existe'; end if;
  if r.estado<>'listo' or r.resultado is null then return jsonb_build_object('estado',case when r.estado='listo' then 'error' else r.estado end,'error',r.error); end if;
  return (with f as (select o::int i,x->'n' n,x->>'fecha' fe,x->'docs' docs from jsonb_array_elements(r.resultado->'registros') with ordinality t(x,o)
      union all select jsonb_array_length(r.resultado->'registros')+1,null,null,r.resultado->'docs' where jsonb_typeof(r.resultado->'docs')='array'),
    nt as (select i,d->>'nro' nro,d->>'cliente' c,(select jsonb_agg(jsonb_build_object('c',l->>'codigo','d',l->>'descripcion','q',l->'cantidad','m',l->>'comentario') order by o) from jsonb_array_elements(d->'lineas') with ordinality y(l,o)) l from f,jsonb_array_elements(f.docs) d),
    re as (select i,nro,nt.c cl,z->>'c' c,z->>'d' d,z->>'m' m,(z->>'q')::numeric q from nt,jsonb_array_elements(empaque_carga_det(nt.l)) z),
    df as (select s.i,re.nro,max(re.cl) cl,re.c,max(re.d) d,re.m,coalesce(sum(re.q) filter (where re.i=s.i),0) qa,coalesce(sum(re.q) filter (where re.i=s.i+1),0) qb
      from f s join re on re.i in (s.i,s.i+1) where s.i<(select max(i) from f) group by s.i,re.nro,re.c,re.m)
    select jsonb_build_object('estado','listo','ahora',jsonb_typeof(r.resultado->'docs')='array','r',(select coalesce(jsonb_agg(jsonb_build_array(n,fe) order by i) filter (where fe is not null),'[]') from f),
      'f',(select coalesce(jsonb_agg(jsonb_build_array(i,nro,cl,c,d,m,qa,qb,case when not exists(select 1 from nt where nt.i=df.i and nt.nro=df.nro) then 'nueva' when not exists(select 1 from nt where nt.i=df.i+1 and nt.nro=df.nro) then 'fuera' else '' end) order by i,cl,nro),'[]') from df where qa<>qb))); end $$;

-- 10b) Si cierran el recuento en Facturación rápida, la carga se cierra aquí y queda en el Historial (César, 29/12).
-- Solo con lo que la PC dice que cerró (info.cerrados); que falte en la lista no basta. Nunca estorba a la PC: si algo falla, solo avisa
create or replace function public.empaque_carga_puente() returns trigger language plpgsql security definer set search_path = public as $$
declare c empaque_cargas; v_at timestamptz; begin
  if jsonb_typeof(new.info->'cerrados') is distinct from 'array' then return null; end if;
  begin
    v_at:=(new.info->>'at')::timestamp at time zone 'America/Guatemala';
    for c in select * from empaque_cargas z where z.estado='abierta' and z.pide is null and z.pide_error is null and z.rec_en is not null and v_at>z.rec_en+interval '20 seconds'
        and exists(select 1 from jsonb_array_elements(new.info->'cerrados') x where (x->>'v')::int=z.vendedor_id and (x->>'desde')::date=z.desde)
        and not exists(select 1 from jsonb_array_elements(coalesce(new.info->'tableros','[]')) x where (x->>'vendedor_id')::int=z.vendedor_id and (x->>'desde')::date=z.desde)
        and not exists(select 1 from empaque_carga_notas n where n.carga_id=z.id and n.modif_en>now()-interval '2 minutes' and n.modif_hecha is null and n.modif_error is null) for update loop
      update empaque_cargas set estado='cerrada',cerrada_por='Facturación rápida',cerrada_en=clock_timestamp(),borrada=c.fin_en is null,resumen=empaque_carga_notas_de(c),upd=clock_timestamp() where id=c.id;
      perform empaque_carga_anota(c.id,'Facturación rápida','cerró el recuento');
    end loop;
  exception when others then raise warning 'Carga: %',sqlerrm; end;
  return null; end $$;
drop trigger if exists empaque_carga_puente on public.puente;
create trigger empaque_carga_puente after insert or update on public.puente for each row when (new.id='recuentos') execute function public.empaque_carga_puente();

-- 11) Permisos: solo con sesión y solo por las funciones emp_*
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and (p.proname like 'emp\_carga%' or p.proname like 'emp\_pc\_carga%' or p.proname like 'empaque\_carga%') loop
    execute format('revoke execute on function %s from public, anon, authenticated',f.sig);
    if f.proname like 'emp\_%' then execute format('grant execute on function %s to authenticated',f.sig); end if;
  end loop; end $$;
notify pgrst,'reload schema';
-- Revisión: debe salir  tablas 4 · sin_candado 0 · anon_puede 0
select (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relname like 'empaque\_carga%') as tablas,
  (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relname like 'empaque\_carga%' and not c.relrowsecurity) as sin_candado,
  (select count(*) from information_schema.role_routine_grants where grantee='anon' and routine_schema='public' and routine_name like 'emp%carga%') as anon_puede;
