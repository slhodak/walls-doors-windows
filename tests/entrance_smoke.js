"use strict";

const testWidth = 12;
const testHeight = 8;
const elements = new Map();
const images = new Map();
const frames = [];
let rendered;
let maskCount = 0;

class MockElement {
  constructor() {
    this.children = [];
    this.listeners = {};
    this.attributes = {};
    this.dataset = {};
    this.style = { setProperty() {} };
  }

  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(name, listener) { this.listeners[name] = listener; }
  append(element) { this.children.push(element); }
  replaceChildren(...children) { this.children = children; }
  fire(name) { this.listeners[name]({ target: this, currentTarget: this }); }

  getContext() {
    if (this.context) return this.context;
    let pixels;
    this.context = {
      drawImage(image) {
        const seed = [...image.url].reduce((sum, char) => sum + char.charCodeAt(0), 0);
        pixels = Uint8ClampedArray.from({ length: testWidth * testHeight * 4 }, (_, i) => {
          if (i % 4 === 3) return 255;
          if (image.url.endsWith("/original.jpg")) return 180;
          return (Math.floor(i / 4) * 11 + seed) % 97 + 120;
        });
      },
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      fill() {
        const wallMask = maskCount++ === 0;
        pixels = Uint8ClampedArray.from({ length: testWidth * testHeight * 4 }, (_, i) =>
          wallMask && i % 4 === 3 && (i / 4 | 0) % testWidth < 5 ? 255 : 0);
      },
      getImageData() { return { data: pixels }; },
      putImageData(image) { rendered = image.data; },
    };
    return this.context;
  }
}

function element(id) {
  if (!elements.has(id)) elements.set(id, new MockElement());
  return elements.get(id);
}

globalThis.document = {
  getElementById: element,
  querySelector: selector => element(selector.slice(1)),
  createElement: () => new MockElement(),
};
globalThis.Image = class {
  set src(url) {
    this.url = url;
    images.set(url, this);
  }
};
globalThis.ImageData = class {
  constructor(data) { this.data = data; }
};
globalThis.requestAnimationFrame = callback => frames.push(callback);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function completeImage(url) {
  const photo = images.get(url);
  assert(photo?.crossOrigin === "anonymous", `Missing canvas image request for ${url}`);
  Object.assign(photo, { naturalWidth: testWidth, naturalHeight: testHeight });
  photo.onload();
  while (frames.length) frames.shift()();
}

function press(container, value) {
  const control = element(container).children.find(button => button.dataset.value === value);
  assert(control, `Missing ${container} button for ${value}`);
  control.fire("click");
}

function runEntranceSmoke() {
  completeImage("/assets/entrance/original.jpg");
  completeImage("/assets/entrance/stucco/fine.jpg");
  assert(element("finish-options").hidden, "Uncoated should hide tint controls");

  for (const texture of ["catFace", "lace", "dash"]) {
    const before = rendered.slice();
    press("stucco-texture", texture);
    completeImage(`/assets/entrance/stucco/${texture}.jpg`);
    assert(rendered.some((value, i) => value !== before[i]), `${texture} did not render while uncoated`);
    assert(rendered[8 * 4] === 180, "Wall texture changed pixels outside its mask");
  }

  press("finish", "silicate");
  assert(element("amount-row").hidden, "Opaque paint should have a preset strength");
  element("color").value = "#7c8266";
  element("color").fire("input");
  press("stucco-texture", "fine");
  assert(element("color").value === "#7c8266", "Changing texture lost the wall color");
  press("finish", "limewash");
  assert(!element("amount-row").hidden, "Limewash should expose strength settings");
  assert(element("color").value === "#7c8266", "Changing the finish lost the wall color");
  press("surfaces", "door");
  press("finish", "enamel");
  press("surfaces", "wall");
  assert(element("color").value === "#7c8266", "Returning from the door lost the wall color");
}
