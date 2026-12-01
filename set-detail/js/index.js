import React from 'react';
import ReactDOM from 'react-dom';
import axios from 'axios';
import '../css/set-detail.scss';
import '../../card-search/css/card-search.scss';
import CardImages from './components/cardImages.js';
import CardTable from './components/cardTable.js';
import CardList from './components/cardList.js';
import SearchChips from '../../card-search/js/components/searchChips.js';
import 'react-select/dist/react-select.css';
// lodash per method: only what this file uses, not the whole library (card search main-thread time).
import each from 'lodash/each'
import forEach from 'lodash/forEach'
import includes from 'lodash/includes'
import kebabCase from 'lodash/kebabCase'
import keys from 'lodash/keys'
import sortBy from 'lodash/sortBy'
import startCase from 'lodash/startCase'
const _ = {each, forEach, includes, kebabCase, keys, sortBy, startCase}
const SET_DETAIL_API = window.django.set_specs_api
const SET_TLA = window.django.tla


const COLOR_ORDER = {
  'W': 1,
  'U': 2,
  'B': 3,
  'R': 4,
  'G': 5
}


// Card size S/M/L (the same as card search, the user's pick 2026-11-29: "set pages follow"), replacing the slider.
const SIZES = {s: 165, m: 220, l: 300}
const PHONE_SIZES = {s: 140, m: 240, l: 360}
const isPhone = () => window.innerWidth < 768
const Progress = () => <div className="progress"><div className="progress-bar progress-bar-striped active" role="progressbar" style={{width: '100%'}} /></div>


class SetDetailApp extends React.Component {
  constructor(props) {
    super(props);
    let size = null
    try { size = localStorage.getItem('toCardSize') } catch (e) {}
    if (!SIZES[size]) size = isPhone() ? 's' : 'm'
    this.state = {
      specs: [],
      loading: true,
      display: 'images',
      vendors: ['tcg'],
      api_error: '',
      order_by: 'name',
      choices: {},
      size: size,
      backsides: {},
      filters: {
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
        keywords: []
      },
    }
    axios.get(
      SET_DETAIL_API,
    ).then(
      response => {
        let found = []
        let backsides = {}
        const specs = _.sortBy(response.data.specs.filter((spec) => {
          const duplicate = found.indexOf(spec.name) > -1
          found.push(spec.name)
          if (spec.flip && !spec.is_front) {
            backsides[spec.name] = spec
            return false
          }
          return !duplicate
        }), (spec) => spec['name'])

        let card_display = response.data.reduce_images ? 'table' : 'images'
        if (localStorage) {
          const saved_display = localStorage.getItem('toCardDisplay')
          if (_.includes(['images', 'table', 'list'], saved_display) && !(saved_display === 'list' && window.django.is_mobile)) {
            card_display = saved_display;
          }
        }

        this.setState({
          display: card_display,
          specs: specs,
          vendors: response.data.vendors,
          choices: response.data.choices,
          backsides: backsides,
          loading: false
        })
      },
      error => {
        this.setState({
          loading: false,
          error: 'Error getting card info. Please refresh the page.'
        })
      }
    )
  }

  get_price = (spec) => {
    return spec['ck_price']
  }

  handleSize = (size) => {
    this.setState({size: size, display: 'images'})
    try { localStorage.setItem('toCardSize', size); localStorage.setItem('toCardDisplay', 'images') } catch (e) {}
  }

  handleDisplayChange = (val) => {
    this.setState({display: val})
    if (localStorage) localStorage.setItem('toCardDisplay', val)
  }

  filterCards = (cards) => {
    return cards.filter(card => {
      const backside = card.flip && this.state.backsides[card.flip] ? this.state.backsides[card.flip] : null
      let keep = true

      // color
      let colors = card['effective_cost'] ? card['effective_cost'] : []
      if (backside && backside['effective_cost']) colors = colors.concat(backside['effective_cost'])
      if (this.selectedColors.length) {
        let anycolor = false
        _.each(this.selectedColors, c => {
          c = c.toUpperCase()
          if (_.includes(colors, c)) {
            anycolor = true
          }
          if (c === 'C' && !colors.length) {
            anycolor = true
          }
        })
        keep = keep && anycolor
      }

      if (this.selectedExcludeColors.length) {
        let anyexclude = true
        _.each(this.selectedExcludeColors, c => {
          c = c.toUpperCase()
          if (_.includes(colors, c)) {
            anyexclude = false
          }
          if (c === 'C' && !colors.length) {
            anyexclude = false
          }
        })
        keep = keep && anyexclude
      }

      // price
      let fromkeep = true
      const priceFrom = parseFloat(this.state.filters.price_from)
      if (priceFrom && (priceFrom > card.ck_price || !card.ck_price)) {
        fromkeep = false
      }
      keep = keep && fromkeep
      let tokeep = true
      const priceTo = parseFloat(this.state.filters.price_to)
      if (priceTo && (priceTo < card.ck_price || !card.ck_price)) {
        tokeep = false
      }
      keep = keep && tokeep

      // name
      if (this.state.filters.name) {
        let namekeep = card['name'].toLowerCase().includes(this.state.filters.name.toLowerCase())
        if (backside) namekeep = namekeep || backside['name'].toLowerCase().includes(this.state.filters.name.toLowerCase())
        keep = keep && namekeep
      }

      // type
      if (this.state.filters.type) {
        let typekeep = _.startCase(this.state.filters.type) === card.type
        if (backside) typekeep = typekeep || _.startCase(this.state.filters.type) === backside.type
        keep = keep && typekeep
      }

      // subtype
      if (this.state.filters.subtype) {
        const subtype = card['subtype'] ? card['subtype'] : ''
        let subkeep = subtype.toLowerCase().includes(this.state.filters.subtype.toLowerCase())
        if (backside && backside['subtype']) subkeep = subkeep || backside['subtype'].toLowerCase().includes(this.state.filters.subtype.toLowerCase())
        keep = keep && subkeep
      }

      // cmc
      if (this.state.filters.cmc_from || this.state.filters.cmc_from === 0) {
        keep = keep && card['mana_value'] >= this.state.filters.cmc_from
      }
      if (this.state.filters.cmc_to || this.state.filters.cmc_to === 0) {
        keep = keep && card['mana_value'] <= this.state.filters.cmc_to
      }

      // rarity
      if (this.state.filters.rarity) {
        keep = keep && card['rarity'] === this.state.filters.rarity
      }

      // Mana Cost TODO: normalize mana_cost
      if (this.state.filters.mana_cost) {
        const mana_cost = card['mana_cost'] ? card['mana_cost'] : '';
        keep = keep && mana_cost.includes(this.state.filters.mana_cost)
      }

      // Companion
      if (this.state.filters.companion) {
        keep = keep && card['companions'].indexOf(this.state.filters.companion) > -1
      }

      // Rules
      if (this.state.filters.rules) {
        const rules = card['rules'] ? card['rules'] : ''
        let ruleskeep = rules.toLowerCase().includes(this.state.filters.rules.toLowerCase())
        if (backside && backside['rules']) ruleskeep = ruleskeep || backside['rules'].toLowerCase().includes(this.state.filters.rules.toLowerCase())
        keep = keep && ruleskeep
      }

      // Keywords
      if (this.state.filters.keywords.length) {
        let slugified_kws = card.keywords.map((kw) => _.kebabCase(kw))
        if (backside && backside.keywords && backside.keywords.length) {
          slugified_kws = slugified_kws.concat((backside.keywords || []).map((kw) => _.kebabCase(kw)))
        }
        _.forEach(this.state.filters.keywords, (kw) =>{
          keep = keep && _.includes(slugified_kws, kw)
        })
      }

      // Formats
      if (this.state.filters.formats.length) {
        let slugified_formats = card.formats.map((fmt) => this.state.choices.format_map[fmt])
        _.forEach(this.state.filters.formats, (fmt) =>{
          keep = keep && _.includes(slugified_formats, fmt)
        })
      }

      return keep
    })
  }

  resetFilters = () => {
    const empty = {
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
      keywords: []
    }
    // render() filters with the new state; filterCards takes the cards, and calling it with the filters threw
    this.setState({filters: empty})
  }

  handleFilterChange = (name, value) => {
    const new_filters = {...this.state.filters, [name]: value}
    this.setState({
      filters: new_filters
    });
  }

  handleOrderChange = (event) => {
    this.setState({order_by: event.target.value})
  }

  orderCards = (specs) => {
    const order = this.state.order_by;
    let ordered = _.sortBy(specs, 'name');
    if (order !== 'name') {
      ordered = _.sortBy(ordered, (spec) => {
        if (order === 'color') {
          const colors = spec['effective_cost'] ? spec['effective_cost'] : []
          if (colors.length === 1) {
            return COLOR_ORDER[colors[0]]
          }
          if (colors.length > 1) {
            return 6
          }
          if (colors.length === 0) {
            return 7
          }
        }
        if (order === 'cmc') {
          return spec['mana_value']
        }
        if (order === 'price') {
          return spec['ck_price']
        }
        if (order === 'number') {
          return parseInt(spec['number'])
        }
        if (order === 'type') {
          return spec['type']
        }
        if (order.startsWith('rank_')) {
          if (order === 'rank_cmdr' && spec['cmdr_rank'] && spec['cmdr_rank']['edh']) {
            return spec['cmdr_rank']['edh']
          }
          const order_key = order.replace('rank_', '')
          if (spec['rank'] && spec['rank'][order_key]) {
            return spec['rank'][order_key]
          }
          return 999999
        }
      })
    }
    return ordered
  }

  renderResultsBar = (order_opts, filtered_count) => {
    const sizes = [['s', 'S', 'Small cards'], ['m', 'M', 'Medium cards'], ['l', 'L', 'Large cards']]
    const listView = window.django.is_mobile ? 'list' : 'table'
    const total = this.state.specs.length
    return (
      <div className="cs-results-bar">
        <div className="cs-count" aria-live="polite">
          {this.state.loading ? 'Loading…' : (filtered_count === total ? `${total} cards` : `${filtered_count} of ${total} cards`)}
        </div>
        <div className="cs-tools">
          <label className="cs-sort cs-sort-single">
            <span className="sr-only">Sort by</span>
            <select onChange={this.handleOrderChange} value={this.state.order_by} className="form-control input-sm" aria-label="Sort cards">
              {order_opts.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
            </select>
          </label>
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

  render() {
    let main_content;
    let order_opts = [
      {'label': 'Name', 'value': 'name'},
      {'label': 'Color', 'value': 'color'},
      {'label': 'Price', 'value': 'price'},
      {'label': 'Mana value', 'value': 'cmc'},
      {'label': 'Number', 'value': 'number'},
      {'label': 'Type', 'value': 'type'},
      {'label': 'Commander format rank', 'value': 'rank_edh'},
      {'label': 'As commander rank', 'value': 'rank_cmdr'},
      {'label': 'Standard rank', 'value': 'rank_standard'},
      {'label': 'Modern rank', 'value': 'rank_modern'},
      {'label': 'Legacy rank', 'value': 'rank_legacy'}
    ]
    this.selectedColors = _.keys(this.state.filters.colors).filter(c => this.state.filters.colors[c] === 1)
    this.selectedExcludeColors = _.keys(this.state.filters.colors).filter(c => this.state.filters.colors[c] === -1)
    let filtered_specs = this.orderCards(this.filterCards(this.state.specs))

    if (this.state.loading) {
      main_content = <Progress />
    } else if (!filtered_specs.length) {
      main_content = <p style={{'height': '500px'}}>No cards found</p>
    } else {
      let rank_label = 'Commander rank';
      let rank_key = 'rank_edh'
      if (this.state.order_by.startsWith('rank_')) {
        rank_key = this.state.order_by;
        rank_label = order_opts.find((o) => o.value === rank_key).label.replace(' format', '');
      }
      rank_key = rank_key.replace('rank_', '')
      filtered_specs = filtered_specs.map((spec) => {
        if (rank_key === 'cmdr' && spec['cmdr_rank'] && spec['cmdr_rank']['edh']) {
          spec['rank_display'] = spec['cmdr_rank']['edh']
        } else if (spec['rank'] && spec['rank'][rank_key]) {
          spec['rank_display'] = spec['rank'][rank_key]
        } else {
          spec['rank_display'] = '--'
        }
        return spec
      })
      if (this.state.display === 'images') {
        main_content = <CardImages specs={filtered_specs} choices={this.state.choices} default_tla={SET_TLA} fluid
                                   width={(isPhone() ? PHONE_SIZES : SIZES)[this.state.size]} backsides={this.state.backsides} rank_label={rank_label} />;
      }
      if (this.state.display === 'table') {
        main_content = <CardTable specs={filtered_specs} choices={this.state.choices} backsides={this.state.backsides} rank_label={rank_label} default_tla={SET_TLA} />
      }
      if (this.state.display === 'list') {
        main_content = <CardList specs={filtered_specs} choices={this.state.choices} backsides={this.state.backsides} rank_label={rank_label} />;
      }
    }
    // The set page filters in the browser (the whole set is loaded), so every chip applies at once: no apply step.
    return (
      <div className="cs-app">
        <SearchChips filters={this.state.filters} choices={{...this.state.choices, set_opts: null}} filterChange={this.handleFilterChange}
                     resetFilters={this.resetFilters} onApply={() => {}} onMenuClose={() => {}} disabled={this.state.loading} />
        {this.renderResultsBar(order_opts, filtered_specs.length)}
        {main_content}
      </div>
    )
  }
}

ReactDOM.render(<SetDetailApp />, document.getElementById('set-detail-root'));
