// Which parts of the Library's picture are the page and which are surfaces on it, for
// drawing the app in dark colours (plane-gl.js). The page's light background, and the
// words and small marks set on it, turn dark; the book covers and pinned cards keep their
// own colours, with the words on them. Read at half the picture's size.
//
// The background is every light, colourless point that can be reached from the picture's
// edge without crossing anything else. Whatever it surrounds is a piece: a letter, a rule,
// a cover, a card. A small, colourless piece is a mark on the page. A large or coloured one
// is a surface. The soft grey shadow a surface casts on the page is marked as well: turned
// over with the page it would glow, so it is drawn darker than the page instead.
//
// The map's red says page, its green says shadow. It is read with the same mipmaps as the
// picture, so where a surface's edge blends with the page, red says how much of the point
// is page (plane-gl.js).
const SCALE = 0.5;
const LIGHT = 0.86;
const COLOURLESS = 0.05;
const SURFACE_AREA = 3000;
const SURFACE_COLOUR = 0.07;
// A shadow is grey and fairly light, and runs this many points out from a surface.
const SHADOW_LIGHT = 0.5;
const SHADOW_REACH = 5;

const BACKGROUND = 1;
const PAGE = 2;
const SHADOW = 3;

function readPicture(source) {
    const width = Math.round(source.width * SCALE);
    const height = Math.round(source.height * SCALE);
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(source, 0, 0, width, height);
    return { width, height, pixels: context.getImageData(0, 0, width, height).data };
}

export function mapPage(source) {
    const { width, height, pixels } = readPicture(source);
    const count = width * height;
    const colour = new Float32Array(count);
    const lightness = new Float32Array(count);
    const isLight = new Uint8Array(count);
    for (let i = 0; i < count; i += 1) {
        const r = pixels[i * 4] / 255;
        const g = pixels[i * 4 + 1] / 255;
        const b = pixels[i * 4 + 2] / 255;
        colour[i] = Math.max(r, g, b) - Math.min(r, g, b);
        lightness[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        isLight[i] = lightness[i] > LIGHT && colour[i] < COLOURLESS ? 1 : 0;
    }

    const kind = new Uint8Array(count);
    const queue = new Int32Array(count);
    const neighbours = (i, visit) => {
        const x = i % width;
        if (x > 0) visit(i - 1);
        if (x < width - 1) visit(i + 1);
        if (i >= width) visit(i - width);
        if (i < count - width) visit(i + width);
    };

    // The background, from every light point on the picture's edge.
    let head = 0;
    let tail = 0;
    const seed = (i) => {
        if (isLight[i] && !kind[i]) {
            kind[i] = BACKGROUND;
            queue[tail++] = i;
        }
    };
    for (let x = 0; x < width; x += 1) {
        seed(x);
        seed(count - width + x);
    }
    for (let y = 0; y < height; y += 1) {
        seed(y * width);
        seed(y * width + width - 1);
    }
    while (head < tail) neighbours(queue[head++], seed);

    // Every piece the background surrounds, measured and then marked page or surface.
    const piece = new Int32Array(count);
    for (let start = 0; start < count; start += 1) {
        if (kind[start] || piece[start]) continue;
        head = 0;
        tail = 0;
        queue[tail++] = start;
        piece[start] = 1;
        let colourSum = 0;
        while (head < tail) {
            const i = queue[head++];
            colourSum += colour[i];
            neighbours(i, (next) => {
                if (!kind[next] && !piece[next]) {
                    piece[next] = 1;
                    queue[tail++] = next;
                }
            });
        }
        const isMark = tail < SURFACE_AREA && colourSum / tail < SURFACE_COLOUR;
        for (let k = 0; k < tail; k += 1) kind[queue[k]] = isMark ? PAGE : 0;
    }

    // Out from the page into the grey shadows round the surfaces, a point at a time.
    let edge = [];
    for (let i = 0; i < count; i += 1) {
        if (!kind[i]) continue;
        let besideSurface = false;
        neighbours(i, (j) => (besideSurface ||= !kind[j]));
        if (besideSurface) edge.push(i);
    }
    for (let step = 0; step < SHADOW_REACH; step += 1) {
        const next = [];
        for (const i of edge) {
            neighbours(i, (j) => {
                if (!kind[j] && colour[j] < COLOURLESS && lightness[j] > SHADOW_LIGHT) {
                    kind[j] = SHADOW;
                    next.push(j);
                }
            });
        }
        edge = next;
    }

    const map = new ImageData(width, height);
    for (let i = 0; i < count; i += 1) {
        map.data[i * 4] = kind[i] !== 0 ? 255 : 0;
        map.data[i * 4 + 1] = kind[i] === SHADOW ? 255 : 0;
        map.data[i * 4 + 2] = 0;
        map.data[i * 4 + 3] = 255;
    }
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    canvas.getContext("2d").putImageData(map, 0, 0);
    return canvas;
}
