// The Library the plane shows, alive. Its ground is the production capture (sidebar chrome,
// greeting, pinned cards); over it are drawn the two lists that change as a writer works,
// Continue writing and the sidebar's Recent, from the Library spec
// (docs/seo/app-ui/production-voice-library-spec.md, section 3). Both lists are ordered by
// last update, newest first, as the app orders them, so opening a project moves it to the
// front and the times age. Only projects that are not pinned are opened, since the pinned
// cards belong to the still capture.
const CAPTURE = new URL("../../assets/product/library-covers-2000.webp", import.meta.url).href;
const CARD_ART = new URL("../editor-hero/cover-card.svg", import.meta.url).href;
const SPINE = new URL("../editor-hero/cover-spine.png", import.meta.url).href;

// The capture is 2,000px wide for the app's 1,280; everything below is in the app's pixels.
const APP_WIDTH = 1280;
const FONT = '"Inter Variable", Inter, system-ui, sans-serif';

const CONTINUE = {
    columns: [357, 646, 935],
    rows: [429, 527.916],
    item: { width: 273, height: 82.916 },
    cover: { x: 12, y: 10, width: 44, height: 62.916 },
    titleX: 72,
    // Text centres, measured against the capture: the title and time lines' middles, where
    // Inter's glyphs sit in the app's 20px line boxes.
    titleMiddle: 32.7,
    timeMiddle: 52.8,
    area: { x: 345, y: 424, width: 876, height: 194 },
};
// The spec gives the rows a 30px pitch; the capture's rows sit 28.75px apart, and the rows
// drawn here must lie on the capture's, so they follow the capture.
const RECENT = { x: 10, firstY: 152.4, pitch: 28.75, textMiddle: 13.5, textX: 20, area: { x: 8, y: 150, width: 272, height: 152 } };
const COLOURS = { surface: "#ffffff", sidebar: "#fafafa", text: "#0e0e0e", secondary: "#6f6f6f", hover: "#f3f3f3" };

// The projects in the capture, with their palettes from projectCoverPalettes.ts.
const PROJECTS = [
    { title: "The Winter Ledger", genre: "Literary fi...", start: "#D17657", end: "#C05A41", ink: "#100302", minutes: 60 },
    { title: "Low Water", genre: "Literary fi...", start: "#5C6A83", end: "#4B5870", ink: "#FFFDF5", minutes: 2 * 1440 },
    { title: "Glasshouse", genre: "Novel", start: "#68795A", end: "#566A49", ink: "#FFFDF5", minutes: 5 * 1440 },
    { title: "Kington Stories", genre: "Short stori...", start: "#C08C8B", end: "#AA7476", ink: "#17090B", minutes: 7 * 1440 },
    { title: "Ten Rivers", genre: "Essays", start: "#C79A43", end: "#B68232", ink: "#241A08", minutes: 7 * 1440 + 1 },
];

// The evening: which project is opened when, in seconds of playing. Each opening is two
// minutes after the last. The story then rests and dissolves into its start again.
const OPENINGS = [
    { at: 2.5, title: "Ten Rivers" },
    { at: 6.5, title: "Kington Stories" },
    { at: 10.5, title: "Glasshouse" },
];
const MINUTES_BETWEEN = 2;
const MOVE_SECONDS = 0.75;
const GLOW_SECONDS = 1.6;
const STORY_SECONDS = 15;
const FADE_SECONDS = 0.6;

const ease = (amount) => (amount < 0.5 ? 4 * amount ** 3 : 1 - (-2 * amount + 2) ** 3 / 2);

// The app's time strings (spec 3.5).
function timeAgo(minutes) {
    if (minutes < 1) return "just now";
    if (minutes < 60) return `${Math.floor(minutes)}m ago`;
    if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
    if (minutes < 7 * 1440) return `${Math.floor(minutes / 1440)}d ago`;
    return `${Math.floor(minutes / (7 * 1440))}w ago`;
}

// Times are set in tabular figures in the app (spec 3.5). Canvas text cannot turn that
// feature on, so each figure is centred in the width of a zero.
function fillTabular(context, text, x, y) {
    const figure = context.measureText("0").width;
    let left = x;
    for (const character of text) {
        if (/\d/.test(character)) {
            const width = context.measureText(character).width;
            context.fillText(character, left + (figure - width) / 2, y);
            left += figure;
        } else {
            context.fillText(character, left, y);
            left += context.measureText(character).width;
        }
    }
}

async function loadImage(url) {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
}

// The state of the lists at a moment of the story: each project's minutes since update and
// its place in the order, and where it was before the last opening, for the move between.
function storyAt(seconds) {
    const projects = PROJECTS.map((project) => ({ ...project }));
    let lastOpening = null;
    let before = projects.map((project) => project.title);
    for (const [index, opening] of OPENINGS.entries()) {
        if (seconds < opening.at) break;
        before = order(projects);
        if (index > 0) for (const project of projects) project.minutes += MINUTES_BETWEEN;
        projects.find((project) => project.title === opening.title).minutes = 0;
        lastOpening = opening;
    }
    const after = order(projects);
    const progress = lastOpening ? Math.min(1, (seconds - lastOpening.at) / MOVE_SECONDS) : 1;
    const glow = lastOpening ? Math.max(0, 1 - (seconds - lastOpening.at) / GLOW_SECONDS) : 0;
    return { projects, before, after, progress: ease(progress), glow, opened: lastOpening?.title };
}

function order(projects) {
    return [...projects].sort((a, b) => a.minutes - b.minutes).map((project) => project.title);
}

export async function createLibraryScene() {
    await document.fonts.load(`500 14px ${FONT}`);
    await document.fonts.load(`400 14px ${FONT}`);
    const [capture, cardArt, spine] = await Promise.all([loadImage(CAPTURE), loadImage(CARD_ART), loadImage(SPINE)]);

    const canvas = document.createElement("canvas");
    canvas.width = capture.naturalWidth;
    canvas.height = capture.naturalHeight;
    const scale = canvas.width / APP_WIDTH;
    const context = canvas.getContext("2d");
    context.drawImage(capture, 0, 0);

    // A compact cover (spec 3.6), drawn at its top left corner.
    const drawCover = (project, x, y) => {
        const { width, height } = CONTINUE.cover;
        const artboard = width / 124;
        context.save();
        context.translate(x, y);
        context.shadowColor = "rgba(0, 0, 0, 0.18)";
        context.shadowBlur = 3;
        context.shadowOffsetY = 2;
        const gradient = context.createLinearGradient(0, 0, 0, height);
        gradient.addColorStop(0, project.start);
        gradient.addColorStop(1, project.end);
        context.fillStyle = gradient;
        context.beginPath();
        context.roundRect(0, 0, width, height, [2.318 * artboard, 4.636 * artboard, 4.636 * artboard, 2.318 * artboard]);
        context.fill();
        context.shadowColor = "transparent";
        context.drawImage(cardArt, (width - 16) / 2, 16.3, 16, 16);
        context.drawImage(spine, -0.29 * artboard, 0, 8.112 * artboard, height);
        context.fillStyle = project.ink;
        context.font = `500 ${14 * artboard}px ${FONT}`;
        context.textAlign = "center";
        context.textBaseline = "alphabetic";
        context.fillText(project.genre, width / 2, height - 12 * artboard);
        context.restore();
    };

    const slot = (index) => ({
        x: CONTINUE.columns[index % 3],
        y: CONTINUE.rows[Math.floor(index / 3)],
    });

    const drawContinue = (state, alpha) => {
        context.save();
        context.globalAlpha = alpha;
        // The opened project is drawn last, so it passes over the others as it moves.
        const titles = [...state.after].sort((a, b) => (a === state.opened) - (b === state.opened));
        for (const title of titles) {
            const project = state.projects.find((candidate) => candidate.title === title);
            const from = slot(state.before.indexOf(title));
            const to = slot(state.after.indexOf(title));
            const x = from.x + (to.x - from.x) * state.progress;
            const y = from.y + (to.y - from.y) * state.progress;
            if (title === state.opened && state.glow > 0) {
                context.fillStyle = COLOURS.hover;
                context.globalAlpha = alpha * state.glow;
                context.beginPath();
                context.roundRect(x, y, CONTINUE.item.width, CONTINUE.item.height, 8);
                context.fill();
                context.globalAlpha = alpha;
            }
            drawCover(project, x + CONTINUE.cover.x, y + CONTINUE.cover.y);
            context.textAlign = "left";
            context.textBaseline = "middle";
            context.fillStyle = COLOURS.text;
            context.font = `500 14px ${FONT}`;
            context.fillText(project.title, x + CONTINUE.titleX, y + CONTINUE.titleMiddle);
            context.fillStyle = COLOURS.secondary;
            context.font = `400 14px ${FONT}`;
            fillTabular(context, timeAgo(project.minutes), x + CONTINUE.titleX, y + CONTINUE.timeMiddle);
        }
        context.restore();
    };

    const drawRecent = (state, alpha) => {
        context.save();
        context.globalAlpha = alpha;
        context.textAlign = "left";
        context.textBaseline = "middle";
        context.font = `400 14px ${FONT}`;
        context.fillStyle = COLOURS.text;
        for (const title of state.after) {
            const from = RECENT.firstY + state.before.indexOf(title) * RECENT.pitch;
            const to = RECENT.firstY + state.after.indexOf(title) * RECENT.pitch;
            const y = from + (to - from) * state.progress;
            context.fillText(title, RECENT.textX, y + RECENT.textMiddle);
        }
        context.restore();
    };

    const clearLists = () => {
        context.fillStyle = COLOURS.surface;
        context.fillRect(CONTINUE.area.x, CONTINUE.area.y, CONTINUE.area.width, CONTINUE.area.height);
        context.fillStyle = COLOURS.sidebar;
        context.fillRect(RECENT.area.x, RECENT.area.y, RECENT.area.width, RECENT.area.height);
    };

    // Draws the lists as they are at this moment and returns the regions that changed, in
    // the canvas's pixels, or none when nothing moved since the last call. At the end of the
    // evening the lists dissolve into the evening's start, so no row ever leaves the page.
    const start = storyAt(0);
    let lastKey = "";
    const draw = (seconds) => {
        const looped = seconds % STORY_SECONDS;
        const state = storyAt(looped);
        const handover = Math.max(0, (looped - (STORY_SECONDS - FADE_SECONDS)) / FADE_SECONDS);
        const key = `${state.after}|${state.progress.toFixed(3)}|${state.glow.toFixed(2)}|${handover.toFixed(2)}`;
        if (key === lastKey) return [];
        lastKey = key;

        context.save();
        context.scale(scale, scale);
        clearLists();
        drawContinue(state, 1 - handover);
        drawRecent(state, 1 - handover);
        if (handover > 0) {
            drawContinue(start, handover);
            drawRecent(start, handover);
        }
        context.restore();
        return [CONTINUE.area, RECENT.area].map(({ x, y, width, height }) => ({
            x: Math.floor(x * scale),
            y: Math.floor(y * scale),
            width: Math.ceil(width * scale),
            height: Math.ceil(height * scale),
        }));
    };

    draw(0);
    return { canvas, draw };
}
