# Pruebas

Sirven para comprobar que un cambio no rompe el guardado ni pierde datos.

    cd pruebas && npm i playwright-core && node prueba-fusion.js && node prueba-navegador.js

- `prueba-fusion.js` — las reglas que deciden qué versión de un viaje gana
  cuando dos aparatos tienen copias distintas.
- `prueba-navegador.js` — abre la app de verdad en un navegador con una nube
  simulada y hace el recorrido completo: entrar, anotar, enviar ruta, recibir
  dinero, y recuperar un respaldo.

Correrlas antes de subir cualquier cambio al guardado.

## Antes de publicar

1. Cambiar `const VERSION='...'` en `control-cobro-app.html` (por ejemplo
   `2026-10-01.3`). Los aparatos comparan su versión con la publicada y se
   actualizan solos; si no se cambia, nadie se entera de la versión nueva.
2. Correr todas las pruebas.

`prueba-dos-aparatos.js` simula celular y PC a la vez contra la misma nube,
con la PC 3 minutos adelantada. Es la prueba más importante del dinero.

## Por entregar (notas de Monica)

`prueba-por-entregar.js` — campanita, buscar, escoger, mandar a un rutero,
montos que siguen a Monica hasta que sale la ruta, aviso de cambios al enviar
candado de las notas ya enviadas y el aviso "cambió en Monica" cuando la nota se modifica después de salir. También "Para mañana" (mantener presionada una nota, solo maestro) y que regrese sola al otro día. Tiempo en espera de cada nota y la vista previa de la nota (productos, precios, total) al mantenerla presionada. Usa la librería real de Supabase contra
una base local (Postgres + PostgREST) con `supabase/pendientes_entrega.sql`.

`prueba-devoluciones.js` — si en Monica bajan cantidades de una nota que ya salió, la ruta (mientras no se
reciba) lo descuenta sola en "Devolución" a precio de salida, se ajusta si Monica cambia otra vez, respeta lo
escrito a mano, no descuenta cambios de precio y no toca rutas ya recibidas. "No se entregó" regresa la nota a
Por entregar (tarjeta "regresó · rutero"), se puede deshacer solo si nadie la volvió a mandar, y avisa
"regresó y la anularon" si después la anulan en Monica. Necesita la misma base local que `prueba-por-entregar.js`.

`prueba-consolidado.js` — en Por entregar, al escoger notas aparece "Consolidado" arriba: mismo armado que el
Consolidado de Facturación rápida (solo guiones, excluidos, grupo 1/2, alfabético, sabores por renglón,
Bonificaciones aparte), "Solo cajas" se puede apagar, Copiar texto y PDF. Necesita jsPDF local:
`JSPDF=/ruta/jspdf.umd.min.js` (npm i jspdf@2.5.1).

`prueba-ticket.js` — Cambios › pestañas Notas · Ticket (3/11/2026): arriba sigue una sola palabra "Cambios" con el total sin ver;
adentro cada pestaña con su lista, su PDF y sus vistas (ver Notas no marca las de Ticket); abre en la pestaña que tiene algo nuevo.
Ticket: producto eliminado (F9) tachado en la vista previa y sin sumar, venta cancelada sin ticket, precio subido en gris.
  Historial (6/11): al sacar un consolidado se guarda en el teléfono; sus notas quedan con tono suave y el
  reloj arriba abre "Consolidados" (Ver consolidado / Escoger otra vez).

`prueba-mapa.js` — Mapa en Por entregar (7/11/2026): botón de mapa arriba, un punto por cliente (varias notas del mismo
cliente = un punto con el número), tocar escoge/quita, punto gris = ya va en una ruta que se prepara, "N sin ubicación"
con sus notas para escogerlas a mano, filtro y búsqueda, arrastrar el mapa no cierra el panel, al refrescar no se mueve.
Al mandar a un rutero las notas quedan en el orden en que se escogieron y con su ubicación; en el viaje, "Ruta en Google
Maps": paradas en orden (mismo cliente = una parada), enlaces de 10 en 10, WhatsApp y Copiar. Misma base local que
`prueba-por-entregar.js` y Leaflet local (`npm i leaflet@1.9.4`).
  Cambió después (7/11): si quitan/agregan productos de cajas a una nota de un consolidado de hoy (antes de salir),
  el reloj lleva puntito, el historial dice "Cambió después −0.50 … · cliente" y al enviar la ruta sale un aviso corto.

## Inicio de sesión con Supabase (10/11/2026)

Desde la v2026-11-10.1 las contraseñas ya no están en el código: Cobros entra con
`sb.auth.signInWithPassword` (usuario@cobros.local, usuarios creados en Supabase →
Authentication) y la base solo deja leer/cambiar a quien inició sesión
(`supabase/seguridad.sql`). Las pruebas viejas que escriben un PIN en `#loginPin`
ya no entran: hay que darles una sesión simulada como en `prueba-login-supabase.js`.

`prueba-login-supabase.js` — sin sesión no se lee nada; usuario o contraseña mala no
entra; con la buena entra con su rol, todo va con la sesión (no con la clave pública),
al volver a abrir no pide contraseña, "salir" la borra. Necesita
`npm i playwright-core @supabase/supabase-js@2`.

## Entrar con Face ID / huella (10/11/2026, v2026-11-10.2)

La sesión vive solo mientras la app está abierta (sessionStorage): al cerrarla pide
entrar otra vez, como antes. "Entrar con Face ID" usa las llaves de acceso de Supabase
(beta, `experimental.passkey`, supabase-js fijado en 2.119.0); la contraseña siempre queda
de respaldo. El formulario tiene autocomplete username/current-password para que el
teléfono guarde y llene la contraseña.

`prueba-faceid.js` — con un autenticador virtual de Chrome: ofrece activar después de
entrar con contraseña, registra, al reabrir entra con Face ID, "Ahora no" no insiste,
si Supabase apaga la beta la contraseña sigue funcionando.

`prueba-kml-reporte.js` — Reportes ⚙️ › Mapeo por vendedor › "Archivo Organic Maps" (10/11/2026): con los datos del
PDF (lat/lon de cada cliente que manda la PC) arma el .kml igual al de la ruta ("01. CLIENTE - Q total", mismo cliente =
un punto con la suma), nombre `mapeo_<vendedor>_<día><mes>.kml` (rangos "8al10noviembre"), avisa los que no tienen
ubicación, compartir directo, y la ruta del viaje sigue igual. Base falsa en la página (no necesita Postgres).
Nota: prueba-mapa.js y prueba-reportes.js entran con el PIN viejo; desde el cambio de seguridad hay que adaptarlas.

`prueba-mapa-viaje.js` — Mapa del viaje (21/11/2026): en "Ruta de…" el botón de mapa (junto a la X) abre el mapa de
ese viaje a pantalla completa: bodega + paradas numeradas en el orden de la ruta (mismo cliente = 1 parada), girar
con dos dedos, "N sin ubicación"; tocar una parada muestra sus notas con "Ver productos" (peVerRuta); solo para ver.
Tocar fuera cierra la tarjeta; cerrar regresa a "Ruta de…". Base falsa en la página y Leaflet local.

`prueba-android-ruta.js` — "Ruta de…" en Android (23/11/2026): botón extra "Abrir en Organic Maps" (intent om://map
v=1 con los puntos en orden y con nombre), el .kml se baja a Descargas con aviso. Base falsa en la página.
  (23/11, v2026-11-23.2) Ahora el botón extra en Android es "Enviar por WhatsApp": sube el .kml a Supabase Storage
  (bucket público 'rutas', supabase/rutas.sql, corrido por César 23/11 19:27) y comparte el enlace.

## Consolidado y Recuento desde el viaje (28/11/2026, v2026-11-28.1)

En la tarjeta del viaje (preparando o en ruta) el botón **Consolidado** abre dos pestañas: Consolidado (el mismo
de Por entregar, con Copiar texto y PDF) y Recuento (como el de Facturación rápida: completo con monto, sabores,
descuento, neto y venta total de la ruta; y Cambios contra el anterior: Agregar / Bajar / cambió el sabor, notas
nuevas/modificadas/ya no están, y los pasos de antes). Sacar el consolidado la primera vez guarda el Recuento 1;
si después cambian los productos con guiones (o entra/sale una nota del viaje) el botón lleva puntito rojo y sale
un aviso; sacar el PDF o el texto del Recuento guarda el siguiente. Los recuentos van dentro del viaje (`v.rcs`),
se guardan sin `tocar(v)` y `combinarViajes` los junta (`vcUnirRcs`), así no pisan cobros del otro aparato.

`nube-simulada.js` — nube en memoria que contesta como Supabase (auth + rest con eq/in/gte/is/order, upsert,
update). No necesita Postgres. `npm i playwright-core @supabase/supabase-js@2.119.0 jspdf@2.5.1` y `pdftotext`.

`prueba-recuento-viaje.js` — todo el recorrido: botón, consolidado, Recuento 1 en la nube, totales exactos,
cambios en Monica (preparando y después de salir), puntito y aviso, PDF/texto, ver recuentos viejos, y que el
Consolidado de Por entregar siga igual.

`prueba-recuento-dos-aparatos.js` — dos teléfonos: un recuento no pisa un crédito/devolución del otro, un cobro
no borra el recuento, y dos recuentos al mismo tiempo se guardan los dos.

## Recordatorio al recibir dinero (29/11/2026, v2026-11-29.1)

Al tocar "Dinero recibido ✓", si en Monica cambiaron notas de esa ruta después de salir (productos eliminados o
agregados, o nota anulada), sale primero una ventana "Notas modificadas" con cada nota y sus productos
(Eliminado −2 coca… −Q144.00 / Agregado +2 agua… +Q24.00 / Nota anulada Q100.00) y un solo botón **Continuar**, que sigue igual que siempre
(envases → ¿Quién recibió?). Notas que solo abrieron en Monica o con solo cambio de precio no salen.
Clases `rdm-*` (ojo: `rb-*` ya es de la barra "Rutas en curso"). Prueba: `prueba-recibir-cambios.js`.

## Agregar pedido: De Por entregar o Manual · Regresar a Por entregar (30/11/2026, v2026-11-30.1)

En un viaje que se está armando, el **+** con Cliente y Q vacíos abre "Agregar pedido": **De Por entregar**
(abre Por entregar con el aviso "Agregar a Pedro · Viaje 3"; se escogen notas y el botón dice **Agregar**; van a
ESE viaje, que se queda en el paso donde estaba) o **Manual** (pone el cursor en Cliente). Con cliente y monto
escritos, el + agrega directo como siempre. Si el viaje salió mientras se escogía, avisa y no las manda.
Una nota de Monica en un viaje que no ha salido: al tocarla sale **Regresar a Por entregar** (y al deslizarla el
botón dice "Regresar" en gris en vez de "Eliminar"); avisa "Nota N regresó a Por entregar".
`peAsignar(rutero, vid)` recibe el viaje de destino. Prueba: `prueba-agregar-de-lista.js`.

## Hoja de carga (8/12/2026, v2026-12-08.1)

`prueba-hoja-carga.js` — desde el Consolidado (Por entregar o viaje) "Empezar a cargar": un toque resalta
(cargado), otro toque quita; deshacer/rehacer; tocar la cantidad = Completo / No se va / − + con nota; las notas
quedan apartadas desde el primer toque (no antes); Monica cambia una fila marcada → rojo; agregar/quitar pedido →
azul "Subir/Bajar"; dos aparatos marcan a la vez y no se pisan; "Mandar a rutero" liga la carga al viaje (chip
"Carga N/M"); al enviar la ruta solo avisa; después "Carga no cuadra" hasta que Monica se corrige; cancelar con dos
confirmaciones; cada toque NO deja respaldo. Nube simulada (`nube-simulada.js`), sin Postgres.
La carga vive en `dias.estado.cargas` (se junta por marca de tiempo, como los recuentos).

## Volver a hoy y cambio de día (10/12/2026, v2026-12-10.2)

Bug: viendo un día anterior, "Volver a hoy" dejaba en pantalla los viajes de ese día cuando hoy todavía no tenía
nada guardado (cargarNube no limpiaba), y quitaba el "solo lectura": lo de ayer podía guardarse como de hoy.
Ahora: cargarNube empieza en blanco si hoy no tiene fila y devuelve false si falla; volverHoy sigue en solo
lectura hasta tener hoy (si falla, avisa y no mezcla). Además, si la app quedó abierta de un día para otro,
al verla otra vez guarda lo pendiente en su día y se recarga en el día nuevo (revisarCambioDia).
Prueba: `prueba-volver-hoy.js` (usa page.clock para pasar la medianoche).

## Hoja de carga: resaltar con el dedo (13/12/2026, v2026-12-13.1)

Pedido por César (cargaba de más por tocar sin leer). Se marca **deslizando a la derecha** en cualquier parte de la
fila (número o nombre): resaltador durazno (#F6D3BC) detrás del nombre, el cuadrito de la cantidad se pinta, letras
oscuras (#6E3418). Un toque ya no marca. El **círculo solo quita** la marca. Al marcar sale un **cuadro grande**
(cantidad + producto); César lo quitó el 13/12 (v2026-12-13.3): ya no sale ningún cuadro. Sabores: cada etiqueta se resalta aparte (solo
ayuda visual, guardada en el teléfono: localStorage `cc_cg_sab`); la cantidad del producto no cambia; si los sabores no
suman lo de Monica, lo que falta sale como "sin sabor"; al resaltar todas, el producto se marca. "Falta" baja solo
cuando el producto queda marcado. Cantidad del sabor separada con puntitos. Funciones: cgGestos, cgResaltar,
cgCirculo, cgSabores, cgSabListo, cgConf. Pruebas: `prueba-hoja-resaltar.js` (toques reales por CDP) y
`prueba-hoja-carga.js` (adaptada: `deslizar` y el círculo).

## Sin pestaña Recuento en el viaje (13/12/2026, v2026-12-13.4)

César la quitó ("no me sirve"). La hoja del viaje queda con Consolidado (y Carga si hay hoja de carga; sin carga no
hay pestañas). Se quitó todo lo de la pantalla y PDFs del Recuento (vcRenderRec, vcSacar, vcPdf*, vcTxt*, CSS .rc-*).
Se dejó la foto guardada en el viaje (v.rcs, vcGuardar, vcUnirRcs) porque de ahí sale el aviso: si después del
consolidado cambian las cajas, puntito rojo en el botón, aviso y un recuadro "Cambió después del consolidado (hora)"
con la lista; "Entendido" guarda cómo está ahora y quita el aviso. `prueba-recuento-viaje.js` pasó a
`prueba-consolidado-viaje.js`.

## Recuentos en Reportes ⚙️ (16/12/2026, v2026-12-16.2)

Los MISMOS recuentos de Facturación rápida (recuentos.json de la PC): cuadros por vendedor + fecha, + Nuevo recuento,
Cambios / Completo, PDF (al sacarlo se guarda el recuento y la copia va a la carpeta Recuentos de la PC), cerrar,
borrar el último, historial y alarma (número rojo en el ⚙️) cuando cambia Monica. Solo el maestro.
- Pedidos: `reportes_pedidos` con tipo `mg_ficha` y `datos {rc: tableros|vista|guardar|ver|historial|cerrar|borrar|pdf}`.
  Se usa ese tipo porque la base ya solo deja pedirlo y leerlo a César; no hizo falta SQL nuevo.
- Alarma: la PC deja el estado en `puente` (id `recuentos`) cuando algo cambia; Cobros lo lee cada 30 s.
- `RCM` = cuentas y PDF copiados tal cual de Facturacion Monica.html (rcArmar, rcDiff, rcPdf*). Los grupos y el orden
  salen de CS_ORDEN / CS_JUNTOS / CS_EXCLUIR. Si cambia allá, cambiarlo aquí.
- `prueba-recuentos.js` + `pc-recuentos.py`: corre el código real de la PC con un Monica de mentira.
  `PC="/carpeta con los .py de la PC" node prueba-recuentos.js` (LENTA=1 prueba también la PC apagada).

## Empaque (24/12/2026)

`prueba-empaque.js` — tres teléfonos a la vez (Leslie, Yesi, Brenda) con `empaque/index.html` contra un Postgres local con todos los
`.sql` del repo: permisos (los usuarios @empaque.local no leen ni cambian nada de Cobros y no les llegan precios), asignar, consolidado,
marcar sin internet, Monica que cambia mientras sacan, empacar, agregar producto, bolsas y cajas, notas por cerrar, alarma si Monica no
coincide, imprimir una sola vez, anuladas, reabrir y quitar la asignación. Necesita `npm i pg` y `PGURL`; antes de los `.sql` hay que crear los roles
anon/authenticated/service_role, el esquema `extensions` con pgcrypto, `auth.jwt()` (lee `request.jwt.claims`) y las tablas `dias` y `respaldos`.
Con `GOTRUE=http://127.0.0.1:9999` prueba también que las personas creadas en la app entran con el servidor oficial de Supabase
(github.com/supabase/auth, archivo auth-vX-x86.tar.gz: `auth migrate` en la misma base y `auth serve`).

`prueba-areas.js` — revisa con todo el catálogo que cada producto salga en carga (gaseosas) o en empaque, en una y solo una. Correrla siempre
que se quite o agregue algo en CS_EXCLUIR, CONS_EXCLUIR o emp_va.

`prueba-dia-al-dia.js` — dos teléfonos (26/12/2026, v2026-12-26.1): el dinero recibido en uno sale solo en el otro en
unos 10 s aunque ahí se esté armando otra ruta; sin cambios no se repinta nada ni se baja el día completo; mientras se
desliza no se repinta ("temblor"); lo que se está escribiendo no se borra. Usa `nube-simulada.js`.

## Carga (28/12/2026)

`prueba-carga.js` — la pestaña Carga de Empaque: el teléfono de César y el de la encargada contra un Postgres local (correr antes `empaque.sql` y
`carga.sql`), con una PC de mentira que guarda recuentos, modifica notas e imprime. Permisos, orden del recuento, marcar por producto y por nota de
sabor, repartir lo que hay, corregir la nota, lupa, dos teléfonos, sin internet, agregados, errores de Monica y de la impresora, terminar e historial.

Marcar en Empaque y en Carga (César, 29/12/2026, v2026-12-29.2): igual que la Hoja de carga de Cobros, se marca **deslizando a la derecha**; un toque en el
círculo solo quita la marca (en uno sin marcar sale "Para marcar, deslizar a la derecha"). En Carga, el círculo con "!" solo abre el producto.

Carga, "Hay cambios · Ver" (César, 29/12/2026, v2026-12-29.3): en la lista y dentro de la hoja; dice qué se agregó o quitó y de qué cliente, desde el último recuento
hasta ahora y entre los recuentos anteriores. Lo contesta la PC con el pedido `rc: vista` (tabla `reportes_pedidos`); solo lee. La prueba usa una PC de mentira.

Carga, descuentos y totales (César, 29/12/2026, v2026-12-29.4): debajo del producto "−Q2 por caja" o "4 con −Q2 por caja", y "4 a Q100 · 1 a Q102" si va a dos precios;
al final "Estos productos" (neto) y "Toda la ruta · N notas", solo para el maestro y solo cuando ya están los totales de todas las notas (los manda la PC: `total` y `x` en `emp_pc_pedidos`).

Carga (César, 29/12/2026, v2026-12-29.9): "Terminar carga" solo lo anota (`fin_en`, `emp_carga_terminar`) y el cuadro se queda en la lista con "Terminada 9:50"; se quita con × o al cerrarlo
en Facturación rápida (la PC manda `cerrados` en `puente`; disparador `empaque_carga_puente`), y ahí pasa al Historial. En Revisar: "Pidió · Se quita · Va" y "Poner bolsa y caja" con nota y código.

Barra de Carga (César, 29/12/2026, v2026-12-29.92): verde = completo, naranja = va menos de lo que piden, rojo = falta; "44 de 45" cuenta solo los completos.

Carga, lupa (César, 30/12/2026, v2026-12-30.2): "Listo" en un producto abierto desde la búsqueda la cierra y deja en la hoja, con "Revisar y modificar (N)" a la vista. Marcar deslizando no la cierra.

Carga, lista (César, 30/12/2026, v2026-12-30.4): dos cuadros por línea y el último recuento que se sacó, primero (`empaque_cargas.sacado`, o la fecha del cuadro de la PC si aún no se abre aquí).
Papel chiper 48 rollos (4166) va en Empaque: `emp_va`, `CS_EXCLUIR`, y en la PC `CONS_EXCLUIR` y `_SAL` de monica_recuentos.py.

Carga, lista con anillo (César, 30/12/2026, v2026-12-30.5): "24 de 34" = productos completos de los que van, igual que arriba de la hoja; lo calcula la base (`empaque_carga_avance`) y la prueba compara los dos en cada paso. Los cambios de recuentos anteriores se ven dentro de la hoja.

Carga, botón de abajo (César, 30/12/2026, v2026-12-30.6): todo completo y nada que modificar ni imprimir = "Terminar" directo; ya terminada = "Terminada (hora)"; si hubo modificadas, "Ver N notas modificadas". En los demás casos sigue igual (Revisar / Revisar y modificar / Por imprimir).

Cobros, lupa de la Hoja de carga (César, 31/12/2026, v2026-12-31.1): `prueba-hoja-lupa.js`. Igual que la de Carga en Empaque: lo que falta primero y lo marcado abajo; sigue abierta hasta Cerrar; guardar una cantidad regresa a la hoja. `cgRender` ya no redibuja toda la hoja: actualiza .cg-top, .cg-lista y .pv-pie, para no cerrar el teclado.

Cobros, dos cargas al mismo viaje (César, 31/12/2026, v2026-12-31.2): `prueba-hoja-dos-cargas.js`. Un viaje lleva una sola hoja: al mandarle una segunda carga, sus marcas se suman a la primera (`cgJuntar`, `cgSumaMarca`) y la segunda queda con `fin.tipo='unida'`. Antes la hoja usaba solo la última carga.

Carga (César, 31/12/2026, v2026-12-31.1): debajo del producto salen solo las notas; ya no dice "sin sabor". Deslizar el nombre marca también lo que no lleva nota.

`prueba-viaje-empaque.js` — en la ruta que se arma, cada pedido dice si hay que echar empaque (31/12/2026): blanca "Pendiente",
amarilla "En proceso", verde "Listo", nada si no lleva; sin "de Q…" ni "Preparando".
