// A drawn mouse for a window that plays itself. It travels as a hand moves one, in a slight
// curve that starts fast, slows into its target and now and then runs a little past it. What
// lies under it answers as it would to the visitor's own mouse: rows and buttons take their
// hover and press styles through data-pointed and data-pressed (editor-hero/app-window.css).
const SVG = "http://www.w3.org/2000/svg";

// The shapes a Mac shows over this window: the black arrow, the white hand over anything that
// can be pressed, and the bar over words. hot is the point of each that does the pointing;
// strokes are laid in order, each a path with its fill, its line and the line's width.
const HAND = "M6 14V4A2 2 0 0 1 10 4V9A2 2 0 0 1 14 9V10A2 2 0 0 1 18 10V11A2 2 0 0 1 22 11V14A8 8 0 0 1 14 22H12C9.2 22 7.5 21.1 6 19.7L2.4 16.1A2 2 0 0 1 5.2 13.2Z";
const BAR = "M2.5 1.5C4.5 1.5 6 2.3 6 4V18C6 19.7 4.5 20.5 2.5 20.5M9.5 1.5C7.5 1.5 6 2.3 6 4M9.5 20.5C7.5 20.5 6 19.7 6 18";
const SHAPES = {
    arrow: { width: 18, height: 25, hot: [2, 2], strokes: [["M2 2V19L6.1 15.2L8.9 21.8L11.9 20.5L9.2 14.1H14.8Z", "#111", "#fff", 1.5]] },
    hand: { width: 24, height: 24, hot: [8, 3], strokes: [[HAND, "#fff", "#111", 1.4], ["M10 9V12.5M14 10V12.5M18 11V12.5", "none", "#111", 1.2]] },
    text: { width: 12, height: 22, hot: [6, 11], strokes: [[BAR, "none", "#fff", 3.2], [BAR, "none", "#111", 1.3]] },
};

const PRESSABLE = "button, .app-row, .app-menu-item, .app-darkmenu-row, .app-iconbox, .app-continue, .app-pinned";
const TYPED_IN = ".app-prose, .app-title";
// The menus and cards that open over the words, where the mouse is an arrow again.
const OVER_WORDS = ".app-menu, .app-bubble, .app-darkmenu, .app-rewrite";
const LONG_MOVE = 260;

const between = (least, most) => least + Math.random() * (most - least);

// Most of the way is covered early and the last of it slowly, as an aimed movement is.
const aimed = (t) => {
    const u = 1 - (1 - t) ** 1.5;
    return u * u * u * (u * (u * 6 - 15) + 10);
};

function drawShape(name) {
    const { width, height, hot, strokes } = SHAPES[name];
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("width", width);
    svg.setAttribute("height", height);
    svg.dataset.shape = name;
    svg.style.left = `${-hot[0]}px`;
    svg.style.top = `${-hot[1]}px`;
    svg.style.transformOrigin = `${hot[0]}px ${hot[1]}px`;
    for (const [path, fill, stroke, strokeWidth] of strokes) {
        const shape = document.createElementNS(SVG, "path");
        shape.setAttribute("d", path);
        shape.setAttribute("fill", fill);
        shape.setAttribute("stroke", stroke);
        shape.setAttribute("stroke-width", strokeWidth);
        shape.setAttribute("stroke-linejoin", "round");
        shape.setAttribute("stroke-linecap", "round");
        svg.append(shape);
    }
    return svg;
}

// layer is the box the mouse moves in, app the window that answers it. tick waits for the next
// frame and gives the milliseconds since the last; it may hold or throw, so the player owns
// pausing.
export function createPointer({ layer, app, tick, onMove }) {
    const element = document.createElement("div");
    element.className = "sx-pointer";
    element.setAttribute("aria-hidden", "true");
    element.append(...Object.keys(SHAPES).map(drawShape));
    layer.append(element);

    let x = layer.clientWidth * 0.72;
    let y = layer.clientHeight * 0.82;
    let pointed = new Set();

    const onPage = () => {
        const box = layer.getBoundingClientRect();
        return { x: box.left + x, y: box.top + y };
    };
    const inLayer = (point) => {
        const box = layer.getBoundingClientRect();
        return { x: point.x - box.left, y: point.y - box.top };
    };

    const point = (under) => {
        const now = new Set();
        for (let node = under; node && node !== app; node = node.parentElement) now.add(node);
        for (const node of pointed) if (!now.has(node)) node.removeAttribute("data-pointed");
        for (const node of now) if (!pointed.has(node)) node.setAttribute("data-pointed", "");
        pointed = now;
    };

    const shapeOver = (under) => {
        const control = under?.closest(PRESSABLE);
        if (control && !control.disabled) return "hand";
        return under?.closest(TYPED_IN) && !under.closest(OVER_WORDS) ? "text" : "arrow";
    };

    // What is under the mouse can change without it moving, as when a menu opens.
    const look = () => {
        const { x: pageX, y: pageY } = onPage();
        const found = document.elementFromPoint(pageX, pageY);
        const under = found && app.contains(found) ? found : null;
        point(under);
        element.dataset.over = shapeOver(under);
        onMove(pageX, pageY);
    };

    const place = (to) => {
        x = to.x;
        y = to.y;
        element.style.transform = `translate(${x}px, ${y}px)`;
        look();
    };

    // One leg of a movement. The target is asked for again on every frame, since the page
    // under the mouse may scroll or the window change size on the way.
    const glide = async (targetNow, milliseconds, bend) => {
        const from = { x, y };
        let spent = 0;
        while (spent < milliseconds) {
            spent += await tick();
            const along = aimed(Math.min(1, spent / milliseconds));
            const to = inLayer(targetNow());
            const side = Math.sin(along * Math.PI) * bend;
            const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
            place({
                x: from.x + (to.x - from.x) * along - ((to.y - from.y) / length) * side,
                y: from.y + (to.y - from.y) * along + ((to.x - from.x) / length) * side,
            });
        }
    };

    const travel = async (targetNow, pace = 1) => {
        const to = inLayer(targetNow());
        const distance = Math.hypot(to.x - x, to.y - y);
        if (distance < 2) return;
        const milliseconds = (200 + 165 * Math.log2(distance / 60 + 1)) * pace;
        const bend = distance * between(-0.09, 0.09);
        if (distance < LONG_MOVE || Math.random() < 0.4) {
            await glide(targetNow, milliseconds, bend);
            return;
        }
        const past = between(0.015, 0.03);
        const start = { x, y };
        const overshot = () => {
            const aim = targetNow();
            const end = inLayer(aim);
            return { x: aim.x + (end.x - start.x) * past, y: aim.y + (end.y - start.y) * past };
        };
        await glide(overshot, milliseconds, bend);
        await glide(targetNow, 130, 0);
    };

    // Where a person would land on an element: near the middle of a small one, toward the
    // label's end of a wide one, and never twice on the same spot.
    const spotOn = (target) => {
        const across = between(0.35, 0.6);
        const down = between(0.4, 0.62);
        return () => {
            const box = target.getBoundingClientRect();
            return { x: box.left + Math.min(box.width * across, 110), y: box.top + box.height * down };
        };
    };

    return {
        show(isShown) {
            element.toggleAttribute("data-shown", isShown);
            if (isShown) place({ x, y });
        },
        look,
        travel,
        to: (target) => travel(spotOn(target)),
        // A hand does not hold a mouse dead still while its owner reads.
        drift: () => {
            const { x: pageX, y: pageY } = onPage();
            const to = { x: pageX + between(14, 46), y: pageY + between(10, 38) };
            return glide(() => to, between(700, 1100), between(-4, 4));
        },
        hold(isHeld, target) {
            element.toggleAttribute("data-held", isHeld);
            target?.toggleAttribute("data-pressed", isHeld);
        },
        rest() {
            element.removeAttribute("data-held");
            point(null);
        },
    };
}
