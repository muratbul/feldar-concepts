// Sage closes the page. It flies in once, with its light on the walls, lands at the corner of its
// bubble and stays there, floating a little, while it says one line after another. It goes on for
// as long as the panel is in sight, and the button in the corner pauses it. One clock drives all of
// it, so a pause or a scroll away stops everything where it is.
const ARRIVAL_MS = 1500;
const LINE_MS = 5200;
const CLEAR_MS = 180; // a line goes this long before the next is said
const WORD_MS = 75;
const FAR = 120; // looks along the path

// The way in, as places on the panel from its top left corner, with how near Sage is at each and
// how much light it gives: less over the bright paper, where more would wash out both. It ends at
// the bubble's corner, which is HOME.
const ARRIVAL = [[1.06, -0.2, 1, 0.2], [0.84, 0.12, 0.95, 0.4], [0.58, 0.16, 1, 1]];
const HOME = [0, 0, 1, 1];

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const mix = (a, b, t) => a + (b - a) * t;

// A smooth line through the places, walked at an even pace whatever the gaps between them.
function pathThrough(places) {
    const at = (t) => {
        const i = Math.min(Math.floor(t), places.length - 2);
        const k = t - i;
        const [a, b, c, d] = [places[Math.max(i - 1, 0)], places[i], places[i + 1], places[Math.min(i + 2, places.length - 1)]];
        return b.map((_, n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * k + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * k * k + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * k ** 3));
    };
    const looks = Array.from({ length: FAR + 1 }, (_, i) => at((i / FAR) * (places.length - 1)));
    const gone = [0];
    for (let i = 1; i <= FAR; i += 1) gone.push(gone[i - 1] + Math.hypot(looks[i][0] - looks[i - 1][0], looks[i][1] - looks[i - 1][1]));
    return (share) => {
        const want = clamp(share, 0, 1) * gone[FAR];
        let i = 1;
        while (i < FAR && gone[i] < want) i += 1;
        const k = (want - gone[i - 1]) / (gone[i] - gone[i - 1] || 1);
        return looks[i].map((value, n) => mix(looks[i - 1][n], value, k));
    };
}

// The line's words, each in its own span, to be shown one by one.
function wordsOf(line) {
    const words = line.textContent.split(" ").map((word, i) => {
        const span = document.createElement("span");
        span.textContent = word;
        span.style.setProperty("--wait", `${i * WORD_MS}ms`);
        return span;
    });
    line.replaceChildren(...words.flatMap((word, i) => (i ? [" ", word] : [word])));
}

// watch is the element to have in sight, and play brings Sage in. It is done when Sage has landed.
export function closeWithSage(panel) {
    const says = panel.querySelector(".pl-says");
    const sage = panel.querySelector(".pl-sage");
    const light = panel.querySelector(".pl-sage-light");
    const bubble = panel.querySelector(".pl-says-bubble");
    const lines = [...panel.querySelectorAll(".pl-line")];
    const button = panel.querySelector(".pl-pause");
    const drops = [0, 1, 2].map(() => {
        const drop = document.createElement("span");
        drop.className = "pl-sage-drop";
        sage.before(drop);
        return drop;
    });
    lines.forEach(wordsOf);
    panel.setAttribute("data-live", "");
    lines[0].removeAttribute("data-said");

    const box = panel.getBoundingClientRect();
    const corner = says.getBoundingClientRect();
    const home = [corner.left - box.left + sage.clientWidth / 2, corner.top - box.top + sage.clientHeight / 2];
    const placeAt = pathThrough([...ARRIVAL.map(([x, y, ...rest]) => [x * box.width - home[0], y * box.height - home[1], ...rest]), HOME]);

    let isFlying = true;
    let hasLanded = null;
    let since = 0; // since it set off, and then since it began its line
    let resting = 0;
    let said = 0;
    let lean = 0;
    let last = placeAt(0);
    const trail = [];

    const draw = (elapsed, clock) => {
        let [x, y, near, glow] = HOME;
        let squash = 0;
        if (isFlying) {
            const t = clamp(since / ARRIVAL_MS, 0, 1);
            [x, y, near, glow] = placeAt(mix(t, t * t * (3 - 2 * t), 0.86));
        } else {
            // A soft landing, and after it a nod with each new line. Between them it floats.
            const begun = since / 1000;
            squash = (said ? 0.07 : 0.2) * Math.exp(-begun * 6) * Math.sin(begun * 17);
            y = Math.sin((resting / 1000) * 1.7) * 3 * clamp(resting / 900, 0, 1);
        }
        const speed = elapsed ? Math.hypot(x - last[0], y - last[1]) / elapsed : 0;
        const along = elapsed ? (x - last[0]) / elapsed : 0;
        lean += (clamp(along * 16, -15, 15) - lean) * Math.min(1, elapsed / 110);
        last = [x, y];

        sage.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${lean.toFixed(2)}deg) scale(${(near * (1 + squash * 0.6)).toFixed(3)}, ${(near * (1 - squash)).toFixed(3)})`;
        light.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        light.style.opacity = glow.toFixed(3);

        // Three drops of light follow where Sage has been, as large as it is quick.
        if (!drops.length) return;
        trail.unshift([clock, x, y]);
        while (trail.length > 2 && clock - trail.at(-1)[0] > 400) trail.pop();
        drops.forEach((drop, i) => {
            const [, dx, dy] = trail.find(([when]) => clock - when >= 85 + i * 65) ?? trail.at(-1);
            const size = (0.95 - i * 0.24) * clamp((speed - 0.12) / 0.5, 0, 1);
            drop.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${size.toFixed(3)})`;
        });
    };

    const say = (which) => lines.forEach((line, i) => line.toggleAttribute("data-said", i === which));

    const step = (elapsed, clock) => {
        since += elapsed;
        if (!isFlying) resting += elapsed;
        if (isFlying && since >= ARRIVAL_MS) {
            isFlying = false;
            since = 0;
            for (const drop of drops.splice(0)) drop.remove();
            panel.setAttribute("data-landed", "");
            say(0);
            hasLanded?.();
        } else if (!isFlying && since >= LINE_MS) {
            said += 1;
            since = 0;
            say(said % lines.length);
        } else if (!isFlying && since >= LINE_MS - CLEAR_MS) say(-1);
        draw(elapsed, clock);
    };

    // The clock runs while the panel is in sight and nobody has paused it.
    let clock = 0;
    let before = 0;
    let frame = 0;
    let isCalled = false;
    let isInSight = false;
    let isPaused = false;
    const tick = (now) => {
        const elapsed = Math.min(now - before, 50);
        before = now;
        clock += elapsed;
        step(elapsed, clock);
        frame = requestAnimationFrame(tick);
    };
    const update = () => {
        const runs = isCalled && isInSight && !isPaused;
        if (runs && !frame) {
            before = performance.now();
            frame = requestAnimationFrame(tick);
        } else if (!runs && frame) {
            cancelAnimationFrame(frame);
            frame = 0;
        }
        button.dataset.state = isPaused ? "paused" : "playing";
        button.setAttribute("aria-label", isPaused ? "Play Sage’s animation" : "Pause Sage’s animation");
    };

    new IntersectionObserver(([entry]) => {
        isInSight = entry.isIntersecting;
        update();
    }, { threshold: 0.15 }).observe(panel);
    button.addEventListener("click", () => {
        isPaused = !isPaused;
        update();
    });
    draw(0, 0);
    update();
    button.hidden = false;
    return {
        watch: bubble,
        play: () =>
            new Promise((resolve) => {
                hasLanded = resolve;
                isCalled = true;
                update();
            }),
    };
}
