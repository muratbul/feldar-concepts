// The Canvas the plane shows: the production capture of a story's Canvas board, with the
// box for describing a change to a card taken out, so the board's cards and the lines that
// join them are all the plane carries. The box is covered with empty board copied from its
// left, moved by a whole number of the board's dots so the dots line up.
const CAPTURE = new URL("../../assets/product/canvas-board-2000.webp", import.meta.url).href;

// In the 2,000px capture the board's dots are 43.75px apart, so four of them make 175px, a
// whole number of pixels to move a copy by.
const DOTS = 175;
// The change box and its shadow, and the empty board to its left that covers it.
const BOX = { x: 615, y: 965, width: 840, height: 268 };
const EMPTY_FROM = 90;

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
    // Its cards are tinted, not pictures, so the whole board turns dark (plane-gl.js).
    return { canvas, allPage: true };
}
