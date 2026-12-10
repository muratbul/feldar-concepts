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
const PLANE_WIDTH = 4.4;
const FIELD_OF_VIEW = toRadians(30);

// The plane's lean, from when the screen enters at the bottom to when it leaves at the top.
const ENTER = { tilt: 62, turn: -18, rise: -0.35 };
const LEAVE = { tilt: 46, turn: -11, rise: 0.25 };

const VERTEX = `#version 300 es
in vec2 aPosition;
uniform mat4 uModel;
uniform mat4 uProjection;
out vec2 vUv;
out float vDepth;
void main() {
    vUv = vec2(aPosition.x, -aPosition.y);
    vec4 world = uModel * vec4(aPosition.x * ${PLANE_WIDTH.toFixed(2)}, aPosition.y * ${(PLANE_WIDTH / CAPTURE_ASPECT).toFixed(4)}, 0.0, 1.0);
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

    // The fade, in screen space as the CSS mask had it, and deeper parts of the page going
    // into the dark.
    vec2 screen = gl_FragCoord.xy / uResolution;
    float fade = smoothstep(0.0, 0.3, 1.0 - screen.y) * smoothstep(0.0, 0.24, screen.y);
    fade *= smoothstep(0.0, 0.12, screen.x) * smoothstep(0.0, 0.3, 1.0 - screen.x);
    fade *= 1.0 - smoothstep(4.6, 7.4, vDepth);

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

    // A resize clears the canvas, so it draws again once the new projection is set.
    let projection = mat4.identity();
    let redraw = () => {};
    fitCanvas(canvas, gl, MOST_DENSITY, () => {
        projection = mat4.perspective(FIELD_OF_VIEW, canvas.width / canvas.height, 0.1, 40);
        redraw();
    });

    const draw = () => {
        const progress = still ? 0.5 : ease(scrollProgress(section));
        const tilt = toRadians(mix(ENTER.tilt, LEAVE.tilt, progress));
        const turn = toRadians(mix(ENTER.turn, LEAVE.turn, progress));
        const rise = mix(ENTER.rise, LEAVE.rise, progress);
        const halfHeight = Math.tan(FIELD_OF_VIEW / 2) * 5;
        const halfWidth = halfHeight * (canvas.width / canvas.height);

        // The page's top left corner is the pivot, placed left of centre and a little low.
        const model = mat4.compose(
            mat4.translation(-halfWidth * 0.7, halfHeight * 0.22 + rise, -5),
            mat4.rotationZ(-turn),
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
}
