// The materials in Feldar's warm colours: oxblood, terracotta, marigold, rose, plum and paper,
// taken from the app's book covers and their darker pinned cards. The pictures the page shows
// (pages.webp and so on) are these, drawn large. The two marbled papers are set aside.
import { glass, lantern, marble, pages, strata } from "./make.js";

const INKS = [["#4a171d", 3], ["#c64f2c", 4], ["#f2a43a", 2.2], ["#f6e6cf", 2.6], ["#e8a08c", 2], ["#6d2a45", 1.6]];

export const RECIPES = {
    endpaper: marble({
        seed: 29, inks: INKS, ground: "#4a171d", drops: 130, size: 0.19,
        combs: [
            { down: false, gap: 0.17, pull: 0.62, soft: 0.035, both: true },
            { down: true, gap: 0.105, pull: 0.125, soft: 0.02 },
        ],
        wave: 0.03,
    }),
    swirl: marble({
        seed: 14, inks: INKS, ground: "#c64f2c", drops: 130, size: 0.2,
        combs: [
            { down: true, gap: 0.36, pull: 0.7, soft: 0.07, both: true },
            { down: false, gap: 0.3, pull: 0.5, soft: 0.07, both: true, shift: 0.07 },
        ],
        wave: 0.07,
    }),
};

// Where the lights stand in every lantern: the strongest at the top right, a low one at the
// bottom left and a faint one over the middle, so each side of the window shows something.
const LIGHTS = [
    { x: 1.62, y: 0.08, reach: 0.62, power: 1.9, wide: 1.15 },
    { x: 1.9, y: 0.95, reach: 0.5, power: 0.75 },
    { x: 0.0, y: 0.98, reach: 0.5, power: 0.95, wide: 1.2 },
    { x: 0.75, y: -0.1, reach: 0.4, power: 0.5, wide: 1.6 },
];

// The same light in five colours, from the dark to the flame.
export const RAMPS = {
    ember: [[0, "#34101a"], [0.28, "#7d1c1e"], [0.5, "#d4421a"], [0.7, "#fb8b26"], [0.86, "#ffc25c"], [1, "#fff1cb"]],
    marigold: [[0, "#e2622c"], [0.3, "#f28a34"], [0.55, "#fab23f"], [0.78, "#fdd67c"], [1, "#fff5da"]],
    rose: [[0, "#8a2443"], [0.28, "#c94a5c"], [0.52, "#f0806a"], [0.76, "#fcb88a"], [1, "#ffecd6"]],
    plum: [[0, "#25102d"], [0.26, "#5c1f52"], [0.48, "#b33a64"], [0.68, "#f27656"], [0.86, "#fdb772"], [1, "#fff0d4"]],
    ink: [[0, "#161b2e"], [0.26, "#343a5c"], [0.46, "#8a5a66"], [0.66, "#e68a42"], [0.84, "#fcc670"], [1, "#fff3d6"]],
};

// The tunnel has its brightest light in the corner and lets it fall off sooner, so that sheets show
// all the way round the window.
const TUNNEL_LIGHTS = [
    { x: 1.74, y: -0.04, reach: 0.5, power: 1.9, wide: 1.1 },
    { x: 1.98, y: 0.82, reach: 0.34, power: 0.85 },
    { x: 0.0, y: 0.98, reach: 0.5, power: 0.95, wide: 1.2 },
    { x: 0.82, y: -0.1, reach: 0.34, power: 0.5, wide: 1.5 },
];

// The tunnel's colours: the ramp on the side of the light, and the one it drifts into on the left.
const TUNNELS = {
    ember: [RAMPS.ember, RAMPS.plum],
    clay: [
        [[0, "#3a1a1c"], [0.25, "#7c3428"], [0.48, "#b9573a"], [0.68, "#dd8a5c"], [0.85, "#efbe92"], [1, "#faead4"]],
        [[0, "#3b1726"], [0.25, "#7a2f3f"], [0.48, "#b85a58"], [0.68, "#de9280"], [0.85, "#f0c3a9"], [1, "#fbeadb"]],
    ],
    dusk: [
        [[0, "#5a2230"], [0.25, "#a8493f"], [0.48, "#e07f52"], [0.68, "#f5ad6f"], [0.85, "#fbd6a2"], [1, "#fff1da"]],
        [[0, "#4a1c33"], [0.25, "#8f3a52"], [0.48, "#cf6b6c"], [0.68, "#ee9f8a"], [0.85, "#f8cbb0"], [1, "#fdeede"]],
    ],
    ink: [
        [[0, "#251629"], [0.25, "#573052"], [0.46, "#a65462"], [0.66, "#e28d5e"], [0.84, "#f6c38a"], [1, "#fdf0dc"]],
        [[0, "#171b2c"], [0.25, "#33395a"], [0.46, "#7f5a6c"], [0.66, "#d78955"], [0.84, "#f3c07c"], [1, "#fdf0d8"]],
    ],
};

// Eight lights on an oval round a point, stronger toward the lower right.
function ring(x, y) {
    return Array.from({ length: 8 }, (_, k) => {
        const way = (k / 8) * Math.PI * 2 + 0.3;
        return { x: x + Math.cos(way) * 1.25, y: y + Math.sin(way) * 0.8, reach: 0.36, power: 1 + 0.6 * Math.cos(way - 0.5) };
    });
}

Object.assign(RECIPES, {
    gradient: lantern({ seed: 5, lights: LIGHTS, ramp: RAMPS.ember }),
    pages: pages({ seed: 5, leaves: 118, lights: LIGHTS, ramp: RAMPS.ember, other: RAMPS.plum }),
    ...Object.fromEntries(Object.entries(TUNNELS).map(([name, [ramp, other]]) => [
        `tunnels-${name}`,
        strata({ seed: 5, sheets: 17, rough: 1.25, fall: 0.034, lights: TUNNEL_LIGHTS, ramp, other }),
    ])),
    glass: glass({ seed: 5, lights: LIGHTS, ramp: RAMPS.ember, other: RAMPS.plum }),
    // The close: the same paper in Ink, lit all the way round, with a dark mouth in the middle for
    // Sage to stand in.
    "tunnels-sage": strata({ seed: 14, sheets: 18, rough: 1, fall: 0.036, lights: ring(0.86, 0.42), ramp: TUNNELS.ink[0], other: TUNNELS.ink[1] }),
});
