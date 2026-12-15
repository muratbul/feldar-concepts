// The glass keys in WebGL. Each key is a rounded block lit by two lights and a soft studio
// sky, with a rim where glass turns from the eye, its colour deepening toward the far edge,
// and the app's icon lit from inside its face; a glow of its colour falls on the screen
// behind it. The keys float out of step and lean toward the pointer. Their places, turns,
// colours, icons and features are read from the CSS keys under them, which stay where
// WebGL2 is missing. Each key is a feature (features.js): the pointer finds the key under it
// from where the key was last drawn, and the lit key comes forward, turns to face the
// visitor and glows brighter while the others' glows soften.
import { createBuffer, createContext, createProgram, createTexture, fitCanvas, mat4, runFrames, toRadians } from "./gl.js";

const SPRITE = new URL("../editor-hero/app-icons.svg", import.meta.url);
const FIELD_OF_VIEW = toRadians(30);
const DEPTH = 16;
const HALF = { x: 1, y: 1, z: 0.36 };
const ROUNDING = 0.3;
const SEGMENTS = 14;
const ATLAS_CELL = 256;
const ATLAS_COLUMNS = 4;
const LEAN = 10;
// How a lit key comes forward, and how fast a key eases in or out of being lit.
const LIFT = { depth: 1.6, grow: 0.1, face: 0.7, glow: 1.3, rest: 0.55, ease: 0.12 };
// How far a turned key's corner reaches from its centre, in halves of its width.
const CORNER_REACH = 1.25;
// The keys' edges are curved and cross one another, so they need depth and smoothing. On an
// ordinary screen multisampling smooths them; on a sharp screen the pixels are small enough
// to do it themselves, so the costliest buffer is left out and the canvas draws at the
// screen's own density instead.
const SHARP_SCREEN = 1.5;
const BUFFERS = { antialias: window.devicePixelRatio < SHARP_SCREEN, depth: true };
const MOST_DENSITY = 2;

const KEY_VERTEX = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uProjection;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vLocal;
out vec3 vLocalNormal;
void main() {
    vec4 world = uModel * vec4(aPosition, 1.0);
    vWorld = world.xyz;
    vNormal = mat3(uModel) * aNormal;
    vLocal = aPosition;
    vLocalNormal = aNormal;
    gl_Position = uProjection * uView * world;
}`;

const KEY_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vLocal;
in vec3 vLocalNormal;
uniform vec3 uColorLight;
uniform vec3 uColorDeep;
uniform vec4 uCell;
uniform sampler2D uIcons;
uniform float uClear;
out vec4 outColor;

void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(-vWorld);
    float facing = max(dot(n, v), 0.0);
    float rim = pow(1.0 - facing, 3.0);

    // The body: lighter where the light comes from, deeper toward the far edge.
    float shade = clamp(0.55 + 0.32 * vLocal.y - 0.12 * vLocal.x, 0.0, 1.0);
    vec3 body = mix(uColorDeep * 0.8, mix(uColorLight * 1.12, vec3(1.0), 0.08 + 0.45 * uClear), shade);

    vec3 key = normalize(vec3(-0.45, 0.8, 0.85));
    vec3 fill = normalize(vec3(0.8, -0.25, 0.6));
    float diffuse = 0.62 + 0.38 * max(dot(n, key), 0.0);
    float shine = pow(max(dot(n, normalize(key + v)), 0.0), 90.0) * 0.95
        + pow(max(dot(n, normalize(fill + v)), 0.0), 36.0) * 0.22;

    // A soft studio sky in the reflections: bright above, a strip to the right.
    vec3 r = reflect(-v, n);
    float sky = smoothstep(-0.1, 0.9, r.y) * 0.17 + smoothstep(0.55, 0.95, r.x) * 0.07;
    float broad = pow(max(dot(n, key), 0.0), 6.0) * 0.16;

    vec3 color = body * diffuse + sky + broad + shine + rim * mix(uColorLight, vec3(1.0), 0.35) * 0.6;

    // The icon, lit from inside the face, with its own glow.
    float face = smoothstep(0.75, 0.97, vLocalNormal.z);
    vec2 iconUv = vLocal.xy / 1.3 * vec2(0.5, -0.5) + 0.5;
    if (face > 0.0 && all(greaterThanEqual(iconUv, vec2(0.0))) && all(lessThanEqual(iconUv, vec2(1.0)))) {
        vec4 icon = texture(uIcons, uCell.xy + iconUv * uCell.zw);
        color = mix(color, icon.rgb / max(icon.a, 0.001), icon.a * face);
    }

    outColor = vec4(color, 1.0);
}`;

const GLOW_VERTEX = `#version 300 es
in vec2 aCorner;
uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uProjection;
out vec2 vCorner;
void main() {
    vCorner = aCorner;
    gl_Position = uProjection * uView * uModel * vec4(aCorner * 2.6, 0.0, 1.0);
}`;

const GLOW_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vCorner;
uniform vec3 uColorLight;
uniform float uStrength;
out vec4 outColor;
// The glow is drawn on a square, so it must reach nothing before the square's edge: a
// falloff that only nears zero leaves the square's outline showing on a dark screen. The
// round fade ends at the circle inside the square, and the corners stay empty.
void main() {
    float radius = length(vCorner);
    float glow = exp(-radius * radius * 3.2) * (1.0 - smoothstep(0.55, 1.0, radius)) * uStrength;
    outColor = vec4(uColorLight * glow, glow);
}`;

// A rounded block: a cube with each face divided into a grid, every point pulled onto the
// block's rounded surface, its normal pointing out from the rounding's centre.
function roundedBlock() {
    const positions = [];
    const normals = [];
    const inner = [HALF.x - ROUNDING, HALF.y - ROUNDING, HALF.z - ROUNDING];
    const faces = [
        [0, 1, 2, 1], [0, 1, 2, -1], [1, 2, 0, 1], [1, 2, 0, -1], [2, 0, 1, 1], [2, 0, 1, -1],
    ];
    const half = [HALF.x, HALF.y, HALF.z];

    const surfacePoint = (u, v, [a, b, axis, sign]) => {
        const cube = [0, 0, 0];
        cube[a] = u * half[a];
        cube[b] = v * half[b];
        cube[axis] = sign * half[axis];
        const centre = cube.map((value, index) => Math.min(inner[index], Math.max(-inner[index], value)));
        const out = cube.map((value, index) => value - centre[index]);
        const length = Math.hypot(...out) || 1;
        const normal = out.map((value) => value / length);
        return { position: centre.map((value, index) => value + normal[index] * ROUNDING), normal };
    };

    for (const face of faces) {
        const [, , , sign] = face;
        for (let row = 0; row < SEGMENTS; row += 1) {
            for (let column = 0; column < SEGMENTS; column += 1) {
                const u0 = (column / SEGMENTS) * 2 - 1;
                const u1 = ((column + 1) / SEGMENTS) * 2 - 1;
                const v0 = (row / SEGMENTS) * 2 - 1;
                const v1 = ((row + 1) / SEGMENTS) * 2 - 1;
                const quad = [[u0, v0], [u1, v0], [u1, v1], [u0, v0], [u1, v1], [u0, v1]];
                // Faces on the negative side wind the other way, so all face outward.
                const ordered = sign > 0 ? quad : [quad[0], quad[2], quad[1], quad[3], quad[5], quad[4]];
                for (const [u, v] of ordered) {
                    const point = surfacePoint(u, v, face);
                    positions.push(...point.position);
                    normals.push(...point.normal);
                }
            }
        }
    }
    return { positions: new Float32Array(positions), normals: new Float32Array(normals) };
}

// A key is as wide on screen as a CSS key: 8.4% of the window, between 52 and 124 pixels,
// so six fit across a phone.
// Its scale is that width in the scene's units at the keys' depth, so the field's height
// does not change it.
const KEY_PIXELS = { share: 0.084, least: 52, most: 124 };
function keyScale(canvas) {
    const pixels = Math.min(KEY_PIXELS.most, Math.max(KEY_PIXELS.least, window.innerWidth * KEY_PIXELS.share));
    const unitsPerPixel = (2 * Math.tan(FIELD_OF_VIEW / 2) * DEPTH) / canvas.clientHeight;
    return (pixels / 2) * unitsPerPixel;
}

function parseColour(value) {
    const hex = value.trim().replace("#", "");
    return [0, 2, 4].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
}

// A key's place as shares of the field, which a phone may change (showcase.css).
function readPlace(style) {
    const [x, y] = ["--x", "--y"].map((name) => parseFloat(style.getPropertyValue(name)) / 100);
    return { x, y };
}

// The CSS keys hold the scene: place, turn, delay, colours and icon of each key.
function readKeys(field) {
    return [...field.querySelectorAll(".sx-key")].map((key, index) => {
        const style = getComputedStyle(key);
        return {
            element: key,
            icon: key.dataset.keyIcon,
            cell: index,
            ...readPlace(style),
            turn: parseFloat(key.style.getPropertyValue("--turn")),
            delay: parseFloat(key.style.getPropertyValue("--delay")),
            light: parseColour(style.getPropertyValue("--key-start")),
            deep: parseColour(style.getPropertyValue("--key-end")),
            clear: key.classList.contains("sx-key--sage") ? 1 : 0,
            feature: key.dataset.feature,
            lift: 0,
            glow: 1,
        };
    });
}

async function svgImage(markup) {
    const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml" }));
    const image = new Image();
    image.src = url;
    await image.decode();
    URL.revokeObjectURL(url);
    return image;
}

// One canvas holding every icon, white with a glow, Sage's mark in its own colours.
async function iconAtlas(keys) {
    const response = await fetch(SPRITE);
    if (!response.ok) throw new Error(`Could not load the app's icons from ${SPRITE}: ${response.status}`);
    const sprite = new DOMParser().parseFromString(await response.text(), "image/svg+xml");
    const sageDefs = document.querySelector(".sg-defs defs").outerHTML;

    const rows = Math.ceil(keys.length / ATLAS_COLUMNS);
    const atlas = document.createElement("canvas");
    atlas.width = ATLAS_CELL * ATLAS_COLUMNS;
    atlas.height = ATLAS_CELL * rows;
    const context = atlas.getContext("2d");

    for (const key of keys) {
        let markup;
        if (key.icon === "sage") {
            markup = `<svg xmlns="http://www.w3.org/2000/svg" width="${ATLAS_CELL}" height="${ATLAS_CELL}" viewBox="0 0 100 100">${sageDefs}<use href="#sg-mark" x="4" y="4" width="92" height="92"/></svg>`;
        } else {
            const symbol = sprite.getElementById(key.icon);
            const shapes = [...symbol.children].map((child) => {
                const copy = child.cloneNode(true);
                for (const shape of [copy, ...copy.querySelectorAll("*")]) shape.removeAttribute("vector-effect");
                return new XMLSerializer().serializeToString(copy);
            });
            markup = `<svg xmlns="http://www.w3.org/2000/svg" width="${ATLAS_CELL}" height="${ATLAS_CELL}" viewBox="${symbol.getAttribute("viewBox")}" fill="${symbol.getAttribute("fill") ?? "none"}" color="#ffffff" style="color:#ffffff">${shapes.join("")}</svg>`;
        }
        const image = await svgImage(markup);
        const left = (key.cell % ATLAS_COLUMNS) * ATLAS_CELL;
        const top = Math.floor(key.cell / ATLAS_COLUMNS) * ATLAS_CELL;
        const size = key.icon === "sage" ? ATLAS_CELL : ATLAS_CELL * 0.46;
        const inset = (ATLAS_CELL - size) / 2;
        if (key.icon !== "sage") {
            context.shadowColor = "rgba(255, 255, 255, 0.9)";
            context.shadowBlur = 22;
            context.drawImage(image, left + inset, top + inset, size, size);
            context.shadowBlur = 0;
        }
        context.drawImage(image, left + inset, top + inset, size, size);
        key.atlasCell = [left / atlas.width, top / atlas.height, ATLAS_CELL / atlas.width, ATLAS_CELL / atlas.height];
    }
    return atlas;
}

// Where a key's centre falls on the canvas, in CSS pixels, and how far its face reaches.
function onScreen(point, projection, canvas) {
    const [x, y, z] = point;
    const clip = [0, 1, 3].map((row) => projection[row] * x + projection[4 + row] * y + projection[8 + row] * z + projection[12 + row]);
    return {
        x: ((clip[0] / clip[2] + 1) / 2) * canvas.clientWidth,
        y: ((1 - clip[1] / clip[2]) / 2) * canvas.clientHeight,
    };
}

export async function initKeysGl(field, features) {
    const canvas = document.createElement("canvas");
    canvas.className = "sx-gl";
    const gl = createContext(canvas, BUFFERS);
    if (!gl) return;

    const keys = readKeys(field);
    const atlas = await iconAtlas(keys);

    const block = roundedBlock();
    const keyShader = createProgram(gl, KEY_VERTEX, KEY_FRAGMENT);
    const keyVertices = gl.createVertexArray();
    gl.bindVertexArray(keyVertices);
    createBuffer(gl, keyShader.program, "aPosition", block.positions, 3);
    createBuffer(gl, keyShader.program, "aNormal", block.normals, 3);
    const vertexCount = block.positions.length / 3;

    const glowShader = createProgram(gl, GLOW_VERTEX, GLOW_FRAGMENT);
    const glowVertices = gl.createVertexArray();
    gl.bindVertexArray(glowVertices);
    createBuffer(gl, glowShader.program, "aCorner", new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2);

    const icons = createTexture(gl, atlas);

    field.append(canvas);
    field.dataset.gl = "on";

    let projection = mat4.identity();
    fitCanvas(canvas, gl, MOST_DENSITY, () => {
        projection = mat4.perspective(FIELD_OF_VIEW, canvas.width / canvas.height, 0.1, 60);
        for (const key of keys) Object.assign(key, readPlace(getComputedStyle(key.element)));
    });

    const lean = { x: 0, y: 0, targetX: 0, targetY: 0 };
    const card = field.parentElement;
    // With reduced motion the keys draw a frame only when asked, so a lit key comes forward
    // at once rather than easing.
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ease = still ? 1 : LIFT.ease;
    let lit = null;
    let places = [];
    let frames = null;
    features.onChange((feature) => {
        lit = feature;
        frames?.redraw();
    });

    // The key under the pointer, if any: the nearest drawn centre whose face it is over.
    const keyAt = (clientX, clientY) => {
        const box = canvas.getBoundingClientRect();
        const pointer = { x: clientX - box.left, y: clientY - box.top };
        let found = null;
        let nearest = Infinity;
        keys.forEach((key, index) => {
            const place = places[index];
            if (!place) return;
            const centre = onScreen(place.centre, projection, canvas);
            const edge = onScreen([place.centre[0] + place.scale, place.centre[1], place.centre[2]], projection, canvas);
            const reach = Math.abs(edge.x - centre.x) * 1.1;
            const distance = Math.hypot(pointer.x - centre.x, pointer.y - centre.y);
            if (distance < reach && distance < nearest) {
                nearest = distance;
                found = key;
            }
        });
        return found;
    };

    card.addEventListener("pointermove", (event) => {
        const box = card.getBoundingClientRect();
        lean.targetY = ((event.clientX - box.left) / box.width - 0.5) * LEAN;
        lean.targetX = ((event.clientY - box.top) / box.height - 0.5) * LEAN;
        // A finger moving here is scrolling the page; its tap lights a key, below.
        if (event.pointerType === "touch") return;
        // The entries light themselves; over them the keys are not looked for.
        if (event.target.closest(".sx-keys-copy")) return;
        // Only a key lights a feature; the space between keys leaves the light where it is.
        const key = keyAt(event.clientX, event.clientY);
        canvas.style.cursor = key ? "pointer" : "";
        if (key) features.light(key.feature);
    });
    card.addEventListener("pointerleave", () => {
        lean.targetX = 0;
        lean.targetY = 0;
    });
    canvas.addEventListener("click", (event) => {
        const key = keyAt(event.clientX, event.clientY);
        if (key) features.choose(key.feature);
    });

    const glowStrength = () => (document.documentElement.dataset.look === "dark" ? 0.55 : 0.3);
    const view = mat4.identity();

    // A key's place: its CSS position across the visible field at the keys' depth, nudged
    // so the CSS left/top corner becomes the key's centre, and a depth of its own.
    const placeKey = (key, seconds) => {
        const aspect = canvas.width / canvas.height;
        const halfHeight = Math.tan(FIELD_OF_VIEW / 2) * DEPTH;
        const halfWidth = halfHeight * aspect;
        const scale = keyScale(canvas);
        const size = scale * 1.15;
        const z = -DEPTH + Math.sin(key.cell * 2.3) * 1.4;
        // A key keeps far enough from the sides that it is whole even when lit, at its
        // largest and nearest.
        const reach = scale * (1 + LIFT.grow) * CORNER_REACH * (z / (z + LIFT.depth));
        const side = Math.max(0, halfWidth * (-z / DEPTH) - reach);
        const x = Math.min(side, Math.max(-side, (key.x * 2 - 1) * halfWidth + size));
        // The canvas runs on below the field to hold the lower row's glows (showcase.css).
        const down = key.y * (field.clientHeight / canvas.clientHeight);
        const y = (1 - down * 2) * halfHeight - size;
        const bob = Math.sin((seconds - key.delay) * 0.9) * 0.12;
        const sway = Math.sin((seconds - key.delay) * 0.45) * 5;
        const facing = 1 - LIFT.face * key.lift;
        const grown = scale * (1 + LIFT.grow * key.lift);
        // Coming nearer would also carry a key outward from the middle of the screen, so it
        // is drawn in by as much and grows where it stands.
        const depth = z + LIFT.depth * key.lift;
        const inward = depth / z;
        const centre = [x * inward, (y + bob) * inward, depth];
        return {
            at: mat4.translation(...centre),
            turn: mat4.compose(
                mat4.rotationX(toRadians((18 + lean.x) * facing)),
                mat4.rotationY(toRadians((-14 + lean.y + sway) * facing)),
                mat4.rotationZ(toRadians(-key.turn * facing)),
                mat4.scaling(grown, grown, grown),
            ),
            centre,
            scale: grown,
        };
    };

    const draw = (seconds) => {
        lean.x += (lean.targetX - lean.x) * 0.08;
        lean.y += (lean.targetY - lean.y) * 0.08;

        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        for (const key of keys) {
            const isLit = key.feature === lit;
            key.lift += ((isLit ? 1 : 0) - key.lift) * ease;
            key.glow += ((isLit ? 1 + LIFT.glow : lit ? LIFT.rest : 1) - key.glow) * ease;
        }
        places = keys.map((key) => placeKey(key, seconds));

        // The glows first, behind everything, without writing depth.
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(glowShader.program);
        gl.bindVertexArray(glowVertices);
        gl.uniformMatrix4fv(glowShader.uniforms.uView, false, view);
        gl.uniformMatrix4fv(glowShader.uniforms.uProjection, false, projection);
        keys.forEach((key, index) => {
            gl.uniform1f(glowShader.uniforms.uStrength, glowStrength() * key.glow);
            const { scale } = places[index];
            const behind = mat4.compose(places[index].at, mat4.translation(0, -0.2, -0.8), mat4.scaling(scale, scale, 1));
            gl.uniformMatrix4fv(glowShader.uniforms.uModel, false, behind);
            gl.uniform3fv(glowShader.uniforms.uColorLight, key.light);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        });

        gl.disable(gl.BLEND);
        gl.enable(gl.DEPTH_TEST);
        gl.enable(gl.CULL_FACE);
        gl.useProgram(keyShader.program);
        gl.bindVertexArray(keyVertices);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, icons);
        gl.uniform1i(keyShader.uniforms.uIcons, 0);
        gl.uniformMatrix4fv(keyShader.uniforms.uView, false, view);
        gl.uniformMatrix4fv(keyShader.uniforms.uProjection, false, projection);
        keys.forEach((key, index) => {
            gl.uniformMatrix4fv(keyShader.uniforms.uModel, false, mat4.multiply(places[index].at, places[index].turn));
            gl.uniform3fv(keyShader.uniforms.uColorLight, key.light);
            gl.uniform3fv(keyShader.uniforms.uColorDeep, key.deep);
            gl.uniform4fv(keyShader.uniforms.uCell, key.atlasCell);
            gl.uniform1f(keyShader.uniforms.uClear, key.clear);
            gl.drawArrays(gl.TRIANGLES, 0, vertexCount);
        });
        gl.disable(gl.CULL_FACE);
    };

    frames = runFrames(field, draw);
}
