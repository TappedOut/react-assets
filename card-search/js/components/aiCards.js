import React from 'react';
// Sorting and narrowing the AI's cards in the page: another question to the AI could cost the member one of their searches.

export const AI_VIEW = {order: 'ai', color: '', type: '', max: ''}
const TYPES = ['Creature', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Planeswalker', 'Land', 'Battle']
const COLORS = [['W', 'White'], ['U', 'Blue'], ['B', 'Black'], ['R', 'Red'], ['G', 'Green'], ['C', 'Colorless']]
const ORDERS = [['ai', "The AI's order"], ['name', 'Name'], ['price', 'Most expensive'], ['-price', 'Cheapest'], ['mana', 'Mana value']]
const PRICES = [1, 5, 20]

const priceOf = (spec) => {
  const prices = [spec.tcg_market_price, spec.ck_price].map(parseFloat).filter(p => p > 0)
  return prices.length ? Math.min(...prices) : null
}
const hasType = (spec, type) => String(spec.type || '').indexOf(type) >= 0
const hasColor = (spec, color) => color === 'C' ? !spec.colors : String(spec.colors || '').indexOf(color) >= 0

export const aiCards = (specs, view) => {
  const shown = specs.filter(s => (!view.color || hasColor(s, view.color)) && (!view.type || hasType(s, view.type)) &&
    (!view.max || (priceOf(s) !== null && priceOf(s) <= Number(view.max))))
  const by = {
    name: (a, b) => a.name.localeCompare(b.name),
    mana: (a, b) => (a.mana_value || 0) - (b.mana_value || 0),
    price: (a, b) => (priceOf(b) || 0) - (priceOf(a) || 0),
    '-price': (a, b) => (priceOf(a) === null ? Infinity : priceOf(a)) - (priceOf(b) === null ? Infinity : priceOf(b)) || 0,
  }[view.order]
  return by ? shown.slice().sort(by) : shown
}

const Pick = ({label, value, onChange, options}) => (
  <select className={`form-control input-sm${value && label !== 'Sort by' ? ' cs-picked' : ''}`} aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
    {label !== 'Sort by' && <option value="">{label}</option>}
    {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
  </select>
)

// Only choices that some card has.
export const AiTools = ({specs, view, onChange}) => {
  const types = TYPES.filter(t => specs.some(s => hasType(s, t)))
  const colors = COLORS.filter(([c]) => specs.some(s => hasColor(s, c)))
  return (
    <div className="cs-tools cs-ai-tools">
      <Pick label="Sort by" value={view.order} onChange={v => onChange({order: v})} options={ORDERS} />
      {colors.length > 1 && <Pick label="Any color" value={view.color} onChange={v => onChange({color: v})} options={colors} />}
      {types.length > 1 && <Pick label="Any type" value={view.type} onChange={v => onChange({type: v})} options={types.map(t => [t, t])} />}
      <Pick label="Any price" value={view.max} onChange={v => onChange({max: v})} options={PRICES.map(p => [p, `Up to $${p}`])} />
    </div>
  )
}

const NAMES = {w: 'white', u: 'blue', b: 'black', r: 'red', g: 'green', c: 'colorless'}

// What to ask the AI for this search. It takes two texts: what the card does, and its color, type or cost. `ask` is the server's
// split of the typed words (tapped/mtg/card_words.py for_ai); without it (a card's name) the words go over as typed.
export const questionFor = (f, ask) => {
  const does = [ask && (ask.semantic || ask.hard) ? ask.semantic : f.name].concat((f.keywords || []).map(k => `has ${k}`), f.rules ? [f.rules] : [])
  const hard = [ask && ask.hard]
  Object.keys(f.colors || {}).forEach(c => {
    if (f.colors[c] === 1) hard.push(NAMES[c])
    if (f.colors[c] === -1) hard.push(`not ${NAMES[c]}`)
  })
  hard.push(f.type, f.subtype, f.rarity)
  const from = f.cmc_from !== '' && f.cmc_from !== undefined ? String(f.cmc_from) : '', to = f.cmc_to !== '' && f.cmc_to !== undefined ? String(f.cmc_to) : ''
  if (from && from === to) hard.push(`mana value ${from}`)
  else {
    if (from) hard.push(`mana value ${from} or more`)
    if (to) hard.push(`mana value ${to} or less`)
  }
  const said = list => list.filter(Boolean).map(s => String(s).toLowerCase()).filter((s, i, all) => all.indexOf(s) === i).join(', ').slice(0, 300)
  return {semantic_query: said(does), hard_query: said(hard), mtg_format: (f.formats || [])[0] || ''}
}
