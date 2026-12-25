// How a finished plant is remembered: the one choice of look in the game.
//
// It comes when the life is over, with the whole plant on the screen. Trying
// the looks on is free, because nobody can choose what they have not seen;
// keeping one is once, and the plant hangs in the gallery that way.

export class LookChooser {
  /** `onTry(look)` draws the plant in a look and resolves when it is up. `onKeep()` seals it. */
  constructor(looks, { onTry, onKeep }) {
    this.onTry = onTry;
    this.onKeep = onKeep;
    this.root = document.createElement('section');
    this.root.className = 'panel chooser';
    this.root.hidden = true;
    const ask = document.createElement('p');
    ask.className = 'prompt';
    ask.textContent = 'How should it be remembered?';
    this.row = document.createElement('div');
    this.row.className = 'chooser-looks';
    this.row.setAttribute('role', 'radiogroup');
    this.items = looks.map((look) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = look.name;
      b.setAttribute('role', 'radio');
      b.addEventListener('click', () => this.pick(look));
      this.row.append(b);
      return { look, b };
    });
    this.keep = document.createElement('button');
    this.keep.type = 'button';
    this.keep.className = 'chip solid';
    this.keep.textContent = 'remember it like this';
    this.keep.addEventListener('click', () => { this.busy(true); this.onKeep(); });
    this.root.append(ask, this.row, this.keep);
    document.getElementById('overlay').append(this.root);
  }

  busy(on) { for (const b of [this.keep, ...this.items.map((i) => i.b)]) b.disabled = on; }

  mark(look) {
    for (const { look: l, b } of this.items) b.setAttribute('aria-checked', String(l === look));
  }

  async pick(look) {
    this.busy(true);
    try { this.mark(await this.onTry(look)); } finally { this.busy(false); }
  }

  show(look) {
    this.mark(look);
    this.busy(false);
    this.root.hidden = false;
  }

  /** Where the panel starts, so the plant can be fitted above it. (Its box, not where its entrance has got to.) */
  get top() { return window.innerHeight - this.root.offsetHeight; }

  hide() { this.root.hidden = true; }
}
