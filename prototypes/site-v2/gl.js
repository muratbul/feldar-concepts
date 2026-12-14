// The little the page's WebGL scenes share: a WebGL2 context on a canvas that fills its box
// at a capped pixel density, shader programs, textures, column-major 4x4 matrices, a frame
// loop that runs only while its scene is on screen and the tab is visible, and drawing on
// demand for scenes that change only when the page moves. No library: the site keeps its
// dependencies to the few it already has.
//
// A canvas the size of a screen is costly in GPU memory: each multisampled colour and depth
// sample is four bytes, four samples a pixel. So each scene asks only for the buffers it
// needs: a flat textured plane needs neither multisampling nor depth.
export function createContext(canvas, { antialias, depth }) {
    return canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias, depth, stencil: false });
}

function compile(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(`Shader did not compile: ${gl.getShaderInfoLog(shader)}`);
    }
    return shader;
}

export function createProgram(gl, vertexSource, fragmentSource) {
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertexSource));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragmentSource));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(`Shader program did not link: ${gl.getProgramInfoLog(program)}`);
    }
    const uniforms = {};
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let index = 0; index < count; index += 1) {
        const { name } = gl.getActiveUniform(program, index);
        uniforms[name.replace(/\[0\]$/, "")] = gl.getUniformLocation(program, name);
    }
    return { program, uniforms };
}

export function createBuffer(gl, program, name, data, size) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
    return buffer;
}

// Uploads an image or canvas with mipmaps and, where the card offers it, anisotropic
// filtering, so text seen at a steep angle stays legible.
export function createTexture(gl, source) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const anisotropic = gl.getExtension("EXT_texture_filter_anisotropic");
    if (anisotropic) {
        const most = gl.getParameter(anisotropic.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
        gl.texParameterf(gl.TEXTURE_2D, anisotropic.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(16, most));
    }
    return texture;
}

// Uploads only the given regions of a changed source, then rebuilds the mipmaps, so a
// texture whose picture changes in places costs a fraction of a full upload.
export function updateTextureRegions(gl, texture, source, regions) {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, source.width);
    for (const { x, y, width, height } of regions) {
        gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x);
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, source);
    }
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    gl.generateMipmap(gl.TEXTURE_2D);
}

export async function loadImage(url) {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
}

// Keeps the canvas's drawing buffer at its box's size times the pixel density, capped at
// the scene's most, so a sharp screen does not draw more pixels than the scene shows.
export function fitCanvas(canvas, gl, mostDensity, onResize) {
    const fit = () => {
        const density = Math.min(window.devicePixelRatio || 1, mostDensity);
        const width = Math.round(canvas.clientWidth * density);
        const height = Math.round(canvas.clientHeight * density);
        if (canvas.width === width && canvas.height === height) return;
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
        onResize();
    };
    new ResizeObserver(fit).observe(canvas);
    fit();
}

// Calls draw(seconds) each frame while the element is on screen and the tab is visible.
// With reduced motion asked for, it draws one frame, and again only when asked to.
export function runFrames(element, draw) {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let onScreen = false;
    let frame = 0;

    const tick = (time) => {
        draw(time / 1000);
        frame = onScreen && document.visibilityState === "visible" ? requestAnimationFrame(tick) : 0;
    };
    const start = () => {
        if (!frame && onScreen && document.visibilityState === "visible") frame = requestAnimationFrame(tick);
    };

    if (still) {
        draw(0);
        return { redraw: () => draw(0) };
    }
    new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
        start();
    }).observe(element);
    document.addEventListener("visibilitychange", start);
    return { redraw: start };
}

// For a scene that changes only when the page moves: draws once now, then at most once a
// frame after a scroll or a resize while the element is on screen, and not at all between.
export function drawOnDemand(element, draw) {
    let onScreen = false;
    let frame = 0;

    const request = () => {
        if (frame || !onScreen) return;
        frame = requestAnimationFrame(() => {
            frame = 0;
            draw();
        });
    };

    new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
        request();
    }).observe(element);
    window.addEventListener("scroll", request, { passive: true });
    draw();
    return { redraw: request };
}

export const mat4 = {
    identity() {
        return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    },

    perspective(fieldOfView, aspect, near, far) {
        const f = 1 / Math.tan(fieldOfView / 2);
        const range = 1 / (near - far);
        return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * range, -1, 0, 0, 2 * far * near * range, 0]);
    },

    // A camera without perspective: what lies further off is drawn no smaller. The view runs
    // from left to right and bottom to top, and looks down the z axis.
    orthographic(left, right, bottom, top, near, far) {
        const width = right - left;
        const height = top - bottom;
        const depth = far - near;
        return new Float32Array([
            2 / width, 0, 0, 0,
            0, 2 / height, 0, 0,
            0, 0, -2 / depth, 0,
            -(right + left) / width, -(top + bottom) / height, -(far + near) / depth, 1,
        ]);
    },

    multiply(a, b) {
        const out = new Float32Array(16);
        for (let column = 0; column < 4; column += 1) {
            for (let row = 0; row < 4; row += 1) {
                let sum = 0;
                for (let k = 0; k < 4; k += 1) sum += a[k * 4 + row] * b[column * 4 + k];
                out[column * 4 + row] = sum;
            }
        }
        return out;
    },

    translation(x, y, z) {
        const out = mat4.identity();
        out[12] = x;
        out[13] = y;
        out[14] = z;
        return out;
    },

    scaling(x, y, z) {
        const out = mat4.identity();
        out[0] = x;
        out[5] = y;
        out[10] = z;
        return out;
    },

    rotationX(angle) {
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
    },

    rotationY(angle) {
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
    },

    rotationZ(angle) {
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    },

    // Applies the matrices right to left, as written: compose(a, b, c) is a * b * c.
    compose(...matrices) {
        return matrices.reduce((product, matrix) => mat4.multiply(product, matrix));
    },
};

export const toRadians = (degrees) => (degrees * Math.PI) / 180;
