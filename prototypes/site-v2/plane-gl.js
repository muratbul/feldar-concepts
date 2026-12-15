// The plane in WebGL: a screen of the app drawn as Linear draws the tiles of "The new
// Linear", in its dark colours, laid back and turned on a steep angle with no perspective,
// cropped close so it fills the screen, and lit by a soft spotlight that leaves the screen's
// edges and the statement over it in the dark. The page slides a little along its own
// columns as the screen scrolls by, and a band of light crosses it.
//
// The screen is a story's Canvas board (canvas-scene.js). ?plane=library shows the Library
// instead, alive (library-scene.js): it plays its evening while the screen is in view and the
// visitor has not paused it. The plane is drawn only when the page scrolls or the picture
// changes. Where WebGL2 is missing the CSS plane under it stays.
import { createBuffer, createContext, createProgram, createTexture, drawOnDemand, fitCanvas, mat4, toRadians, updateTextureRegions } from "./gl.js";
import { createCanvasScene, LINK_SECONDS } from "./canvas-scene.js";
import { createLibraryScene } from "./library-scene.js";
import { mapPage } from "./page-map.js";

// One flat quad with corners rounded in the shader: no multisampling or depth to pay for.
const BUFFERS = { antialias: false, depth: false };
const MOST_DENSITY = 1.5;
const CAPTURE_ASPECT = 1.6;
// The flat camera's view of the scene, in front of the page and behind it.
const VIEW_DEPTH = 20;
// The page is sized to the screen's height on a wide screen. On a narrower one it shrinks
// with the screen's shape, but only by the square root of it, so a phone sees a closer crop
// with words it can read, not the whole Library at a size too small to make out, and not at
// all past a square. The pin point rises by the same amount, so a tall screen has no empty
// band under the statement.
const WIDE_ASPECT = 1.6;
const SQUARE_ASPECT = 1;
// The map of page and surfaces is read again once the Library has kept still this long.
const MAP_SETTLE_MS = 150;

// Measured from Linear's tiles: their rows rise about 18 degrees and their columns fall
// about 48, the same in every part of the picture, which a page laid back 53 degrees and
// turned 28 gives under a camera without perspective. Angles are in degrees. Sizes are in
// screen heights. ?tune on the showcase opens a panel that edits a copy of these.
export const SUBJECT = new URLSearchParams(location.search).get("plane") === "library" ? "library" : "canvas";

const LIBRARY = Object.freeze({
    tilt: 53,
    turn: 28,
    // How wide the page is drawn, before it is laid back, in screen heights on a wide screen.
    // At 2 the Library's 2000 pixel picture is drawn at about its own size, so its words stay
    // sharp, and the crop takes in the sidebar, the pinned books and Continue writing.
    pageWidth: 2,
    // The screen point the page is pinned at, from -1 (left, bottom) to 1 (right, top), and
    // the point of the page pinned there, from 0 to 1 across and down the Library, as the
    // screen enters at the bottom and as it leaves at the top.
    anchorX: 0.38,
    anchorY: -0.25,
    enter: Object.freeze({ across: 0.42, down: 0.48 }),
    leave: Object.freeze({ across: 0.42, down: 0.4 }),
    // The spotlight: its centre on the screen as shares of the width and the height from the
    // top left, its reach as a share of the screen's diagonal, where it is full and where it
    // has gone, and how bright the page is at its centre.
    light: Object.freeze({ x: 0.6, y: 0.6, full: 0.2, gone: 0.7, strength: 1 }),
    // 1 draws the app in dark colours, as Linear shows its own, on the dark look; 0 keeps the
    // app's light page, as the light look does.
    dark: 1,
});

// The Canvas board, pinned at Nell Ashby's card, the one the others are joined to.
const CANVAS = Object.freeze({
    ...LIBRARY,
    pageWidth: 2,
    anchorX: 0.38,
    anchorY: -0.25,
    enter: Object.freeze({ across: 0.5, down: 0.46 }),
    leave: Object.freeze({ across: 0.5, down: 0.38 }),
});

export const PLACEMENT = SUBJECT === "library" ? LIBRARY : CANVAS;

const VERTEX = `#version 300 es
in vec2 aPosition;
uniform mat4 uModel;
uniform mat4 uProjection;
uniform vec2 uSize;
out vec2 vUv;
void main() {
    vUv = vec2(aPosition.x, -aPosition.y);
    gl_Position = uProjection * uModel * vec4(aPosition * uSize, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uCapture;
uniform sampler2D uPageMap;
uniform vec2 uResolution;
uniform float uProgress;
uniform float uDark;
uniform vec4 uLight;
uniform float uStrength;
out vec4 outColor;

float hash(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

// The page's outline, its corners rounded as the app's window is. The plane is drawn
// without multisampling, so the outline smooths its own edge: it fades over the last pixel
// inside it, a pixel measured on screen (fwidth), since at this angle one screen pixel can
// span many of the page's.
float outline(vec2 uv) {
    vec2 size = vec2(${CAPTURE_ASPECT.toFixed(2)}, 1.0);
    vec2 p = (uv - 0.5) * size;
    vec2 q = abs(p) - (size * 0.5 - 0.02);
    float distance = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.02;
    float pixel = fwidth(distance);
    return 1.0 - smoothstep(-pixel, 0.0, distance);
}

const vec3 DARK_PAGE = vec3(0.055, 0.058, 0.066);
const float SURFACE_DIM = 0.88;

// Greys turn over, but not evenly. The lightest, the white page and the near white sidebar,
// stay in order, so the page stays a step above the sidebar as a raised surface does on a
// dark screen. The light greys of borders and rules come up quickly, so they still show.
// A colour keeps its tint as its lightness turns over. Pale tints, such as a note card's
// cream or a chosen card's blue, are a small step from white, so theirs is raised to show
// on the dark; a line's blue is strong already and only goes lighter.
vec3 turnOver(vec3 c) {
    float lightness = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float surface = mix(0.0, 0.03, smoothstep(0.94, 1.0, lightness));
    float ink = pow(max(0.94 - lightness, 0.0) / 0.94, 0.7) * 0.86;
    vec3 tint = (c - lightness) * mix(0.9, 1.8, smoothstep(0.7, 0.95, lightness));
    return max(DARK_PAGE + vec3(surface + ink) + tint, 0.0);
}

// The app's light page in dark colours (page-map.js). On the page its greys turn over, so
// the white page goes near black and the dark words go light; shadows go darker than the
// page. The book covers and pinned cards keep their colours and their words, a little
// dimmed. Where a surface's edge blends with the light page, the map says how much of the
// point is page, so the page's share is taken out and laid back in dark, leaving no light
// rim round a card.
vec3 inDark(vec3 c) {
    vec2 map = texture(uPageMap, vUv).rg;
    float page = map.r;
    vec3 edge = max(c - vec3(page), 0.0) * SURFACE_DIM + page * DARK_PAGE;
    vec3 onPage = mix(turnOver(c), DARK_PAGE * 0.55, map.g / max(page, 0.001));
    return mix(edge, onPage, smoothstep(0.85, 0.99, page));
}

void main() {
    vec4 capture = texture(uCapture, vUv);
    vec3 color = mix(capture.rgb, inDark(capture.rgb), uDark);

    // A band of light crossing the page as it scrolls by.
    float band = smoothstep(0.12, 0.0, abs(fract(vUv.y * 0.6 + vUv.x * 0.25 - uProgress * 1.2) - 0.5));
    color += band * 0.035;

    // The spotlight, measured on the screen so it stays where it is while the page moves
    // under it. Out of it the page goes to the section's own ground, not to black.
    vec2 screen = gl_FragCoord.xy / uResolution;
    float reach = distance(vec2(screen.x, 1.0 - screen.y) * uResolution, uLight.xy * uResolution) / length(uResolution);
    float lit = 1.0 - smoothstep(uLight.z, uLight.w, reach);
    color *= mix(mix(1.0, 0.55, uDark), 1.0, lit) * uStrength;

    float alpha = capture.a * outline(vUv) * lit;
    color += (hash(gl_FragCoord.xy) - 0.5) * 0.025;
    outColor = vec4(color * alpha, alpha);
}`;

const mix = (from, to, amount) => from + (to - from) * amount;
const ease = (amount) => amount * amount * (3 - 2 * amount);

// How far the screen has travelled up through the window, 0 entering, 1 leaving.
function scrollProgress(element) {
    const box = element.getBoundingClientRect();
    const travel = window.innerHeight + box.height;
    return Math.min(1, Math.max(0, (window.innerHeight - box.top) / travel));
}

// Plays the Library's evening on a clock that runs only while the screen is in view, the
// tab is visible and the visitor has not paused it; each frame uploads only what changed.
// Motion that starts by itself and runs past five seconds needs a way to stop it, so the
// screen carries a pause button, as Rex's does.
function playStory({ section, library, gl, texture, redraw, button, playing: startPlaying, onChange }) {
    let playing = startPlaying;
    let onScreen = false;
    let seconds = 0;
    let last = 0;
    let frame = 0;

    const showButton = () => {
        button.setAttribute("aria-label", playing ? "Pause the Library" : "Play the Library");
        button.dataset.state = playing ? "playing" : "paused";
    };

    const schedule = () => {
        if (frame) return;
        if (playing && onScreen && document.visibilityState === "visible") {
            frame = requestAnimationFrame(tick);
            return;
        }
        last = 0;
    };

    const tick = (time) => {
        frame = 0;
        if (last) seconds += Math.min(0.1, (time - last) / 1000);
        last = time;
        const regions = library.draw(seconds);
        if (regions.length) {
            updateTextureRegions(gl, texture, library.canvas, regions);
            onChange();
            redraw();
        }
        schedule();
    };

    new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
        schedule();
    }).observe(section);
    document.addEventListener("visibilitychange", schedule);
    button.addEventListener("click", () => {
        playing = !playing;
        showButton();
        schedule();
    });
    button.hidden = false;
    showButton();
}

// Plays the Canvas's link each time the screen arrives, from the start: it is over in about
// two seconds, so it needs no pause. Once the screen has gone it is set back, ready to play
// again. With reduced motion asked for, the link is simply there.
function playOnArrival({ section, scene: picture, gl, texture, redraw, still, seconds }) {
    const show = (time) => {
        const regions = picture.draw(time);
        if (!regions.length) return;
        updateTextureRegions(gl, texture, picture.canvas, regions);
        redraw();
    };
    if (still) {
        show(seconds);
        return;
    }
    let frame = 0;
    let start = 0;
    const tick = (time) => {
        start ||= time;
        const elapsed = (time - start) / 1000;
        show(elapsed);
        frame = elapsed < seconds ? requestAnimationFrame(tick) : 0;
    };
    new IntersectionObserver(([entry]) => {
        cancelAnimationFrame(frame);
        frame = 0;
        start = 0;
        if (entry.isIntersecting) frame = requestAnimationFrame(tick);
        else show(0);
    }, { threshold: 0.5 }).observe(section);
}

// Draws the Library plane in the scene and hands back its placement, a copy of PLACEMENT the
// tuning panel may change, with redraw to show a change and hold to fix the scroll lean
// (0 entering, 1 leaving; null follows the scroll again).
function wholePage() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d");
    context.fillStyle = "#f00";
    context.fillRect(0, 0, 1, 1);
    return canvas;
}

export async function initPlaneGl(scene, pauseButton) {
    const canvas = document.createElement("canvas");
    canvas.className = "sx-gl";
    const gl = createContext(canvas, BUFFERS);
    if (!gl) return;

    const library = SUBJECT === "library" ? await createLibraryScene() : await createCanvasScene();
    const { program, uniforms } = createProgram(gl, VERTEX, FRAGMENT);
    const corners = new Float32Array([0, 0, 1, 0, 0, -1, 1, -1]);
    const vertexArray = gl.createVertexArray();
    gl.bindVertexArray(vertexArray);
    createBuffer(gl, program, "aPosition", corners, 2);
    const texture = createTexture(gl, library.canvas);
    // A screen with no pictures on it, as the Canvas is, is all page.
    const pageMap = createTexture(gl, library.allPage ? wholePage() : mapPage(library.canvas));

    scene.append(canvas);
    scene.dataset.gl = "on";

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const section = scene.closest("section");

    const placement = structuredClone(PLACEMENT);
    if (document.documentElement.dataset.look !== "dark") placement.dark = 0;
    let held = null;

    // A resize clears the canvas, so it draws again.
    let redraw = () => {};
    fitCanvas(canvas, gl, MOST_DENSITY, () => redraw());

    const draw = () => {
        const { enter, leave, light } = placement;
        const progress = held ?? (still ? 0.5 : ease(scrollProgress(section)));
        const aspect = canvas.width / canvas.height;
        // The screen is two units high, from -1 at the bottom to 1 at the top.
        const projection = mat4.orthographic(-aspect, aspect, -1, 1, -VIEW_DEPTH, VIEW_DEPTH);
        const narrow = Math.sqrt(Math.min(1, Math.max(aspect, SQUARE_ASPECT) / WIDE_ASPECT));
        const width = placement.pageWidth * 2 * narrow;
        const height = width / CAPTURE_ASPECT;
        const across = mix(enter.across, leave.across, progress);
        const down = mix(enter.down, leave.down, progress);

        // The pinned point of the page goes to the pinned point of the screen: the page is
        // moved so that point is at the origin, turned in its own plane, then laid back.
        const model = mat4.compose(
            mat4.translation(placement.anchorX * aspect, placement.anchorY * narrow, 0),
            mat4.rotationX(-toRadians(placement.tilt)),
            mat4.rotationZ(toRadians(placement.turn)),
            mat4.translation(-across * width, down * height, 0),
        );

        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(program);
        gl.bindVertexArray(vertexArray);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.uniform1i(uniforms.uCapture, 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, pageMap);
        gl.uniform1i(uniforms.uPageMap, 1);
        gl.uniformMatrix4fv(uniforms.uModel, false, model);
        gl.uniformMatrix4fv(uniforms.uProjection, false, projection);
        gl.uniform2f(uniforms.uResolution, canvas.width, canvas.height);
        gl.uniform1f(uniforms.uProgress, progress);
        gl.uniform2f(uniforms.uSize, width, height);
        gl.uniform1f(uniforms.uDark, placement.dark);
        gl.uniform4f(uniforms.uLight, light.x, light.y, light.full, light.gone);
        gl.uniform1f(uniforms.uStrength, light.strength);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    // With reduced motion asked for, the plane holds one lean and draws when the Library
    // changes or the screen resizes, and the Library waits until the visitor plays it.
    if (still) {
        redraw = draw;
        draw();
    } else {
        ({ redraw } = drawOnDemand(scene, draw));
    }
    // Covers move as the Library's evening plays, so the map of page and surfaces is read
    // again once the picture keeps still.
    let mapTimer = 0;
    const remap = () => {
        clearTimeout(mapTimer);
        mapTimer = setTimeout(() => {
            gl.bindTexture(gl.TEXTURE_2D, pageMap);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mapPage(library.canvas));
            gl.generateMipmap(gl.TEXTURE_2D);
            redraw();
        }, MAP_SETTLE_MS);
    };
    if (SUBJECT === "canvas") playOnArrival({ section, scene: library, gl, texture, redraw: () => redraw(), still, seconds: LINK_SECONDS });
    else playStory({ section, library, gl, texture, redraw: () => redraw(), button: pauseButton, playing: !still, onChange: remap });

    return {
        placement,
        redraw: () => redraw(),
        hold(progress) {
            held = progress;
            redraw();
        },
    };
}
