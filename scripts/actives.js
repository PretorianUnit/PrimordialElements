"use strict";

const actives_panel_element = document.getElementById("actives_panel");
const actives_tabs_element = document.getElementById("actives_tabs");
const actives_list_element = document.getElementById("actives_list");

const ACTIVES_TABS = {
    runes: {title: "Active runes", icon: shard_icon()},
    core: {title: "Elemental Core", icon: `<svg class="rune_icon infusion_icon" role="img" aria-label="elemental core"><use href="#infusion_icon"></use></svg>`},
    dominion: {title: "Dominion", icon: `<svg class="rune_icon infusion_icon" role="img" aria-label="dominion"><use href="#crown_icon"></use></svg>`},
};

let actives_tab = "runes";
let actives_rows_key = null;
let actives_rows = [];
let actives_core = null;
let actives_dominion_buttons = {};
let actives_dominion_hint = null;

for (const [name, tab] of Object.entries(ACTIVES_TABS)) {
    const button = document.createElement("button");
    button.className = "actives_tab_button";
    button.dataset.tab = name;
    button.title = tab.title;
    button.innerHTML = tab.icon;
    button.addEventListener("click", () => { actives_tab = name; });
    actives_tabs_element.appendChild(button);
}
const actives_dominion_tab_button = actives_tabs_element.querySelector('[data-tab="dominion"]');

const actives_sort_element = document.getElementById("actives_sort");
const actives_sort_buttons = actives_sort_element.querySelectorAll(".auto_buy_mode");
for (const button of actives_sort_buttons) {
    button.addEventListener("click", () => { player.actives_sort = button.dataset.sort; });
}

function compare_active_effects(a, b) {
    if (player.actives_sort === "element" && a.rune_name !== b.rune_name) {
        return ALIGNMENTS.indexOf(a.rune_name) - ALIGNMENTS.indexOf(b.rune_name);
    }
    return a.unlock_level - b.unlock_level;
}

// every seen Active, also below its level (shown off): the list doesn't change as levels reset and climb back
function get_shown_active_effects() {
    return Object.entries(rune_effects).flatMap(([rune_name, effects]) =>
        effects.filter((effect, index) => effect.is_activatable() && index < player.runes[rune_name].revealed_effects))
        .sort(compare_active_effects);
}

// hidden, not removed, on the Core tab, so switching tabs doesn't move the panel's content
function render_actives_sort() {
    actives_sort_element.style.visibility = actives_tab === "runes" ? "" : "hidden";
    actives_sort_element.style.display = actives_tab === "dominion" ? "none" : ""; // no room kept: the hint heads it
    for (const button of actives_sort_buttons) {
        const is_selected = button.dataset.sort === player.actives_sort;
        button.classList.toggle("is_selected", is_selected);
        button.setAttribute("aria-checked", is_selected);
    }
}

function build_actives_list(effects) {
    actives_list_element.innerHTML = "";
    actives_rows.forEach(row => row.size_hold.release());
    actives_rows = [];
    actives_core = null;
    actives_dominion_buttons = {};
    actives_dominion_hint = null;
    if (actives_tab === "core") {
        build_actives_core();
        return;
    }
    if (actives_tab === "dominion") {
        build_actives_dominion();
        return;
    }
    if (effects.length === 0) {
        actives_list_element.innerHTML = `<p class="realm_feature_hint">No activatable runes yet</p>`;
        return;
    }
    for (const effect of effects) {
        const element = document.createElement("div");
        element.className = "actives_row";
        element.innerHTML = `<p class="actives_row_text">${rune_icon(effect.rune_name)} <span></span></p>`;
        const button = create_activate_button(effect);
        element.appendChild(button);
        add_auto_active_listener(element, effect);
        // no right-click on touch devices: a corner button, as in the rune lanes
        const auto_button = is_touch_device ? create_corner_button("auto_active_button", "AUTO", () => toggle_auto_active(effect)) : null;
        if (auto_button) {
            element.appendChild(auto_button);
        }
        actives_list_element.appendChild(element);
        // a row doesn't shrink when its text briefly wraps to fewer lines (values and "[next …]" come and go every
        // run), so the rows below don't jump
        const row = {effect: effect, element: element, text_element: element.querySelector(".actives_row_text > span:last-child"), button: button, auto_button, last_text: null};
        row.size_hold = create_size_hold(element, {
            measure: target => { target.style.minHeight = ""; return target.offsetHeight; }, // update re-applies the hold
            shrink_after_ms: SIZE_SHRINK_AFTER_MS,
            on_reset: () => { row.last_text = null; },
        });
        actives_rows.push(row);
    }
}

function build_actives_core() {
    const core_element = document.createElement("div");
    core_element.className = "actives_core";
    core_element.innerHTML =
        `<div class="actives_core_bar"><span class="actives_core_fill"></span></div>` +
        `<p class="actives_core_amount"></p>` +
        `<p class="actives_core_rate"></p>` +
        `<div class="actives_discharge" hidden><button class="discharge_button">Unleash</button><p class="actives_flux"></p></div>`;
    actives_list_element.appendChild(core_element);
    setup_unleash_button(core_element.querySelector(".discharge_button"), false);
    const pour_element = create_unleash_pour_element();
    core_element.querySelector(".discharge_button").after(pour_element, create_auto_unleash_mode_toggle());
    actives_core = {
        fill_element: core_element.querySelector(".actives_core_fill"),
        amount_element: core_element.querySelector(".actives_core_amount"),
        rate_element: core_element.querySelector(".actives_core_rate"),
        discharge_element: core_element.querySelector(".actives_discharge"),
        discharge_button: core_element.querySelector(".discharge_button"),
        unleash_text_element: core_element.querySelector(".actives_flux"),
        pour_element,
    };
}

function build_actives_dominion() {
    const element = document.createElement("div");
    element.className = "actives_dominion";
    actives_dominion_hint = document.createElement("p");
    actives_dominion_hint.className = "realm_feature_hint dominion_hint";
    element.appendChild(actives_dominion_hint);
    for (const name of LORD_NAMES.filter(is_dominion_unlocked)) {
        actives_dominion_buttons[name] = create_dominion_button(name,
            `<img class="dominion_crown" src="assets/icons/${name}_crown.svg" alt="">DOMINION`);
        element.appendChild(actives_dominion_buttons[name]);
    }
    actives_list_element.appendChild(element);
}

function render_actives_core() {
    const capacity = get_core_capacity();
    actives_core.fill_element.style.width = capacity ? (Math.min(1, player.core_fill / capacity) * 100).toFixed(2) + "%" : "0%";
    set_text(actives_core.amount_element, `${format_number(player.core_fill)}/${format_number(capacity)} Core Essence`);
    set_text(actives_core.rate_element, get_core_rate_text());
    actives_core.discharge_element.hidden = !is_unleash_available();
    if (!actives_core.discharge_element.hidden) {
        actives_core.discharge_button.classList.toggle("is_held", is_unleash_pouring() && player.core_fill > 0);
        actives_core.discharge_button.disabled = !can_unleash() && !is_unleash_pouring();
        render_unleash_pour(actives_core.pour_element);
        set_html_if_changed(actives_core.unleash_text_element, get_unleash_text());
    }
}

let is_actives_panel_shown = null; // null until the first render, which shows/hides without fading

function render_actives_visibility() {
    const shown = player.cataclysms > 0 && !is_cataclysm_anim_playing;
    actives_panel_element.style.display = shown && main_tabs_manager.current_tab === "generator_button" ? "" : "none";
    if (shown === is_actives_panel_shown) {
        return;
    }
    const is_first_render = is_actives_panel_shown === null;
    is_actives_panel_shown = shown;
    if (!shown) {
        hide_element(actives_panel_element);
    }
    else if (is_first_render) {
        actives_panel_element.style.opacity = 1;
        actives_panel_element.style.visibility = "visible";
    }
    else {
        fade_in(actives_panel_element);
    }
}

function actives_render() {
    render_actives_visibility();
    if (!is_actives_panel_shown) {
        return;
    }
    const unlocked_dominions = LORD_NAMES.filter(is_dominion_unlocked);
    actives_dominion_tab_button.hidden = unlocked_dominions.length === 0;
    actives_dominion_tab_button.classList.toggle("has_notification", actives_tab !== "dominion" && (is_dominion_pick_pending() || has_unseen_dominion()));
    if (actives_dominion_tab_button.hidden && actives_tab === "dominion") {
        actives_tab = "runes";
    }
    for (const button of actives_tabs_element.children) {
        button.classList.toggle("is_active", button.dataset.tab === actives_tab);
    }
    render_actives_sort();
    const effects = actives_tab === "runes" ? get_shown_active_effects() : [];
    const key = actives_tab + "|" + (actives_tab === "dominion" ? unlocked_dominions : effects.map(effect => effect.id)).join(",");
    if (key !== actives_rows_key) {
        actives_rows_key = key;
        build_actives_list(effects);
    }
    const core_class = "core_" + (player.alignment ?? "fire");
    if (!actives_panel_element.classList.contains(core_class)) {
        actives_panel_element.classList.remove("core_fire", "core_water", "core_earth", "core_air");
        actives_panel_element.classList.add(core_class);
    }
    if (actives_core) {
        render_actives_core();
    }
    if (actives_dominion_hint) {
        set_html_if_changed(actives_dominion_hint, get_dominion_hint_html());
    }
    for (const [name, button] of Object.entries(actives_dominion_buttons)) {
        render_dominion_button(name, button);
    }
    for (const row of actives_rows) {
        const text = row.effect.get_short_text();
        if (text !== row.last_text) {
            row.last_text = text;
            row.text_element.innerHTML = text;
            row.size_hold.update();
        }
        row.element.classList.toggle("is_off", !row.effect.is_unlocked());
        render_activate_button(row.effect, row.button);
        if (row.auto_button) {
            render_auto_button(row.effect, row.auto_button);
        }
    }
    fit_actives_list();
}

const ACTIVES_PANEL_GAP_PX = 12;
const energy_container_element = document.getElementById("energy_container");

function fit_actives_list() {
    if (getComputedStyle(actives_panel_element).position !== "absolute") {
        actives_panel_element.style.left = "";
        actives_list_element.style.height = "";
        return;
    }
    const boxes_right = Math.max(current_goal_container.getBoundingClientRect().right, energy_container_element.getBoundingClientRect().right);
    actives_panel_element.style.left = Math.ceil(boxes_right + window.scrollX + ACTIVES_PANEL_GAP_PX) + "px";
    const panel_bottom_inset = actives_panel_element.getBoundingClientRect().bottom - actives_list_element.getBoundingClientRect().bottom;
    const space = extra_tabs_buttons_container.getBoundingClientRect().top - ACTIVES_PANEL_GAP_PX - panel_bottom_inset - actives_list_element.getBoundingClientRect().top;
    actives_list_element.style.height = Math.max(80, Math.floor(space)) + "px";
}
