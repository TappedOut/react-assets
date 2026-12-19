import React from 'react';
import axios from 'axios';
import InfiniteScroll from 'react-infinite-scroll-component';
import Cookies from "js-cookie";
import CardTable from '../../set-detail/js/components/cardTable.js';
import CardList from '../../set-detail/js/components/cardList.js';
import SearchChips, {NextSearches, ReadAs, activeCount, relatedSearch} from "./components/searchChips.js";
import FiltersLLM from "./components/filtersLLM.js"
import LLMResults from "./components/llmResults.js"
import {AI_VIEW, AiTools, aiCards, questionFor} from "./components/aiCards.js"
import 'react-select/dist/react-select.css';
import '../../set-detail/css/set-detail.scss';
import '../css/card-search.scss';
// lodash per method: only what this file uses, not the whole library (card search main-thread time).
import debounce from 'lodash/debounce'
import forEach from 'lodash/forEach'
import forOwn from 'lodash/forOwn'
import includes from 'lodash/includes'
import keys from 'lodash/keys'
import startCase from 'lodash/startCase'
const _ = {debounce, forEach, forOwn, includes, keys, startCase}
const CARD_SEARCH_API = window.django.card_filter_api
const LLM_CARD_SEARCH_API = window.django.llm_browser_api
// searches written and tested by us, shown one at a time next to the box
const SUGGESTIONS = (() => {
  try { return JSON.parse(document.getElementById('card-search-suggestions').textContent) || [] } catch (e) { return [] }
})()
const ALLOWED_PARAMS = [
  'name', 'formats', 'color', 'price_to', 'price_from', 'mana_value_min', 'mana_value_max', 'rarity', 'mana_cost',
  'type', 'subtype', 'rules', 'companion'
]
const FORMATS_MAP_BACK = {}
_.forOwn(window.django.formats_map, (val, key) => {FORMATS_MAP_BACK[val] = key})


// A link can open the AI tab with a question already asked:
//   /mtg-cards/search/#llm?q=exiles+a+card+from+a+graveyard&details=costs+1+mana
// q is what the card does (semantic_query), details its cost, colour or type (hard_query).
// Used by the "Describe the card you want" box on /magic-cards/.
export const readLLMLink = (hash) => {
  if (!hash || hash.indexOf('#llm') !== 0) return null
  const query = hash.indexOf('?') >= 0 ? hash.slice(hash.indexOf('?') + 1) : ''
  const params = new URLSearchParams(query)
  return {
    semantic_query: (params.get('q') || '').slice(0, 300),
    hard_query: (params.get('details') || '').slice(0, 300),
    mtg_format: (params.get('format') || '').slice(0, 50),
  }
}

// The same link for a question asked here. `shown` marks it as ours: somebody else who opens it sees the question filled in,
// and it only runs when they tap (it would cost them one of their searches). A link without it runs, as before.
export const llmLink = (f) => {
  const p = new URLSearchParams()
  if (f.semantic_query) p.append('q', f.semantic_query)
  if (f.hard_query) p.append('details', f.hard_query)
  if (f.mtg_format) p.append('format', f.mtg_format)
  if (!p.toString()) return '#llm'
  p.append('shown', '1')
  return `#llm?${p.toString()}`
}
// Asked in this tab before (reload, Back, after logging in): run it again, the server remembers the answer for a day.
const ASKED = 'toAskedAI'
const rememberAsked = (link) => { try { sessionStorage.setItem(ASKED, link) } catch (e) {} }
const wasAsked = (link) => { try { return sessionStorage.getItem(ASKED) === link } catch (e) { return false } }

// Card size (S/M/L) replaces the old 100-500 px slider (the user, 2026-11-29). A card is at least this wide and the
// grid fills the row; on phones S is two per row, M one, L the full width.
const SIZES = {s: 165, m: 220, l: 300}
const PHONE_SIZES = {s: 140, m: 240, l: 360}
const isPhone = () => window.innerWidth < 768
const Progress = () => <div className="progress"><div className="progress-bar progress-bar-striped active" role="progressbar" style={{width: '100%'}} /></div>

// The page's own filter parameters (the names buildFilterDefaults reads). Only these are rewritten: anything else in
// the address (utm_*, gclid, ref...) is kept, so GA4 still sees a campaign visit's attribution (Tess's review).
export const FILTER_PARAMS = ['name', 'formats', 'color', 'color_exclude', 'type', 'mana_value_min', 'mana_value_max', 'cmc_to',
  'rarity', 'price_from', 'price_to', 'mana_cost', 'subtype', 'rules', 'companion', 'keywords', 'sets']

// The filters as the page's own URL parameters, so a search can be shared; other parameters are left as they are.
export const filtersToQuery = (f, current) => {
  const p = new URLSearchParams(current || '')
  FILTER_PARAMS.forEach(k => p.delete(k))
  p.delete('q')  // the ?q= alias becomes name= in the shared address
  if (f.name) p.append('name', f.name)
  ;(f.formats || []).forEach(v => v && p.append('formats', v))
  _.forOwn(f.colors || {}, (v, c) => {
    if (v === 1) p.append('color', c.toUpperCase())
    if (v === -1) p.append('color_exclude', c.toUpperCase())
  })
  if (f.type) p.append('type', String(f.type).toLowerCase())
  if (f.cmc_from !== '' && !isNaN(parseInt(f.cmc_from))) p.append('mana_value_min', f.cmc_from)
  if (f.cmc_to !== '' && !isNaN(parseInt(f.cmc_to))) p.append('mana_value_max', f.cmc_to)
  ;['rarity', 'price_from', 'price_to', 'mana_cost', 'subtype', 'rules', 'companion'].forEach(k => { if (f[k]) p.append(k, f[k]) })
  ;(f.keywords || []).forEach(v => v && p.append('keywords', v))
  ;(f.sets || []).forEach(v => v && p.append('sets', v))
  return p.toString()
}

// Under the AI search: how many are left this week and, at the limit, what the next level gives. The page draws it
// (tappedout templates/mtg/_ai_week.html: window.tpAiWeek) into an element React leaves alone.
class AiWeek extends React.Component {
  componentDidMount() { this.draw() }

  componentDidUpdate(prev) { if (prev.answer !== this.props.answer) this.draw() }

  draw = () => {
    const {answer} = this.props
    if (window.tpAiWeek && answer) window.tpAiWeek(this.box, answer.week, answer.asked)
  }

  render() { return <div ref={el => { this.box = el }} /> }
}

export default class CardSearchApp extends React.Component {
  asked_nr = 0  // an answer that comes back after a newer question is not shown
  ai_nr = 0  // the same for the AI, which has its own "still thinking" too: Back leaves it running
  ai_week_nr = 0
  typed_for_ai = ''
  words_for = null  // the typed text state.words belongs to

  constructor(props) {
    super(props);
    let size = null
    try { size = localStorage.getItem('toCardSize') } catch (e) {}
    if (!SIZES[size]) size = isPhone() ? 's' : 'm'
    const filters = this.buildFilterDefaults()
    const llm_link = readLLMLink(window.location.hash)
    const llm_filters = {...this.buildLLMFilterDefaults(), ...(llm_link || {})}
    let llm_default = llm_link !== null
    this.llm_link_asks = !!(llm_link && (llm_link.semantic_query || llm_link.hard_query)) &&
      (!/[?&]shown=1/.test(window.location.hash) || wasAsked(llmLink(llm_link)))
    this.state = {
      specs: [],
      llm_specs: [],
      total_specs: 0,
      tab_type: llm_default ? 2 : 1,
      page: 1,
      loading: llm_default ? false : true,
      ai_loading: false,
      display: 'images',
      vendors: ['tcg'],
      api_error: '',
      llm_api_error: '',
      order_by: 'best',
      order_dir: '',
      words: null,  // what the server read the typed words as, when no card is called that
      dropped: [],  // the ones taken away again; they belong to the typed text
      other: '',  // for a name that is also an idea: the search for the idea
      suggestion: Math.floor(Math.random() * (SUGGESTIONS.length || 1)),
      choices: {},
      size: size,
      backsides: {},
      filters: filters,
      llm_filters : llm_filters,
      llm_seached: false,
      ai_view: AI_VIEW,  // how the AI's cards are sorted and narrowed, in the page
      feedback_enabled: true,
      ai_week: {week: window.django.ai_week, asked: {}},  // the server's count, then that of the last AI search with its {q, details}
      llm_votes: {},  // card pk -> 'correct' | 'incorrect': the user's "matches your search?" answers
    }

    this.debounced_get_cards = _.debounce(
      (filters, order, page, get_choices) => this.get_cards(filters, order, page, get_choices),
      1000
    )
    if (!llm_default) this.get_cards(this.state.filters, 'best', 1, true)
  }

  componentDidMount() {
    // Opened on the AI tab (#llm link): the normal search didn't run, so its choices (set icons, vendor links,
    // formats) never arrived, and the result cards need them. Load them on their own.
    if (this.state.tab_type === 2) this.getChoices()
    if (this.llm_link_asks) this.getLLMCards()  // the link carried a question: run it
    window.addEventListener('popstate', this.onBack)
  }

  componentWillUnmount() { window.removeEventListener('popstate', this.onBack) }

  // The browser's Back and Forward move between the search and the AI's view; both keep what they showed.
  onBack = () => {
    const tab = readLLMLink(window.location.hash) ? 2 : 1
    if (tab !== this.state.tab_type) this.showTab(tab)
  }

  getChoices = () => {
    axios.get(`${CARD_SEARCH_API}?p=1&choices=True`).then(
      response => {
        if (!response.data || !response.data.choices) return
        this.setState({choices: response.data.choices, vendors: response.data.vendors || this.state.vendors})
      },
      () => {}  // cards still render without set icons and vendor links
    )
  }

  // "Back to card search": the same as the browser's Back when the AI's view was opened from here.
  backToSearch = () => {
    if (this.opened_ai) { this.opened_ai = false; window.history.back(); return }
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
    this.showTab(1)
  }

  showTab = (key) => {
    if (key === 1 && !this.state.specs.length) {
      this.get_cards(this.state.filters, `${this.state.order_dir}${this.state.order_by}`, 1, true)
    }
    this.setState({ tab_type: key });
  }

  // "Ask the AI" is only ever a click: it opens with what was searched for (the words, the chips still there, the filters),
  // and nothing is asked until the visitor sends it.
  openAI = () => {
    const question = questionFor(this.state.filters, this.words_for === this.state.filters.name && this.state.words && this.state.words.ask)
    const key = JSON.stringify(question)
    // the same search as last time keeps the question as the visitor may have changed it there
    if ((question.semantic_query || question.hard_query) && key !== this.typed_for_ai) {
      this.ai_nr++  // an answer still on its way is for the old question
      this.setState(s => ({llm_filters: {...s.llm_filters, ...question}, llm_seached: false, llm_specs: [], llm_api_error: '', ai_loading: false}))
    }
    this.typed_for_ai = key
    this.opened_ai = true
    window.history.pushState(null, '', window.location.pathname + window.location.search + '#llm')
    this.showTab(2)
  }

  // The answer depends on state that setState has just changed: search once it's there.
  searchAgain = () => this.get_cards(this.state.filters, `${this.state.order_dir}${this.state.order_by}`, 1, true)

  dropWord = (label) => this.setState(s => ({dropped: s.dropped.concat([label])}), this.searchAgain)

  restoreWord = (label) => this.setState(s => ({dropped: s.dropped.filter(l => l !== label)}), this.searchAgain)

  // A tapped suggestion goes into the box and runs, with the other filters off: it was tested without them.
  runSearch = (text) => {
    this.setState(s => ({suggestion: s.suggestion + 1}))
    this.resetFilters(text)
  }

  trySearch = (nr) => SUGGESTIONS.length ? SUGGESTIONS[(this.state.suggestion + (nr || 0)) % SUGGESTIONS.length] : ''

  clearOtherFilters = () => this.resetFilters(this.state.filters.name)

  buildFilterDefaults = () => {
    const filters = {
      name: '',
      formats: [],
      colors: {
        'u': 0,
        'b': 0,
        'g': 0,
        'r': 0,
        'w': 0,
        'c': 0,
      },
      price_from: '',
      price_to: '',
      type: '',
      rarity: '',
      mana_cost: '',
      cmc_from: '',
      cmc_to: '',
      rules: '',
      subtype: '',
      companion: '',
      keywords: [],
      sets: []
    }
    const queryParameters = new URLSearchParams(window.location.search)
    for (const [key, value] of queryParameters.entries()) {
      switch(key) {
        case 'formats':
          if (value) filters.formats.push(value)
            break
        case 'color':
          if (value && filters.colors.hasOwnProperty(value.toLowerCase())) filters.colors[value.toLowerCase()] = 1
          break
        case 'color_exclude':
          if (value && filters.colors.hasOwnProperty(value.toLowerCase())) filters.colors[value.toLowerCase()] = -1
          break
        case 'type':
          if (value) filters.type = _.startCase(value)
          break
        case 'mana_value_min':
          if (!isNaN(parseInt(value))) filters.cmc_from = value
          break
        case 'cmc_to':
        case 'mana_value_max':
          if (!isNaN(parseInt(value))) filters.cmc_to = value
          break
        case 'keywords':
          if (value) filters.keywords.push(value)
          break
        case 'sets':
          if (value) filters.sets.push(value)
          break
        case 'q':  // an alias of name, for anyone guessing the address (/mtg-cards/search/?q=bolt); name wins
          if (value && !queryParameters.get('name')) filters.name = value
          break
        default:
          if (value && _.includes(ALLOWED_PARAMS, key)) filters[key] = value
      }
    }
    return filters
  }

  buildLLMFilterDefaults = () => {
    const filters = {
      semantic_query: '',
      hard_query: '',
      mtg_format: '',
      colors: {
        'u': 0,
        'b': 0,
        'g': 0,
        'r': 0,
        'w': 0,
        'c': 0,
      },
    }
    return filters
  }

  get_cards = (filters, order, page, get_choices) => {
    if (page === 1 && filters && window.history && window.history.replaceState) {
      const q = filtersToQuery(filters, window.location.search)
      window.history.replaceState(null, '', window.location.pathname + (q ? `?${q}` : '') + window.location.hash)
    }
    if (page === 1) {
      this.setState({loading: true})
      this.debounced_get_cards.cancel()  // one still waiting for the typing to stop would replace this one
    }
    const asked = ++this.asked_nr
    let get_params = `?p=${page}&words=1`
    if (filters && filters.name) this.state.dropped.forEach(label => { get_params += `&drop=${encodeURIComponent(label)}` })
    if (get_choices) get_params += '&choices=True'
    if (filters) get_params += this.buildFilterGET(filters)
    if (order) get_params += this.buildOrderGET(order)
    axios.get(
      `${CARD_SEARCH_API}${get_params}`,
    ).then(
      response => {
        if (asked !== this.asked_nr) return
        let card_display = response.data.reduce_images ? 'table' : 'images'
        if (localStorage) {
          const saved_display = localStorage.getItem('toCardDisplay')
          if (_.includes(['images', 'table', 'list'], saved_display) && !(saved_display === 'list' && window.django.is_mobile)) {
            card_display = saved_display;
          }
        }
        this.words_for = filters && filters.name
        const specs = page === 1 ? response.data.results : this.state.specs.concat(response.data.results)
        const choices = get_choices ? response.data.choices : this.state.choices
        const total = get_choices ? response.data.total_objects : this.state.total_specs
        this.setState({
          display: card_display,
          specs: specs,
          total_specs: total,
          vendors: response.data.vendors,
          choices: choices,
          // only the first page's answer has the sharper versions
          words: response.data.words ? {...(get_choices ? {} : this.state.words), ...response.data.words} : null,
          other: get_choices ? response.data.other || '' : this.state.other,
          loading: false,
          page: page + 1,
          api_error: ''
        })
      },
      error => {
        if (asked !== this.asked_nr) return
        this.setState({
          loading: false,
          api_error: 'Error getting card info. Please refresh the page.'
        })
      }
    )
  }

  getLLMCards = () => {
    if (!this.state.llm_filters.semantic_query && !this.state.llm_filters.hard_query) {
      this.setState({
        ai_loading: false,
        llm_api_error: 'Describe what the card does, or its cost, colour or type.'
      })
      return
    }
    this.setState({
      ai_loading: true,
      llm_seached: true,
      llm_specs: [],  // if this one fails, the last question's cards don't stay under it
      llm_votes: {},  // answers belong to one search
      ai_view: AI_VIEW
    })
    const link = llmLink(this.state.llm_filters)
    rememberAsked(link)
    window.history.replaceState(null, '', window.location.pathname + window.location.search + link)  // to share, and for reload
    const get_params = this.buildFilterGET(this.state.llm_filters)
    const nr = ++this.ai_nr
    const setWeek = week => {  // also from a late answer (that search was used), but never over a newer count
      if (nr < this.ai_week_nr) return
      this.ai_week_nr = nr
      this.setState({ai_week: {week, asked}})
    }
    const asked = {q: this.state.llm_filters.semantic_query, details: this.state.llm_filters.hard_query}
    axios.get(
      `${LLM_CARD_SEARCH_API}?${get_params}`,
    ).then(
      response => {
        setWeek(response.data.week)
        if (nr !== this.ai_nr) return
        this.setState({
          llm_specs: response.data.results,
          ai_loading: false,
          llm_api_error: ''
        })
      },
      error => {
        // No response (network error): the generic message. 401/403: not logged in, with a link that comes back
        // to this question. Otherwise the API's own message (weekly limit 400, 429, unavailable 503...).
        const response = error && error.response
        const week = response && response.data && response.data.week
        if (week) setWeek(week)
        if (nr !== this.ai_nr) return
        if (week && week.offer && window.tpAiWeek) {  // the week is used up: the offer says so, in place of an error
          this.setState({ai_loading: false, llm_api_error: '', llm_specs: [], llm_seached: false})
          return
        }
        let error_msg = 'Error getting card info. Please refresh the page.'
        if (response && (response.status === 401 || response.status === 403)) {
          const back = window.location.pathname + window.location.search + window.location.hash
          error_msg = `Please <a href="/accounts/log-in/?next=${encodeURIComponent(back)}">log in</a> to use the AI search.`
        } else if (response && response.data && response.data.error) {
          error_msg = response.data.error
        }
        this.setState({
          ai_loading: false,
          llm_api_error: error_msg
        })
      }
    )
  }

  buildFilterGET = (filters) => {
    let get_params = ''
    _.forOwn(filters, (value, key) => {
      switch(key) {
        case 'formats':
          _.forEach(value, (kw) => {
            if (kw) get_params += `&formats=${kw}`
          })
          break
        case 'colors':
          _.forOwn(filters.colors, (cvalue, ckey) => {
            if (cvalue === 1) get_params += `&con_color=${ckey.toUpperCase()}`
            if (cvalue === -1) get_params += `&exclude_color=${ckey.toUpperCase()}`
          })
          break
        case 'type':
          if (value) get_params += `&${key}=${value.toLowerCase()}`
          break
        case 'cmc_from':
          if (!isNaN(parseInt(value))) get_params += `&mana_value_min=${value}`
          break
        case 'cmc_to':
          if (!isNaN(parseInt(value))) get_params += `&mana_value_max=${value}`
          break
        case 'keywords':
          _.forEach(value, (kw) => {
            if (kw) get_params += `&keywords=${kw}`
          })
          break
        case 'sets':
          _.forEach(value, (kw) => {
            if (kw) get_params += `&sets=${kw}`
          })
          break
        default:
          if (value) get_params += `&${key}=${encodeURIComponent(value)}`
      }
    });
    return get_params
  }

  buildOrderGET = (order) => {
    if (order === 'best' || order === '-best') return ''  // the server's own: best match for words, A-Z for names
    if (order === 'name') return '&o=name_sort'
    if (order === '-name') return '&o=-name_sort'
    if (order === 'mana_value') return '&o=mana_cost_converted'
    if (order === '-mana_value') return '&o=-mana_cost_converted'
    if (order === 'price') return '&o=price'
    if (order === '-price') return '&o=-price'
    if (order === 'color') return '&o=cannonical_color'
    if (order === '-color') return '&o=-cannonical_color'
    const allowed = ['type', '-type']
    if (_.includes(allowed, order)) return `&o=${order}`
    return ''
  }

  formatGET = (format) => {
    return FORMATS_MAP_BACK[format]
  }

  get_price = (spec) => {
    return spec['ck_price']
  }

  handleSize = (size) => {
    this.setState({size: size, display: 'images'})
    try { localStorage.setItem('toCardSize', size); localStorage.setItem('toCardDisplay', 'images') } catch (e) {}
  }

  // Menus apply when they close (like the old modal's Confirm); clearing a chip applies at once. After setState has
  // flushed, so the search uses the filters just picked.
  applyFilters = () => {
    this.setState({}, () => this.get_cards(this.state.filters, `${this.state.order_dir}${this.state.order_by}`, 1, true))
  }

  handleDisplayChange = (val) => {
    this.setState({display: val})
    if (localStorage) localStorage.setItem('toCardDisplay', val)
  }

  resetFilters = (name) => {
    const empty = {
      name: typeof name === 'string' ? name : '',
        formats: [],
      colors: {
        'u': 0,
        'b': 0,
        'g': 0,
        'r': 0,
        'w': 0,
        'c': 0,
      },
      price_from: '',
      price_to: '',
      type: '',
      rarity: '',
      mana_cost: '',
      cmc_from: '',
      cmc_to: '',
      rules: '',
      subtype: '',
      companion: '',
      keywords: [],
      sets: []
    }
    this.setState({filters: empty, dropped: []},
      () => this.get_cards(empty, `${this.state.order_dir}${this.state.order_by}`, 1, true))
  }

  handleFilterChange = (name, value, silent) => {
    const main_input = _.includes(['colors', 'name'], name)
    this.setState(state => ({filters: {...state.filters, [name]: value}, dropped: name === 'name' ? [] : state.dropped}), () => {
      if (main_input && !silent) this.debounced_get_cards(this.state.filters, `${this.state.order_dir}${this.state.order_by}`, 1, true)
    })
  }

  handleLLMFilterChange = (name, value) => {
    const new_filters = {...this.state.llm_filters, [name]: value}
    this.setState({
      llm_filters: new_filters,
    });
  }

  handleOrderChange = (event) => {
    const order_by = event.target.value
    // the most expensive first: the cheapest-first order opens with the cards that have no price
    const order_dir = order_by === 'price' ? '-' : this.state.order_by === 'price' ? '' : this.state.order_dir
    this.setState({order_by, order_dir})
    this.get_cards(this.state.filters, `${order_dir}${order_by}`, 1, true)
  }

  handleAscDescChange = () => {
    const new_dir = this.state.order_dir === '' ? '-' : ''
    this.setState({order_dir: new_dir})
    this.get_cards(this.state.filters, `${new_dir}${this.state.order_by}`, 1, true)
  }

  handleFilterModalClose = () => {
    this.get_cards(this.state.filters, `${this.state.order_dir}${this.state.order_by}`, 1, true)
  }

  // The shops under each card, as today's grid had them: the same prices and the same partner links.
  buyLinks = (spec) => {
    const {vendor_url = {}, vendor_param = {}} = this.state.choices || {}
    return [['TCGplayer', 'TCG', spec.tcg_market_price], ['Card Kingdom', 'CK', spec.ck_price]]
      .filter(([shop, key, price]) => parseFloat(price) > 0 && spec[vendor_url[key]])
      .map(([shop, key, price]) => ({shop, price: `$${parseFloat(price).toFixed(2)}`, url: `${spec[vendor_url[key]]}${vendor_param[key] || ''}`}))
  }

  // Never a dead end: say why, and what can be done next.
  renderNothing = () => {
    const f = this.state.filters
    const ai = this.state.tab_type === 2
    const filtered = !ai && activeCount(f, this.state.choices) > 0
    return (
      <div className="cs-nothing" style={{minHeight: '500px'}}>
        <p><b>{ai ? 'The AI found no cards for that.' : (f.name ? `No cards for “${f.name}”${filtered ? ' with these filters' : ''}.` : 'No cards with these filters.')}</b></p>
        {!ai && !filtered && f.name && <p>Try fewer words, or say what the card does. These find cards:</p>}
        {!ai && !filtered && f.name && <p className="cs-hints">{[0, 1, 2].map(nr => this.trySearch(nr)).filter(Boolean).map(q => (
          <button type="button" key={q} className="cs-hint" onClick={() => this.runSearch(q)}>{q}</button>))}</p>}
        {ai && <p>Try describing it in other words.</p>}
        <p>
          {filtered && <button type="button" className="btn btn-primary cs-next" onClick={this.clearOtherFilters}>{f.name ? 'Search without the filters' : 'Clear the filters'}</button>}
          {!ai && f.name && <button type="button" className="btn btn-default cs-next" onClick={this.openAI}>Ask the AI</button>}
        </p>
      </div>
    )
  }

  renderResultsBar = (order_opts) => {
    if (this.state.tab_type === 2) {
      const all = this.state.llm_specs, nr = aiCards(all, this.state.ai_view).length
      if (!this.state.llm_seached || this.state.ai_loading || !all.length) return null
      return (
        <div className="cs-results-bar">
          <h2 className="cs-ai-head">The AI's picks <small>{nr === all.length ? nr : `${nr} of ${all.length}`} {all.length === 1 ? 'card' : 'cards'}</small></h2>
          <AiTools specs={all} view={this.state.ai_view} onChange={change => this.setState(s => ({ai_view: {...s.ai_view, ...change}}))} />
        </div>
      )
    }
    const sizes = [['s', 'S', 'Small cards'], ['m', 'M', 'Medium cards'], ['l', 'L', 'Large cards']]
    const listView = window.django.is_mobile ? 'list' : 'table'
    const total = this.state.total_specs || 0
    if (!this.state.loading && !this.state.specs.length) return null  // nothing to sort: renderNothing says what to do
    return (
      <div className="cs-results-bar">
        <div className="cs-count" aria-live="polite">
          {this.state.loading ? 'Searching…' : `${total.toLocaleString()} ${total === 1 ? 'card' : 'cards'}`}
        </div>
        <div className="cs-tools">
          <button type="button" className="btn btn-default btn-sm cs-ask" onClick={this.openAI}>Ask the AI</button>
          <label className="cs-sort">
            <span className="sr-only">Sort by</span>
            <select className="form-control input-sm" onChange={this.handleOrderChange} value={this.state.order_by} aria-label="Sort by">
              {order_opts.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
            </select>
            {this.state.order_by !== 'best' && <button type="button" className="btn btn-default btn-sm" onClick={this.handleAscDescChange}
                    aria-label={this.state.order_dir === '' ? 'Ascending; switch to descending' : 'Descending; switch to ascending'}>
              <span className={`glyphicon glyphicon-sort-by-attributes${this.state.order_dir === '' ? '' : '-alt'}`} aria-hidden="true"></span>
            </button>}
          </label>
          <select className="form-control input-sm cs-view" aria-label="Card size or list" value={this.state.display === 'images' ? this.state.size : 'list'}
                  onChange={e => e.target.value === 'list' ? this.handleDisplayChange(listView) : this.handleSize(e.target.value)}>
            <option value="s">Small</option><option value="m">Medium</option><option value="l">Large</option><option value="list">List</option>
          </select>
          <div className="btn-group btn-group-sm cs-sizes" role="group" aria-label="Card size">
            {sizes.map(([key, label, name]) => (
              <button type="button" key={key} aria-label={name} aria-pressed={this.state.display === 'images' && this.state.size === key}
                      className={`btn btn-default${this.state.display === 'images' && this.state.size === key ? ' active' : ''}`}
                      onClick={() => this.handleSize(key)}>{label}</button>
            ))}
            <button type="button" aria-pressed={this.state.display === listView}
                    className={`btn btn-default${this.state.display === listView ? ' active' : ''}`}
                    onClick={() => this.handleDisplayChange(listView)}>List</button>
          </div>
        </div>
      </div>
    )
  }

  // action: 'correct' | 'incorrect' | 'clear'. Shown at once; put back if the server refuses it.
  sendFeedback = (card_pk, action) => {
    const before = this.state.llm_votes
    const votes = {...before}
    if (action === 'clear') delete votes[card_pk]
    else votes[card_pk] = action
    this.setState({feedback_enabled: false, llm_votes: votes})
    const post_data = {
      'card_pk': card_pk,
      'action': action
    }
    if (this.state.llm_filters.hard_query) post_data['hard_query'] = this.state.llm_filters.hard_query
    if (this.state.llm_filters.semantic_query) post_data['semantic_query'] = this.state.llm_filters.semantic_query
    if (this.state.llm_filters.mtg_format) post_data['mtg_format'] = this.state.llm_filters.mtg_format

    axios.post(
      window.django.feedback_api, post_data, {headers: { 'X-CSRFToken': Cookies.get('csrftoken') }}
    ).then(
      () => this.setState({feedback_enabled: true}),
      () => this.setState({feedback_enabled: true, llm_votes: before})
    )
  }

  render() {
    let main_content;
    let order_opts = [
      {'label': 'Best match', 'value': 'best'},
      {'label': 'Name', 'value': 'name'},
      {'label': 'Color', 'value': 'color'},
      {'label': 'Price', 'value': 'price'},
      {'label': 'Mana Value', 'value': 'mana_value'},
      {'label': 'Type', 'value': 'type'},
    ]
    this.selectedColors = _.keys(this.state.filters.colors).filter(c => this.state.filters.colors[c] === 1)
    this.selectedExcludeColors = _.keys(this.state.filters.colors).filter(c => this.state.filters.colors[c] === -1)
    let specs = this.state.tab_type === 1 ? this.state.specs : this.state.llm_specs
    let error = this.state.tab_type === 1 ? this.state.api_error : this.state.llm_api_error

    let feedbackCB;
    if (this.state.tab_type === 2) {
      feedbackCB = this.sendFeedback
    }

    if (this.state.tab_type === 2 ? this.state.ai_loading : this.state.loading) {
      // Hold a screen while results load, so the footer below doesn't show and then jump down when they arrive
      // (Lighthouse mobile CLS). The loaded page is unchanged.
      main_content = <div style={{minHeight: '100vh'}}><Progress /></div>
    } else if (error) {
      main_content = <p style={{'height': '500px'}} dangerouslySetInnerHTML={{ __html: error }} />
    } else if (!this.state.llm_seached && this.state.tab_type === 2) {
      main_content = <></>
    } else if (!specs.length) {
      main_content = this.renderNothing()
    } else if (this.state.tab_type === 2) {
      // The AI tab has one view, like the draft page's card grid (the user, 2026-11-27); no images/table toggle.
      const picked = aiCards(specs, this.state.ai_view)
      main_content = !picked.length ?
        <div className="cs-nothing" style={{minHeight: '300px'}}><p><b>None of the AI's cards fit that.</b></p>
          <button type="button" className="btn btn-default cs-next" onClick={() => this.setState({ai_view: AI_VIEW})}>Show all {specs.length}</button></div> :
        <LLMResults specs={picked} votes={this.state.llm_votes} onVote={this.sendFeedback} buy={this.buyLinks}
                                 feedback_enabled={this.state.feedback_enabled} />
    } else {
      if (this.state.display === 'images') {
        main_content = <LLMResults specs={specs} buy={this.buyLinks} size={(isPhone() ? PHONE_SIZES : SIZES)[this.state.size]} />;
      }
      if (this.state.display === 'table') {
        main_content = <CardTable specs={specs} choices={this.state.choices} backsides={this.state.backsides} 
                                  rank_label={''} feedbackCB={feedbackCB} feedback_enabled={this.state.feedback_enabled} votes={this.state.llm_votes} />
      }
      if (this.state.display === 'list') {
        main_content = <CardList specs={specs} choices={this.state.choices} backsides={this.state.backsides} rank_label={''} />;
      }
    }

    if (this.state.tab_type === 1) {
      main_content = (
        <InfiniteScroll
          dataLength={this.state.specs.length}
          next={() => this.get_cards(this.state.filters, `${this.state.order_dir}${this.state.order_by}`, this.state.page, false)}
          hasMore={this.state.specs.length < this.state.total_specs && !this.state.loading}
          loader={<Progress />}
        >
          {main_content}
        </InfiniteScroll>
      )
    }
    
    return (
      <div className="cs-app">
        {this.state.tab_type === 1 ?
          <div>
            <SearchChips filters={this.state.filters} choices={this.state.choices} filterChange={this.handleFilterChange}
                         resetFilters={this.resetFilters} onApply={this.applyFilters} onMenuClose={this.applyFilters}
                         disabled={false} />
            {!this.state.loading && <ReadAs words={this.state.words} dropped={this.state.dropped} onDrop={this.dropWord} onRestore={this.restoreWord} />}
            {!this.state.loading && this.state.specs.length > 0 &&
              <NextSearches words={this.state.words} other={this.state.other} onSearch={this.runSearch}
                            suggestion={this.state.filters.name ? relatedSearch(this.state.filters.name, SUGGESTIONS) : this.trySearch()} />}
          </div>
          :
          <div className="row"><div className="col-xs-12">
            <button type="button" className="btn btn-default btn-sm cs-back" onClick={this.backToSearch}>‹ Back to card search</button>
          </div><div className="col-lg-6 col-xs-12">
            <FiltersLLM filters={this.state.llm_filters} choices={this.state.choices} disableInputs={this.state.ai_loading}
                        filterChange={this.handleLLMFilterChange} performSearch={this.getLLMCards} />
            <AiWeek answer={this.state.ai_week} />
          </div></div>
        }
        {this.renderResultsBar(order_opts)}
        {main_content}
      </div>
    )
  }
}
