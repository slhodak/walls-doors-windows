"use strict";

function createEntranceRenderer(canvas, finishData) {
  const context = canvas.getContext('2d');
  const masks = {"wall": [[[0.0, 0.0], [1.0, 0.0], [1.0, 0.902344], [0.714844, 0.902344], [0.704427, 0.881836], [0.704427, 0.831055], [0.680339, 0.788086], [0.613281, 0.788086], [0.613281, 0.147461], [0.380859, 0.147461], [0.380859, 0.788086], [0.313151, 0.788086], [0.291667, 0.830078], [0.291667, 0.880859], [0.281901, 0.902344], [0.0, 0.902344]]], "door": [[[0.391276, 0.169922], [0.602865, 0.169922], [0.602865, 0.771484], [0.390625, 0.771484]], [[0.566406, 0.490234], [0.582031, 0.490234], [0.585286, 0.486328], [0.589844, 0.484375], [0.594401, 0.486328], [0.597656, 0.491211], [0.598307, 0.498047], [0.596354, 0.503906], [0.592448, 0.507812], [0.58724, 0.505859], [0.583333, 0.5], [0.566406, 0.499023]]], "steps": [[[0.313151, 0.788086], [0.380859, 0.788086], [0.388672, 0.779297], [0.604818, 0.779297], [0.613281, 0.788086], [0.680339, 0.788086], [0.704427, 0.831055], [0.704427, 0.881836], [0.716146, 0.90625], [0.716146, 0.958984], [0.28125, 0.958984], [0.28125, 0.905273], [0.291667, 0.880859], [0.291667, 0.831055]]]};
  let layers;
  const width = () => canvas.width;
  const height = () => canvas.height;
  const clamp = value => Math.min(255, Math.max(0, value));
  const luminance = (r, g, b) => r * .299 + g * .587 + b * .114;

  function makeLayer(draw) {
    const layer = document.createElement('canvas');
    layer.width = width();
    layer.height = height();
    draw(layer.getContext('2d'));
    return layer;
  }
  function trace(ctx, polygon) {
    polygon.forEach(([x,y], i) => {
      if (i === 0) ctx.moveTo(x * width(), y * height());
      else ctx.lineTo(x * width(), y * height());
    });
    ctx.closePath();
  }
  function maskLayer(name) {
    return makeLayer(ctx => {
      ctx.beginPath();
      for (const polygon of masks[name]) trace(ctx, polygon);
      ctx.fill('evenodd');
    }).getContext('2d').getImageData(0, 0, width(), height()).data;
  }
  function noise(x, y) {
    let n = Math.imul(x + 1, 374761393) + Math.imul(y + 1, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }
  function smoothNoise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const dx = x - ix, dy = y - iy;
    const u = dx * dx * (3 - 2 * dx), v = dy * dy * (3 - 2 * dy);
    const top = noise(ix, iy) * (1 - u) + noise(ix + 1, iy) * u;
    const bottom = noise(ix, iy + 1) * (1 - u) + noise(ix + 1, iy + 1) * u;
    return top * (1 - v) + bottom * v;
  }
  function unit(value) { return Math.max(0, Math.min(1, value)); }
  function stuccoTexture(image) {
    const w = width(), h = height();
    const pixels = makeLayer(ctx => {
      ctx.drawImage(image, 0, 0, w, h);
    }).getContext('2d').getImageData(0, 0, w, h).data;
    const { source, masks } = layers;
    const light = new Float32Array(w * h);
    let difference = 0, count = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (!masks.wall[i + 3]) continue;
      const sample = luminance(pixels[i], pixels[i + 1], pixels[i + 2]);
      light[i / 4] = sample;
      const weight = masks.wall[i + 3] / 255;
      difference += (sample - luminance(source.data[i], source.data[i + 1], source.data[i + 2])) * weight;
      count += weight;
    }
    // Keep the reference wall's average brightness across all finish comparisons.
    const offset = count ? difference / count : 0;
    for (let i = 0; i < light.length; i++) light[i] -= offset;
    return light;
  }

  function photoWallPixels(key, image) {
    layers.wallPhotos ??= {};
    return layers.wallPhotos[key] ??= makeLayer(ctx => {
      ctx.drawImage(image, 0, 0, width(), height());
    }).getContext('2d').getImageData(0, 0, width(), height()).data;
  }

  function clapboardRows() {
    const scale = 1200 / width();
    return Array.from({ length: height() }, (_, y) => {
      const course = y * scale + 8;
      const board = Math.floor(course / 40);
      const depth = course - board * 40;
      // The overhanging board blocks the light immediately below its lip.
      const shadow = .76 * Math.exp(-depth / 2.6);
      const lip = .045 * Math.exp(-((39 - depth) ** 2) / 2);
      return { light: 1 - shadow + lip, tone: (noise(2, board) - .5) * 14 };
    });
  }
  function initialize(photo) {
    const ratio = Math.min(1, 1450 / photo.naturalWidth);
    canvas.width = Math.round(photo.naturalWidth * ratio);
    canvas.height = Math.round(photo.naturalHeight * ratio);
    context.drawImage(photo, 0, 0, width(), height());
    layers = {
      source: context.getImageData(0, 0, width(), height()),
      masks: Object.fromEntries(Object.keys(masks).map(name => [name, maskLayer(name)])),
      clapboard: clapboardRows()
    };
  }
  function rgb(hex) {
    return [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
  }
  function paintPhotoBrick(output, chosen, photo) {
    const { source, masks } = layers;
    const brick = photoWallPixels('brick', photo);
    const color = chosen.color ? rgb(chosen.color) : [0, 0, 0];
    const amount = (chosen.amount ?? 0) / 100;
    const relief = finishData[chosen.finish].relief ?? 1;
    const w = width();
    for (let i = 0; i < brick.length; i += 4) {
      const mask = masks.wall[i + 3] / 255;
      if (!mask) continue;
      // The clay is warm red, while the mortar in this plate is nearly neutral.
      const face = unit((brick[i] - brick[i + 1] - 13) / 31);
      const value = luminance(brick[i], brick[i + 1], brick[i + 2]);
      const pigmentDetail = (value - (151 - face * 36)) * .70 * relief;
      let coverage = amount;
      if (chosen.finish === 'limewash') {
        const x = i / 4 % w, y = Math.floor(i / 4 / w);
        coverage = unit(amount + (smoothNoise(x / 78, y / 69) - .5) * .38 + (1 - face) * .08);
      } else if (chosen.finish === 'mineral') {
        coverage *= .72 + face * .20;
      }
      for (let channel = 0; channel < 3; channel++) {
        const tint = color[channel] + pigmentDetail - (1 - face) * 4;
        const result = brick[i + channel] * (1 - coverage) + tint * coverage;
        output.data[i + channel] = clamp(source.data[i + channel] * (1 - mask) + result * mask);
      }
    }
  }

  function paintClapboard(output, chosen) {
    const w = width();
    const { source, masks, clapboard } = layers;
    const natural = [194, 182, 161];
    const clearTint = [.94, .88, .82];
    const color = chosen.color ? rgb(chosen.color) : null;
    const amount = (chosen.amount ?? 0) / 100;
    const relief = finishData[chosen.finish].relief ?? 1;
    for (let y = 0; y < height(); y++) {
      const row = clapboard[y];
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const mask = masks.wall[i + 3] / 255;
        if (!mask) continue;
        const photoLight = Math.max(.50, Math.min(1.15,
          luminance(source.data[i], source.data[i + 1], source.data[i + 2]) / 200));
        const grain = row.tone + (noise(x, y) - .5) * 8;
        for (let channel = 0; channel < 3; channel++) {
          const wood = natural[channel] + grain;
          let surface = wood;
          if (chosen.finish === 'clear') {
            surface = wood * clearTint[channel];
          } else if (amount && color) {
            surface = wood * (1 - amount) + (color[channel] + grain * relief) * amount;
          }
          const shaded = surface * photoLight * row.light;
          output.data[i + channel] = clamp(source.data[i + channel] * (1 - mask) + shaded * mask);
        }
      }
    }
  }

  function paintPhotoClapboard(output, chosen, photo) {
    const { source, masks } = layers;
    const boards = photoWallPixels('clapboard', photo);
    const color = chosen.color ? rgb(chosen.color) : null;
    const amount = (chosen.amount ?? 0) / 100;
    const clearTint = [.94, .88, .82];
    for (let i = 0; i < boards.length; i += 4) {
      const mask = masks.wall[i + 3] / 255;
      if (!mask) continue;
      const lighting = luminance(boards[i], boards[i + 1], boards[i + 2]) / 179;
      for (let channel = 0; channel < 3; channel++) {
        const original = boards[i + channel];
        let result = original;
        if (chosen.finish === 'clear') result *= clearTint[channel];
        else if (amount && color) result = original * (1 - amount) + color[channel] * lighting * amount;
        output.data[i + channel] = clamp(source.data[i + channel] * (1 - mask) + result * mask);
      }
    }
  }

  function render({ material, wallPhoto, comparing, paints }) {
    if (!layers) return;
    if (comparing) {
      context.putImageData(layers.source, 0, 0);
      return;
    }
    const output = new ImageData(new Uint8ClampedArray(layers.source.data), width(), height());
    const source = layers.source.data;
    for (const name of Object.keys(masks)) {
      const chosen = paints[name];
      const finish = finishData[chosen.finish];
      const inset = layers.masks[name];
      if (name === 'wall' && material === 'brick') {
        if (wallPhoto?.naturalWidth) paintPhotoBrick(output, chosen, wallPhoto);
        continue;
      }
      if (name === 'wall' && material === 'clapboard') {
        if (wallPhoto?.naturalWidth) {
          paintPhotoClapboard(output, chosen, wallPhoto);
        } else {
          paintClapboard(output, chosen);
        }
        continue;
      }
      const plastered = name === 'wall' && material === 'stucco' && !!wallPhoto?.naturalWidth;
      if (plastered && layers.stuccoPhoto !== wallPhoto) {
        layers.stuccoLight = stuccoTexture(wallPhoto);
        layers.stuccoPhoto = wallPhoto;
      }
      if (!plastered && chosen.finish === 'bare') continue;
      const paletteColor = chosen.color ? rgb(chosen.color) : [0, 0, 0];
      const colorFraction = (chosen.amount ?? 0) / 100;
      const anchor = name === 'steps' ? 156 : name === 'door' ? 131 : 194;
      for (let i = 0; i < source.length; i += 4) {
        const mask = inset[i + 3] / 255;
        if (mask === 0) continue;
        const x = (i / 4) % width(), y = Math.floor(i / 4 / width());
        const sourceValue = luminance(source[i], source[i + 1], source[i + 2]);
        const detailValue = plastered ? layers.stuccoLight[i / 4] : sourceValue;
        const softenedLight = plastered ? detailValue - sourceValue : 0;
        const cloudy = Math.sin(x / 49 + Math.sin(y / 56)) * Math.cos(y / 78 - Math.sin(x / 96));
        const mix = chosen.finish === 'limewash' ? Math.max(0, Math.min(1, colorFraction + cloudy * .23)) : colorFraction;
        const sheen = Math.exp(-Math.pow((x / width() - .48) * 10, 2)) * 11;
        for (let channel = 0; channel < 3; channel++) {
          const underlying = source[i + channel] + softenedLight;
          let result = underlying;
          if (chosen.finish === 'clear') {
            result = underlying * [.94, .88, .82][channel] + sheen;
          } else if (chosen.finish !== 'bare') {
            const relief = (detailValue - anchor) * finish.relief;
            const color = paletteColor[channel] + relief + (chosen.finish === 'enamel' ? sheen : 0);
            result = underlying * (1 - mix) + color * mix;
          }
          output.data[i + channel] = clamp(source[i + channel] * (1 - mask) + result * mask);
        }
      }
    }
    context.putImageData(output, 0, 0);
  }

  return { initialize, render };
}
