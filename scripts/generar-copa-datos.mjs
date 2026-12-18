#!/usr/bin/env node
// Genera los planteles y la fuerza de los jugadores de la Copa de la Lepra
// a partir de Transfermarkt.
//
//   node scripts/generar-copa-datos.mjs            -> baja/lee páginas y muestra la revisión (no escribe nada)
//   node scripts/generar-copa-datos.mjs --escribir -> además reescribe copa-datos.js
//   node scripts/generar-copa-datos.mjs --anios 2010,2022,2025   -> sólo muestra esos años en la revisión
//
// Las páginas bajadas quedan en .cache/transfermarkt/ para no volver a pedirlas.
// Borrá esa carpeta para traer datos nuevos.
//
// OJO con los años: en Transfermarkt el saison_id N es la temporada N+1
// (saison_id 2022 = "Temporada 2023"). Acá todo se maneja con el año real.
//
// FUERZA = base por valor de mercado + ajuste por minutos jugados
//   valor  = el más alto que tuvo el jugador durante ese año MIENTRAS ESTABA EN EL CLUB, según su historial
//            (si no hay valuaciones así, el de la plantilla de la temporada; si no, el más alto del año
//             en cualquier club; y si tampoco, el valor más bajo de ese plantel)
//   base   = 58 + 10*log10(valor / 50.000 €), entre 55 y 90 (la misma escala que los rivales en copa.html)
//   ajuste = de -3 (no jugó casi nada) a +4 (el que más minutos jugó esa temporada),
//            proporcional a minutos / minutos del que más jugó,
//            y hasta -4 más para los que jugaron menos de 1/4 de esos minutos
//   + DESPLAZAMIENTO: corrimiento global para calibrar la dificultad del juego

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(RAIZ, '.cache', 'transfermarkt');
const DATOS = path.join(RAIZ, 'copa-datos.js');
const CLUB = { slug: 'independiente-rivadavia', id: 12179, nombre: /Independiente Rivadavia/i };
const ANIOS = { desde: 2008, hasta: 2026 }; // temporadas reales
const PAUSA_MS = 3000;
const PAUSA_API_MS = 1500;

// +5 deja la dificultad como estaba: armando bien el once se sale campeón ~6% de las veces
const DESPLAZAMIENTO = 5;
const AJUSTE_MIN = -3, AJUSTE_MAX = 4;
// castigo extra para los que casi no jugaron: hasta -4 con 0 minutos, se va a 0 al llegar a 1/4 de los minutos del que más jugó
const CASTIGO_POCOS_MIN = 4, UMBRAL_POCOS_MIN = 0.25;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const baseValor = v => clamp(58 + 10 * Math.log10(Math.max(v, 40000) / 50000), 55, 90);

const POSICIONES = {
  'Portero': 'POR',
  'Defensa central': 'DFC', 'Defensa': 'DFC', 'Líbero': 'DFC',
  'Lateral izquierdo': 'LI', 'Lateral derecho': 'LD',
  'Pivote': 'VOL',
  'Mediocentro': 'MC', 'Centrocampista': 'MC', 'Medio': 'MC',
  'Mediocentro ofensivo': 'MEI', 'Mediapunta': 'MEI',
  'Interior izquierdo': 'EI', 'Extremo izquierdo': 'EI',
  'Interior derecho': 'ED', 'Extremo derecho': 'ED',
  'Delantero centro': 'DC', 'Delantero': 'DC',
};

const args = process.argv.slice(2);
const ESCRIBIR = args.includes('--escribir');
const iSalida = args.indexOf('--salida'); // escribir en otro archivo en vez de copa-datos.js (para probar)
const SALIDA = iSalida >= 0 ? path.resolve(args[iSalida + 1]) : DATOS;
const iDesp = args.indexOf('--desplazamiento');
const DESP = iDesp >= 0 ? Number(args[iDesp + 1]) : DESPLAZAMIENTO;
const iAnios = args.indexOf('--anios');
const ANIOS_REVISION = iAnios >= 0 ? args[iAnios + 1].split(',').map(Number) : null;

// ---------- descarga con caché ----------
let ultimaDescarga = 0;
async function pagina(nombre, url) {
  const archivo = path.join(CACHE, nombre + '.html');
  if (fs.existsSync(archivo)) return fs.readFileSync(archivo, 'utf8');
  const espera = ultimaDescarga + PAUSA_MS - Date.now();
  if (espera > 0) await new Promise(r => setTimeout(r, espera));
  process.stderr.write('bajando ' + nombre + '\n');
  const r = await fetch(url, { headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
    'Accept-Language': 'es-AR,es;q=0.9',
  } });
  ultimaDescarga = Date.now();
  if (!r.ok) throw new Error(url + ' -> HTTP ' + r.status);
  const html = await r.text();
  if (!html.includes('class="items"')) throw new Error(url + ' -> no tiene la tabla de jugadores');
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(archivo, html);
  return html;
}

// Historial de valores de un jugador: [[fecha, valor], ...] ordenado
async function historial(id) {
  const archivo = path.join(CACHE, `mv-${id}.json`);
  let json;
  if (fs.existsSync(archivo)) json = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  else {
    const espera = ultimaDescarga + PAUSA_API_MS - Date.now();
    if (espera > 0) await new Promise(r => setTimeout(r, espera));
    const r = await fetch(`https://www.transfermarkt.com.ar/ceapi/marketValueDevelopment/graph/${id}`, { headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
      'Accept': 'application/json',
    } });
    ultimaDescarga = Date.now();
    if (!r.ok) throw new Error(`historial ${id} -> HTTP ${r.status}`);
    json = await r.json();
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(archivo, JSON.stringify({ list: (json.list || []).map(p => ({ datum_mw: p.datum_mw, y: p.y, verein: p.verein })) }));
    descargasHistorial++;
    if (descargasHistorial % 25 === 0) process.stderr.write(`historiales bajados: ${descargasHistorial}\n`);
  }
  return (json.list || []).map(p => {
    const [d, m, a] = String(p.datum_mw).split('/').map(Number);
    return [new Date(Date.UTC(a, m - 1, d)), p.y, String(p.verein || '')];
  }).filter(([f, v]) => !isNaN(f) && v > 0).sort((x, y) => x[0] - y[0]);
}
let descargasHistorial = 0;

// Valor de un jugador en la temporada (año calendario): el más alto vigente durante el año.
// soloClub: contar sólo las valuaciones de cuando estaba en el club.
function valorEnAnio(hist, anio, soloClub) {
  const ini = Date.UTC(anio, 0, 1), fin = Date.UTC(anio + 1, 0, 1);
  const sirve = ([, , club]) => !soloClub || CLUB.nombre.test(club);
  const vigenteAlInicio = hist.filter(([f]) => f < ini).pop();
  const delAnio = hist.filter(h => h[0] >= ini && h[0] < fin && sirve(h)).map(([, v]) => v);
  if (vigenteAlInicio && sirve(vigenteAlInicio)) delAnio.push(vigenteAlInicio[1]);
  return delAnio.length ? Math.max(...delAnio) : null;
}

// ---------- lectura de las tablas ----------
const texto = s => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

function filas(html) {
  const ini = html.indexOf('<table class="items">');
  if (ini < 0) return [];
  const fin = html.indexOf('</tbody>', ini);
  return html.slice(ini, fin).split(/<tr class="(?:odd|even)">/).slice(1);
}

function jugadorBase(f) {
  const m = f.match(/href="\/[^"]+\/profil\/spieler\/(\d+)"[^>]*>\s*([^<]+?)\s*</);
  if (!m) return null;
  // puesto específico: la segunda fila de la mini-tabla del jugador (la celda del número sólo dice "Medio", "Delantero"...)
  const pos = f.match(/<\/tr>\s*<tr>\s*<td>\s*([^<]+?)\s*<\/td>\s*<\/tr>\s*<\/table>/);
  const num = (f.match(/rn_nummer>([^<]*)</) || [])[1];
  return { id: m[1], n: texto(m[2]), posTM: pos ? texto(pos[1]) : '', num: /^\d+$/.test(num) ? +num : 0 };
}

function valorEuros(s) {
  const t = texto(s || '');
  let m = t.match(/([\d.,]+)\s*mill/);
  if (m) return Math.round(parseFloat(m[1].replace(/\./g, '').replace(',', '.')) * 1e6);
  m = t.match(/([\d.,]+)\s*mil\b/);
  if (m) return Math.round(parseFloat(m[1].replace(/\./g, '').replace(',', '.')) * 1e3);
  return null;
}

function leerPlantilla(html) {
  return filas(html).map(f => {
    const j = jugadorBase(f);
    if (!j) return null;
    const v = f.match(/marktwertverlauf\/spieler\/\d+">([^<]+)</);
    const img = f.match(/(?:data-src|src)="(https:\/\/img\.a\.transfermarkt\.technology\/portrait\/[^"?]+)/);
    j.valor = v ? valorEuros(v[1]) : null;
    j.img = img && !/default/.test(img[1]) ? img[1].replace(/\/portrait\/(small|medium)\//, '/portrait/big/') : null;
    return j;
  }).filter(Boolean);
}

function leerEstadisticas(html) {
  return filas(html).map(f => {
    const j = jugadorBase(f);
    if (!j) return null;
    const celdas = [...f.matchAll(/<td[^>]*class="rechts[^"]*"[^>]*>([\s\S]*?)<\/td>/g)];
    const min = celdas.length ? texto(celdas[celdas.length - 1][1]) : '-';
    j.minutos = /\d/.test(min) ? parseInt(min.replace(/\D/g, ''), 10) : 0;
    j.jugo = !/No ha sido alineado/.test(f) && j.minutos > 0;
    // después de la mini-tabla del jugador: edad, nacionalidad, convocado, partidos, goles, asistencias, ...
    const resto = f.slice(f.indexOf('</table></td>') + 13);
    const cel = [...resto.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(c => texto(c[1]));
    const n = s => /^\d+$/.test(s || '') ? +s : 0;
    j.edad = n(cel[0]);
    j.pj = j.jugo ? n(cel[3]) : 0; j.goles = j.jugo ? n(cel[4]) : 0; j.asist = j.jugo ? n(cel[5]) : 0;
    const img = f.match(/src="(https:\/\/img\.a\.transfermarkt\.technology\/portrait\/[^"?]+)/);
    j.img = img && !/default/.test(img[1]) ? img[1].replace(/\/portrait\/(small|medium)\//, '/portrait/big/') : null;
    return j;
  }).filter(Boolean);
}

// ---------- armado de cada temporada ----------
async function temporada(anio) {
  const sid = anio - 1;
  const base = `https://www.transfermarkt.com.ar/${CLUB.slug}`;
  const plantilla = leerPlantilla(await pagina(`kader-${sid}`, `${base}/kader/verein/${CLUB.id}/saison_id/${sid}/plus/1`));
  const stats = leerEstadisticas(await pagina(`stats-${sid}`, `${base}/leistungsdaten/verein/${CLUB.id}/reldata/%26${sid}/plus/1`));

  const hayMinutos = stats.some(s => s.minutos > 0);
  const porId = new Map(plantilla.map(p => [p.id, p]));
  // plantel: los que jugaron al menos un partido; si Transfermarkt no tiene partidos de ese año, toda la plantilla
  const lista = hayMinutos
    ? stats.filter(s => s.jugo).map(s => ({ ...s, ...(porId.get(s.id) || {}), minutos: s.minutos, img: (porId.get(s.id) || {}).img || s.img }))
    : plantilla.map(p => ({ ...p, minutos: 0 }));

  for (const j of lista) {
    j.valorPlantilla = j.valor ?? null;
    const hist = await historial(j.id);
    j.valor = valorEnAnio(hist, anio, true) ?? j.valorPlantilla ?? valorEnAnio(hist, anio, false);
  }
  const valores = lista.map(j => j.valor).filter(v => v != null);
  const piso = valores.length ? Math.min(...valores) : 40000;
  const maxMin = Math.max(1, ...lista.map(j => j.minutos));

  return lista.map(j => {
    const pos = POSICIONES[j.posTM];
    if (!pos) throw new Error(`${anio}: posición desconocida "${j.posTM}" (${j.n})`);
    const valor = j.valor ?? piso;
    const base = baseValor(valor);
    const parte = j.minutos / maxMin;
    const ajuste = hayMinutos
      ? AJUSTE_MIN + (AJUSTE_MAX - AJUSTE_MIN) * parte - CASTIGO_POCOS_MIN * Math.max(0, 1 - parte / UMBRAL_POCOS_MIN)
      : 0;
    return { anio, id: j.id, n: j.n, img: j.img, pos, num: j.num, valor: j.valor, minutos: j.minutos,
             pj: j.pj || 0, goles: j.goles || 0, asist: j.asist || 0, edad: j.edad || 0,
             base, ajuste, rt: Math.round(base + ajuste + DESP) };
  }).sort((a, b) => b.rt - a.rt);
}

// ---------- principal ----------
const todas = {};
for (let a = ANIOS.desde; a <= ANIOS.hasta; a++) todas[a] = await temporada(a);

const fmtValor = v => v == null ? 'sin valor' : v >= 1e6 ? (v / 1e6).toLocaleString('es-AR') + ' M€' : (v / 1e3) + ' mil €';
for (const a of ANIOS_REVISION || Object.keys(todas).map(Number)) {
  console.log(`\n=== ${a} (${todas[a].length} jugadores)`);
  for (const j of todas[a]) {
    console.log([j.pos.padEnd(3), String(j.rt).padStart(3), j.n.padEnd(28), fmtValor(j.valor).padStart(10),
      (j.minutos + "'").padStart(7), `base ${j.base.toFixed(1)} ${j.ajuste >= 0 ? '+' : ''}${j.ajuste.toFixed(1)}`].join('  '));
  }
}

if (ESCRIBIR || iSalida >= 0) {
  const src = fs.readFileSync(DATOS, 'utf8');
  const bom = src.charCodeAt(0) === 0xFEFF ? '﻿' : '';
  const anterior = JSON.parse(src.slice(bom.length).replace(/^window\.COPA_DATOS=/, '').replace(/;\s*$/, ''));
  const jugadores = {}, temporadas = {};
  for (const [a, lista] of Object.entries(todas)) {
    // [id, puesto, número, fuerza, partidos, goles, asistencias, minutos, edad]
    temporadas[a] = lista.map(j => [j.id, j.pos, j.num, j.rt, j.pj, j.goles, j.asist, j.minutos, j.edad]);
    for (const j of lista) {
      const prev = anterior.jugadores[j.id];
      jugadores[j.id] = { n: j.n, img: j.img || (prev && prev.img) || null };
      // club de llegada: lo agrega scripts/generar-llegadas.mjs
      if (prev && prev.de) jugadores[j.id].de = prev.de;
    }
  }
  const salida = { jugadores, temporadas, clubes: anterior.clubes };
  fs.writeFileSync(SALIDA, bom + 'window.COPA_DATOS=' + JSON.stringify(salida) + ';\n');
  console.log('\n' + path.relative(RAIZ, SALIDA) + ' actualizado');
}
