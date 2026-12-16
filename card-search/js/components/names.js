import React from 'react';
import axios from 'axios';
import debounce from 'lodash/debounce'

const FIND_API = '/api/find/'

// Under the box while somebody types: up to three cards whose name has those letters, each with a small picture. One tap
// opens the card. Best effort: with no answer (or too many questions) nothing shows, and the search itself is unchanged.
export default class Names extends React.Component {
  state = {names: [], open: false}
  asked_nr = 0

  componentDidMount() { document.addEventListener('keydown', this.onKey); document.addEventListener('mousedown', this.onOutside); document.addEventListener('focusin', this.onOutside) }

  componentWillUnmount() {
    this.ask.cancel()
    this.asked_nr++
    document.removeEventListener('keydown', this.onKey)
    document.removeEventListener('mousedown', this.onOutside)
    document.removeEventListener('focusin', this.onOutside)
  }

  // Only typing opens it: a tapped suggestion or a link fills the box too, and those have their own results.
  componentDidUpdate(prev) {
    if (prev.text === this.props.text) return
    const text = this.props.text.trim()
    const box = this.node && this.node.parentNode.querySelector('.cs-bar-input')
    if (text.length < 2 || document.activeElement !== box) { this.close(); return }
    this.ask(text)
  }

  ask = debounce(text => {
    const nr = ++this.asked_nr
    axios.get(`${FIND_API}?only=names&q=${encodeURIComponent(text)}`).then(
      response => { if (nr === this.asked_nr) this.setState({names: (response.data && response.data.names) || [], open: true}) },
      () => { if (nr === this.asked_nr) this.setState({names: []}) }
    )
  }, 250)

  close = () => {
    this.ask.cancel()
    this.asked_nr++
    if (this.state.open) this.setState({open: false})
  }

  onKey = (e) => {
    if (e.isComposing) return  // a Japanese or Chinese keyboard is still building the word
    if (e.key === 'Escape' && this.state.open && this.state.names.length) e.preventDefault()  // it would also empty the search box
    if (e.key === 'Escape' || (e.key === 'Enter' && e.target.classList.contains('cs-bar-input'))) this.close()
  }

  onOutside = (e) => { if (this.node && !this.node.parentNode.contains(e.target)) this.close() }

  render() {
    const {names, open} = this.state
    return (
      <div className="cs-names-at" ref={n => { this.node = n }}>
        {open && names.length > 0 &&
          <div className="dropdown-menu cs-names" role="group" aria-label="Cards with that name">
            {names.map(card => (
              <a key={card.url} href={card.url} className="cs-name">
                {card.image ? <img src={card.image} alt="" /> : <i />}
                <span>{card.name}</span>{card.price && <small>{card.price}</small>}
              </a>
            ))}
          </div>}
      </div>
    )
  }
}
