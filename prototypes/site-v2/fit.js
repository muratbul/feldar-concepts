// A part of the app marked data-fit keeps its own layout and is zoomed down, as a screenshot
// would be, where the box it stands in is narrower than the part's own width. That width is
// the part's --sv-fit (a number of pixels) in cards.css, so a layout can change it.
function fit(part, available) {
    const width = Number(getComputedStyle(part).getPropertyValue("--sv-fit"));
    part.style.zoom = String(Math.min(1, available / width));
}

export function fitParts(root) {
    const parts = [...root.querySelectorAll("[data-fit]")];
    const observer = new ResizeObserver((entries) => {
        for (const { target, contentRect } of entries) {
            for (const part of parts) {
                if (part.parentElement === target) fit(part, contentRect.width);
            }
        }
    });
    for (const box of new Set(parts.map((part) => part.parentElement))) observer.observe(box);
}
