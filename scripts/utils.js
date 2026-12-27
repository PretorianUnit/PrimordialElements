"use strict";

function set_text(element, text) {
    text = String(text);
    if (element.textContent !== text) {
        element.textContent = text;
    }
}

// Size holds: an element whose text changes keeps its largest size, so what's around it doesn't twitch.
// Never set a held min-width/min-height by hand: use create_size_hold, which owns the rules every hold needs:
// - measured only when the layout is settled: shown, and not mid Cataclysm animation (it tilts and scales the page)
// - transform-free sizes (offsetWidth/offsetHeight) unless a hold passes its own measure
// - reset (and re-measured) on window resize and a manual Cataclysm's animation end, not on auto-Cataclysm
const size_holds = new Set();

// shrink_after_ms for text that changes every run: values swinging back in rapid auto-Cataclysm loops keep
// restarting the wait, so those hold still
const SIZE_SHRINK_AFTER_MS = 1000;

function reset_held_sizes() {
    for (const hold of size_holds) {
        hold.reset();
    }
}

function settle_held_sizes() {
    for (const hold of size_holds) {
        hold.settle();
    }
}

window.addEventListener("resize", reset_held_sizes);

const is_layout_settled = element => element.offsetParent !== null
    && !document.documentElement.classList.contains("cataclysm_anim_playing");

// axis: "width" | "height". measure(element): its natural px (default the layout size). apply(element, px | null):
// null clears. shrink_after_ms: also shrinks once it has measured smaller for that long (update keeps checking).
// on_reset: extra state to clear; remeasure: false when the owner re-measures itself after a reset.
// release() when the element is thrown away
function create_size_hold(element, {axis = "height", measure, apply, shrink_after_ms = null, on_reset, remeasure = true} = {}) {
    const property = axis === "width" ? "minWidth" : "minHeight";
    measure ??= target => axis === "width" ? target.offsetWidth : target.offsetHeight;
    apply ??= (target, px) => { target.style[property] = px === null ? "" : px + "px"; };
    const hold = {
        element: element,
        held_px: 0,
        smaller_px: 0,
        smaller_since: null,
        set(px) {
            hold.held_px = px;
            hold.smaller_since = null;
            apply(hold.element, px);
        },
        // measured_px: for owners that measure several elements in one layout
        update(measured_px) {
            if (!is_layout_settled(hold.element)) {
                return;
            }
            const px = Math.ceil(measured_px ?? measure(hold.element));
            if (px >= hold.held_px) {
                hold.set(px);
                return;
            }
            apply(hold.element, hold.held_px); // the owner may have cleared it to measure
            if (shrink_after_ms !== null) {
                hold.smaller_px = px;
                hold.smaller_since ??= performance.now(); // UI time: offline catch-up mustn't count
            }
        },
        // settle_held_sizes calls it every render
        settle() {
            if (hold.smaller_since !== null && performance.now() - hold.smaller_since >= shrink_after_ms) {
                hold.set(hold.smaller_px);
            }
        },
        reset() {
            hold.held_px = 0;
            hold.smaller_since = null;
            apply(hold.element, null);
            on_reset?.();
            if (remeasure) {
                hold.update();
            }
        },
        // a redraw replaced the element: carry the held size over
        attach(new_element) {
            hold.element = new_element;
            if (hold.held_px) {
                apply(new_element, hold.held_px);
            }
        },
        release() {
            size_holds.delete(hold);
        },
    };
    size_holds.add(hold);
    return hold;
}

// for elements that live as long as the page: held as they resize (any cause), on both axes
function hold_largest_size(elements) {
    const holds = new Map(elements.map(element => {
        element.style.boxSizing = "border-box"; // offsetWidth/Height are border-box sizes
        return [element, [create_size_hold(element, {axis: "width"}), create_size_hold(element, {axis: "height"})]];
    }));
    const observer = new ResizeObserver(entries => {
        for (const entry of entries) {
            holds.get(entry.target).forEach(hold => hold.update());
        }
    });
    elements.forEach(element => observer.observe(element));
}

function launch_particle(x, y, target_x, target_y, duration_ms, delay_ms = 0) {
    const dx = target_x - x;
    const dy = target_y - y;
    const bend = (Math.random() - 0.5) * 80;
    const dot = document.createElement("div");
    dot.className = "condense_particle";
    dot.style.left = x + "px";
    dot.style.top = y + "px";
    document.body.appendChild(dot);
    dot.animate([
        {transform: "translate(0, 0)", opacity: 1},
        {transform: `translate(${dx / 2 + bend}px, ${dy / 2}px)`, opacity: 1},
        {transform: `translate(${dx}px, ${dy}px) scale(0.4)`, opacity: 0},
    ], {duration: duration_ms, delay: delay_ms, easing: "ease-in", fill: "backwards"})
        .onfinish = () => dot.remove();
}

// set_text for centred text that changes length: glides to its new position instead of jumping (FLIP).
// glide: the element(s) that re-centre, e.g. the whole line around a number, or each item of a centred row
function set_text_gliding(element, text, glide = element, duration_ms = 300) {
    text = String(text);
    if (element.textContent === text) {
        return;
    }
    // from empty (the first render) it just appears in place
    const length_changed = element.textContent !== "" && element.textContent.length !== text.length;
    if (!length_changed) {
        element.textContent = text; // same length in monospace: nothing moves
        return;
    }
    const targets = Array.isArray(glide) ? glide : [glide];
    const old_lefts = targets.map(target => target.getBoundingClientRect().left); // mid-glide included
    element.textContent = text;
    for (const target of targets) {
        target.style.transition = "none";
        target.style.transform = "none"; // measure the new layout spot, not a glide still in progress
    }
    targets.forEach((target, index) => {
        const dx = old_lefts[index] - target.getBoundingClientRect().left;
        target.style.transform = dx === 0 ? "" : `translateX(${dx}px)`;
    });
    void document.body.offsetWidth; // flush, so the transitions start from there
    for (const target of targets) {
        target.style.transition = `transform ${duration_ms}ms ease-out`;
        target.style.transform = "";
    }
}

// ln Γ(x) for x > 0: Stirling's series, shifted up to x ≥ 7 first so it's accurate (~1e-12)
function log_gamma(x) {
    let shift = 0;
    while (x < 7) {
        shift -= Math.log(x);
        x += 1;
    }
    const inverse_square = 1 / (x * x);
    return shift + (x - 0.5) * Math.log(x) - x + 0.5 * Math.log(2 * Math.PI)
        + (1 / 12 - inverse_square * (1 / 360 - inverse_square * (1 / 1260 - inverse_square / 1680))) / x;
}

// (a + step) × (a + 2·step) × … × (a + n·step), without a loop: stepⁿ × Γ(a/step + n + 1) / Γ(a/step + 1)
function rising_product(a, step, n) {
    const start = a / step + 1;
    return Math.exp(n * Math.log(step) + log_gamma(start + n) - log_gamma(start));
}

const NUMBER_SUFFIXES = ["", "K", "M", "B", "T", "Qa", "Qi"];

// Always rounds down, so 999999 shows as 999K, never 1000K.
// decimals always keep their zeros ("102.30", not "102.3"), so live values don't change width
// for saved values: a bad one keeps the fallback instead of loading as NaN
function to_decimal(value, fallback) {
    if (typeof value !== "number" && typeof value !== "string") {
        return fallback;
    }
    const decimal = new Decimal(value);
    return isFinite(decimal.mantissa) && isFinite(decimal.exponent) ? decimal : fallback;
}

function format_number(value, decimals = 0) {
    if (value instanceof Decimal) {
        if (value.lt(0)) {
            return "-" + format_number(value.neg(), decimals);
        }
        if (value.gte(1e21)) { // past Qi, and maybe past what a Number can hold: straight from its own mantissa and exponent
            return `${(Math.floor(value.mantissa * 100) / 100).toFixed(2)}e${value.exponent}`;
        }
        value = value.toNumber();
    }
    if (value < 10000) {
        if (decimals > 0) {
            return value.toFixed(decimals);
        }
        return Math.floor(value).toString();
    }
    const tier = Math.floor(Math.log10(value) / 3);
    // past Qi: "3.17e24" (toExponential would print "3.17e+24" and round up)
    if (tier >= NUMBER_SUFFIXES.length) {
        let exponent = Math.floor(Math.log10(value));
        let mantissa = Math.floor(value / Math.pow(10, exponent) * 100) / 100; // rounds down, like the suffixes
        if (mantissa >= 10) { // float edge: log10 came out a hair low
            mantissa /= 10;
            exponent += 1;
        }
        return `${mantissa.toFixed(2)}e${exponent}`;
    }
    const scaled = value / Math.pow(1000, tier);
    const suffix_decimals = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
    const factor = Math.pow(10, suffix_decimals);
    return (Math.floor(scaled * factor) / factor).toFixed(suffix_decimals) + NUMBER_SUFFIXES[tier];
}

// format_number without trailing zeros: 16.00 → 16, 3.60 → 3.6
const format_trimmed = (value, decimals) => format_number(value, decimals).replace(/\.0+$|(\.\d*?)0+$/, "$1");

let sim_time_ms = null; // set while replaying missed time
let catch_up_reached_ms = null; // how far a sliced catch-up has replayed, so a save made meanwhile is stamped with it

// game clock: use instead of Date.now(), so offline catch-up sees the replayed time
function now_ms() {
    return sim_time_ms ?? Date.now();
}

function format_duration(ms) {
    const total_s = Math.floor(ms / 1000);
    const parts = [[Math.floor(total_s / 31536000), "y"], [Math.floor(total_s / 86400) % 365, "d"], [Math.floor(total_s / 3600) % 24, "h"],
        [Math.floor(total_s / 60) % 60, "m"], [total_s % 60, "s"]];
    const first = parts.findIndex(([value]) => value > 0);
    return first === -1 ? "0s" : parts.slice(first, first + 2).filter(([value]) => value > 0)
        .map(([value, unit]) => format_long_number(value) + unit).join(" ");
}

// exact below a million, where format_number would already say "283.05K"
const LONG_NUMBER_ABBREVIATE_FROM = 1e6;
const format_long_number = (value, decimals = 0) => value < LONG_NUMBER_ABBREVIATE_FROM
    ? (decimals > 0 ? value.toFixed(decimals) : Math.floor(value).toString())
    : format_number(value);

function format_seconds(seconds) {
    seconds = Math.round(seconds * 100) / 100;
    return `${seconds < LONG_NUMBER_ABBREVIATE_FROM ? seconds : format_number(seconds)} ${seconds === 1 ? "second" : "seconds"}`;
}

const capitalize = text => text[0].toUpperCase() + text.slice(1);

// phones and tablets: no right-click, so those actions get small corner buttons instead. Any coarse pointer counts,
// even beside a mouse (hybrids, DevTools' touch emulation). Both checks: some desktop browsers (embedded previews)
// report no hover despite having a mouse and no touch screen
const is_touch_device = navigator.maxTouchPoints > 0 && matchMedia("(any-pointer: coarse)").matches;

// a small button inside a holdable element: pressing it mustn't count as holding the element
function create_corner_button(class_name, text, on_press) {
    const button = document.createElement("button");
    button.className = `corner_button ${class_name}`;
    button.textContent = text;
    button.hidden = true; // shown by its render once the upgrade it belongs to is owned
    for (const event_name of ["mousedown", "touchstart", "touchend"]) {
        button.addEventListener(event_name, event => event.stopPropagation());
    }
    button.addEventListener("click", event => {
        event.stopPropagation();
        on_press();
    });
    return button;
}

// names shown on hover; the untitled_ variants are for places with their own hover popup
const get_rune_icon_name = name => `${capitalize(name)} Rune`;
const SHARD_ICON_NAME = "Rune Shards";
const get_elemental_shard_icon_name = name => `${capitalize(name)} Shards`;
const REALM_REMNANT_ICON_NAME = "Realm Remnants";

function untitled_rune_icon(name, title = "") {
    return `<svg class="rune_icon rune_icon_${name}" role="img" aria-label="${name} rune level">${title ? `<title>${title}</title>` : ""}<use href="#rune_icon_${name}"></use></svg>`;
}

function rune_icon(name) {
    return untitled_rune_icon(name, get_rune_icon_name(name));
}

function untitled_shard_icon(title = "") {
    return `<img class="alignment_icon rune_shard_icon" src="${CURRENCY_ICON_DIR}empty_rune.svg" alt="rune shards"${title ? ` title="${title}"` : ""}>`;
}

function shard_icon() {
    return untitled_shard_icon(SHARD_ICON_NAME);
}

const ALIGNMENT_ICON_DIR = "assets/icons/alignments/";
function alignment_icon(name) {
    return `<img class="alignment_icon alignment_icon_${name}" src="${ALIGNMENT_ICON_DIR}${name}.svg" alt="${name} alignment" title="${capitalize(name)}">`;
}

function alignment_small_icon(name) {
    return `<img class="alignment_icon alignment_icon_${name}" src="${ALIGNMENT_ICON_DIR}${name}_small.svg" alt="${name} alignment" title="${capitalize(name)}">`;
}

const CURRENCY_ICON_DIR = "assets/icons/currencies/";
function untitled_elemental_shard_icon(name, title = "") {
    return `<img class="alignment_icon elemental_shard_icon" src="${CURRENCY_ICON_DIR}${name}_shard.svg" alt="${name} shard"${title ? ` title="${title}"` : ""}>`;
}

function elemental_shard_icon(name) {
    return untitled_elemental_shard_icon(name, get_elemental_shard_icon_name(name));
}

function untitled_realm_remnant_icon(title = "") {
    return `<img class="alignment_icon elemental_shard_icon" src="${CURRENCY_ICON_DIR}realm_remnant.svg" alt="realm remnants"${title ? ` title="${title}"` : ""}>`;
}

function realm_remnant_icon() {
    return untitled_realm_remnant_icon(REALM_REMNANT_ICON_NAME);
}

// the icon wraps with its number, never onto a line of its own
const realm_remnant_amount = amount => `<span class="nowrap">${amount} ${realm_remnant_icon()}</span>`;

// hold to autobuy: buys at 0.5s and 1s, then each gap is ×0.88 the last
const AUTOBUY_FIRST_GAP_MS = 500;
const AUTOBUY_GAP_FACTOR = 0.88;
const AUTOBUY_MIN_GAP_MS = 30;

function set_buy_button(button, buy) {
    let timer = null;
    let did_repeat = false;
    const stop = () => {
        clearTimeout(timer);
        timer = null;
    };
    const schedule = (gap_ms, is_first) => {
        timer = setTimeout(() => {
            did_repeat = true;
            buy();
            schedule(is_first ? gap_ms : Math.max(AUTOBUY_MIN_GAP_MS, gap_ms * AUTOBUY_GAP_FACTOR), false);
        }, gap_ms);
    };
    const start = () => {
        stop();
        did_repeat = false;
        schedule(AUTOBUY_FIRST_GAP_MS, true);
    };
    button.addEventListener("mousedown", start);
    button.addEventListener("touchstart", start);
    button.addEventListener("mouseleave", stop);
    // on window: a button that turns disabled mid-hold (can't afford) gets no mouse events, so its own mouseup would be missed
    for (const event_name of ["mouseup", "touchend", "touchcancel"]) {
        window.addEventListener(event_name, stop);
    }
    button.onclick = () => {
        if (did_repeat) {
            did_repeat = false;
            return;
        }
        buy();
    };
}

const mouseover_hold_stops = [];
// touch devices, tap mode: a tap on a holdable holds it until the next tap anywhere; swipes (scrolling) keep it
const touch_holdables = new Map(); // element → {start, stop}
let latched_hold = null; // {element, start, stop, offset_x, offset_y}: offsets are the tap point in the element's box
const TAP_SLOP_PX = 10;
let tap_start_x = 0;
let tap_start_y = 0;
let tap_moved = false;
const tap_scope_element = document.getElementById("tap_scope");

function release_latched_hold() {
    latched_hold?.stop();
    latched_hold = null;
    tap_scope_element.hidden = true;
}

// after every touchend listener: the elements' own ones (and the Engine's window one) release their normal hold
function restore_latched_hold() {
    setTimeout(() => latched_hold?.start());
}

function find_touch_holdable(target) {
    for (let element = target; element; element = element.parentElement) {
        if (touch_holdables.has(element)) {
            return element;
        }
    }
    return null;
}

// capture: corner buttons stop their touches propagating
if (is_touch_device) {
    window.addEventListener("touchstart", event => {
        tap_start_x = event.changedTouches[0].clientX;
        tap_start_y = event.changedTouches[0].clientY;
        tap_moved = false;
    }, {capture: true, passive: true});
    window.addEventListener("touchmove", event => {
        const touch = event.changedTouches[0];
        if (Math.hypot(touch.clientX - tap_start_x, touch.clientY - tap_start_y) > TAP_SLOP_PX) {
            tap_moved = true;
        }
    }, {capture: true, passive: true});
    window.addEventListener("touchend", event => {
        if (!is_mouseover_mode) {
            return;
        }
        if (tap_moved || event.target.closest?.(".corner_button")) {
            restore_latched_hold();
            return;
        }
        const element = find_touch_holdable(event.target);
        if (element !== latched_hold?.element) {
            release_latched_hold();
        }
        if (!element) {
            return;
        }
        event.preventDefault(); // no emulated mouse events after the tap, though not always honoured (see mouseup below)
        const rect = element.getBoundingClientRect();
        const touch = event.changedTouches[0];
        latched_hold = {element, ...touch_holdables.get(element), offset_x: touch.clientX - rect.left, offset_y: touch.clientY - rect.top};
        restore_latched_hold();
        tap_scope_render();
    }, {capture: true, passive: false});
    window.addEventListener("touchcancel", () => {
        if (is_mouseover_mode) {
            restore_latched_hold();
        }
    }, {capture: true});
    // a tap's emulated mouseup (quick successive taps) would release the latch via the Engine's window mouseup
    window.addEventListener("mouseup", () => {
        if (is_mouseover_mode && latched_hold) {
            restore_latched_hold();
        }
    }, {capture: true});
}

function tap_scope_render() {
    if (!latched_hold) {
        return;
    }
    const {element} = latched_hold;
    if (!element.isConnected) {
        release_latched_hold(); // the actives panel rebuilds its Unleash button
        return;
    }
    const rect = element.getBoundingClientRect();
    tap_scope_element.hidden = rect.width === 0 && rect.height === 0;
    tap_scope_element.style.left = `${rect.left + latched_hold.offset_x}px`;
    tap_scope_element.style.top = `${rect.top + latched_hold.offset_y}px`;
}

// Mouseover mode: hovering holds. Call after the element's own hold listeners, so a click's mouseup re-holds.
// On touch devices there's no hover: it becomes tap mode (above)
function add_mouseover_hold(element, start, stop) {
    mouseover_hold_stops.push(stop);
    if (is_touch_device) {
        touch_holdables.set(element, {start, stop});
        return;
    }
    element.addEventListener("mouseenter", () => {
        if (is_mouseover_mode) {
            start();
        }
    });
    element.addEventListener("mouseleave", () => {
        if (is_mouseover_mode) {
            stop();
        }
    });
    const on_mouseup = () => {
        if (!element.isConnected) {
            window.removeEventListener("mouseup", on_mouseup); // the actives panel rebuilds its Unleash button
            return;
        }
        if (is_mouseover_mode && element.matches(":hover")) {
            start();
        }
    };
    window.addEventListener("mouseup", on_mouseup);
}

function hide_element(element) {
    element.style.opacity = 0;
    element.style.visibility = "hidden";
}

function fade_in(element, duration_ms = 2000) {
    element.style.visibility = "visible";
    element.style.transition = `opacity ${duration_ms}ms`;
    void element.offsetWidth; // flush styles so the transition starts from 0
    element.style.opacity = 1;
    // drop the inline transition afterwards so it can't override CSS transitions
    element.addEventListener("transitionend", function() { element.style.transition = ""; }, {once: true});
}

function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const temp = array[i];
        array[i] = array[j];
        array[j] = temp;
    }
    return array;
}

function setCharAt(str,index,chr) {
    return str.substring(0,index) + chr + str.substring(index+1);
}

function cryptic_string(string_to_kek)
{
    const parts = string_to_kek.split(" ");
    const new_parts = [];
    parts.forEach(element => {
        new_parts.push(generate_cryptycity(element.length));
    });
    return new_parts.join(" ");
}

// one UTF-16 unit per glyph: show_decrypted swaps characters by index, so lengths must match the plain text
const ENCRYPTION_DICTIONARIES = {
    default: "☰☱☲☳☴☵☶☷",
    fire: "▲△▴▵∆⊿◬⟁",
    earth: "■□▪▫▣▤▥▦▧▨▩◫",
    water: "~≈∿≋∽∼≀⌇",
    air: "·∵∴⁘⁖⁙˙∶",
};

// a dictionary mixing several (e.g. ["fire", "earth"]), registered under "fire+earth" on first use; one name is
// that dictionary, none is "default"
function get_mixed_dictionary(names) {
    if (names.length === 0) {
        return "default";
    }
    const key = names.join("+");
    ENCRYPTION_DICTIONARIES[key] ??= names.map(name => ENCRYPTION_DICTIONARIES[name]).join("");
    return key;
}

// Roboto Mono lacks most of these, so fallback fonts draw them at varying widths: cipher_html boxes each one to 1ch
const CIPHER_GLYPHS = new Set(Object.values(ENCRYPTION_DICTIONARIES).join(""));

// display only: wraps cipher glyphs outside tags; the strings show_decrypted indexes stay unwrapped
function cipher_html(html) {
    let result = "";
    let in_tag = false;
    for (const char of html) {
        if (char === "<") {
            in_tag = true;
        }
        result += !in_tag && CIPHER_GLYPHS.has(char) ? `<span class="cipher_glyph">${char}</span>` : char;
        if (char === ">") {
            in_tag = false;
        }
    }
    return result;
}

function generate_cryptycity(how_much, dictionary = "default")
{
    const characters = ENCRYPTION_DICTIONARIES[dictionary];

    let result = '';
    let counter = 0;
    while (counter < how_much)
    {
      result += characters.charAt(Math.floor(Math.random() * characters.length));
      counter += 1;
    }
    return result;
}

// indexes of the characters outside tags: the ones a decrypt swaps
function get_text_indexes(html) {
    const indexes = [];
    let in_tag = false;
    for (let i = 0; i < html.length; i++) {
        if (html[i] === "<") {
            in_tag = true;
        }
        if (!in_tag) {
            indexes.push(i);
        }
        if (html[i] === ">") {
            in_tag = false;
        }
    }
    return indexes;
}

// a new call on the same element cancels the running one and carries on from what it shows, so repeats don't flicker
function show_decrypted(object, start_text, decrypted_text, text_replace_time=2000){
    const is_running = Boolean(object.decrypt_timers?.length);
    object.decrypt_timers?.forEach(clearTimeout);
    object.decrypt_timers = [];
    if (is_running && object.decrypt_shown_text?.length === decrypted_text.length) {
        start_text = object.decrypt_shown_text;
    }
    if (start_text.length !== decrypted_text.length) {
        object.innerHTML = decrypted_text;
        return;
    }

    const shuffled_indexes = shuffleArray(get_text_indexes(decrypted_text));
    const step_delay = text_replace_time / Math.max(1, shuffled_indexes.length);
    let current_text = start_text;
    let delay = 0;

    shuffled_indexes.forEach((index, n) => {
        current_text = setCharAt(current_text, index, decrypted_text[index]);
        const is_last = n === shuffled_indexes.length - 1;
        object.decrypt_timers.push(setTimeout(function (new_text) {
            object.innerHTML = cipher_html(new_text);
            object.decrypt_shown_text = new_text;
            if (is_last) {
                object.decrypt_timers = [];
            }
        }, delay, current_text));
        delay += step_delay;
    })
}

// show_decrypted driven by progress instead of a timer: encrypts html once, then decrypt_at(fraction) gives the
// display html with that share of its characters revealed (in a fixed random order, so it only ever moves forward)
function make_progress_decrypter(html, dictionary = "default") {
    const cryptic = encrypt_html(html, dictionary);
    const order = shuffleArray(get_text_indexes(html).filter(i => cryptic[i] !== html[i])); // spaces are never encrypted
    return function decrypt_at(fraction) {
        const revealed = Math.floor(Math.min(1, Math.max(0, fraction)) * order.length);
        const characters = cryptic.split(""); // UTF-16 units, matching the indexes
        for (let n = 0; n < revealed; n++) {
            characters[order[n]] = html[order[n]];
        }
        return cipher_html(characters.join(""));
    };
}

// a repeatable random sequence for a string seed (FNV-1a into mulberry32): the same for every player
function seeded_random(seed) {
    let state = 2166136261;
    for (let i = 0; i < seed.length; i++) {
        state = Math.imul(state ^ seed.charCodeAt(i), 16777619);
    }
    return () => {
        state = (state + 0x6D2B79F5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// the encrypted positions of cryptic (not tags, spaces or kept digits), in a fixed shuffled order for this seed
function get_reveal_order(plain, cryptic, seed) {
    const order = get_text_indexes(plain).filter(i => cryptic[i] !== plain[i]);
    const random = seeded_random(seed);
    for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
}

// of `parts` steps, how many characters `step` of them reveal: down on odd steps, up on even, all of them on the last
const get_revealed_count = (step, total, parts) => step >= parts ? total
    : step % 2 ? Math.floor(step * total / parts) : Math.ceil(step * total / parts);

// cryptic with the first count positions of order put back from plain
function reveal_partial(plain, cryptic, order, count) {
    const characters = cryptic.split("");
    for (let n = 0; n < count; n++) {
        characters[order[n]] = plain[order[n]];
    }
    return characters.join("");
}

// same length as html, tags kept, so show_decrypted can animate it back
function encrypt_html(html, dictionary = "default") {
    let result = "";
    let in_tag = false;
    for (const char of html) {
        if (char === "<") {
            in_tag = true;
        }
        result += (in_tag || char === " ") ? char : generate_cryptycity(1, dictionary);
        if (char === ">") {
            in_tag = false;
        }
    }
    return result;
}
