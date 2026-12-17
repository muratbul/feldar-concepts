// Draws the materials that stand behind the window: lantern light and marbled paper.
// Each is worked out pixel by pixel from a seed, so any of them can be drawn again at another size
// or in other colours. Open materials/index.html to draw them.

const random = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => {
    const t = clamp((v - a) / (b - a));
    return t * t * (3 - 2 * t);
};

// Smooth value noise, and several sizes of it added up.
function noiseFrom(seed) {
    const next = random(seed);
    const table = new Float32Array(65536).map(() => next());
    const at = (x, y) => table[((y & 255) << 8) | (x & 255)];
    const noise = (x, y) => {
        const i = Math.floor(x);
        const j = Math.floor(y);
        const u = (x - i) ** 2 * (3 - 2 * (x - i));
        const v = (y - j) ** 2 * (3 - 2 * (y - j));
        return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
    };
    const layered = (x, y, layers = 4) => {
        let sum = 0;
        let size = 0.5;
        for (let k = 0; k < layers; k += 1) {
            sum += noise(x, y) * size;
            x = x * 2.03 + 17;
            y = y * 2.03 + 9;
            size /= 2;
        }
        return sum / (1 - 0.5 ** layers);
    };
    return { noise, layered };
}

// Marbling as it is done in a tray: drops of ink fall on water, each pushing the others outward,
// and combs are drawn through them. Every step can be undone exactly, so each pixel is traced
// back through them to the drop it came from (after A. Jaffer, "Mathematical Marbling").
export function marble({ seed, inks, ground, drops, size, combs, wave = 0, grain = 0.05 }) {
    const next = random(seed);
    const steps = [];
    const total = inks.reduce((sum, [, share]) => sum + share, 0);
    const pick = () => {
        let left = next() * total;
        for (const [hex, share] of inks) if ((left -= share) <= 0) return rgb(hex);
        return rgb(inks[0][0]);
    };
    for (let i = 0; i < drops; i += 1) {
        const r = size * (0.35 + 0.95 * next() ** 1.6);
        steps.push({ x: next() * 2.3 - 0.2, y: next() * 1.5 - 0.25, r2: r * r, ink: pick() });
    }
    for (const comb of combs) steps.push(comb);
    const { noise, layered } = noiseFrom(seed + 1);
    const base = rgb(ground);

    const inkAt = (x, y) => {
        if (wave) {
            x += wave * Math.sin(y * 5.1 + 0.6);
            y += wave * 0.7 * Math.sin(x * 4.3 + 1.9);
        }
        for (let i = steps.length - 1; i >= 0; i -= 1) {
            const step = steps[i];
            if (step.ink) {
                const dx = x - step.x;
                const dy = y - step.y;
                const d2 = dx * dx + dy * dy;
                if (d2 < step.r2) return step.ink;
                const k = Math.sqrt(1 - step.r2 / d2);
                x = step.x + dx * k;
                y = step.y + dy * k;
            } else {
                // A comb: teeth set apart by gap, pulled a distance, the ink between dragged less.
                // Where every other tooth goes the other way, the ink halfway between stays put.
                const across = (step.down ? x : y) + (step.shift ?? 0);
                const from = Math.abs(across - step.gap * Math.round(across / step.gap));
                const way = step.both && Math.round(across / step.gap) % 2 ? -1 : 1;
                const still = step.both ? step.soft / (step.gap / 2 + step.soft) : 0;
                const pull = way * step.pull * (step.soft / (from + step.soft) - still);
                if (step.down) y -= pull;
                else x -= pull;
            }
        }
        return base;
    };

    const SAMPLES = [[0.125, 0.375], [0.375, 0.875], [0.625, 0.125], [0.875, 0.625]];
    return (px, py, unit) => {
        let r = 0;
        let g = 0;
        let b = 0;
        for (const [sx, sy] of SAMPLES) {
            const ink = inkAt((px + sx) * unit, (py + sy) * unit);
            r += ink[0] ** 2;
            g += ink[1] ** 2;
            b += ink[2] ** 2;
        }
        // The ink lies a little thicker here and thinner there, on paper with a tooth.
        const body = 1 + (layered(px * unit * 5, py * unit * 5) - 0.5) * 0.16 + (noise(px * 0.9, py * 0.9) - 0.5) * grain * 2;
        return [Math.sqrt(r / 4) * body, Math.sqrt(g / 4) * body, Math.sqrt(b / 4) * body];
    };
}

// Colours are mixed in OKLab, where the way from one to the next stays clean and never greys.
function toLab(hex) {
    const [r, g, b] = rgb(hex).map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const n = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
        0.2104542553 * l + 0.793617785 * m - 0.0040720468 * n,
        1.9779984951 * l - 2.428592205 * m + 0.4505937099 * n,
        0.0259040371 * l + 0.7827717662 * m - 0.808675766 * n,
    ];
}

function fromLab([L, A, B]) {
    const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
    const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
    const n = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
    return [
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * n,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * n,
        -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * n,
    ].map((v) => 255 * clamp(v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
}

const between = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);

// Lantern light, out of focus, as a brightness from 0 to 1 at any point. Lights of different reach
// are added up, bent by slow smoke and cut by soft folds, as light is by a hand held before it.
function lightFrom({ seed, lights, smoke = 0.5, folds = 0.35, turn = 0.5 }) {
    const { layered } = noiseFrom(seed);
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    return (x, y) => {
        const bx = x + (layered(x * 1.15 + 3, y * 1.15, 3) - 0.5) * smoke;
        const by = y + (layered(x * 1.15 + 40, y * 1.15 + 8, 3) - 0.5) * smoke;
        let shine = 0;
        for (const light of lights) {
            const d = Math.hypot((bx - light.x) / (light.wide ?? 1), by - light.y) / light.reach;
            shine += light.power * Math.exp(-d * d);
        }
        const along = bx * cos + by * sin;
        const across = -bx * sin + by * cos;
        if (folds) shine *= 1 + (layered(along * 0.8 + 11, across * 3.4 + 5, 2) - 0.5) * 2 * folds;
        return clamp(1 - Math.exp(-shine * 1.35));
    };
}

// A brightness picks its colour from a ramp, from the dark to the flame.
function rampFrom(ramp) {
    const steps = ramp.map(([at, hex]) => [at, toLab(hex)]);
    return (shine) => {
        const v = clamp(shine);
        let i = 1;
        while (i < steps.length - 1 && v > steps[i][0]) i += 1;
        const [from, low] = steps[i - 1];
        const [to, high] = steps[i];
        return between(low, high, clamp((v - from) / (to - from)));
    };
}

// Two ramps in one: other takes over in slow patches, so the light changes its hue from place to
// place. own moves a single thing, such as one facet or one leaf, toward either.
function huesFrom({ ramp, other, seed, share = 0.5 }) {
    const first = rampFrom(ramp);
    if (!other) return first;
    const second = rampFrom(other);
    const { layered } = noiseFrom(seed + 17);
    return (v, x, y, own = 0) => {
        const mix = smooth(0.34, 0.66, layered(x * 1.5 + 7, y * 1.5 + 2, 2) + own) * share * 2;
        return between(first(v), second(v), clamp(mix));
    };
}

// Several looks at each pixel, averaged, so that edges are clean.
const spread = (count) =>
    Array.from({ length: count * count }, (_, i) => [((i % count) + 0.5) / count, (Math.floor(i / count) + 0.5) / count]);

function averaged(colourAt, { looks = 2, grain = 3, seed = 1 }) {
    const { noise } = noiseFrom(seed + 70);
    const offsets = spread(looks);
    return (px, py, unit) => {
        const sum = [0, 0, 0];
        for (const [ox, oy] of offsets) {
            const lab = colourAt((px + ox) * unit, (py + oy) * unit);
            for (let i = 0; i < 3; i += 1) sum[i] += lab[i] / offsets.length;
        }
        const speck = (noise(px * 0.71 + 900, py * 0.71) + noise(px * 1.37, py * 1.37 + 500) - 1) * grain * 2;
        return fromLab(sum).map((v) => v + speck);
    };
}

export function lantern({ ramp, grain = 7, ...light }) {
    const shine = lightFrom(light);
    const colour = rampFrom(ramp);
    return averaged((x, y) => colour(shine(x, y)), { looks: 1, grain, seed: light.seed });
}

// Cut glass. The plane is broken into stones, and each is cut as a gem is: a flat table in the
// middle and a facet down to each of its sides. Every facet leans its own way, so it shows the
// light from another place, and a bright line runs where two of them meet.
export function glass({ ramp, other, share = 0.5, cells = 4.2, bend = 0.5, table = 0.2, line = 0.0022, stretch = 1.25, ...light }) {
    const shine = lightFrom(light);
    const colour = huesFrom({ ramp, other, share, seed: light.seed });
    const next = random(light.seed + 300);
    const grid = 64;
    const points = Array.from({ length: grid * grid }, () => [0.12 + next() * 0.76, 0.12 + next() * 0.76, next(), next(), next()]);
    const at = (i, j) => points[(((j % grid) + grid) % grid) * grid + (((i % grid) + grid) % grid)];
    return averaged((x, y) => {
        const u = (x * 0.9 + y * 0.44) * cells;
        const v = ((-x * 0.44 + y * 0.9) * cells) / stretch;
        const ci = Math.floor(u);
        const cj = Math.floor(v);
        let best = 99;
        let home;
        let hx;
        let hy;
        for (let j = -2; j <= 2; j += 1) for (let i = -2; i <= 2; i += 1) {
            const p = at(ci + i, cj + j);
            const dx = ci + i + p[0] - u;
            const dy = cj + j + p[1] - v;
            const d = dx * dx + dy * dy;
            if (d < best) [best, home, hx, hy] = [d, p, dx, dy];
        }
        // The two nearest sides of the stone: the first is the facet's own, and where the second is
        // as near, two facets meet.
        let d1 = 99;
        let d2 = 99;
        let nx = 0;
        let ny = 0;
        for (let j = -2; j <= 2; j += 1) for (let i = -2; i <= 2; i += 1) {
            const p = at(ci + i, cj + j);
            if (p === home) continue;
            const dx = ci + i + p[0] - u;
            const dy = cj + j + p[1] - v;
            const ex = dx - hx;
            const ey = dy - hy;
            const length = Math.hypot(ex, ey);
            const d = (((hx + dx) / 2) * ex + ((hy + dy) / 2) * ey) / length;
            if (d < d1) [d2, d1, nx, ny] = [d1, d, ex / length, ey / length];
            else if (d < d2) d2 = d;
        }
        const onTable = d1 > table;
        const lean = home[2] * Math.PI * 2;
        const push = bend * (0.25 + home[3] * 0.75);
        const fx = onTable ? Math.cos(lean) * 0.5 : nx;
        const fy = onTable ? Math.sin(lean) * 0.5 : ny;
        // Within a facet the light slides quickly from one end to the other.
        const along = onTable ? hx * 0.5 - hy * 0.4 : (-ny * hx + nx * hy) * 1.1 + d1 * 0.8;
        let v2 = shine(x + fx * push + along * 0.3, y + fy * push * 0.8 - along * 0.22);
        v2 = v2 * 0.8 + shine(x, y) * 0.22 + (fx * 0.62 - fy * 0.78) * (onTable ? 0.05 : 0.13) + (home[4] - 0.5) * 0.16;
        const wide = line * cells;
        const side = 1 - smooth(wide * 0.4, wide * 1.6, d1);
        const ridge = Math.max(onTable ? 0 : 1 - smooth(0, wide * 1.5, d2 - d1), 1 - smooth(0, wide * 1.1, Math.abs(d1 - table)));
        v2 = v2 + ridge * (0.16 + 0.2 * shine(x, y)) - side * 0.34;
        return colour(v2, x, y, (home[4] - 0.5) * 0.5 + fx * 0.1);
    }, { looks: 3, grain: 2, seed: light.seed });
}

// Sheets of cut paper laid one over another, like the walls of a tunnel going in toward the light.
// The brightness of the light decides how deep a point lies, and so which sheet shows there. Each
// sheet is one colour, throws a soft shadow on the ones behind it and shows a pale cut edge.
export function strata({ ramp, other, sheets = 13, rough = 1, fall = 0.03, ...light }) {
    const shine = lightFrom({ folds: 0, ...light });
    const first = rampFrom(ramp);
    const second = rampFrom(other ?? ramp);
    const { layered, noise } = noiseFrom(light.seed + 60);
    const depth = (x, y) =>
        shine(x, y) * 0.92 + (layered(x * 2.6 * rough, y * 2.6 * rough, 3) - 0.5) * 0.34 + (layered(x * 9 * rough, y * 9 * rough, 2) - 0.5) * 0.035;

    // The sheets are worked out once, a little past the picture's edges, and then looked up.
    let map;
    let across;
    let down;
    let scale;
    const PAST = 0.1;
    const prepare = (width, height) => {
        scale = height * 1.5;
        across = Math.ceil((width / height + PAST * 2) * scale);
        down = Math.ceil((1 + PAST * 2) * scale);
        map = new Uint8Array(across * down);
        for (let j = 0, k = 0; j < down; j += 1) {
            for (let i = 0; i < across; i += 1, k += 1) map[k] = Math.floor(clamp(depth(i / scale - PAST, j / scale - PAST), 0, 0.999) * sheets);
        }
    };
    const sheetAt = (x, y) =>
        map[clamp(Math.round((y + PAST) * scale), 0, down - 1) * across + clamp(Math.round((x + PAST) * scale), 0, across - 1)];

    // A sheet drifts from one ramp to the other with its place, left to right, and a little of its
    // own accord.
    const next = random(light.seed + 8);
    const own = Array.from({ length: sheets }, () => next() - 0.5);
    const colour = (sheet, x, v) => between(first(v), second(v), smooth(0.15, 0.85, 1 - x / 1.8 + own[sheet] * 0.5));

    const jitter = random(light.seed + 4);
    const LOOKS = 14;
    const material = averaged((x, y) => {
        const sheet = sheetAt(x, y);
        // Looks round the point, near and far, for sheets in front of this one. They count for more
        // toward the lower left, so the deepest shadows fall up and to the right.
        let shade = 0;
        let whole = 0;
        const start = jitter();
        for (let k = 0; k < LOOKS; k += 1) {
            const way = ((k + start) / LOOKS) * Math.PI * 2;
            const far = fall * (0.06 + 0.94 * jitter() ** 1.5);
            const toward = 0.5 + 0.5 * Math.cos(way - Math.PI * 0.75);
            const weight = 0.35 + toward;
            const over = sheet - sheetAt(x + Math.cos(way) * far * (0.5 + toward * 0.9), y + Math.sin(way) * far * (0.5 + toward * 0.9));
            whole += weight;
            if (over > 0) shade += weight * Math.min(1, 0.72 + over * 0.14);
        }
        shade /= whole;
        const edge = sheetAt(x - 0.0016, y + 0.0019) > sheet;
        const fibre = (noise(x * 420, y * 420) - 0.5) * 0.016 + (layered(x * 60, y * 60, 2) - 0.5) * 0.022;
        const v = (sheet + 0.35) / sheets + fibre;
        const lab = between(colour(sheet, x, v), colour(sheet, x, v * 0.34), clamp(shade * 1.05));
        if (edge) lab[0] += 0.07;
        return lab;
    }, { looks: 3, grain: 1.5, seed: light.seed });
    return Object.assign(material, { prepare });
}

// The leaves of an open book, fanned and seen close, each a thin curved sheet with its own light:
// bright where it faces the lantern, dark in the gap behind the next.
export function pages({ ramp, other, share = 0.5, leaves = 95, ...light }) {
    const shine = lightFrom({ folds: 0, smoke: 0.2, ...light });
    const colour = huesFrom({ ramp, other, share, seed: light.seed });
    const { noise, layered } = noiseFrom(light.seed + 90);
    return averaged((x, y) => {
        // Every leaf starts at the spine, low on the left, and bends over as it goes.
        const px = x + 0.55;
        const py = 1.5 - y;
        const away = Math.hypot(px, py);
        let turn = Math.atan2(py, px) / (Math.PI / 2);
        turn += 0.13 * Math.sin(away * 2.1 + turn * 3.4) + (layered(away * 1.3, turn * 2.2, 2) - 0.5) * 0.12;
        const count = turn * leaves;
        const leaf = Math.floor(count);
        const t = count - leaf;
        const own = noise(leaf * 7.31, 3.7);
        const thick = 0.55 + noise(leaf * 3.17, away * 0.9 + 9) * 0.4;
        const round = Math.sin(clamp(t / thick) * Math.PI);
        const light = shine(x + (own - 0.5) * 0.3, y + (noise(leaf * 5.1, 21) - 0.5) * 0.2);
        let v = light * (0.76 + own * 0.32) + round * 0.12 * (0.3 + light);
        if (t > thick) v *= 0.54 + 0.26 * smooth(thick, 1, t);
        v *= 0.86 + 0.14 * smooth(0, 0.12, t);
        v += (noise(x * 300, y * 300) - 0.5) * 0.02;
        return colour(v, x, y, (own - 0.5) * 0.45);
    }, { looks: 3, grain: 2, seed: light.seed });
}

// unit is one over the height, so a material looks the same at every size.
export function draw(material, width, height) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    const image = context.createImageData(width, height);
    const unit = 1 / height;
    material.prepare?.(width, height);
    for (let y = 0, i = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1, i += 4) {
            const [r, g, b] = material(x, y, unit);
            image.data[i] = r;
            image.data[i + 1] = g;
            image.data[i + 2] = b;
            image.data[i + 3] = 255;
        }
    }
    context.putImageData(image, 0, 0);
    return canvas;
}
