# -*- coding: utf-8 -*-
"""PC simulada para prueba-recuentos.js: corre el código REAL de la PC (monica_reportes_cobros, monica_recuentos,
monica_recuentos_cobros) con un Monica de mentira (monica.json) y la nube de la prueba (http://localhost:PUERTO).
Uso: python3 pc-recuentos.py <carpeta con los .py de la PC> <carpeta de trabajo> <puerto>"""
import sys, types, json, threading, time, urllib.request, os
PC, AQUI, PUERTO = sys.argv[1:4]
sys.path.insert(0, PC)
M = lambda: json.load(open(os.path.join(AQUI, "monica.json"), encoding="utf-8"))
class Cur:
    def execute(self, sql, *a):
        m = M()
        if m.get("falla"): raise RuntimeError("Monica no contesta")
        if "FROM vendedores WHERE" in sql: self.r = [tuple(v) for v in m["vendedores"] if v[0] == a[0]]
        elif "FROM vendedores ORDER" in sql: self.r = [tuple(v) for v in m["vendedores"]]
        elif "FROM factura1 f" in sql:
            assert "ISNULL(f.anulada,0)=0" in sql
            self.r = [(n["id"], "%010d" % n["nro"], n["cliente"], n["fecha"], "09:00", n["total"], "1") for n in m["notas"]
                      if n["vid"] == a[0] and str(a[1]) <= n["fecha"] <= str(a[2]) and not n.get("anulada")]
        elif "FROM factura1_detalle" in sql: self.r = [tuple(l) for n in m["notas"] if n["id"] == a[0] for l in n["l"]]
        else: raise RuntimeError("SQL que no se esperaba: " + sql[:80])
        return self
    def fetchone(self): return self.r[0] if self.r else None
    def fetchall(self): return self.r
class Con:
    def cursor(self): return Cur()
S = types.SimpleNamespace(LOCK=threading.Lock(), AQUI=AQUI, RECUENTOS=os.path.join(AQUI, "Recuentos"), con=lambda: Con(), con_aparte=lambda fn, *a: fn(*a),
                          mimp=types.SimpleNamespace(EMPRESA={"p_cEmpresa": "DISTRIBUIDORA HERNANDEZ"}))
def _seguro(n):
    n = os.path.basename(str(n or "")).strip()
    if not n.lower().endswith(".pdf"): raise ValueError("Solo archivos PDF")
    return n
S._seguro = _seguro; os.makedirs(S.RECUENTOS, exist_ok=True)
class Nube:
    def __init__(self, *a): pass
    def _pedir(self, metodo, ruta, cuerpo=None, extra=None):
        q = urllib.request.Request(f"http://localhost:{PUERTO}/{ruta}", method=metodo, data=json.dumps(cuerpo).encode() if cuerpo is not None else None)
        t = urllib.request.urlopen(q, timeout=10).read().decode(); return json.loads(t) if t else None
mk = types.ModuleType("monica_kardex_cobros"); mk.TIPOS = {}; sys.modules["monica_kardex_cobros"] = mk
mc = types.ModuleType("monica_cobros"); mc.Nube = Nube; sys.modules["monica_cobros"] = mc
import monica_reportes_cobros as r, monica_recuentos_cobros as rc
rc.REVISAR_CADA = 1.5
_s = time.sleep; r.time = types.SimpleNamespace(sleep=lambda x: _s(.3))
r.S = S; r.ciclo({"base": "monica", "cobros": {"url": "x", "clave": "x"}})
