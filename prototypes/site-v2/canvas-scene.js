// The Canvas the plane shows: the production capture of a story's Canvas board, with the
// box for describing a change to a card taken out, so the board's cards and the lines that
// join them are all the plane carries. The box is covered with empty board copied from its
// left, moved by a whole number of the board's dots so the dots line up.
//
// The board's seven links draw themselves, one after another, as if the writer were joining
// the cards: first the four from Nell Ashby, the card the story turns on, then the three
// between the others. Each link's line and label are covered with empty board copied from
// a whole number of dots away; draw() lays each line back from one card to the other, a dot
// leading it as a link being made does, and then lets its label in.
const CAPTURE = new URL("../../assets/product/canvas-board-2000.webp", import.meta.url).href;

// In the 2,000px capture the board's dots are 43.75px apart, so four of them make 175px, a
// whole number of pixels to move a copy by.
const DOTS = 175;
// The change box and its shadow, and the empty board to its left that covers it.
const BOX = { x: 615, y: 965, width: 840, height: 268 };
const EMPTY_FROM = 90;

const BLUE = "rgb(61 96 173)";
const GREY = "rgb(185 185 185)";

// Each link as measured in the capture: where its line leaves one card and meets the other,
// how far either side of the line to cover, the label over it (its words, measured, and a
// few pixels round them), and how far away, in dots,
// the empty board that covers it lies. Times are seconds after the screen arrives.
const LINKS = [
    { name: "Comes home", from: [985.5, 387], to: [985.5, 322], side: 6, label: [923, 330, 125, 21], shift: [-1, 0], colour: BLUE, start: 0.6 },
    { name: "Her father", from: [764, 406], to: [547, 306], side: 7, label: [609, 330, 97, 21], shift: [0, -1], colour: BLUE, start: 1.05 },
    { name: "Keeps it", from: [763, 509.5], to: [548, 509.5], side: 7, label: [619, 482, 79, 22], shift: [0, 1], colour: BLUE, start: 1.5 },
    { name: "Asks him", from: [985.5, 630], to: [985.5, 695], side: 6, label: [941, 634, 88, 21], shift: [-3, 0], colour: BLUE, start: 1.95 },
    { name: "Ashby's Orchard to Wassail night", from: [1204, 204], to: [1425, 204], side: 6, shift: [-1, 3], colour: GREY, start: 2.55 },
    { name: "The ledger to Payments to M.P.", from: [329.5, 627], to: [329.5, 697], side: 6, shift: [-1, 0], colour: GREY, start: 2.9 },
    { name: "Daniel Pryce to Agnes Pryce", from: [1205, 712], to: [1424, 611], side: 9, shift: [0, 1], colour: GREY, start: 3.25 },
];
const DRAWING = 0.9;
const LABEL_IN = 0.35;
export const LINK_SECONDS = Math.max(...LINKS.map((link) => link.start)) + DRAWING + LABEL_IN;

function easeInOut(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

function clamp(value) {
    return Math.min(1, Math.max(0, value));
}

// The band either side of a line from a to b, as a path.
function band(context, a, b, side) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = (-(b[1] - a[1]) / length) * side;
    const ny = ((b[0] - a[0]) / length) * side;
    context.moveTo(a[0] + nx, a[1] + ny);
    context.lineTo(b[0] + nx, b[1] + ny);
    context.lineTo(b[0] - nx, b[1] - ny);
    context.lineTo(a[0] - nx, a[1] - ny);
    context.closePath();
}

// The area a link may change, the band and the label together, in whole pixels.
function area({ from, to, side, label }) {
    const xs = [from[0] - side, from[0] + side, to[0] - side, to[0] + side];
    const ys = [from[1] - side, from[1] + side, to[1] - side, to[1] + side];
    if (label) {
        xs.push(label[0], label[0] + label[2]);
        ys.push(label[1], label[1] + label[3]);
    }
    const x = Math.floor(Math.min(...xs));
    const y = Math.floor(Math.min(...ys));
    return { x, y, width: Math.ceil(Math.max(...xs)) - x, height: Math.ceil(Math.max(...ys)) - y };
}

export async function createCanvasScene() {
    const picture = new Image();
    picture.src = CAPTURE;
    await picture.decode();

    const canvas = document.createElement("canvas");
    canvas.width = picture.naturalWidth;
    canvas.height = picture.naturalHeight;
    const context = canvas.getContext("2d");
    context.drawImage(picture, 0, 0);

    // Each copy is the widest run of empty board that is a whole number of dots and still
    // starts right of the sidebar, moved right by a whole number of dots.
    for (let x = BOX.x; x < BOX.x + BOX.width;) {
        const shift = Math.ceil((x - EMPTY_FROM) / DOTS) * DOTS;
        const from = x - shift;
        const width = Math.min(BOX.x + BOX.width - x, BOX.x - from);
        context.drawImage(canvas, from, BOX.y, width, BOX.height, x, BOX.y, width, BOX.height);
        x += width;
    }

    // The board as captured, with every link in place, kept aside to draw links back from.
    const board = document.createElement("canvas");
    board.width = canvas.width;
    board.height = canvas.height;
    board.getContext("2d").drawImage(canvas, 0, 0);

    const links = LINKS.map((link) => ({ ...link, area: area(link), last: -1 }));

    // Covers a link's band, or only its label, with the empty board a whole number of dots
    // away. The two are covered one at a time: in one path, where they overlap, their windings
    // could cancel and leave the overlap uncovered.
    const coverWith = (link, shape) => {
        const { area: box, shift } = link;
        context.save();
        context.beginPath();
        shape();
        context.clip();
        context.drawImage(board, box.x + shift[0] * DOTS, box.y + shift[1] * DOTS, box.width, box.height, box.x, box.y, box.width, box.height);
        context.restore();
    };
    const cover = (link, labelOnly) => {
        if (!labelOnly) coverWith(link, () => band(context, link.from, link.to, link.side));
        if (link.label) coverWith(link, () => context.rect(...link.label));
    };

    // Lays a link back as it is that long after its start; true when it changed.
    const drawLink = (link, seconds) => {
        const line = easeInOut(clamp((seconds - link.start) / DRAWING));
        const label = link.label ? clamp((seconds - link.start - DRAWING) / LABEL_IN) : 0;
        const state = Math.round(line * 400) + Math.round(label * 40) * 1000;
        if (state === link.last) return false;
        link.last = state;

        const { from, to, side, area: box } = link;
        cover(link, false);
        const reach = [from[0] + (to[0] - from[0]) * line, from[1] + (to[1] - from[1]) * line];
        if (line > 0) {
            context.save();
            context.beginPath();
            band(context, from, reach, side);
            context.clip();
            context.drawImage(board, box.x, box.y, box.width, box.height, box.x, box.y, box.width, box.height);
            context.restore();
            // In the capture the label sits over its line, which is hidden behind it, so the
            // label's place stays empty board until the label comes in.
            if (link.label) cover(link, true);
        }
        if (line > 0 && line < 1) {
            // The dot shrinks into the card as it arrives, so it never spills past the line.
            const left = Math.hypot(to[0] - reach[0], to[1] - reach[1]);
            context.fillStyle = link.colour;
            context.beginPath();
            context.arc(reach[0], reach[1], 4.5 * Math.min(1, left / 6), 0, Math.PI * 2);
            context.fill();
        }
        if (label > 0) {
            const [x, y, width, height] = link.label;
            context.globalAlpha = label;
            context.drawImage(board, x, y, width, height, x, y, width, height);
            context.globalAlpha = 1;
        }
        return true;
    };

    // draw(seconds) shows the board as it is that long after the links start, and hands back
    // the regions it changed.
    const draw = (seconds) => links.filter((link) => drawLink(link, seconds)).map((link) => link.area);
    draw(0);

    // Its cards are tinted, not pictures, so the whole board turns dark (plane-gl.js).
    return { canvas, allPage: true, draw };
}
