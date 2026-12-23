// Server twin for the usage history: server/maxxing/eco.py (change both together).
// Iris: the footprint of one answer - grams of CO2-equivalent and an estimated cost in euros, shown under each
// answer (sessions/Items.tsx, ResultLine). An order of magnitude, not a measure: Anthropic publishes no figure per
// request. Method (close to EcoLogits / GenAI Impact): energy from the tokens the model handled, weighted by its size
// (writing a token costs far more than reading one, a token read from the cache almost nothing), times the carbon
// intensity of US data centres with their cooling (PUE).
import type { Usage } from '@/lib/types'

/** Wh to write one token, by model family (bigger model, more energy). */
const WH_PER_OUTPUT: Record<string, number> = { haiku: 0.0008, sonnet: 0.002, opus: 0.004, fable: 0.004 }
const INPUT_SHARE = 1 / 50 // reading a fresh token vs writing one
const CACHE_SHARE = 1 / 500 // a token served from the prompt cache
/** g CO2e per Wh: ~0.38 kg/kWh (US grid mix) x 1.2 (PUE). */
const G_PER_WH = 0.45
/** USD -> EUR, rounded (an estimate anyway). */
export const EUR_PER_USD = 0.92

export function familyOf(model: string): string {
  const m = (model || '').toLowerCase()
  return Object.keys(WH_PER_OUTPUT).find((f) => m.includes(f)) || 'sonnet'
}

export function footprint(model: string, u: Partial<Usage> | undefined, costUsd: number) {
  const per = WH_PER_OUTPUT[familyOf(model)]
  const fresh = (u?.input || 0) + (u?.cache_write || 0)
  const wh = per * ((u?.output || 0) + fresh * INPUT_SHARE + (u?.cache_read || 0) * CACHE_SHARE)
  return { grams: wh * G_PER_WH, wh, euros: costUsd > 0 ? costUsd * EUR_PER_USD : null }
}

const nf = (n: number, d: number) => n.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d })
export const fmtGrams = (g: number) => (g >= 1000 ? `${nf(g / 1000, 2)} kg` : g < 0.01 ? '< 0,01 g' : g < 10 ? `${nf(g, g < 1 ? 2 : 1)} g` : `${nf(g, 0)} g`)
export const fmtEuros = (e: number) => (e < 0.01 ? '< 0,01 €' : `${nf(e, e < 1 ? 3 : 2)} €`)
export const METHOD =
  "Ordre de grandeur : l'énergie dépend de la taille du modèle et des jetons traités (écrire un jeton coûte bien plus que le lire), à 0,45 g éq. CO₂ par Wh (centres de données américains, refroidissement compris). Le coût est celui des tarifs publics, converti en euros."
