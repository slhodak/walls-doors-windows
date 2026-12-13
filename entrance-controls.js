"use strict";

const photo = new Image();
const canvas = document.querySelector('#scene');
const byId = id => document.getElementById(id);
const materialNames = { stucco: 'Stucco', brick: 'Brick', clapboard: 'Clapboard' };
const clapboardSources = { procedural: 'Procedural Clapboard', photo: 'Photo Clapboard' };
const wallPhotos = {};
const stuccoNames = {
  smooth: 'Smooth Trowel',
  santaBarbara: 'Santa Barbara',
  fine: 'Fine Sand (Float)',
  coarse: 'Coarse Sand',
  catFace: 'Cat Face',
  lace: 'Lace / Skip Trowel',
  dash: 'Dash',
};
const defaultStucco = 'fine';
const surfaceNames = { wall: 'Wall', door: 'Door', steps: 'Steps' };
const finishes = {
  stucco: ['bare', 'acrylic', 'silicate', 'mineral', 'limewash'],
  brick: ['bare', 'acrylic', 'silicate', 'mineral', 'limewash'],
  clapboard: ['bare', 'acrylic', 'oil', 'clear'],
  door: ['bare', 'enamel', 'oil', 'clear'],
  steps: ['bare', 'mineral']
};
const finishData = {
  bare: { name: 'Uncoated', note: 'Look at the material’s natural color and surface relief.' },
  acrylic: { name: 'Acrylic paint', note: 'Even color with some fine texture softened by the paint film.', color: '#e5dbc5', amount: 96, relief: .55 },
  enamel: { name: 'Enamel', note: 'A smooth, hard finish with a soft sheen and very little visible grain.', color: '#354c52', amount: 100, relief: .15 },
  silicate: { name: 'Mineral silicate paint', note: 'Even, matte color with the fine texture of the masonry still visible.', color: '#b7b1a0', amount: 97, relief: 1 },
  mineral: { name: 'Mineral stain', note: 'A matte tint that lets the underlying surface contribute texture and color.', color: '#59635c', amount: 53, strength: [25, 76], relief: 1 },
  limewash: { name: 'Limewash', note: 'A chalky matte finish with soft variations in opacity.', color: '#eee5d1', amount: 73, strength: [35, 92], relief: .88 },
  oil: { name: 'Penetrating oil or stain', note: 'Color follows the wood grain and leaves the fine texture visible.', color: '#81583f', amount: 43, strength: [20, 68], relief: 1.19 },
  clear: { name: 'Clear film', note: 'A clear coating deepens the wood tone and adds a subtle surface sheen.' }
};
const palette = { 'Warm ivory':'#e9dec5', 'Slate blue':'#536977', 'Muted sage':'#7c8266', 'Brick red':'#934f43', 'Raw umber':'#6c5747', 'Charcoal':'#494b47' };
const renderer = createEntranceRenderer(canvas, finishData);
let material = 'stucco';
let stucco = defaultStucco;
let clapboardSource = 'procedural';
let surface = 'wall';
let comparing = false;
let settings = {};
let frame = 0;

function selectedWallPhoto() {
  if (material === 'stucco') return stucco;
  if (material === 'brick' || clapboardSource === 'photo') return material;
  return null;
}

function loadWallPhoto(key) {
  if (!key || wallPhotos[key]) return;
  const image = new Image();
  wallPhotos[key] = { image, failed: false };
  image.onload = updateControls;
  image.onerror = () => {
    wallPhotos[key].failed = true;
    updateControls();
  };
  image.crossOrigin = 'anonymous';
  const folder = Object.hasOwn(stuccoNames, key) ? 'stucco/' : '';
  image.src = `/assets/entrance/${folder}${key}.jpg`;
}

function queueRender() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    renderer.render({
      material,
      wallPhoto: wallPhotos[selectedWallPhoto()]?.image,
      comparing,
      paints: Object.fromEntries(Object.keys(surfaceNames).map(name => [name, getSettings(name)])),
    });
  });
}
function currentKey(which) { return which === 'wall' ? material : which; }
function getSettings(which) { return settings[currentKey(which)] ?? { finish: 'bare' }; }
function buttons(container, values, selected, onClick) {
  const row = byId(container);
  for (const [value, label] of Object.entries(values)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.dataset.value = value;
    button.setAttribute('aria-pressed', String(value === selected));
    button.addEventListener('click', () => onClick(value));
    row.append(button);
  }
}
function markButtons(container, selected) {
  for (const button of byId(container).children) {
    button.setAttribute('aria-pressed', String(button.dataset.value === selected));
  }
}
function updatePicture() {
  const wall = material === 'stucco' ? `Stucco (${stuccoNames[stucco]})`
    : material === 'clapboard' ? clapboardSources[clapboardSource] : materialNames[material];
  const summary = Object.keys(surfaceNames).map((name, index) => {
    const { finish } = getSettings(name);
    const base = [wall, 'Natural wood', 'Raw concrete'][index];
    return finish === 'bare' ? base : base + ' / ' + finishData[finish].name;
  });
  byId('caption').textContent = comparing ? 'Original entrance' : summary.join(' · ');
  canvas.setAttribute('aria-label', comparing ? 'Original unadorned entrance with a stucco wall, wood door, and concrete steps' : 'Entrance study. ' + summary.join('. '));
  queueRender();
}
function describeStrength(amount, [min, max]) {
  const labels = ['Subtle', 'Light', 'Moderate', 'Rich', 'Strong'];
  return labels[Math.round((amount - min) / (max - min) * (labels.length - 1))];
}
function updateControls() {
  markButtons('materials', material);
  markButtons('clapboard-sources', clapboardSource);
  byId('clapboard-options').hidden = material !== 'clapboard';
  const selected = selectedWallPhoto();
  loadWallPhoto(selected);
  const photo = wallPhotos[selected];
  const photoStatus = byId('wall-photo-status');
  photoStatus.hidden = !photo || !!photo.image.naturalWidth;
  photoStatus.textContent = photo?.failed ? 'The wall photo could not be loaded.' : 'Loading wall photo…';
  byId('stucco-options').hidden = material !== 'stucco';
  markButtons('stucco-texture', stucco);
  markButtons('surfaces', surface);
  const chosen = getSettings(surface);
  const options = finishes[currentKey(surface)];
  const row = byId('finish');
  if (row.children.length !== options.length ||
      options.some((key, index) => row.children[index].dataset.value !== key)) {
    row.replaceChildren();
    const labels = Object.fromEntries(options.map(key => [key, finishData[key].name]));
    buttons('finish', labels, chosen.finish, chooseFinish);
  } else {
    markButtons('finish', chosen.finish);
  }
  const finish = finishData[chosen.finish];
  byId('description').textContent = finish.note;
  byId('finish-options').hidden = !finish.color;
  if (finish.color) byId('color').value = chosen.color;
  byId('amount-row').hidden = !finish.strength;
  if (finish.strength) {
    const input = byId('amount');
    [input.min, input.max] = finish.strength;
    input.value = chosen.amount;
    input.setAttribute('aria-valuetext', describeStrength(chosen.amount, finish.strength));
  }
  updatePicture();
}
function stopComparison() {
  comparing = false;
  byId('original').setAttribute('aria-pressed', 'false');
}
buttons('materials', materialNames, material, value => {
  material = value;
  surface = 'wall';
  stopComparison();
  updateControls();
});
buttons('clapboard-sources', clapboardSources, clapboardSource, value => {
  clapboardSource = value;
  stopComparison();
  updateControls();
});
buttons('stucco-texture', stuccoNames, stucco, value => {
  stucco = value;
  stopComparison();
  updateControls();
});
buttons('surfaces', surfaceNames, surface, value => { surface = value; updateControls(); });
function chooseFinish(finish) {
  const { color, amount } = finishData[finish];
  settings[currentKey(surface)] = { finish, color: getSettings(surface).color ?? color, amount };
  stopComparison();
  updateControls();
}
byId('color').addEventListener('input', event => {
  getSettings(surface).color = event.target.value;
  stopComparison();
  updatePicture();
});
byId('amount').addEventListener('input', event => {
  const chosen = getSettings(surface);
  const strength = finishData[chosen.finish].strength;
  if (!strength) return;
  const [min, max] = strength;
  chosen.amount = Math.min(max, Math.max(min, Number(event.target.value)));
  event.target.setAttribute('aria-valuetext', describeStrength(chosen.amount, strength));
  stopComparison();
  updatePicture();
});
for (const [label, color] of Object.entries(palette)) {
  const swatch = document.createElement('button');
  swatch.type = 'button';
  swatch.className = 'swatch';
  swatch.title = label;
  swatch.setAttribute('aria-label', label);
  swatch.style.setProperty('--swatch', color);
  swatch.addEventListener('click', () => {
    byId('color').value = color;
    byId('color').dispatchEvent(new Event('input'));
  });
  byId('swatches').append(swatch);
}
byId('reset').addEventListener('click', () => {
  settings = {};
  material = 'stucco';
  stucco = defaultStucco;
  clapboardSource = 'procedural';
  surface = 'wall';
  stopComparison();
  updateControls();
});
byId('original').addEventListener('click', event => {
  comparing = !comparing;
  event.currentTarget.setAttribute('aria-pressed', String(comparing));
  updatePicture();
});
photo.onload = () => {
  renderer.initialize(photo);
  queueRender();
};
photo.onerror = () => { byId('error').hidden = false; };
photo.crossOrigin = 'anonymous';
photo.src = '/assets/entrance/original.jpg';
updateControls();
