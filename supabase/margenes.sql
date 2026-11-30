-- Márgenes en Cobros (30/11/2026): César busca un producto y la PC (Facturación rápida) le manda de Monica
-- la venta P3, el último costo real (compras ingresadas desde el proyecto de facturas) y el margen.
-- Viaja por la misma tabla de los Reportes (reportes_pedidos) con el tipo nuevo mg_ficha.
-- Se puede correr más de una vez sin problema. No borra datos. Correr DESPUÉS de kardex.sql.

-- 1) Tipo nuevo
alter table public.reportes_pedidos drop constraint if exists reportes_pedidos_tipo_check;
alter table public.reportes_pedidos add constraint reportes_pedidos_tipo_check
  check (tipo in ('ventas','mapa','vendedores','kx_existencia','kx_catalogo','kx_ajuste','mg_ficha'));

-- 2) Solo César pide cuadres (kx_ajuste) y costos (mg_ficha)
drop policy if exists rp_agregar on public.reportes_pedidos;
create policy rp_agregar on public.reportes_pedidos for insert to authenticated
  with check (tipo not in ('kx_ajuste','mg_ficha') or lower(auth.jwt()->>'email') = 'cesar@cobros.local');

-- 3) Los costos solo los ven César y la PC (usuario facturacion); los demás reportes, como antes
drop policy if exists rp_leer on public.reportes_pedidos;
create policy rp_leer on public.reportes_pedidos for select to authenticated
  using (tipo <> 'mg_ficha' or lower(auth.jwt()->>'email') in ('cesar@cobros.local','facturacion@cobros.local'));
