// The gallery: the plants people finished, each in the look it was given.
//
// It shows pictures, taken when each plant was sealed, not live plants: a wall
// of twelve kinds of renderer would be a dozen WebGL contexts. The plant itself
// is stored next to its picture.
//
// Built here rather than in the page, so v3's page and v4's both get it.

import { factsOf, lineText } from './ui.js';

const AT_ONCE = 48;

const make = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
};

export class Gallery {
  /** `curate` lets whoever is minding the exhibition take a plant down. */
  constructor(store, { curate = false, onClose = () => {} } = {}) {
    this.store = store;
    this.curate = curate;
    this.onClose = onClose;
    this.urls = [];

    this.root = make('section', 'curtain gallery');
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Gallery');
    const top = make('div', 'gallery-top');
    this.back = make('button', 'chip', '← back');
    this.back.type = 'button';
    this.back.addEventListener('click', () => (this.detail.hidden ? this.close() : this.showWall()));
    top.append(this.back);
    this.wall = make('div', 'gallery-wall');
    this.detail = make('div', 'gallery-detail');
    this.root.append(top, this.wall, this.detail);
    document.getElementById('overlay').append(this.root);
  }

  get isOpen() { return !this.root.hidden; }

  /** `yours` is the id of the plant this player has just finished, if any: it hangs first. */
  async open(yours = null) {
    const plants = await this.store.all();
    this.release();
    const mine = plants.filter((p) => p.id === yours);
    this.plants = [...mine, ...plants.filter((p) => p.id !== yours)];
    this.yours = yours;
    this.shown = 0;
    this.wall.replaceChildren();
    if (!this.plants.length) this.wall.append(make('p', 'gallery-empty', 'Nothing has been finished here yet.'));
    this.root.hidden = false;
    this.more();
    this.showWall();
  }

  close() {
    this.root.hidden = true;
    this.release();
    this.wall.replaceChildren();
    this.detail.replaceChildren();
    this.onClose();
  }

  release() {
    for (const u of this.urls) URL.revokeObjectURL(u);
    this.urls = [];
  }

  pictureOf(plant) {
    if (!plant.picture) return null;
    if (!plant.url) {
      plant.url = URL.createObjectURL(plant.picture);
      this.urls.push(plant.url);
    }
    return plant.url;
  }

  more() {
    this.moreButton?.remove();
    for (const plant of this.plants.slice(this.shown, this.shown + AT_ONCE)) {
      const card = make('button', 'gallery-card');
      card.type = 'button';
      const url = this.pictureOf(plant);
      if (url) {
        const img = make('img');
        img.src = url;
        img.alt = '';
        img.loading = 'lazy';
        card.append(img);
      } else card.append(make('span', 'gallery-blank'));
      card.append(make('span', 'gallery-name', plant.name));
      if (plant.id === this.yours) card.append(make('span', 'gallery-yours', 'yours'));
      card.addEventListener('click', () => this.showPlant(plant));
      this.wall.append(card);
    }
    this.shown = Math.min(this.plants.length, this.shown + AT_ONCE);
    if (this.shown < this.plants.length) {
      this.moreButton = make('button', 'chip gallery-more', 'more');
      this.moreButton.type = 'button';
      this.moreButton.addEventListener('click', () => this.more());
      this.wall.append(this.moreButton);
    }
  }

  showWall() {
    this.detail.hidden = true;
    this.wall.hidden = false;
    this.root.scrollTop = this.scrolled || 0;
    this.scrolled = 0;
  }

  showPlant(plant) {
    this.scrolled = this.root.scrollTop;
    this.wall.hidden = true;
    this.detail.hidden = false;
    this.root.scrollTop = 0;

    const words = make('div', 'gallery-words specimen-card');
    words.append(make('h1', '', plant.name));
    const facts = make('dl', 'facts');
    for (const [k, v] of factsOf(plant.stats, plant.line, plant.lookName)) facts.append(make('dt', '', k), make('dd', '', v));
    words.append(facts);
    if (plant.words) words.append(make('p', 'said', plant.words));
    if (this.curate) words.append(this.takeDown(plant));

    const url = this.pictureOf(plant);
    this.detail.replaceChildren();
    if (url) {
      const img = make('img');
      img.src = url;
      img.alt = lineText([plant.name]);
      this.detail.append(img);
    }
    this.detail.append(words);
  }

  /** Two clicks, like starting again: there is no way back from it. */
  takeDown(plant) {
    const b = make('button', 'chip', 'take down');
    b.type = 'button';
    b.addEventListener('click', async () => {
      if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'take down for good?'; return; }
      await this.store.remove(plant.id);
      await this.open(this.yours);
    });
    return b;
  }
}
