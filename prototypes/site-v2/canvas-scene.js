// The Canvas the plane shows: the production capture of a story's Canvas board, with the
// box for describing a change to a card taken out, so the board's cards and the lines that
// join them are all the plane carries. The box is covered with empty board copied from its
// left, moved by a whole number of the board's dots so the dots line up.
//
// One link draws itself: "Keeps it", from The ledger to Nell Ashby. The capture's line and
// its label are kept aside and covered with empty board from four dots below them; draw()
// lays the line back from the ledger's edge to Nell's, a dot leading it as a link being
// made does, and then lets its label in.
const CAPTURE = new URL("../../assets/product/canvas-board-2000.webp", import.meta.url).href;

// In the 2,000px capture the board's dots are 43.75px apart, so four of them make 175px, a
// whole number of pixels to move a copy by.
const DOTS = 175;
// The change box and its shadow, and the empty board to its left that covers it.
const BOX = { x: 615, y: 965, width: 840, height: 268 };
const EMPTY_FROM = 90;

// The link in the capture: a line 3px thick from the ledger card's right edge to Nell's
// card's left border, and its label above it. LINK is the part covered and drawn again.
const LINK = { x: 546, y: 466, width: 217, height: 52 };
const LINE = { from: 548, to: 763, y: 505, height: 9, middle: 509.5 };
const LABEL = { x: 600, y: 466, width: 162, height: 36 };
const LINE_COLOUR = "rgb(61 96 173)";
// When it plays, in seconds: a moment after the screen arrives, the line, then the label.
const WAIT = 0.6;
const DRAWING = 1.1;
const LABEL_IN = 0.4;
export const LINK_SECONDS = WAIT + DRAWING + LABEL_IN;

function easeInOut(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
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
    // The link as captured, kept aside, then covered with the empty board four dots below.
    const link = document.createElement("canvas");
    link.width = LINK.width;
    link.height = LINK.height;
    link.getContext("2d").drawImage(canvas, LINK.x, LINK.y, LINK.width, LINK.height, 0, 0, LINK.width, LINK.height);
    const empty = document.createElement("canvas");
    empty.width = LINK.width;
    empty.height = LINK.height;
    empty.getContext("2d").drawImage(canvas, LINK.x, LINK.y + DOTS, LINK.width, LINK.height, 0, 0, LINK.width, LINK.height);

    // draw(seconds) shows the link as it is that long after it starts, and hands back the
    // region it changed, or none when nothing has changed since the last call.
    let last = -1;
    const draw = (seconds) => {
        const line = easeInOut(Math.min(1, Math.max(0, (seconds - WAIT) / DRAWING)));
        const label = Math.min(1, Math.max(0, (seconds - WAIT - DRAWING) / LABEL_IN));
        const state = Math.round(line * 400) + Math.round(label * 40) * 1000;
        if (state === last) return [];
        last = state;

        context.drawImage(empty, LINK.x, LINK.y);
        const reach = LINE.from + (LINE.to - LINE.from) * line;
        if (line > 0) {
            const width = Math.ceil(reach - LINK.x);
            context.drawImage(link, 0, LINE.y - LINK.y, width, LINE.height, LINK.x, LINE.y, width, LINE.height);
        }
        if (line > 0 && line < 1) {
            context.fillStyle = LINE_COLOUR;
            context.beginPath();
            // The dot shrinks into Nell's border as it arrives, so it never spills past it.
            context.arc(reach, LINE.middle, 4.5 * Math.min(1, (LINE.to - reach) / 6), 0, Math.PI * 2);
            context.fill();
        }
        if (label > 0) {
            context.globalAlpha = label;
            context.drawImage(link, LABEL.x - LINK.x, 0, LABEL.width, LABEL.height, LABEL.x, LABEL.y, LABEL.width, LABEL.height);
            context.globalAlpha = 1;
        }
        return [LINK];
    };
    draw(0);

    // Its cards are tinted, not pictures, so the whole board turns dark (plane-gl.js).
    return { canvas, allPage: true, draw };
}
