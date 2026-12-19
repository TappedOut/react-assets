import React from 'react';
// lodash per method: only what this file uses, not the whole library (card search main-thread time).
import find from 'lodash/find'
import values from 'lodash/values'
import Names from './names.js'
const _ = {find, values}
// Card search's filters as a search bar plus a row of chips (the user's pick, 2026-11-29: "Variant A"). One chip per
// filter; a chip opens a small menu (a bottom sheet on phones), an active chip shows its value and an x. Colours are
// one chip with the six mana symbols: tap once to include, again to exclude, again to clear (the old include/exclude
// pairs). Same filter state, names and API as before; this file only replaces how they're shown.

export const COLOR_ORDER = ['w', 'u', 'b', 'r', 'g', 'c']
const COLOR_NAMES = {w: 'White', u: 'Blue', b: 'Black', r: 'Red', g: 'Green', c: 'Colorless'}
const STATE_NAMES = {'1': 'included', '-1': 'excluded', '0': 'any'}
const MV_QUICK = [[0, 1, '0–1'], [2, 2, '2'], [3, 3, '3'], [4, 4, '4'], [5, '', '5+']]

const labelOf = (opts, value) => {
  const hit = _.find(opts || [], o => String(o.value) === String(value))
  return hit ? hit.label : value
}

const shortList = (opts, values) => {
  if (!values || !values.length) return ''
  const first = labelOf(opts, values[0])
  return values.length > 1 ? `${first} +${values.length - 1}` : first
}

const range = (from, to, unit) => {
  const a = from !== '' && from !== null && from !== undefined ? `${unit || ''}${from}` : ''
  const b = to !== '' && to !== null && to !== undefined ? `${unit || ''}${to}` : ''
  if (a && b) return a === b ? a : `${a}–${b}`
  if (a) return `${a}+`
  if (b) return `≤ ${b}`
  return ''
}

// What each chip shows when it's set (empty string = not set).
export const chipValues = (f, choices) => ({
  type: f.type ? labelOf(choices.type_opts, f.type) : '',
  formats: f.formats && f.formats.length ? `Legal in ${shortList(choices.format_opts, f.formats)}` : '',
  mana_value: range(f.cmc_from, f.cmc_to) ? `MV ${range(f.cmc_from, f.cmc_to)}` : '',
  rarity: f.rarity ? labelOf(choices.rarity_opts, f.rarity) : '',
  sets: shortList(choices.set_opts, f.sets),
  price: range(f.price_from, f.price_to, '$'),
  more: [f.subtype, f.rules, f.mana_cost, f.companion].filter(Boolean).length + (f.keywords || []).length,
})

export const activeCount = (f, choices) => {
  const v = chipValues(f, choices)
  const colors = _.values(f.colors || {}).filter(x => x !== 0).length ? 1 : 0
  return colors + ['type', 'formats', 'mana_value', 'rarity', 'sets', 'price'].filter(k => v[k]).length + (v.more ? 1 : 0)
}

// A searchable list of options; single or multiple choice.
class OptionList extends React.Component {
  state = {q: ''}

  render() {
    const {opts, value, multi, onPick, placeholder} = this.props
    const selected = multi ? (value || []).map(String) : (value ? [String(value)] : [])
    const q = this.state.q.trim().toLowerCase()
    let shown = opts || []
    if (q) shown = shown.filter(o => String(o.label).toLowerCase().indexOf(q) >= 0)
    const many = (opts || []).length > 12
    return (
      <div className="cs-list">
        {many && <input className="form-control input-sm cs-list-q" placeholder={placeholder || 'Find…'} value={this.state.q}
                        autoFocus onChange={e => this.setState({q: e.target.value})} aria-label={placeholder || 'Find'} />}
        <div className="cs-list-items" role="group">
          {shown.slice(0, 200).map(o => {
            const on = selected.indexOf(String(o.value)) >= 0
            return (
              <button type="button" key={o.value} aria-pressed={on} className={`cs-opt${on ? ' on' : ''}`}
                      onClick={() => {
                        if (!multi) return onPick(on ? '' : o.value)
                        const next = on ? selected.filter(v => v !== String(o.value)) : selected.concat([String(o.value)])
                        onPick(next)
                      }}>
                <span className="cs-check" aria-hidden="true">{on ? '✓' : ''}</span>{o.label}
              </button>
            )
          })}
          {!shown.length && <div className="cs-empty">No match</div>}
        </div>
      </div>
    )
  }
}

// The "Try" beside results: a tested search sharing a word with what was typed ("goblin creatures" -> "goblins that make
// tokens"), or none; an unrelated one looked like part of the answer (newcomer walk 6, 2026-12-18). Same rule as the header's
// search panel (tappedout _search_panel.html related()).
const PLAIN = ['that', 'with', 'card', 'cards', 'make', 'makes', 'deck', 'decks', 'what', 'much', 'does', 'from', 'when', 'this', 'your', 'have', 'price', 'under']
export const relatedSearch = (text, searches) => {
  const typed = (text || '').toLowerCase()
  const stems = typed.split(/[^a-z]+/).filter(w => w.length > 3 && PLAIN.indexOf(w) < 0).map(w => w.slice(0, 5))
  return (searches || []).find(q => q.toLowerCase() !== typed &&
    q.toLowerCase().split(' ').some(w => w.length > 3 && stems.indexOf(w.slice(0, 5)) >= 0)) || ''
}

// Next to the results: what players call the idea, with decks of it; sharper versions of the search; or a search to try, a
// different one each time (all from the server: tapped/mtg/card_words.py). A tap runs the search it shows.
export const NextSearches = ({words, other, suggestion, onSearch}) => {
  const {sharper = [], called = []} = words || {}
  return (
    <div className="cs-hints">
      {called.filter(c => !c.said || c.url).map(c => (
        <p key={c.word} className="cs-called">{!c.said && <span>Players call this <b>{c.word}</b></span>}{!c.said && c.url && ' · '}{c.url && <a href={c.url}>{c.text}</a>}</p>
      ))}
      {sharper.length > 0 &&
        <p className="cs-sharper"><span className="cs-hints-label">More exactly</span>{sharper.map(s => (
          <button type="button" key={s.q} className="cs-hint" onClick={() => onSearch(s.q)}>{s.label}</button>
        ))}</p>}
      {other && <p><span className="cs-hints-label">Or did you mean</span><button type="button" className="cs-hint" onClick={() => onSearch(other)}>{other}</button></p>}
      {!sharper.length && !other && suggestion &&
        <p><span className="cs-hints-label">Try</span><button type="button" className="cs-hint" onClick={() => onSearch(suggestion)}>{suggestion}</button></p>}
    </div>
  )
}

// What the words in the box were read as (the server's `words`: tapped/mtg/card_words.py), each one removable; a removed
// one can be put back. Only there when no card is called what was typed.
export const ReadAs = ({words, dropped, onDrop, onRestore}) => {
  const read = (words && words.read) || []
  const unused = (words && words.unused) || []
  if (!read.length && !dropped.length) return null
  return (
    <div className="cs-read" role="group" aria-label="What your words were read as">
      <span className="cs-read-label">Read as</span>
      {read.map(label => (
        <span className="cs-chip-wrap" key={label}>
          <span className="cs-chip on">{label}</span>
          <button type="button" className="cs-chip-x" aria-label={`Remove ${label}`} onClick={() => onDrop(label)}>×</button>
        </span>
      ))}
      {dropped.map(label => (
        <button type="button" key={label} className="cs-chip cs-dropped" aria-label={`Put back ${label}`} onClick={() => onRestore(label)}>+ {label}</button>
      ))}
      {unused.length > 0 && <span className="cs-unused">Not used: {unused.join(', ')}</span>}
    </div>
  )
}

export default class SearchChips extends React.Component {
  state = {open: null}
  chips = {}

  componentDidMount() {
    document.addEventListener('mousedown', this.onOutside)
    document.addEventListener('keydown', this.onKey)
  }

  // Keyboard users: the menu is drawn after every chip, so without this Tab would walk the other chips first.
  // Opening a menu moves focus to its first control (Escape, Done or a pick returns it to the chip).
  componentDidUpdate(prevProps, prevState) {
    if (this.state.open && this.state.open !== prevState.open && this.node) {
      const menu = this.node.querySelector('.cs-pop')
      const first = menu && menu.querySelector('input, select, .cs-opt, .cs-opt-inline, .cs-pip, button:not(.cs-done)')
      const target = first || (menu && menu.querySelector('.cs-done'))
      if (target && !menu.contains(document.activeElement)) target.focus()
    }
  }

  componentWillUnmount() {
    document.removeEventListener('mousedown', this.onOutside)
    document.removeEventListener('keydown', this.onKey)
  }

  onOutside = (e) => {
    // a click elsewhere: close, and leave focus where the click put it
    if (this.state.open && this.node && !this.node.contains(e.target)) this.close(false)
  }

  onKey = (e) => {
    if (e.key === 'Escape' && this.state.open) this.close()
  }

  // refocus: put focus back on the menu's chip (Done, Escape, a pick), so keyboard and screen-reader users keep their place
  close = (refocus = true) => {
    const was = this.state.open
    this.setState({open: null})
    if (was && refocus && this.chips[was]) this.chips[was].focus()
    if (was && this.props.onMenuClose) this.props.onMenuClose(was)
  }

  toggle = (name) => {
    if (this.state.open === name) return this.close()
    if (this.state.open && this.props.onMenuClose) this.props.onMenuClose(this.state.open)
    // The menu is drawn outside the chip row (on phones the row is a masked scroller, which would clip it and keep it
    // under the results), anchored under its chip on desktop.
    let left = 0
    const chip = this.chips[name]
    if (chip && this.node) {
      const box = this.node.getBoundingClientRect()
      left = Math.max(0, Math.min(chip.getBoundingClientRect().left - box.left, box.width - 340))
    }
    // Phones: the sheet sits above the sticky ad footer when there is one (the ad is left as it is).
    let lift = 0
    const foot = document.querySelector('.sticky-ad-footer')
    if (foot && getComputedStyle(foot).display !== 'none') lift = Math.round(foot.getBoundingClientRect().height)
    this.setState({open: name, anchorLeft: left, lift: lift})
  }

  set = (name, value) => this.props.filterChange(name, value)

  cycleColor = (c) => {
    const colors = {...this.props.filters.colors}
    colors[c] = colors[c] === 0 ? 1 : (colors[c] === 1 ? -1 : 0)
    this.props.filterChange('colors', colors)
  }

  clear = (keys) => {
    keys.forEach(k => {
      const empty = Array.isArray(this.props.filters[k]) ? [] : ''
      this.props.filterChange(k, empty, true)
    })
    this.props.onApply()
  }

  renderChip(name, label, value, menu, clearKeys) {
    const open = this.state.open === name
    if (open) this.openMenu = this.renderMenu(label, menu)
    return (
      <span className="cs-chip-wrap" key={name}>
        <button type="button" ref={n => { this.chips[name] = n }} className={`cs-chip${value ? ' on' : ''}${open ? ' open' : ''}`} aria-expanded={open}
                aria-haspopup="dialog" onClick={() => this.toggle(name)} disabled={this.props.disabled}>
          {value || label}{!value && <span className="cs-caret" aria-hidden="true">▾</span>}
        </button>
        {value && <button type="button" className="cs-chip-x" aria-label={`Clear ${label}`} onClick={() => this.clear(clearKeys)}>×</button>}
      </span>
    )
  }

  renderMenu(label, menu) {
    return (
      <div className="dropdown-menu cs-pop" role="dialog" aria-label={label} style={{left: this.state.anchorLeft || 0, '--cs-lift': `${this.state.lift || 0}px`}}>
        <div className="cs-pop-head"><b>{label}</b><button type="button" className="cs-done" onClick={() => this.close()}>Done</button></div>
        {menu}
      </div>
    )
  }

  numberPair(fromKey, toKey, fromLabel, toLabel, step) {
    const f = this.props.filters
    return (
      <div className="cs-pair">
        <input type="number" min="0" step={step || 1} className="form-control input-sm" placeholder={fromLabel} aria-label={fromLabel}
               value={f[fromKey]} onChange={e => this.set(fromKey, e.target.value)} />
        <span aria-hidden="true">–</span>
        <input type="number" min="0" step={step || 1} className="form-control input-sm" placeholder={toLabel} aria-label={toLabel}
               value={f[toKey]} onChange={e => this.set(toKey, e.target.value)} />
      </div>
    )
  }

  render() {
    const f = this.props.filters
    const choices = this.props.choices || {}
    const v = chipValues(f, choices)
    const anyColor = _.values(f.colors || {}).some(x => x !== 0)
    const any = activeCount(f, choices) > 0 || !!f.name
    const pick = (name) => (value) => { this.set(name, value) }
    this.openMenu = null

    return (
      <div className="cs-search" ref={n => { this.node = n }}>
        <div className="cs-bar">
          <span className="glyphicon glyphicon-search cs-bar-icon" aria-hidden="true"></span>
          <input type="search" name="name" className="cs-bar-input" placeholder="Name, or what it does" aria-label="Search cards by name, or by what they do"
                 value={f.name} onChange={e => this.props.filterChange('name', e.target.value)} disabled={this.props.disabled}
                 autoComplete="off" onKeyDown={e => { if (e.key === 'Enter' && f.name && !e.nativeEvent.isComposing) this.props.onApply() }} />
          {f.name && <button type="button" className="cs-bar-clear" aria-label="Clear the search" onClick={() => this.clear(['name'])}>×</button>}
          <Names text={f.name} />
        </div>
        <div className="cs-chips" role="group" aria-label="Filters">
          <span className={`cs-chip cs-colors${anyColor ? ' on' : ''}`} role="group" aria-label="Colours: tap to include, again to exclude">
            {COLOR_ORDER.map(c => {
              const st = (f.colors || {})[c] || 0
              return (
                <button type="button" key={c} className={`cs-pip cs-pip-${st === 1 ? 'in' : (st === -1 ? 'out' : 'any')}`}
                        onClick={() => this.cycleColor(c)} disabled={this.props.disabled}
                        aria-label={`${COLOR_NAMES[c]}: ${STATE_NAMES[st]}`} title={`${COLOR_NAMES[c]}: ${STATE_NAMES[st]}`}>
                  <i className={`ms ms-${c} ms-cost`} aria-hidden="true"></i>
                </button>
              )
            })}
          </span>
          {this.renderChip('type', 'Type', v.type,
            <OptionList opts={choices.type_opts} value={f.type} onPick={(x) => { pick('type')(x); this.close() }} />, ['type'])}
          {this.renderChip('formats', 'Format', v.formats,
            <OptionList opts={choices.format_opts} value={f.formats} multi onPick={pick('formats')} placeholder="Find a format" />, ['formats'])}
          {this.renderChip('mana_value', 'Mana value', v.mana_value,
            <div>
              <div className="cs-quick">
                {MV_QUICK.map(([a, b, l]) => (
                  <button type="button" key={l} className={`cs-opt-inline${String(f.cmc_from) === String(a) && String(f.cmc_to) === String(b) ? ' on' : ''}`}
                          onClick={() => { this.set('cmc_from', String(a)); this.set('cmc_to', String(b)) }}>{l}</button>
                ))}
              </div>
              {this.numberPair('cmc_from', 'cmc_to', 'From', 'To')}
            </div>, ['cmc_from', 'cmc_to'])}
          {this.renderChip('rarity', 'Rarity', v.rarity,
            <OptionList opts={choices.rarity_opts} value={f.rarity} onPick={(x) => { pick('rarity')(x); this.close() }} />, ['rarity'])}
          {choices.set_opts && this.renderChip('sets', 'Set', v.sets,
            <OptionList opts={choices.set_opts} value={f.sets} multi onPick={pick('sets')} placeholder="Find a set" />, ['sets'])}
          {this.renderChip('price', 'Price', v.price,
            this.numberPair('price_from', 'price_to', 'From $', 'To $', '0.01'), ['price_from', 'price_to'])}
          {this.renderChip('more', 'More', v.more ? `More · ${v.more}` : '',
            <div className="cs-more">
              <label>Rules text<input className="form-control input-sm" name="rules" value={f.rules} onChange={e => this.set('rules', e.target.value)} /></label>
              <label>Subtype<input className="form-control input-sm" name="subtype" value={f.subtype} onChange={e => this.set('subtype', e.target.value)} /></label>
              <label>Mana cost<input className="form-control input-sm" name="mana_cost" placeholder="e.g. 2RR" value={f.mana_cost} onChange={e => this.set('mana_cost', e.target.value)} /></label>
              <div className="cs-more-label">Keywords</div>
              <OptionList opts={choices.kw_opts} value={f.keywords} multi onPick={pick('keywords')} placeholder="Find a keyword" />
              <div className="cs-more-label">Companion</div>
              <OptionList opts={choices.companion_opts} value={f.companion} onPick={pick('companion')} />
            </div>, ['rules', 'subtype', 'mana_cost', 'keywords', 'companion'])}
          {any && <button type="button" className="cs-clear-all" onClick={this.props.resetFilters}>Clear all</button>}
        </div>
        {this.openMenu}
      </div>
    )
  }
}
