/*
 * Unsaved changes stay in the member's own browser until Save works, and are put back by themselves (the user, 2026-12-16).
 * The deck form does the same (tappedout: deck/keep_edits.js).
 *
 * A card's id is a hash of everything about it (board, set, foil, categories...: utils get_card_id), so every edit is "this id,
 * this many copies". Only the differences from the saved deck are kept: {id: {q}}, with the whole card when the saved deck doesn't
 * have it. Putting them back sets the number of copies, so doing it twice, or on a deck saved elsewhere since, adds nothing twice.
 */
const DAYS = 14;

export const keyFor = (slug) => `tp-keep:board:${slug}`;

/* {id: copies} of a deck as the server has it */
export function savedQtys(deck) {
  const saved = {};
  Object.keys(deck).forEach((id) => { saved[id] = deck[id].qty; });
  return saved;
}

/* {id: {q, card?}}: what differs from the saved deck */
export function changesOf(deck, saved) {
  const changes = {};
  Object.keys(deck).forEach((id) => {
    const card = deck[id];
    if (saved.hasOwnProperty(id)) {
      if (card.qty !== saved[id]) changes[id] = {q: card.qty};
    } else if (card.qty >= 1) {
      changes[id] = {q: card.qty, card: {...card, hasErrors: []}};
    }
  });
  return changes;
}

/* [the deck with the changes, how many of them made a difference]. The deck given isn't changed. */
export function withChanges(deck, changes) {
  const result = {...deck};
  let count = 0;
  Object.keys(changes).forEach((id) => {
    const {q, card} = changes[id];
    if (result.hasOwnProperty(id)) {
      if (result[id].qty === q) return;
      result[id] = {...result[id], qty: q, updated: true};
    } else if (card && q >= 1) {
      result[id] = {...card, qty: q, created: true};
    } else {
      return;  // a card that's gone from the saved deck too
    }
    count++;
  });
  return [result, count];
}

export function forget(slug) {
  try {
    localStorage.removeItem(keyFor(slug));
  } catch (e) { /* no storage: nothing was kept */ }
}

/* true when the changes are safe in the browser (or there are none) */
export function keep(slug, changes, now = Date.now()) {
  if (!Object.keys(changes).length) {
    forget(slug);
    return true;
  }
  try {
    localStorage.setItem(keyFor(slug), JSON.stringify({v: 1, t: now, changes}));
    return true;
  } catch (e) {  // full or blocked: an older copy would bring back the wrong deck
    forget(slug);
    return false;
  }
}

/* {t, changes} or null */
export function kept(slug, now = Date.now()) {
  try {
    const found = JSON.parse(localStorage.getItem(keyFor(slug)));
    if (found && found.v === 1 && found.changes && now - found.t < DAYS * 24 * 60 * 60 * 1000) return found;
  } catch (e) { /* unreadable */ }
  forget(slug);
  return null;
}
