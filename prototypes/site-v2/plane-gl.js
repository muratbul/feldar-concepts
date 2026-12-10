// The Library plane in WebGL: Feldar's Library, alive (library-scene.js), on a plane laid
// back in perspective, fading into the screen on every side but the near one, with a band of
// light and a fine grain. It leans back and the band crosses it as the screen scrolls by.
// The Library plays its evening while the screen is in view and the visitor has not paused
// it; the plane is drawn only when the page scrolls or the Library changes. Where WebGL2 is
// missing the CSS plane under it stays.
import { createBuffer, createContext, createProgram, createTexture, drawOnDemand, fitCanvas, mat4, toRadians, updateTextureRegions } from "./gl.js";
import { createLibraryScene } from "./library-scene.js";

// One flat quad with corners rounded in the shader: no multisampling or depth to pay for.
const BUFFERS = { antialias: false, depth: false };
const MOST_DENSITY = 1.5;
const CAPTURE_ASPECT = 1.6;

// The camera stands this far from the page's near corner; the page's width sets its size.
const DEPTH = 4;
// On a screen narrower than a wide one the page shrinks with it, but only so far: a phone
// shows a closer crop of the near corner, large enough to read, rather than the whole page.
const WIDE_ASPECT = 1.7;
const LEAST_SHRINK = 0.65;

// The camera and the page: a page leaning gently back and away to the right, mostly facing
// the reader so nearly all of it can be read. Its top left corner starts high on the screen,
// in from the left edge, and settles lower as the section scrolls by; only the bottom runs
// off the screen.
// Angles are in degrees. ?tune on the showcase opens a panel that edits a copy of these.
export const PLACEMENT = Object.freeze({
    fieldOfView: 33,
    // How far the camera looks down on the page; below zero it looks up a little. It turns
    // only the page; the near corner keeps its place on the screen.
    lookDown: -4,
    pageWidth: 4.2,
    // The near corner's place across the screen, from -1 (left edge) to 1 (right edge).
    cornerX: -0.89,
    // The lean from when the screen enters at the bottom to when it leaves at the top: laid
    // back (tilt), swung away (swing), and the corner's height, from -1 (bottom) to 1 (top).
    enter: Object.freeze({ tilt: 17, swing: 28, rise: 0.5 }),
    leave: Object.freeze({ tilt: 24, swing: 22, rise: 0.34 }),
    // The page fades only where it goes away: over a band below the screen's top, where the
    // statement stands, and one inside its right edge, both as shares of the screen, and
    // into the distance, in the scene's depth. The near edge stays sharp and the screen's
    // bottom edge simply cuts it.
    fade: Object.freeze({ topFrom: 0.18, topTo: 0.36, right: 0.16, depthFrom: 8.8, depthTo: 11 }),
});

const VERTEX = `#version 300 es
in vec2 aPosition;
uniform mat4 uModel;
uniform mat4 uProjection;
uniform vec2 uSize;
out vec2 vUv;
out float vDepth;
void main() {
    vUv = vec2(aPosition.x, -aPosition.y);
    vec4 world = uModel * vec4(aPosition * uSize, 0.0, 1.0);
    vDepth = -world.z;
    gl_Position = uProjection * world;
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
in float vDepth;
uniform sampler2D uCapture;
uniform vec2 uResolution;
uniform float uProgress;
uniform float uBrightness;
uniform vec2 uFadeTop;
uniform float uFadeRight;
uniform vec2 uFadeDepth;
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

void main() {
    vec4 capture = texture(uCapture, vUv);
    vec3 color = capture.rgb * uBrightness;

    // A band of light crossing the page as it scrolls by, and the faint shading of a lit
    // surface.
    float band = smoothstep(0.12, 0.0, abs(fract(vUv.y * 0.6 + vUv.x * 0.25 - uProgress * 1.2) - 0.5));
    color += band * 0.05;
    color *= 0.9 + 0.1 * (1.0 - vUv.y);

    vec2 screen = gl_FragCoord.xy / uResolution;
    float fade = smoothstep(uFadeTop.x, uFadeTop.y, 1.0 - screen.y) * smoothstep(0.0, uFadeRight, 1.0 - screen.x);
    fade *= 1.0 - smoothstep(uFadeDepth.x, uFadeDepth.y, vDepth);

    float alpha = capture.a * fade * outline(vUv);
    color += (hash(gl_FragCoord.xy) - 0.5) * 0.03;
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
function playStory({ section, library, gl, texture, redraw, button, playing: startPlaying }) {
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

// Draws the Library plane in the scene and hands back its placement, a copy of PLACEMENT the
// tuning panel may change, with redraw to show a change and hold to fix the scroll lean
// (0 entering, 1 leaving; null follows the scroll again).
export async function initPlaneGl(scene, pauseButton) {
    const canvas = document.createElement("canvas");
    canvas.className = "sx-gl";
    const gl = createContext(canvas, BUFFERS);
    if (!gl) return;

    const library = await createLibraryScene();
    const { program, uniforms } = createProgram(gl, VERTEX, FRAGMENT);
    const corners = new Float32Array([0, 0, 1, 0, 0, -1, 1, -1]);
    const vertexArray = gl.createVertexArray();
    gl.bindVertexArray(vertexArray);
    createBuffer(gl, program, "aPosition", corners, 2);
    const texture = createTexture(gl, library.canvas);

    scene.append(canvas);
    scene.dataset.gl = "on";

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const section = scene.closest("section");

    const placement = structuredClone(PLACEMENT);
    let held = null;

    // A resize clears the canvas, so it draws again.
    let redraw = () => {};
    fitCanvas(canvas, gl, MOST_DENSITY, () => redraw());

    const draw = () => {
        const { enter, leave, fade } = placement;
        const progress = held ?? (still ? 0.5 : ease(scrollProgress(section)));
        const tilt = toRadians(mix(enter.tilt, leave.tilt, progress));
        const swing = toRadians(mix(enter.swing, leave.swing, progress));
        const rise = mix(enter.rise, leave.rise, progress);
        const aspect = canvas.width / canvas.height;
        const fieldOfView = toRadians(placement.fieldOfView);
        const halfHeight = Math.tan(fieldOfView / 2) * DEPTH;
        const halfWidth = halfHeight * aspect;
        const width = placement.pageWidth * Math.min(1, Math.max(LEAST_SHRINK, aspect / WIDE_ASPECT));
        const projection = mat4.perspective(fieldOfView, aspect, 0.1, 60);

        // The page's top left corner is the pivot: laid back about its top edge, swung away
        // to the right about the vertical through the corner, and seen from above.
        const model = mat4.compose(
            mat4.translation(placement.cornerX * halfWidth, rise * halfHeight, -DEPTH),
            mat4.rotationX(toRadians(placement.lookDown)),
            mat4.rotationY(swing),
            mat4.rotationX(-tilt),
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
        gl.uniformMatrix4fv(uniforms.uModel, false, model);
        gl.uniformMatrix4fv(uniforms.uProjection, false, projection);
        gl.uniform2f(uniforms.uResolution, canvas.width, canvas.height);
        gl.uniform1f(uniforms.uProgress, progress);
        gl.uniform2f(uniforms.uSize, width, width / CAPTURE_ASPECT);
        gl.uniform2f(uniforms.uFadeTop, fade.topFrom, fade.topTo);
        gl.uniform1f(uniforms.uFadeRight, fade.right);
        gl.uniform2f(uniforms.uFadeDepth, fade.depthFrom, fade.depthTo);
        gl.uniform1f(uniforms.uBrightness, document.documentElement.dataset.look === "dark" ? 0.93 : 1);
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
    playStory({ section, library, gl, texture, redraw: () => redraw(), button: pauseButton, playing: !still });

    return {
        placement,
        redraw: () => redraw(),
        hold(progress) {
            held = progress;
            redraw();
        },
    };
}
