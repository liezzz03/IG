import sys, json
from datetime import datetime
from collections import Counter
import numpy as np

ARFF = sys.argv[1] if len(sys.argv) > 1 else "300k.arff"
OUT = sys.argv[2] if len(sys.argv) > 2 else "src/datos"
INICIO = datetime(2016, 9, 2)  # el primer avistamiento es del 2-sep-2016 (hora local)

# Columnas del ARFF que usamos (índices): 0 pokemonId, 1 latitude, 2 longitude, 3 appearedLocalTime
ids, lats, lons, ts = [], [], [], []
with open(ARFF, encoding="utf-8", errors="replace") as f:
    for linea in f:
        if linea.startswith("@data"):
            break
    for linea in f:
        p = linea.split(",", 24)  # solo hacen falta las primeras columnas
        if len(p) < 24:
            continue
        t = datetime.strptime(p[3], "%Y-%m-%dT%H:%M:%S")
        ids.append(int(p[0]))
        lats.append(float(p[1]))
        lons.append(float(p[2]))
        ts.append(int((t - INICIO).total_seconds() // 60))

ids = np.array(ids, dtype="<u1")
lats = np.array(lats, dtype="<f4")
lons = np.array(lons, dtype="<f4")
ts = np.array(ts, dtype="<u2")
n = len(ids)

# lugares de interés para volar la cámara (coordenadas aproximadas del centro urbano). Se cuentan los avistamientos a menos de 0,5° (~55 km) y se conservan los más activos.
CANDIDATOS = {
    "Praga": (50.08, 14.44), "Washington D. C.": (38.90, -77.04), "Edmonton": (53.55, -113.49),
    "París": (48.86, 2.35), "Phoenix": (33.45, -112.07), "Chicago": (41.88, -87.63),
    "Los Ángeles": (34.05, -118.24), "Denver": (39.74, -104.99), "Toronto": (43.65, -79.38),
    "Nueva York": (40.71, -74.00), "Milán": (45.46, 9.19), "Bangkok": (13.76, 100.50),
    "Atlanta": (33.75, -84.39), "Vancouver": (49.28, -123.12), "Boston": (42.36, -71.06),
    "Dallas": (32.78, -96.80), "San Francisco": (37.77, -122.42), "Tokio": (35.68, 139.69),
    "Singapur": (1.35, 103.82), "Miami": (25.76, -80.19), "Seattle": (47.61, -122.33),
    "Houston": (29.76, -95.37), "Copenhague": (55.68, 12.57), "Londres": (51.51, -0.13),
    "Viena": (48.21, 16.37), "Ámsterdam": (52.37, 4.90), "Madrid": (40.42, -3.70),
    "Sídney": (-33.87, 151.21), "Buenos Aires": (-34.60, -58.38), "Ciudad de México": (19.43, -99.13),
}
lugares = []
for nombre, (la, lo) in CANDIDATOS.items():
    n_cerca = int((np.hypot(lats - la, lons - lo) < 0.5).sum())
    if n_cerca >= 500:
        lugares.append({"nombre": nombre, "lat": la, "lon": lo, "n": n_cerca})
lugares.sort(key=lambda x: -x["n"])

# orden temporal (permite saber cuántos avistamientos hay en una ventana con búsqueda binaria)
o = np.argsort(ts, kind="stable")
ids, lats, lons, ts = ids[o], lats[o], lons[o], ts[o]

with open(f"{OUT}/pokemon.bin", "wb") as f:
    f.write(np.array([n], dtype="<u4").tobytes())
    f.write(lats.tobytes()); f.write(lons.tobytes()); f.write(ts.tobytes())
    f.write(ids.tobytes())

meta = {"total": n, "inicio": INICIO.isoformat(), "tmax": int(ts.max()), "lugares": lugares}
with open(f"{OUT}/meta.json", "w", encoding="utf-8") as f:
    json.dump(meta, f, ensure_ascii=False)

print("avistamientos:", n, "| especies:", len(set(ids.tolist())), "| lugares:", len(lugares))
print("minutos totales:", int(ts.max()), "(", round(ts.max() / 1440, 2), "días )")
dias = Counter((ts // 1440).tolist())
print("por día (0 = 2-sep):", sorted(dias.items()))
horas = Counter(((ts % 1440) // 60).tolist())
print("por hora local:", [horas.get(h, 0) for h in range(24)])