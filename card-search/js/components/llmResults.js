import React from 'react';
import MatchFeedback from '../../../set-detail/js/components/matchFeedback.js';
import { cardSrcSet } from '../../../set-detail/js/components/cardImage.js';


// Card search's card grid, for its own results and the AI's (the user, 2026-12-16: "I also like the way the LLM search
// works"). buy(spec) gives the shop links under each card; without onVote there are no votes. Modelled on the draft page's pack grid (campodraft public/css/app.css .cards/.card):
// cards ~140 px and up, or the size asked for; as many columns as fit, 16 px row / 14 px column gap. Hovering lifts and tilts
// a card under the pointer with a soft glare (not on touch, not with reduced motion); clicking a card opens a
// large view, Escape or a click closes it. Under each card: its name (link to the card page) and the lowest price.
// "Does it match your search?" (the user's pick, 2026-11-28: calmer than a vote under every card): one line above
// the grid asks; a card's Yes/No shows when the pointer is over it or focus is inside it (still in the tab order and
// read by screen readers, only transparent until then; it stays once voted). On touch screens it's in the large
// view instead. The vote data is the same as before (onVote(pk, 'correct' | 'incorrect' | 'clear')).
// The next step in place, from the large view (find-things step 4, 2026-12-19): "+ Add to deck" is the site's own box
// (tappedout base-next.js listens for .cardadd-btn on the body; the header search panel uses it the same way), and logged
// out it is the login page, which says why. "Decks with it": the deck index keeps each deck's cards as the card page's slug.
export const decksWith = (spec) => {
  const m = /\/mtg-card\/([^/?#]+)/.exec((spec && spec.url) || '')
  return m ? `/mtg-decks/search/?cards=${encodeURIComponent(decodeURIComponent(m[1]).toLowerCase())}&o=-rating` : null
}
const member = () => {  // the header's account icon shows only to someone logged in
  const i = document.querySelector('#iconz a[aria-label="Your account"]')
  return !!i && !!i.getClientRects().length
}

const CSS = `
.llm-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(var(--card, 140px), 100%), 1fr)); gap: 16px 14px;
  margin: 4px 0 24px; padding: 0; list-style: none; }
.llm-cards .llm-card { --rx: 0deg; --ry: 0deg; display: block; width: 100%; padding: 0; border: 0; background: none;
  perspective: 800px; border-radius: 4.8% / 3.5%; cursor: zoom-in; }
.llm-cards .llm-face { --mx: 50%; --my: 50%; position: relative; display: block; overflow: hidden; aspect-ratio: 63 / 88;
  border-radius: 4.8% / 3.5%; background: linear-gradient(160deg, #2b3641, #1b222a);
  box-shadow: 0 6px 16px rgba(0, 0, 0, .42); transform: rotateX(var(--rx)) rotateY(var(--ry));
  transition: transform .18s ease-out, box-shadow .2s ease; }
.llm-cards .llm-card:hover .llm-face, .llm-cards .llm-card:focus-visible .llm-face {
  transform: translateY(-8px) scale(1.045) rotateX(var(--rx)) rotateY(var(--ry));
  box-shadow: 0 24px 44px rgba(0, 0, 0, .6); }
.llm-cards .llm-card:hover, .llm-cards .llm-card:focus-visible { position: relative; z-index: 3; }
.llm-face img { position: relative; display: block; width: 100%; height: 100%; object-fit: cover; }
.llm-face .llm-alt { position: absolute; inset: 0; display: grid; place-items: center; padding: 10px; color: #9aa5b1;
  font-size: 13px; text-align: center; }
.llm-face .llm-glare { position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity .2s;
  background: radial-gradient(circle at var(--mx) var(--my), rgba(255, 255, 255, .34), transparent 48%);
  mix-blend-mode: soft-light; }
.llm-card:hover .llm-glare { opacity: 1; }
.llm-meta { display: flex; align-items: baseline; gap: 6px; margin: 6px 0 4px; font-size: 12px; }
.llm-buy { display: flex; justify-content: space-between; gap: 6px; font-size: 12px; line-height: 24px; color: inherit; opacity: .85; }
.llm-buy:hover, .llm-buy:focus { opacity: 1; color: inherit; }
.llm-overlay .llm-buys { width: min(86vw, 400px); }
.llm-overlay .llm-buy { color: #e9e4d8; font-size: 15px; line-height: 32px; }
.llm-meta a { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: inherit; font-weight: 600; }
.llm-meta .llm-price { flex: none; }
.llm-overlay { position: fixed; z-index: 1050; inset: 0; display: grid; place-content: center; justify-items: center;
  gap: 14px; padding: 16px; background: rgba(8, 10, 13, .93); cursor: zoom-out; overflow-y: auto; place-content: safe center; }
.llm-overlay img { width: min(86vw, 400px, max(150px, calc((100vh - 364px) * .716))); width: min(86vw, 400px, max(150px, calc((100dvh - 364px) * .716))); border-radius: 4.8% / 3.5%; box-shadow: 0 30px 80px #000; }
.llm-overlay a { color: #e3b85f; font-size: 15px; }
.llm-overlay:focus { outline: none; }
@media (max-width: 600px) { .llm-cards { gap: 12px 10px; } }
@media (prefers-reduced-motion: reduce) { .llm-cards *, .llm-overlay * { transition: none !important; } }
.llm-hint { margin: 0 0 10px; font-size: 13px; color: #9aa5b1; }
.llm-hint .llm-touch { display: none; }
@media (hover: hover) and (pointer: fine) {
  .llm-cards .llm-vote { opacity: 0; transition: opacity .15s; }
  .llm-cards li:hover .llm-vote, .llm-cards li:focus-within .llm-vote, .llm-cards .llm-vote.llm-voted { opacity: 1; }
}
@media (hover: none), (pointer: coarse) {
  .llm-hint .llm-touch { display: inline; }
  .llm-hint .llm-pointer, .llm-cards .llm-vote { display: none; }
}
.llm-overlay .llm-vote { width: min(86vw, 400px); cursor: auto; }
.llm-overlay .llm-next { display: flex; gap: 10px; width: min(86vw, 400px); }
.llm-overlay .llm-next > * { flex: 1 1 0; display: inline-flex; align-items: center; justify-content: center; min-height: 44px; margin: 0; }
`

const price = (spec) => {
  const p = parseFloat(spec.tcg_market_price || spec.ck_price)
  return p > 0 ? `$${p.toFixed(2)}` : ''
}

export default class LLMResults extends React.Component {
  state = {zoomed: null, back: false}

  componentDidMount() {
    this.reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.addEventListener('keydown', this.onKey)
  }

  componentWillUnmount() {
    document.removeEventListener('keydown', this.onKey)
  }

  // The zoom overlay is a modal dialog for keyboard users too: focus moves into it on open, Tab stays inside it,
  // Escape (or Close, or a click) closes it, and focus goes back to the card that opened it.
  componentDidUpdate(prevProps, prevState) {
    if (this.state.zoomed && !prevState.zoomed && this.overlay) this.overlay.focus()
    if (!this.state.zoomed && prevState.zoomed && this.opener) { this.opener.focus(); this.opener = null }
  }

  open = (spec, e) => {
    this.opener = e && e.currentTarget
    this.setState({zoomed: spec, back: false})
  }

  close = () => this.setState({zoomed: null})

  onKey = (e) => {
    if (!this.state.zoomed) return
    if (e.key === 'Escape') { this.close(); return }
    if (e.key === 'Tab' && this.overlay) {
      const items = Array.prototype.slice.call(this.overlay.querySelectorAll('a[href], button:not([disabled])'))  // a disabled button can't take focus: skipping it keeps Close reachable while a vote is being sent
      if (!items.length) return
      const i = items.indexOf(document.activeElement)
      const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i === -1 || i === items.length - 1 ? 0 : i + 1)
      e.preventDefault()
      items[next].focus()
    }
  }

  tilt = (e) => {
    if (this.reduced || e.pointerType === 'touch') return
    const card = e.currentTarget, box = card.getBoundingClientRect(), face = card.firstChild
    const x = (e.clientX - box.left) / box.width, y = (e.clientY - box.top) / box.height
    card.style.setProperty('--ry', ((x - .5) * 20).toFixed(1) + 'deg')
    card.style.setProperty('--rx', ((.5 - y) * 16).toFixed(1) + 'deg')
    face.style.setProperty('--mx', (x * 100).toFixed(0) + '%')
    face.style.setProperty('--my', (y * 100).toFixed(0) + '%')
  }

  untilt = (e) => {
    e.currentTarget.style.removeProperty('--rx')
    e.currentTarget.style.removeProperty('--ry')
  }

  buys = (spec) => (this.props.buy ? this.props.buy(spec) : []).map(({shop, price, url}) => (
    <a key={shop} className="llm-buy" href={url} target="_blank" rel="sponsored noopener" onClick={e => e.stopPropagation()}>
      <span>{shop}</span><span>{price}</span>
    </a>
  ))

  render() {
    const {specs, votes, onVote, feedback_enabled, buy, size} = this.props
    const zoomed = this.state.zoomed
    const other = (zoomed && zoomed.other_side) || null  // its other side, when it has one
    const shown = this.state.back && other ? other : zoomed
    return (
      <div>
        <style>{CSS}</style>
        {onVote &&
          <p className="llm-hint">
            <span className="llm-pointer">Does a card match your search? Point at it, tab to it, or open it to tell us.</span>
            <span className="llm-touch">Does a card match your search? Open it to tell us.</span>
          </p>}
        <ul className="llm-cards" style={size ? {'--card': `${size}px`} : undefined}>
          {specs.map(spec => (
            <li key={spec.pk}>
              <button type="button" className="llm-card" aria-label={`Look closer at ${spec.name}`}
                      onPointerMove={this.tilt} onPointerLeave={this.untilt}
                      onClick={(e) => this.open(spec, e)}>
                <span className="llm-face">
                  <span className="llm-alt">{spec.name}</span>
                  {spec.image && <img src={spec.image} srcSet={cardSrcSet(spec.image)} sizes={`${size || 180}px`} alt="" loading="lazy" />}
                  <i className="llm-glare" />
                </span>
              </button>
              <div className="llm-meta">
                <a href={spec.url} title={spec.name}>{spec.name}</a>
                {!buy && price(spec) && <span className="llm-price">{price(spec)}</span>}
              </div>
              {this.buys(spec)}
              {onVote &&
                <div className={'llm-vote' + ((votes || {})[spec.pk] ? ' llm-voted' : '')}>
                  <MatchFeedback compact pk={spec.pk} name={spec.name} vote={(votes || {})[spec.pk]}
                                 onVote={onVote} disabled={!feedback_enabled} />
                </div>}
            </li>
          ))}
        </ul>
        {zoomed &&
          <div className="llm-overlay" role="dialog" aria-modal="true" aria-label={zoomed.name} tabIndex={-1}
               ref={el => { this.overlay = el }} onClick={this.close}>
            {shown.image && <img src={shown.image_large || shown.image} alt={shown.name} />}
            {other && <button type="button" className="btn btn-default llm-flip" onClick={e => { e.stopPropagation(); this.setState(s => ({back: !s.back})) }}>
              Flip to {(this.state.back ? zoomed : other).name}</button>}
            <div className="llm-next">
              {member() ?
                // no stopPropagation: the site's body listener opens its box first (React 16 listens on the document,
                // above the body), then the overlay's own click closes this view
                <button type="button" className="btn btn-default tp-act cardadd-btn" data-name={zoomed.name}>+ Add to deck</button> :
                <a className="btn btn-default tp-act" href={`/accounts/log-in/?next=${encodeURIComponent(zoomed.url)}&why=deck`}
                   onClick={e => e.stopPropagation()}>+ Add to deck</a>}
              {decksWith(zoomed) &&
                <a className="btn btn-default tp-act" href={decksWith(zoomed)} rel="nofollow" onClick={e => e.stopPropagation()}>Decks with it</a>}
            </div>
            <a href={zoomed.url} onClick={e => e.stopPropagation()}>{zoomed.name}: card page, prices and decks</a>
            {buy && <div className="llm-buys">{this.buys(zoomed)}</div>}
            {onVote &&
              <div className="llm-vote" onClick={e => e.stopPropagation()}>
                <MatchFeedback compact prompt pk={zoomed.pk} name={zoomed.name} vote={(votes || {})[zoomed.pk]}
                               onVote={onVote} disabled={!feedback_enabled} />
              </div>}
            <button type="button" className="btn btn-default btn-sm llm-close" onClick={this.close}>Close</button>
          </div>}
      </div>
    )
  }
}
