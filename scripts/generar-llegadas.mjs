#!/usr/bin/env node
// Agrega a copa-datos.js de qué club llegó cada jugador a la Lepra (su primera llegada),
// según el historial de transferencias de Transfermarkt.
//
//   node scripts/generar-llegadas.mjs            -> baja/lee los historiales y muestra la revisión (no escribe nada)
//   node scripts/generar-llegadas.mjs --escribir -> además guarda el club en copa-datos.js (campo "de" de cada jugador)
//
// Los historiales bajados quedan en .cache/transfermarkt/tr-<id>.json. Borralos para traer datos nuevos.
// "de" puede ser el nombre de un club, "Inferiores" (subió de las inferiores de la Lepra), "Libre" (llegó sin club) o null.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(RAIZ, '.cache', 'transfermarkt');
const DATOS = path.join(RAIZ, 'copa-datos.js');
const CLUB_ID = '12179';
const PAUSA_MS = 1500;
const ESCRIBIR = process.argv.includes('--escribir');

const src = fs.readFileSync(DATOS, 'utf8');
const bom = src.charCodeAt(0) === 0xFEFF ? '﻿' : '';
const datos = JSON.parse(src.slice(bom.length).replace(/^window\.COPA_DATOS=/, '').replace(/;\s*$/, ''));

// primera temporada de cada jugador en la Lepra
const primera = {};
for (const [a, lista] of Object.entries(datos.temporadas)) for (const [id] of lista) if (!(id in primera)) primera[id] = +a;

let ultima = 0, bajados = 0;
async function historial(id) {
  const archivo = path.join(CACHE, `tr-${id}.json`);
  if (fs.existsSync(archivo)) return JSON.parse(fs.readFileSync(archivo, 'utf8'));
  const espera = ultima + PAUSA_MS - Date.now();
  if (espera > 0) await new Promise(r => setTimeout(r, espera));
  const r = await fetch(`https://www.transfermarkt.com.ar/ceapi/transferHistory/list/${id}`, { headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
    'Accept': 'application/json',
  } });
  ultima = Date.now();
  if (!r.ok) throw new Error(`transferencias ${id} -> HTTP ${r.status}`);
  const json = await r.json();
  const lista = (json.transfers || []).map(t => ({
    fecha: t.dateUnformatted, de: t.from && t.from.clubName, deHref: t.from && t.from.href,
    a: t.to && t.to.clubName, aHref: t.to && t.to.href, cesion: /cesi|préstamo|leih/i.test(String(t.fee || '')), fee: t.fee,
  }));
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(archivo, JSON.stringify(lista));
  if (++bajados % 25 === 0) process.stderr.write(`historiales bajados: ${bajados}\n`);
  return lista;
}

const idDe = href => (String(href || '').match(/\/verein\/(\d+)/) || [])[1];
const esLepra = href => idDe(href) === CLUB_ID;
// equipos del club con otro id en Transfermarkt: Rivadavia U19 (inferiores) e I. Rivadavia II (reserva)
const JUVENIL = '20187', RESERVA = '77899';
const esCasa = href => [CLUB_ID, JUVENIL, RESERVA].includes(idDe(href));
const SIN_CLUB = /^(sin club|sin equipo|desconocido|sin clubes|without club|unknown)$/i;
const limpio = de => (!de || SIN_CLUB.test(de.trim())) ? 'Libre' : de.trim();

function llegada(lista, anio) {
  const porFecha = lista.filter(t => t.fecha).sort((x, y) => x.fecha.localeCompare(y.fecha));
  const entradas = porFecha.filter(t => esLepra(t.aHref));
  if (!entradas.length) return null;
  // la primera entrada al primer equipo antes de terminar su primera temporada; si no hay, la primera de todas
  const t = entradas.find(e => e.fecha < `${anio + 1}-01-01`) || entradas[0];
  if (idDe(t.deHref) === JUVENIL) return 'Inferiores';
  if (idDe(t.deHref) === RESERVA) {
    // subió de la reserva: si a la reserva había llegado desde otro club, cuenta ese club
    const aReserva = porFecha.filter(e => idDe(e.aHref) === RESERVA && e.fecha <= t.fecha).pop();
    if (!aReserva || esCasa(aReserva.deHref)) return 'Inferiores';
    return limpio(aReserva.de);
  }
  return limpio(t.de);
}

const res = {};
const ids = Object.keys(primera);
for (const id of ids) res[id] = llegada(await historial(id), primera[id]);

const nombre = id => datos.jugadores[id].n;
const faltan = ids.filter(id => !res[id]);
console.log(`con club de llegada: ${ids.length - faltan.length} de ${ids.length}`);
const cuenta = {}; for (const id of ids) if (res[id]) cuenta[res[id]] = (cuenta[res[id]] || 0) + 1;
console.log('más repetidos:', Object.entries(cuenta).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([c, n]) => `${c} (${n})`).join(', '));
console.log('sin dato:', faltan.map(id => `${nombre(id)} ${primera[id]}`).join(', ') || '-');
for (const id of ids) console.log(`${String(primera[id])}  ${nombre(id).padEnd(28)} <- ${res[id] ?? '-'}`);

if (ESCRIBIR) {
  for (const id of ids) {
    if (res[id]) datos.jugadores[id].de = res[id];
    else delete datos.jugadores[id].de;
  }
  fs.writeFileSync(DATOS, bom + 'window.COPA_DATOS=' + JSON.stringify(datos) + ';\n');
  console.log('\ncopa-datos.js actualizado');
}
