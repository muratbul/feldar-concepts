// A review aid for the Library plane, opened with ?tune: a slider for each of its values,
// drawn as they move, and the values as text to copy and send back. It edits the live
// placement only; the defaults stay in plane-gl.js until they are written there.
import { PLACEMENT } from "./plane-gl.js";

const CONTROLS = [
    { group: "Angle and size" },
    { path: "tilt", label: "Lay back", min: 0, max: 80, step: 1, unit: "°" },
    { path: "turn", label: "Turn", min: -60, max: 60, step: 1, unit: "°" },
    { path: "pageWidth", label: "Page size", min: 1, max: 8, step: 0.1 },
    { path: "anchorX", label: "Pinned across", min: -1, max: 1, step: 0.01 },
    { path: "anchorY", label: "Pinned height", min: -1, max: 1, step: 0.01 },
    { group: "Part of the Library shown" },
    { path: "enter.across", label: "Entering, across", min: 0, max: 1, step: 0.01 },
    { path: "enter.down", label: "Entering, down", min: 0, max: 1, step: 0.01 },
    { path: "leave.across", label: "Leaving, across", min: 0, max: 1, step: 0.01 },
    { path: "leave.down", label: "Leaving, down", min: 0, max: 1, step: 0.01 },
    { group: "Spotlight" },
    { path: "light.x", label: "Centre across", min: 0, max: 1, step: 0.01 },
    { path: "light.y", label: "Centre down", min: 0, max: 1, step: 0.01 },
    { path: "light.full", label: "Full out to", min: 0, max: 1, step: 0.01 },
    { path: "light.gone", label: "Gone by", min: 0.05, max: 1.5, step: 0.01 },
    { path: "light.strength", label: "Brightness", min: 0.2, max: 1.5, step: 0.01 },
    { group: "Colours" },
    { path: "dark", label: "Dark app", min: 0, max: 1, step: 1 },
];

const readPath = (target, path) => path.split(".").reduce((part, key) => part[key], target);

function writePath(target, path, number) {
    const keys = path.split(".");
    const last = keys.pop();
    keys.reduce((part, key) => part[key], target)[last] = number;
}

const decimalsOf = (step) => (String(step).split(".")[1] ?? "").length;

function describe(placement) {
    const { enter, leave, light } = placement;
    return [
        "Library plane",
        `lay back ${placement.tilt}°, turn ${placement.turn}°, page ${placement.pageWidth}, pinned at ${placement.anchorX}, ${placement.anchorY}`,
        `shows: entering ${enter.across}, ${enter.down}, leaving ${leave.across}, ${leave.down}`,
        `spotlight: at ${light.x}, ${light.y}, full to ${light.full}, gone by ${light.gone}, brightness ${light.strength}`,
        `dark app: ${placement.dark ? "on" : "off"}`,
    ].join("\n");
}

function createRow(control, onInput) {
    const row = document.createElement("label");
    row.className = "sx-tune-row";
    const name = document.createElement("span");
    name.textContent = control.label;
    const slider = document.createElement("input");
    slider.type = "range";
    const number = document.createElement("input");
    number.type = "number";
    for (const input of [slider, number]) {
        input.min = control.min;
        input.max = control.max;
        input.step = control.step;
    }
    number.setAttribute("aria-label", control.label);
    const unit = document.createElement("span");
    unit.className = "sx-tune-unit";
    unit.textContent = control.unit ?? "";

    const show = (value) => {
        slider.value = value;
        number.value = value.toFixed(decimalsOf(control.step));
    };
    slider.addEventListener("input", () => {
        number.value = Number(slider.value).toFixed(decimalsOf(control.step));
        onInput(Number(slider.value));
    });
    number.addEventListener("input", () => {
        if (number.value === "" || !Number.isFinite(Number(number.value))) return;
        slider.value = number.value;
        onInput(Number(number.value));
    });

    row.append(name, slider, number, unit);
    return { row, show };
}

// The scroll lean blends the enter and leave values; holding it at one end shows that end's
// values while they are tuned.
function createLeanRow(plane) {
    const row = document.createElement("div");
    row.className = "sx-tune-lean";
    const choices = [["Follow scroll", null], ["Hold enter", 0], ["Hold middle", 0.5], ["Hold leave", 1]];
    for (const [label, progress] of choices) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = label;
        button.setAttribute("aria-pressed", String(progress === null));
        button.addEventListener("click", () => {
            plane.hold(progress);
            for (const other of row.children) other.setAttribute("aria-pressed", String(other === button));
        });
        row.append(button);
    }
    return row;
}

export function tunePlane(plane) {
    const panel = document.createElement("aside");
    panel.className = "sx-tune";
    panel.setAttribute("aria-label", "Library plane tuning");

    const details = document.createElement("details");
    details.open = true;
    const summary = document.createElement("summary");
    summary.textContent = "Library plane";
    details.append(summary, createLeanRow(plane));

    const values = document.createElement("textarea");
    values.className = "sx-tune-values";
    values.readOnly = true;
    values.rows = 6;
    values.setAttribute("aria-label", "Values to copy");

    const showValues = () => {
        values.value = describe(plane.placement);
    };

    const rows = [];
    for (const control of CONTROLS) {
        if (control.group) {
            const heading = document.createElement("p");
            heading.className = "sx-tune-group";
            heading.textContent = control.group;
            details.append(heading);
            continue;
        }
        const { row, show } = createRow(control, (number) => {
            writePath(plane.placement, control.path, number);
            plane.redraw();
            showValues();
        });
        show(readPath(plane.placement, control.path));
        rows.push({ control, show });
        details.append(row);
    }

    const actions = document.createElement("div");
    actions.className = "sx-tune-actions";
    const copy = document.createElement("button");
    copy.type = "button";
    copy.textContent = "Copy values";
    copy.addEventListener("click", async () => {
        await navigator.clipboard.writeText(values.value);
        copy.textContent = "Copied";
        setTimeout(() => (copy.textContent = "Copy values"), 1500);
    });
    const reset = document.createElement("button");
    reset.type = "button";
    reset.textContent = "Reset";
    reset.addEventListener("click", () => {
        for (const { control, show } of rows) {
            const original = readPath(PLACEMENT, control.path);
            writePath(plane.placement, control.path, original);
            show(original);
        }
        plane.redraw();
        showValues();
    });
    actions.append(copy, reset);

    details.append(values, actions);
    panel.append(details);
    document.body.append(panel);
    showValues();
}
