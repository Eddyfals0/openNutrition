// A food table of your own as CSV: regional foods, a national composition table, your canteen's
// menu. One row per food, a header row naming the columns; values per 100 g (or 100 ml, or one
// serving with --per=serving). Server admins import it with `npm run import:csv` (#64, idea by
// @crackedpotato007). Columns are matched loosely: "Energy (kcal)", "energy_kcal" and "Calories"
// are the same column, and any nutrient openNutrition knows can be a column under its code.
import { isNutrientCode, NUTRIENT_BY_CODE, type NutrientCode, type NutrientFlags, type NutrientMap } from '@/lib/nutrients/registry'
import type { NormalizedFood } from './types'

/** The dataset every row of one import belongs to. */
export interface CsvDataset {
  /** short id, the start of every food's source id ("ifct" → "ifct:42") */
  id: string
  name: string
  license: string
  attribution: string
  url?: string | null
  /** what the numbers are per */
  per: 'g' | 'ml' | 'serving'
  language?: string | null
}

type Field = 'id' | 'name' | 'brand' | 'category' | 'barcode' | 'servingG' | 'servingName' | 'energyKj' | 'salt' | NutrientCode

/** Header words for the fields that are not just a nutrient code (after key(): lower case, units and punctuation gone). */
const ALIASES: Record<string, Field> = {
  id: 'id', code: 'id', food_id: 'id', food_code: 'id',
  name: 'name', food: 'name', food_name: 'name', description: 'name', product: 'name', product_name: 'name',
  brand: 'brand', brands: 'brand', manufacturer: 'brand',
  category: 'category', group: 'category', food_group: 'category',
  barcode: 'barcode', ean: 'barcode', gtin: 'barcode', upc: 'barcode',
  serving: 'servingG', serving_g: 'servingG', serving_size: 'servingG', portion: 'servingG', portion_g: 'servingG',
  serving_name: 'servingName', serving_label: 'servingName', portion_name: 'servingName',
  energy: 'energy', kcal: 'energy', calories: 'energy', energy_kcal: 'energy', calorie: 'energy',
  kj: 'energyKj', energy_kj: 'energyKj', kilojoules: 'energyKj',
  protein: 'protein', proteins: 'protein',
  carbs: 'carbohydrate', carb: 'carbohydrate', carbohydrates: 'carbohydrate', carbohydrate: 'carbohydrate', total_carbohydrate: 'carbohydrate',
  fat: 'fat', fats: 'fat', total_fat: 'fat', lipids: 'fat',
  saturated_fat: 'saturated_fat', saturates: 'saturated_fat', saturated: 'saturated_fat', sat_fat: 'saturated_fat',
  sugar: 'sugars', sugars: 'sugars', total_sugars: 'sugars',
  fiber: 'fibre', fibre: 'fibre', dietary_fiber: 'fibre', dietary_fibre: 'fibre',
  salt: 'salt',
  // Spanish headers (BEDCA, SMAE, the tables of Latin America and labels): accents are gone after key()
  codigo: 'id', id_alimento: 'id', codigo_alimento: 'id', codigo_del_alimento: 'id',
  nombre: 'name', alimento: 'name', nombre_alimento: 'name', nombre_del_alimento: 'name', descripcion: 'name', producto: 'name', nombre_producto: 'name',
  marca: 'brand', fabricante: 'brand',
  categoria: 'category', grupo: 'category', grupo_alimentos: 'category', grupo_de_alimentos: 'category', subgrupo: 'category',
  codigo_de_barras: 'barcode', codigo_barras: 'barcode',
  porcion: 'servingG', racion: 'servingG', porcion_g: 'servingG', racion_g: 'servingG', tamano_porcion: 'servingG', tamano_de_porcion: 'servingG', peso_porcion: 'servingG', peso_neto: 'servingG',
  nombre_porcion: 'servingName', nombre_racion: 'servingName', medida_casera: 'servingName',
  energia: 'energy', calorias: 'energy', valor_energetico: 'energy', energia_total: 'energy',
  proteina: 'protein', proteinas: 'protein', proteina_total: 'protein', proteinas_totales: 'protein',
  hidratos_de_carbono: 'carbohydrate', hidratos_de_carbono_totales: 'carbohydrate', hidratos: 'carbohydrate', carbohidratos: 'carbohydrate', carbohidratos_totales: 'carbohydrate', hidratos_de_carbono_disponibles: 'carbohydrate',
  grasa: 'fat', grasas: 'fat', grasa_total: 'fat', grasas_totales: 'fat', lipidos: 'fat', lipidos_totales: 'fat', lipidos_totales_grasa: 'fat',
  grasa_saturada: 'saturated_fat', grasas_saturadas: 'saturated_fat', acidos_grasos_saturados: 'saturated_fat', acidos_grasos_saturados_totales: 'saturated_fat', ags: 'saturated_fat',
  grasa_monoinsaturada: 'monounsaturated_fat', grasas_monoinsaturadas: 'monounsaturated_fat', acidos_grasos_monoinsaturados: 'monounsaturated_fat', acidos_grasos_monoinsaturados_totales: 'monounsaturated_fat', agm: 'monounsaturated_fat',
  grasa_poliinsaturada: 'polyunsaturated_fat', grasas_poliinsaturadas: 'polyunsaturated_fat', acidos_grasos_poliinsaturados: 'polyunsaturated_fat', acidos_grasos_poliinsaturados_totales: 'polyunsaturated_fat', agp: 'polyunsaturated_fat',
  grasas_trans: 'trans_fat', grasa_trans: 'trans_fat', acidos_grasos_trans: 'trans_fat', acidos_grasos_trans_totales: 'trans_fat',
  azucar: 'sugars', azucares: 'sugars', azucares_totales: 'sugars',
  fibra: 'fibre', fibra_dietetica: 'fibre', fibra_dietaria: 'fibre', fibra_alimentaria: 'fibre', fibra_total: 'fibre', fibra_dietetica_total: 'fibre', fibra_alimentaria_total: 'fibre',
  almidon: 'starch', almidon_total: 'starch',
  colesterol: 'cholesterol', agua: 'water', humedad: 'water',
  sal: 'salt', sodio: 'sodium', potasio: 'potassium', calcio: 'calcium', magnesio: 'magnesium', fosforo: 'phosphorus', hierro: 'iron', hierro_total: 'iron',
  cobre: 'copper', manganeso: 'manganese', selenio: 'selenium', yodo: 'iodine', yoduro: 'iodine',
  tiamina: 'vitamin_b1', riboflavina: 'vitamin_b2', niacina: 'vitamin_b3', acido_pantotenico: 'vitamin_b5', biotina: 'vitamin_b7', cafeina: 'caffeine',
  vitamina_a: 'vitamin_a', vitamina_b1: 'vitamin_b1', vitamina_b2: 'vitamin_b2', vitamina_b3: 'vitamin_b3', vitamina_b6: 'vitamin_b6', vitamina_b12: 'vitamin_b12',
  vitamina_c: 'vitamin_c', acido_ascorbico: 'vitamin_c', vitamina_d: 'vitamin_d', vitamina_e: 'vitamin_e', vitamina_k: 'vitamin_k',
}

/** Header words that mean energy, so "Energía (kJ)" is the kJ column and "Energía (kcal)" the kcal one. */
const ENERGY_WORDS = new Set(['', 'energy', 'energia', 'valor_energetico'])

/** "Energy (kcal)" → "energy", "Saturated fat [g]" → "saturated_fat", "Energy, kJ" → "energy_kj", "Proteínas (g)" → "proteinas" */
export function key(header: string): string {
  const h = header.replace(/^﻿/, '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const unit = /\b(kj|kcal)\b/.exec(h)?.[1]
  const base = h
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/\b((per|por)\s*100\s*(g|ml)|(in|en)\s*(g|mg|µg|mcg)|g|mg|µg|mcg|kcal|kj)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
  if (unit === 'kj' && ENERGY_WORDS.has(base)) return 'energy_kj'
  if (unit === 'kcal' && ENERGY_WORDS.has(base)) return base || 'energy'
  return base
}

/** Which field each column is; columns nobody knows are left out. Throws without a name column. */
export function mapHeader(header: string[]): Map<number, Field> {
  const out = new Map<number, Field>()
  header.forEach((h, i) => {
    const k = key(h)
    const f = ALIASES[k] ?? (isNutrientCode(k) ? k : undefined)
    if (f && ![...out.values()].includes(f)) out.set(i, f)
  })
  if (![...out.values()].includes('name')) throw new Error('The CSV needs a column with the food name (name, food or description)')
  return out
}

/** The delimiter of a header line: comma, semicolon or tab, whichever is there most. */
export function delimiterOf(header: string): ',' | ';' | '\t' {
  const count = (c: string) => header.split(c).length
  return ([',', ';', '\t'] as const).reduce((a, b) => (count(b) > count(a) ? b : a))
}

/** One CSV line: quoted fields ("" for a quote inside), any of the three delimiters. */
export function splitLine(line: string, sep: string): string[] {
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (c === '"') quoted = false
      else cur += c
    } else if (c === '"' && cur.trim() === '') {
      quoted = true
      cur = ''
    } else if (c === sep) {
      out.push(cur.trim())
      cur = ''
    } else cur += c
  }
  out.push(cur.trim())
  return out
}

/** "12,5" (a decimal comma, with ; or tab between fields) and "12.5" are both numbers; "", "-", "n/a" are not there. "tr" is a trace. */
function num(raw: string | undefined, decimalComma: boolean): number | 'trace' | null {
  if (raw === undefined) return null
  const s = raw.trim().toLowerCase()
  if (s === 'tr' || s === 'trace' || s === 'traces') return 'trace'
  if (!s || s === '-' || s === 'n/a' || s === 'na') return null
  const n = Number((decimalComma ? s.replace(',', '.') : s).replace(/^<\s*/, ''))
  return Number.isFinite(n) && n >= 0 ? n : null
}

const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)

/** One row into a food, or null when it has no name or not a single number. */
export function normalizeCsvRow(cells: string[], map: Map<number, Field>, ds: CsvDataset, decimalComma: boolean): NormalizedFood | null {
  const text: Partial<Record<Field, string>> = {}
  const nutrients: NutrientMap = {}
  const flags: NutrientFlags = {}
  let energyKj: number | null = null
  let salt: number | null = null
  for (const [i, f] of map) {
    const raw = cells[i]
    if (f === 'id' || f === 'name' || f === 'brand' || f === 'category' || f === 'barcode' || f === 'servingName') {
      if (raw?.trim()) text[f] = raw.trim()
      continue
    }
    const v = num(raw, decimalComma)
    if (v === null) continue
    if (f === 'servingG') text.servingG = String(v === 'trace' ? 0 : v)
    else if (f === 'energyKj') energyKj = v === 'trace' ? 0 : v
    else if (f === 'salt') salt = v === 'trace' ? 0 : v
    else if (v === 'trace') {
      nutrients[f] = 0
      flags[f] = 'trace'
    } else nutrients[f] = v
  }
  const name = text.name
  if (!name) return null
  if (nutrients.energy === undefined && energyKj !== null) {
    nutrients.energy = Math.round((energyKj / 4.184) * 10) / 10
    flags.energy = 'derived'
  }
  if (nutrients.sodium === undefined && salt !== null) {
    nutrients.sodium = Math.round(salt * 400)
    flags.sodium = 'derived'
  }
  if (!Object.keys(nutrients).length) return null
  // energy from the macros when the table leaves it out (4/4/9), marked as worked out
  if (nutrients.energy === undefined && nutrients.protein !== undefined && nutrients.carbohydrate !== undefined && nutrients.fat !== undefined) {
    nutrients.energy = Math.round(nutrients.protein * 4 + nutrients.carbohydrate * 4 + nutrients.fat * 9)
    flags.energy = 'calculated'
  }
  const serving = Number(text.servingG)
  const servings = serving > 0 && ds.per !== 'serving' ? [{ id: 'csv', label: text.servingName ?? `1 ${ds.per === 'ml' ? 'portion' : 'serving'}`, quantity: serving, unit: ds.per === 'ml' ? ('ml' as const) : ('g' as const) }] : []
  const barcode = text.barcode && /^\d{8,14}$/.test(text.barcode) ? text.barcode : null
  return {
    source: 'csv',
    sourceId: `${ds.id}:${text.id ?? slug(`${name} ${text.brand ?? ''}`)}`,
    name,
    brand: text.brand ?? null,
    category: text.category ?? null,
    barcode,
    barcodeAliases: [],
    basisUnit: ds.per,
    nutrients,
    nutrientFlags: flags,
    density: null,
    servings,
    defaultServingId: servings.length ? 'csv' : null,
    packageQuantity: null,
    packageUnit: null,
    ingredientsText: null,
    imageUrl: null,
    imageLicense: null,
    license: ds.license,
    attribution: ds.attribution ? `${ds.name}: ${ds.attribution}` : ds.name,
    sourceUrl: ds.url ?? null,
    language: ds.language ?? null,
    qualityFlags: [],
    sourceUpdatedAt: null,
  }
}

/** The unit a column's numbers are read in, for the help text of the import script. */
export const unitOf = (code: NutrientCode) => NUTRIENT_BY_CODE[code].unit
