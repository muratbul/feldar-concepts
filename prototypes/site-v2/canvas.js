// The Canvas board in the fiction card moves as the app's does: drag a card and the links
// that meet it follow, with their labels at their middles. A press selects the card, and a
// selected card also moves with the arrow keys. In the board's markup each link runs from
// the centre of one card to the centre of another, so links and labels are matched to their
// cards by those points when the board is set up.
const KEY_STEP = 8;
const KEY_MOVES = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
};

// Read in the board's own pixels, which the zoom the piece may stand under does not change.
// Every card is placed by its inline left and top, as in the board's markup.
const sizeOf = (element) => {
    const style = getComputedStyle(element);
    return { width: parseFloat(style.width), height: parseFloat(style.height) };
};

const positionOf = (card) => ({ left: parseFloat(card.style.left), top: parseFloat(card.style.top) });

const centreOf = (card) => {
    const { left, top } = positionOf(card);
    const { width, height } = sizeOf(card);
    return { x: left + width / 2, y: top + height / 2 };
};

// How many screen pixels one of the board's pixels takes.
const scaleOf = (board) => board.getBoundingClientRect().width / sizeOf(board).width;

const samePoint = (a, b) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1;

function cardAt(cards, point) {
    const card = cards.find((candidate) => samePoint(centreOf(candidate), point));
    if (!card) {
        throw new Error(`No Canvas card is centred on ${point.x}, ${point.y}`);
    }
    return card;
}

function connect(board, cards) {
    const links = [...board.querySelectorAll(".app-board-line")].map((line) => {
        const point = (end) => ({ x: Number(line.getAttribute(`x${end}`)), y: Number(line.getAttribute(`y${end}`)) });
        return { line, from: cardAt(cards, point(1)), to: cardAt(cards, point(2)), label: null, offset: null };
    });

    const middle = ({ from, to }) => {
        const a = centreOf(from);
        const b = centreOf(to);
        return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };

    // A label sits a few pixels off its link's middle; it keeps that offset as the link moves.
    for (const label of board.querySelectorAll(".app-board-label")) {
        const at = { x: Number(label.getAttribute("x")), y: Number(label.getAttribute("y")) };
        const nearest = links.reduce((best, link) => {
            const point = middle(link);
            const distance = Math.hypot(point.x - at.x, point.y - at.y);
            return distance < best.distance ? { link, distance } : best;
        }, { link: null, distance: Infinity });
        const point = middle(nearest.link);
        nearest.link.label = label;
        nearest.link.offset = { x: at.x - point.x, y: at.y - point.y };
    }

    return function redraw(card) {
        for (const link of links) {
            if (link.from !== card && link.to !== card) continue;
            const a = centreOf(link.from);
            const b = centreOf(link.to);
            link.line.setAttribute("x1", a.x);
            link.line.setAttribute("y1", a.y);
            link.line.setAttribute("x2", b.x);
            link.line.setAttribute("y2", b.y);
            if (link.label) {
                const point = middle(link);
                link.label.setAttribute("x", point.x + link.offset.x);
                link.label.setAttribute("y", point.y + link.offset.y);
            }
        }
    };
}

export function initCanvas(piece) {
    const board = piece.querySelector(".app-board");
    const cards = [...board.querySelectorAll(".app-card")];
    const redraw = connect(board, cards);

    // A card stays inside the part of the board the piece shows.
    const place = (card, left, top) => {
        const shown = piece.getBoundingClientRect();
        const origin = board.getBoundingClientRect();
        const scale = scaleOf(board);
        const size = sizeOf(card);
        const minLeft = (shown.left - origin.left) / scale;
        const minTop = (shown.top - origin.top) / scale;
        const maxLeft = minLeft + shown.width / scale - size.width;
        const maxTop = minTop + shown.height / scale - size.height;
        card.style.left = `${Math.round(Math.min(maxLeft, Math.max(minLeft, left)))}px`;
        card.style.top = `${Math.round(Math.min(maxTop, Math.max(minTop, top)))}px`;
        redraw(card);
    };

    const select = (chosen) => {
        for (const card of cards) card.classList.toggle("is-selected", card === chosen);
    };

    for (const card of cards) {
        card.tabIndex = 0;
        card.setAttribute("role", "button");
        card.setAttribute("aria-label", `${card.querySelector(".app-card-title").textContent}. Use the arrow keys to move it.`);
    }

    board.addEventListener("pointerdown", (event) => {
        const card = event.target.closest(".app-card");
        if (!card || event.button !== 0) return;
        event.preventDefault();
        select(card);
        card.focus({ preventScroll: true });
        card.setPointerCapture(event.pointerId);
        card.dataset.dragging = "";

        const scale = scaleOf(board);
        const start = { x: event.clientX, y: event.clientY, ...positionOf(card) };

        const move = (moveEvent) => {
            place(card, start.left + (moveEvent.clientX - start.x) / scale, start.top + (moveEvent.clientY - start.y) / scale);
        };
        const end = () => {
            delete card.dataset.dragging;
            card.removeEventListener("pointermove", move);
            card.removeEventListener("pointerup", end);
            card.removeEventListener("pointercancel", end);
        };
        card.addEventListener("pointermove", move);
        card.addEventListener("pointerup", end);
        card.addEventListener("pointercancel", end);
    });

    board.addEventListener("keydown", (event) => {
        const card = event.target.closest(".app-card");
        const step = KEY_MOVES[event.key];
        if (!card || !step) return;
        event.preventDefault();
        select(card);
        const { left, top } = positionOf(card);
        place(card, left + step[0] * KEY_STEP, top + step[1] * KEY_STEP);
    });

    board.addEventListener("focusin", (event) => {
        const card = event.target.closest(".app-card");
        if (card) select(card);
    });
}
