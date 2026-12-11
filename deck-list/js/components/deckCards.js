import React from 'react';
import DeckCard from "./deckCard";

// Draw the first few deck cards at once and the rest a batch per frame. On a slow phone all 36 cards in one go took
// 6-11 s of render and layout before ANY deck showed (live, 2026-12-11); 6 cards took ~2 s. Page 2+ (infinite scroll)
// appends through the same batches; a new first page (filters, order) starts over at FIRST.
const FIRST_MOBILE = 6
const FIRST_DESKTOP = 12
const STEP = 12

export default class DeckCards extends React.Component {
  constructor(props) {
    super(props)
    this.state = {limit: this.first()}
    this.frame = null
    this.timer = null
  }

  first = () => this.props.isMobile ? FIRST_MOBILE : FIRST_DESKTOP

  componentDidMount() {
    this.scheduleMore()
  }

  componentDidUpdate(prevProps) {
    const decks = this.props.decks, prev = prevProps.decks
    // a replaced list (not an appended page) begins at its first deck again
    if (decks !== prev && (decks.length === 0 || prev.length === 0 || decks[0] !== prev[0])) {
      this.cancel()
      if (this.state.limit !== this.first()) {
        this.setState({limit: this.first()})
        return
      }
    }
    this.scheduleMore()
  }

  componentWillUnmount() {
    this.cancel()
  }

  // the next batch after the browser has painted this one (rAF, then a task after the frame)
  scheduleMore = () => {
    if (this.frame !== null || this.timer !== null) return
    if (this.state.limit >= this.props.decks.length) return
    const raf = window.requestAnimationFrame || (fn => setTimeout(fn, 16))
    this.frame = raf(() => {
      this.frame = null
      this.timer = setTimeout(() => {
        this.timer = null
        this.setState((state, props) => ({limit: Math.min(state.limit + STEP, props.decks.length)}))
      }, 0)
    })
  }

  cancel = () => {
    if (this.frame !== null) {
      (window.cancelAnimationFrame || clearTimeout)(this.frame)
      this.frame = null
    }
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }

  render() {
    const cards = this.props.decks.slice(0, this.state.limit).map(deck =>
      <DeckCard key={deck.id} deck={deck} selectedDecks={this.props.selectedDecks} deckCheckboxToggle={this.props.deckCheckboxToggle} canEdit={this.props.canEdit}
                isMobile={this.props.isMobile} />
    )
    const card_size = this.props.isMobile ? '250px' : '400px'
    return (
      <div style={{'display': 'grid', 'grid-template-columns': `repeat(auto-fill,minmax(${card_size}, 1fr))`, 'gap': '0 20px'}}>
        {cards}
      </div>
    )
  }
}
