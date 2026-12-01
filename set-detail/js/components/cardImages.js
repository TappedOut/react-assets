import React from 'react';
import CardImage from './cardImage.js'


export default class CardImages extends React.Component {
  render() {
    const images = this.props.specs.map(spec =>
      <CardImage default_tla={this.props.default_tla} spec={spec} width={this.props.width} 
                 feedbackCB={this.props.feedbackCB} feedback_enabled={this.props.feedback_enabled} votes={this.props.votes}
                 backsides={this.props.backsides} rank_label={this.props.rank_label} choices={this.props.choices}
                 fluid={this.props.fluid}
      />
    )
    // fluid: a grid that fills the width, with cards at least `width` wide (card search's S/M/L sizes); otherwise the
    // fixed-width cards of the set pages and the other users of this component, as before.
    if (this.props.fluid) {
      return (
        <div className="cs-grid" style={{'display': 'grid', 'gap': '20px 15px',
                                         'grid-template-columns': `repeat(auto-fill, minmax(min(${this.props.width}px, 100%), 1fr))`}}>
          {images}
        </div>
      )
    }
    return (
      <div style={{"display": "flex", "flex-wrap": "wrap"}}>
        {images}
      </div>
    )
  }
}
