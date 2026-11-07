// Descarga los sprites de la generación 1 (1-151) desde el repositorio de PokéAPI a src/sprites/
import { mkdir, writeFile } from "node:fs/promises";

const BASE =
  "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/";
await mkdir("src/sprites", { recursive: true });

let ok = 0;
for (let id = 1; id <= 151; id++) {
  const r = await fetch(BASE + id + ".png");
  if (!r.ok) {
    console.log("Falló el sprite", id, "(" + r.status + ")");
    continue;
  }
  await writeFile(
    "src/sprites/" + id + ".png",
    Buffer.from(await r.arrayBuffer())
  );
  ok++;
}
console.log("Descargados " + ok + " de 151 sprites en src/sprites/");
