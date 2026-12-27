"use strict";

// Power ×(1 + u^UNLEASH_EXPONENT), u = unleashed / UNLEASH_SCALE. The pool drains a flat B per second plus half of
// itself every H seconds: dU/dt = −(B + kU), k = ln 2 / H
const UNLEASH_POUR_PER_SEC = 0.25;
const UNLEASH_SCALE = 1e3;
const UNLEASH_EXPONENT = 0.7;
const UNLEASH_BASE_DRAIN_PER_SEC = 100; // B
const UNLEASH_BASE_HALF_LIFE_S = 30; // H
const FIRE_UNLEASH_ACTIVATIONS_DIVISOR = 10;
const FIRE_T5_ALL_TIME_WEIGHT = 0.75;
const FIRE_T5_CATACLYSM_WEIGHT = 1.5;
const get_fire_t5_all_time_part = () => FIRE_T5_ALL_TIME_WEIGHT * Math.log10(1 + player.total_rune_activations / FIRE_UNLEASH_ACTIVATIONS_DIVISOR);
const get_fire_t5_cataclysm_part = () => FIRE_T5_CATACLYSM_WEIGHT * Math.log10(1 + player.cataclysm_rune_activations / FIRE_UNLEASH_ACTIVATIONS_DIVISOR);
const get_fire_tribute_5_multiplier = () => 1 + get_fire_t5_all_time_part() + get_fire_t5_cataclysm_part();
const fire_t5_part_formula = weight => `[${weight} × log10(1 + rune activations / ${FIRE_UNLEASH_ACTIVATIONS_DIVISOR})]`;
const get_fire_tribute_5_formula = () => `Essence unleashed ×${format_number(get_fire_tribute_5_multiplier(), 2)}:` +
    `<br>+${format_number(get_fire_t5_all_time_part(), 2)} all time ${fire_t5_part_formula(FIRE_T5_ALL_TIME_WEIGHT)}` +
    `<br>+${format_number(get_fire_t5_cataclysm_part(), 2)} this Cataclysm ${fire_t5_part_formula(FIRE_T5_CATACLYSM_WEIGHT)}`;
const WATER_UNLEASH_CORE_BASE = 1e5;
const WATER_UNLEASH_LOG_BASE = 5;
const EARTH_UNLEASH_POWER_UPGRADES_DIVISOR = 10;
const EARTH_UNLEASH_POWER_UPGRADES_EXPONENT = 0.4;
const AIR_UNLEASH_TICKS_DIVISOR = 200;
const get_air_tribute_5_multiplier = () => 1 + Math.log10(1 + generator_speed / AIR_UNLEASH_TICKS_DIVISOR);
const AIR_TRIBUTE_5_FORMULA = `×(1 + log10(1 + ticks/sec / ${AIR_UNLEASH_TICKS_DIVISOR}))`;
// both at once when one is borrowed (Knowledge row 3)
function get_tribute_5_pour_multiplier() {
    return (has_tribute_reward("fire", 4) ? get_fire_tribute_5_multiplier() : 1)
        * (has_tribute_reward("air", 4) ? get_air_tribute_5_multiplier() : 1);
}

const unleash_section_element = document.getElementById("unleash_section");
const unleash_button = document.getElementById("unleash_button");
const unleash_text_element = document.getElementById("unleash_text");
let is_unleash_held = false;

const UNLEASH_MIN_ESSENCE = 1000;
const is_unleash_available = () => Boolean(player.alignment);
const can_unleash = () => is_unleash_available() && player.core_fill >= UNLEASH_MIN_ESSENCE;

const UNLEASH_HINT = `Hold to pour Core Essence into the realm<br>` +
    `Pours ${UNLEASH_POUR_PER_SEC * 100}% of your current Core Essence per second`;
const UNLEASH_LOCKED_HINT = `Reach ${format_number(UNLEASH_MIN_ESSENCE)} Essence first`;

// no hint in the actives panel: its scrolling list would clip it
function setup_unleash_button(button, has_hint = true, allow_mouseover = true) {
    if (has_hint) {
        button.insertAdjacentHTML("beforeend", `<span class="hover_hint unleash_hint">${UNLEASH_HINT}</span>`);
    }
    button.addEventListener("mousedown", () => { is_unleash_held = can_unleash(); });
    button.addEventListener("touchstart", () => { is_unleash_held = can_unleash(); });
    for (const event_name of ["mouseup", "mouseleave", "touchend", "touchcancel"]) {
        button.addEventListener(event_name, () => { is_unleash_held = false; });
    }
    if (allow_mouseover || is_touch_device) { // a tap is deliberate, unlike a mouse passing over the Core
        add_mouseover_hold(button, () => { is_unleash_held = can_unleash(); }, () => { is_unleash_held = false; });
    }
}
setup_unleash_button(unleash_button);
setup_unleash_button(document.getElementById("elemental_core"), false, false);

// touch devices: a tap on the Core holds Unleash, so its formula has its own button instead of the tap's sticky :hover
if (is_touch_device) {
    const core_frame_holder = document.getElementById("core_frame_holder");
    const core_info_button = create_corner_button("core_info_button", "INFO", () => core_frame_holder.classList.toggle("is_hint_shown"));
    core_info_button.hidden = false;
    core_frame_holder.appendChild(core_info_button);
    window.addEventListener("touchend", event => {
        if (!core_info_button.contains(event.target)) {
            core_frame_holder.classList.remove("is_hint_shown");
        }
    }, {capture: true, passive: true});
}

const get_unleashed_units = () => player.unleashed / UNLEASH_SCALE;

// Confluence: exponent + GAIN / P × log10(1 + (h / HOURS)^P), h = hours in this Cataclysm. P only softens the
// start: past a few HOURS it is GAIN × log10(h / HOURS) whatever P is
const CONFLUENCE_EXPONENT_GAIN = 0.03;
const CONFLUENCE_HOURS = 0.1;
const CONFLUENCE_START_POWER = 2;
const get_cataclysm_hours = () => Math.max(0, now_ms() - player.cataclysm_started_at) / 3.6e6;
const get_unleash_exponent = () => {
    if (!is_node_active("merge_2")) {
        return UNLEASH_EXPONENT;
    }
    const hours = get_cataclysm_hours();
    return UNLEASH_EXPONENT + CONFLUENCE_EXPONENT_GAIN / CONFLUENCE_START_POWER
        * Math.log10(1 + Math.pow(hours / CONFLUENCE_HOURS, CONFLUENCE_START_POWER));
};
const get_unleash_power_multiplier = () => 1 + Math.pow(get_unleashed_units(), get_unleash_exponent());
// the best pool this Cataclysm, so Overflow never shrinks as the pool drains
const get_best_unleash_power_multiplier = () => 1 + Math.pow(player.best_unleashed / UNLEASH_SCALE, get_unleash_exponent());
const get_research_unleash_exp_multiplier = () => is_node_active("origin") ? Math.sqrt(get_unleash_power_multiplier()) : 1;
const TRIBUTE_5_DURATION_FACTORS = {
    water: () => 1 + Math.log(Math.max(1, get_core_capacity() / WATER_UNLEASH_CORE_BASE)) / Math.log(WATER_UNLEASH_LOG_BASE),
    earth: () => 1 + Math.pow(get_power_upgrade_count() / EARTH_UNLEASH_POWER_UPGRADES_DIVISOR, EARTH_UNLEASH_POWER_UPGRADES_EXPONENT),
};
const TRIBUTE_5_DURATION_FORMULAS = {
    water: `×(1 + log₅(max Core Essence / ${format_number(WATER_UNLEASH_CORE_BASE)}))`,
    earth: `×(1 + (Power upgrades / ${EARTH_UNLEASH_POWER_UPGRADES_DIVISOR})^${EARTH_UNLEASH_POWER_UPGRADES_EXPONENT})`,
};
// slows both parts of the drain: B ÷ this, H × this
function get_unleash_duration_multiplier() {
    return Object.entries(TRIBUTE_5_DURATION_FACTORS).reduce(
        (total, [alignment, factor]) => total * (has_tribute_reward(alignment, 4) ? factor() : 1),
        get_extend_duration_multiplier() * get_feat_unleash_duration_multiplier() * get_earth_dominion_unleash_duration_multiplier());
}
const get_unleash_half_life_s = () => UNLEASH_BASE_HALF_LIFE_S * get_unleash_duration_multiplier();
const get_unleash_flat_drain_per_sec = () => UNLEASH_BASE_DRAIN_PER_SEC / get_unleash_duration_multiplier();

// dU/dt = −(B + kU) solved exactly: U + B/k shrinks by e^(−kt)
function get_unleash_drained(unleashed, seconds) {
    const k = Math.LN2 / get_unleash_half_life_s();
    const offset = get_unleash_flat_drain_per_sec() / k;
    return Math.max(0, (unleashed + offset) * Math.exp(-k * seconds) - offset);
}

// until it's all drained, if nothing changes
function get_unleash_seconds_left() {
    const k = Math.LN2 / get_unleash_half_life_s();
    const offset = get_unleash_flat_drain_per_sec() / k;
    return Math.log((player.unleashed + offset) / offset) / k;
}

// for display, at the current fill; unleash() itself splits a pour by where it comes from
function get_unleash_pour_multiplier() {
    let multiplier = get_tribute_5_pour_multiplier() * (1 + get_ebb_and_flow_unleash_percent() / 100) * get_fire_torrent_multiplier()
        * (1 + get_ionization_percent() / 100) * get_merge_4_unleash_multiplier() * get_fire_dominion_pour_multiplier()
        * get_ascendancy_unleash_multiplier();
    if (has_upgrade("fire_up002") && player.core_fill < THERMAL_PRESSURE_CORE_SHARE * get_core_capacity()) {
        multiplier *= get_thermal_pressure_unleash_multiplier();
    }
    return multiplier;
}

// amount: taken from the top of the Core (call before lowering core_fill). Thermal Pressure counts
// only the part of the pour from its band
function unleash(amount) {
    if (amount <= 0) {
        return;
    }
    const capacity = get_core_capacity();
    const top = player.core_fill;
    const bottom = top - amount;
    const overlap = (low, high) => Math.max(0, Math.min(top, high) - Math.max(bottom, low));
    let counted = amount;
    if (has_upgrade("fire_up002")) {
        counted += overlap(0, THERMAL_PRESSURE_CORE_SHARE * capacity) * (get_thermal_pressure_unleash_multiplier() - 1);
    }
    const gained = counted * get_tribute_5_pour_multiplier() * (1 + get_ebb_and_flow_unleash_percent() / 100) * get_fire_torrent_multiplier()
        * (1 + get_ionization_percent() / 100) * get_merge_4_unleash_multiplier() * get_fire_dominion_pour_multiplier()
        * get_ascendancy_unleash_multiplier();
    player.unleashed += gained;
    player.total_unleashed += gained;
    player.unleashed_this_cataclysm += gained;
    player.best_unleashed = Math.max(player.best_unleashed, player.unleashed);
}

const AUTO_UNLEASH_MODES = ["off", "asap", "full"];
const AUTO_UNLEASH_FULL_PERCENTS = ["10", "25", "100"];
const has_auto_unleash = () => has_remnant_upgrade("automate_4");
const get_auto_unleash_mode = () => has_auto_unleash() ? player.auto_unleash_mode : "off";

// ASAP pours like a held button (see unleash_tick); FULL unleashes in one go
const is_unleash_pouring = () => (is_unleash_held || get_auto_unleash_mode() === "asap") && is_unleash_available();

// runs before the core fills this tick, so FULL sees a full core
function auto_unleash_tick(dt) {
    const capacity = get_core_capacity();
    if (get_auto_unleash_mode() !== "full" || !is_unleash_available() || is_unleash_held || !capacity || !is_core_full(dt)) {
        return;
    }
    const amount = Math.min(player.core_fill, capacity * Number(player.auto_unleash_full_percent) / 100);
    unleash(amount);
    player.core_fill -= amount;
    if (player.auto_unleash_full_percent === "100") {
        record_full_unleash();
    }
}

const auto_unleash_mode_toggles = [];

function create_auto_unleash_mode_toggle() {
    const toggle = document.createElement("div");
    toggle.className = "auto_buy_toggle auto_buy_toggle_inline unleash_auto_toggle";
    toggle.setAttribute("role", "radiogroup");
    toggle.setAttribute("aria-label", "Auto-Unleash");
    toggle.innerHTML = `AUTO<span class="auto_buy_modes">` +
        AUTO_UNLEASH_MODES.map(mode => `<button type="button" class="auto_buy_mode" role="radio" data-mode="${mode}">${mode.toUpperCase()}</button>`).join("") +
        `</span><span class="auto_buy_modes auto_unleash_percents" role="radiogroup" aria-label="FULL unleashes">` +
        AUTO_UNLEASH_FULL_PERCENTS.map(percent => `<button type="button" class="auto_buy_mode" role="radio" data-percent="${percent}">${percent}%</button>`).join("") +
        `</span>`;
    for (const button of toggle.querySelectorAll(".auto_buy_mode")) {
        button.onclick = () => {
            if (button.dataset.mode) {
                player.auto_unleash_mode = button.dataset.mode;
            }
            else {
                player.auto_unleash_full_percent = button.dataset.percent;
            }
            render_auto_unleash_mode_toggles();
        };
    }
    paint_auto_unleash_mode_toggle(toggle); // not in the page yet, so render_auto_unleash_mode_toggles would drop it
    auto_unleash_mode_toggles.push(toggle);
    return toggle;
}

function paint_auto_unleash_mode_toggle(toggle) {
    toggle.hidden = !has_auto_unleash();
    toggle.querySelector(".auto_unleash_percents").hidden = player.auto_unleash_mode !== "full";
    for (const button of toggle.querySelectorAll(".auto_buy_mode")) {
        const is_selected = button.dataset.mode
            ? button.dataset.mode === player.auto_unleash_mode
            : button.dataset.percent === player.auto_unleash_full_percent;
        button.classList.toggle("is_selected", is_selected);
        button.setAttribute("aria-checked", is_selected);
    }
}

function render_auto_unleash_mode_toggles() {
    // the actives panel rebuilds its list: drop the copies it threw away
    for (let i = auto_unleash_mode_toggles.length - 1; i >= 0; i--) {
        if (!auto_unleash_mode_toggles[i].isConnected) {
            auto_unleash_mode_toggles.splice(i, 1);
        }
    }
    auto_unleash_mode_toggles.forEach(paint_auto_unleash_mode_toggle);
}

const unleash_pour_element = create_unleash_pour_element();
unleash_button.after(unleash_pour_element, create_auto_unleash_mode_toggle());

// drain first, then pour: the drain is exact for any dt
function unleash_tick(dt) {
    if (player.unleashed > 0) {
        player.unleashed = get_unleash_drained(player.unleashed, dt / 1000);
    }
    if (is_unleash_pouring()) {
        const amount = player.core_fill * Math.min(1, UNLEASH_POUR_PER_SEC * dt / 1000);
        unleash(amount);
        player.core_fill -= amount;
    }
}

function reset_unleash() {
    player.unleashed = 0;
    player.best_unleashed = 0;
    player.unleashed_this_cataclysm = 0;
    is_unleash_held = false;
}

// has_hint: the hover formula; not in the actives panel, whose scrolling list would clip it
// under the Unleash button; empty (and hidden) until something boosts it
const get_unleash_pour_text = () => get_unleash_pour_multiplier() > 1 ? `×${format_number(get_unleash_pour_multiplier(), 2)} all Essence unleashed` : "";

function create_unleash_pour_element() {
    const element = document.createElement("p");
    element.className = "realm_feature_hint unleash_pour";
    return element;
}

function render_unleash_pour(element) {
    const text = get_unleash_pour_text();
    element.hidden = !text;
    set_text(element, text);
}

function get_unleash_text(has_hint = false) {
    // one line per bonus, padded with blank ones while nothing is unleashed, so the height never jumps
    const has_exp_boost = is_node_active("origin");
    const has_core_boost = is_node_active("fire_1");
    const bonuses = [`×${format_number(get_unleash_power_multiplier(), 2)} Power`];
    if (has_exp_boost) {
        bonuses.push(`×${format_number(get_research_unleash_exp_multiplier(), 2)} rune exp`);
    }
    if (has_core_boost) {
        bonuses.push(`×${format_number(get_research_unleash_core_multiplier(), 2)} Essence gain`);
    }
    const text = player.unleashed > 0
        ? [`Unleashed ${format_number(player.unleashed)}, ${format_duration(get_unleash_seconds_left() * 1000)} left`, ...bonuses].join("<br>")
        : ["Nothing unleashed", ...bonuses.map(() => "&nbsp;")].join("<br>");
    if (!has_hint) {
        return text;
    }
    const scale = format_number(UNLEASH_SCALE);
    const exp_formula = has_exp_boost ? "Rune exp ×√(Power multiplier)<br>" : "";
    const core_formula = has_core_boost ? `Core Essence gain ×(Power multiplier)^(1/${SPREADING_ROOT})<br>` : "";
    return text + `<span class="hover_hint">Power ×(1 + (Unleashed / ${scale})^${format_number(get_unleash_exponent(), 3)})<br>${exp_formula}${core_formula}` +
        `Drains ${format_number(get_unleash_flat_drain_per_sec(), 1)}/s + half every ${format_number(get_unleash_half_life_s(), 1)}s</span>`;
}

function unleash_render() {
    render_auto_unleash_mode_toggles();
    unleash_section_element.hidden = !is_unleash_available();
    if (unleash_section_element.hidden) {
        return;
    }
    unleash_button.classList.toggle("is_held", is_unleash_pouring() && player.core_fill > 0);
    unleash_button.disabled = !can_unleash() && !is_unleash_pouring();
    set_html_if_changed(unleash_button.querySelector(".unleash_hint"), unleash_button.disabled ? UNLEASH_LOCKED_HINT : UNLEASH_HINT);
    render_unleash_pour(unleash_pour_element);
    set_html_if_changed(unleash_text_element, get_unleash_text(true));
}
