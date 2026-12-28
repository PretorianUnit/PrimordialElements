"use strict";

const cataclysm_buttons = [...document.querySelectorAll(".cataclysm_button")];
const cataclysm_fill_elements = cataclysm_buttons.map(button => button.querySelector(".cataclysm_fill"));
const cataclysm_preview_elements = cataclysm_buttons.map(button => button.querySelector(".cataclysm_preview"));
const cataclysm_modal = document.getElementById("cataclysm_modal");
const cataclysm_choices_element = document.getElementById("cataclysm_choices");
const cataclysm_confirm_button = document.getElementById("cataclysm_confirm_button");

const CATACLYSM_MIN_ENERGY = 1e8;
const get_cataclysm_energy = () => player.energy_earned_this_cataclysm;
const CATACLYSM_HOLD_MS = 2000;
const ALIGNMENTS = ["fire", "earth", "air", "water"];

const ELEMENTAL_SHARD_MIN_LOG10 = 8;
const ELEMENTAL_SHARD_STEP_LOG10 = 2;
const REMNANT_RATE_FROM_GAIN = 1e6; // from here each Remnant needs so little more Energy that [next: …] twitches

let cataclysm_hold_started_at = null;
let selected_alignment = null;
let last_cataclysm_preview = null;

// each preview's gain and [next: …] column widths, held at their widest (style.css .cataclysm_preview)
const create_preview_column_hold = (preview, property) => create_size_hold(preview, {
    axis: "width",
    apply: (target, px) => target.style.setProperty(property, px === null ? "" : px + "px"),
    shrink_after_ms: SIZE_SHRINK_AFTER_MS,
    remeasure: false,
});
const cataclysm_preview_column_holds = cataclysm_preview_elements.map(preview => [
    [".cataclysm_gain", create_preview_column_hold(preview, "--cataclysm-gain-w")],
    [".cataclysm_next", create_preview_column_hold(preview, "--cataclysm-next-w")],
]);

function can_cataclysm() {
    return get_cataclysm_energy().gte(CATACLYSM_MIN_ENERGY);
}

// the tiny nudge keeps exact powers of 100 from rounding just under a step
function get_elemental_shard_gain(energy) {
    const log10 = Decimal.log10(energy);
    if (!(log10 >= ELEMENTAL_SHARD_MIN_LOG10)) { // also catches 0 (−Infinity)
        return 0;
    }
    return 1 + Math.floor((log10 - ELEMENTAL_SHARD_MIN_LOG10) / ELEMENTAL_SHARD_STEP_LOG10 + 1e-9);
}

// Remnants climb smoothly between the shards' ×100 steps (the same value at each step): 1 more per ×100^(1/multiplier) Energy
function get_remnant_steps(energy) {
    const log10 = Decimal.log10(energy);
    return log10 >= ELEMENTAL_SHARD_MIN_LOG10 ? 1 + (log10 - ELEMENTAL_SHARD_MIN_LOG10) / ELEMENTAL_SHARD_STEP_LOG10 : 0;
}

const get_remnant_multiplier = () => get_research_remnant_multiplier() * get_feat_remnant_multiplier() * get_earth_bedrock_remnant_multiplier();

const get_cataclysm_remnant_gain = energy =>
    Math.floor((get_remnant_steps(energy) + get_feat_base_remnants()) * get_remnant_multiplier() + 1e-9);

function get_energy_for_next_remnant(energy) {
    if (Decimal.lt(energy, CATACLYSM_MIN_ENERGY)) {
        return new Decimal(CATACLYSM_MIN_ENERGY);
    }
    const steps = (get_cataclysm_remnant_gain(energy) + 1) / get_remnant_multiplier() - get_feat_base_remnants();
    return Decimal.pow(10, ELEMENTAL_SHARD_MIN_LOG10 + ELEMENTAL_SHARD_STEP_LOG10 * (steps - 1));
}

function get_energy_for_elemental_shards(shards) {
    return Decimal.pow(10, ELEMENTAL_SHARD_MIN_LOG10 + ELEMENTAL_SHARD_STEP_LOG10 * (shards - 1));
}

// only a new best for that element adds any
function get_new_elemental_shards(name, energy) {
    return Math.max(0, get_elemental_shard_gain(energy) - player.elemental_shards[name]);
}

// realm: a Lord's element for its challenge 5 run (lords.js), else null: any Cataclysm ends a realm run
function cataclysm(alignment, realm = null) {
    check_cataclysm_feats();
    record_cataclysm_history();
    record_sunkenreach_exit();
    player.bought_basics_this_cataclysm = false;
    player.has_bought_crystal_this_cataclysm = false;
    player.has_bought_speed_this_cataclysm = false;
    player.has_bought_upgrade_this_cataclysm = false;
    player.has_compressed_this_cataclysm = false;
    add_minor_exp("fire", FIRE_CATACLYSM_EXP * get_cataclysm_count_multiplier()); // counts as its effective Cataclysms
    if (player.alignment) {
        player.elemental_shards[player.alignment] += get_new_elemental_shards(player.alignment, get_cataclysm_energy());
        player.cataclysms_by_alignment[player.alignment] += 1;
    }
    const remnants_gained = get_cataclysm_remnant_gain(get_cataclysm_energy());
    check_remnant_gain_feat(remnants_gained);
    player.full_core_cataclysm_run = player.alignment && is_core_full(100) ? player.full_core_cataclysm_run + 1 : 0;
    player.realm_remnants += remnants_gained;
    player.total_realm_remnants += remnants_gained;
    player.max_energy_this_cataclysm = new Decimal(0);
    player.energy_earned_this_cataclysm = new Decimal(0);
    const kept_min_speed_bought = has_remnant_upgrade("expedite_2") ? Math.floor(player.start_speed_bought / 2) : 0;
    reset_condense_layer();
    player.start_speed_bought = kept_min_speed_bought;
    player.empty_shards = 0;
    player.shard_creep = 0;
    player.fire_first_crits_spent = [];
    reset_tributes();
    reset_core();
    reset_unleash();
    player.lord_realm = realm;
    player.dominion_ready_at = 0;

    // edit in place: the Rune objects keep references to these
    const kept_level = has_remnant_upgrade("expedite_3") ? 1 : 0;
    for (const [name, rune_object] of Object.entries(all_runes)) {
        const rune = rune_object.player_rune_object;
        rune.level = is_element_allowed(name) ? kept_level : 0;
        // revealed_effects is kept, and so are the rows: seen effects stay readable, shown as off until their level again
        rune.progress = 0;
        rune_object.last_fill_percentage = null;
    }

    // must match the defaults in game.js
    player.activations = {};
    player.rune_activation_times = [];
    player.water_ebb = {started_at: 0, half_period_s: 0};
    player.air_target = "air";
    player.air_next_target = null;
    player.air_switch_at = 0;
    player.earth_focus = {target: "earth", switch_at: 0};
    player.lv200_casts = {fire: 0, water: 0, earth: 0};
    player.fire_spark_primed = 0;
    player.water_undertow_at = null;
    player.has_cast_non_water_this_cataclysm = false;
    player.full_unleash_times = [];

    player.alignment = alignment;
    player.cataclysms += 1;
    player.cataclysm_started_at = now_ms();
    player.cataclysm_rune_activations = 0;
    player.cataclysm_rune_crits = 0;
    player.skyfront_calm_s = 0;
    player.rockstead_dark_growths = 0;
    is_alignment_glow_waiting = true;
}

const alignment_glow_element = document.getElementById("alignment_glow");
let is_alignment_glow_waiting = false; // during a Cataclysm: stays off until the reset animation ends

function fade_out_alignment_glow(duration_ms) {
    is_alignment_glow_waiting = true;
    alignment_glow_element.style.transition = `opacity ${duration_ms}ms linear`;
}

function render_alignment_glow() {
    if (is_alignment_glow_waiting && !is_cataclysm_anim_playing) {
        is_alignment_glow_waiting = false;
        alignment_glow_element.style.transition = "";
    }
    const visible = player.alignment !== null && !is_alignment_glow_waiting && main_tabs_manager.current_tab === "generator_button";
    if (visible) {
        const glow_class = "alignment_glow_" + player.alignment;
        if (alignment_glow_element.className.replace(" is_visible", "") !== glow_class) {
            alignment_glow_element.className = glow_class;
            void alignment_glow_element.offsetWidth;
        }
    }
    alignment_glow_element.classList.toggle("is_visible", visible);
}

function start_cataclysm_hold() {
    if (can_cataclysm() && cataclysm_modal.hidden) {
        cataclysm_hold_started_at = Date.now();
    }
}

function cancel_cataclysm_hold() {
    if (!cataclysm_modal.hidden) {
        return;
    }
    cataclysm_hold_started_at = null;
    for (const fill of cataclysm_fill_elements) {
        fill.style.transform = "scaleX(0)";
    }
}

for (const button of cataclysm_buttons) {
    button.addEventListener("mousedown", start_cataclysm_hold);
    button.addEventListener("touchstart", start_cataclysm_hold);
    for (const event_name of ["mouseup", "mouseleave", "touchend", "touchcancel"]) {
        button.addEventListener(event_name, cancel_cataclysm_hold);
    }
}

function open_cataclysm_modal() {
    cataclysm_modal.hidden = false;
    cataclysm_stay_button.hidden = !player.lord_realm;
    if (player.lord_realm) {
        cataclysm_stay_button.innerHTML = `Stay in ${LORD_REALM_NAMES[player.lord_realm]}`;
    }
    select_alignment(null);
}

function close_cataclysm_modal() {
    cataclysm_modal.hidden = true;
    select_alignment(null);
    cancel_cataclysm_hold();
}

function select_alignment(name) {
    selected_alignment = name;
    for (const choice of cataclysm_choices_element.querySelectorAll(".cataclysm_choice")) {
        choice.classList.toggle("is_selected", choice.dataset.alignment === name);
    }
    cataclysm_stay_button.classList.toggle("is_selected", name === CATACLYSM_STAY);
    cataclysm_choices_element.classList.toggle("has_selection", name !== null);
    cataclysm_stay_button.classList.toggle("is_dimmed", name !== null && name !== CATACLYSM_STAY);
    cataclysm_confirm_button.disabled = !name;
    if (name === null) {
        pending_borrowed_tributes = {...player.borrowed_tributes};
    }
    render_cataclysm_borrow();
}

// Knowledge row 3: the crossing element's Tribute to borrow, picked here only, so never mid-run. Kept apart until
// CONFIRM, so a cancelled dialog leaves the current run's pick alone. Built on first use: tributes.js loads later
let pending_borrowed_tributes = {};
let cataclysm_borrow_element = null;

function build_cataclysm_borrow() {
    cataclysm_borrow_element = document.createElement("div");
    cataclysm_borrow_element.id = "cataclysm_borrow";
    cataclysm_borrow_element.innerHTML = `<p class="cataclysm_borrow_title"></p><div class="cataclysm_borrow_choices">` +
        BORROWABLE_TRIBUTE_INDICES.map(index => `<button class="cataclysm_borrow_choice" data-index="${index}">Tribute ${index + 1}</button>`).join("") +
        `</div><p class="cataclysm_borrow_reward"></p>`;
    cataclysm_confirm_button.before(cataclysm_borrow_element);
    for (const button of cataclysm_borrow_element.querySelectorAll(".cataclysm_borrow_choice")) {
        button.addEventListener("click", () => {
            const index = Number(button.dataset.index);
            pending_borrowed_tributes[selected_alignment] = pending_borrowed_tributes[selected_alignment] === index ? null : index;
            render_cataclysm_borrow();
        });
    }
}

function render_cataclysm_borrow() {
    const is_shown = selected_alignment !== null && selected_alignment !== CATACLYSM_STAY && can_borrow_tribute(selected_alignment);
    if (!is_shown) {
        if (cataclysm_borrow_element) {
            cataclysm_borrow_element.hidden = true;
        }
        return;
    }
    if (!cataclysm_borrow_element) {
        build_cataclysm_borrow();
    }
    cataclysm_borrow_element.hidden = false;
    const from = TRIBUTE_BORROW[selected_alignment].from;
    const picked = pending_borrowed_tributes[selected_alignment] ?? null;
    cataclysm_borrow_element.querySelector(".cataclysm_borrow_title").innerHTML = `Borrow a ${alignment_small_icon(from)} Tribute`;
    for (const button of cataclysm_borrow_element.querySelectorAll(".cataclysm_borrow_choice")) {
        button.classList.toggle("is_selected", Number(button.dataset.index) === picked);
    }
    cataclysm_borrow_element.querySelector(".cataclysm_borrow_reward").innerHTML =
        picked === null ? "None picked" : get_tribute_reward_text(from, picked);
}

const ALIGNMENT_DESCRIPTIONS = {
    fire: "Fast<br>Burst",
    earth: "Steady<br>Crystals",
    air: "Steady<br>Combos",
    water: "Steady<br>Volume",
};

cataclysm_choices_element.innerHTML = ALIGNMENTS.map(name =>
    `<button class="cataclysm_choice cataclysm_choice_${name}" data-alignment="${name}">${alignment_icon(name)}` +
    `<span class="cataclysm_choice_description">${ALIGNMENT_DESCRIPTIONS[name]}</span></button>`).join("");
for (const choice of cataclysm_choices_element.querySelectorAll(".cataclysm_choice")) {
    choice.addEventListener("click", () => select_alignment(choice.dataset.alignment));
}
const CATACLYSM_STAY = "stay";
const cataclysm_stay_button = document.createElement("button");
cataclysm_stay_button.id = "cataclysm_stay";
cataclysm_stay_button.hidden = true;
cataclysm_stay_button.addEventListener("click", () => select_alignment(CATACLYSM_STAY));
cataclysm_choices_element.after(cataclysm_stay_button);
select_alignment(null);

cataclysm_confirm_button.addEventListener("click", () => {
    if (!selected_alignment) {
        return;
    }
    if (selected_alignment === CATACLYSM_STAY) {
        const realm = player.lord_realm;
        close_cataclysm_modal();
        play_cataclysm_animation(realm, () => cataclysm(realm, realm));
        return;
    }
    const alignment = selected_alignment;
    player.borrowed_tributes[alignment] = pending_borrowed_tributes[alignment] ?? null;
    close_cataclysm_modal();
    play_cataclysm_animation(alignment, () => cataclysm(alignment));
});

cataclysm_modal.addEventListener("click", event => {
    if (event.target === cataclysm_modal) {
        close_cataclysm_modal();
    }
});

function render_cataclysm_preview(enabled) {
    // grid cells (style.css): gains right-aligned in the first column, [next: …] left-aligned in the second
    const gain_cell = html => `<span class="cataclysm_gain">${html}</span>`;
    const next_cell = html => `<span class="cataclysm_next">${html}</span>`;
    const wide_cell = html => `<span class="cataclysm_wide">${html}</span>`;
    let html = "";
    // only before the first Cataclysm; after it, the same cells as any run (+0 until the minimum), so the start of a
    // run doesn't twitch
    if (!enabled && player.cataclysms === 0) {
        html = wide_cell(`Earn ${format_number(Decimal.sub(CATACLYSM_MIN_ENERGY, get_cataclysm_energy()).ceil())} more Energy`);
    }
    else {
        const energy = get_cataclysm_energy();
        const next_text = target_energy => `[next: ${format_number(Decimal.max(1, target_energy.sub(energy).ceil()))} Energy]`;
        const gain = get_elemental_shard_gain(energy);
        const remnant_gain = enabled ? get_cataclysm_remnant_gain(energy) : 0; // the feats' base Remnants count only once it's allowed
        const remnants_amount = realm_remnant_amount(`+${format_number(remnant_gain)}`);
        const is_rate = remnant_gain >= REMNANT_RATE_FROM_GAIN;
        const remnants_next = is_rate
            ? `[${format_number(remnant_gain / Math.max(1 / 60, get_cataclysm_hours() * 60))}/min]`
            : next_text(get_energy_for_next_remnant(energy));
        // the short rate would leave its row lop-sided in the grid, so it gets a centred row of its own
        const remnants_row = is_rate
            ? wide_cell(`${remnants_amount} ${remnants_next}`)
            : gain_cell(remnants_amount) + next_cell(remnants_next);
        if (!player.alignment) {
            html = remnants_row;
        }
        else {
            const best = Math.max(player.elemental_shards[player.alignment], gain);
            const shards_amount = `+${format_number(get_new_elemental_shards(player.alignment, energy))} ${elemental_shard_icon(player.alignment)}`;
            const shards_next = next_text(get_energy_for_elemental_shards(best + 1));
            html = remnants_next === shards_next
                ? wide_cell(`${remnants_amount} ${shards_amount}`) + wide_cell(remnants_next)
                : remnants_row + gain_cell(shards_amount) + next_cell(shards_next);
        }
    }
    if (html !== last_cataclysm_preview) {
        last_cataclysm_preview = html;
        for (const preview of cataclysm_preview_elements) {
            preview.innerHTML = html;
        }
    }
    // every render, so a narrower column's shrink wait keeps running; the full-width lines have no such cells
    cataclysm_preview_elements.forEach((preview, index) => {
        for (const [selector, hold] of cataclysm_preview_column_holds[index]) {
            const cells = [...preview.querySelectorAll(selector)];
            if (cells.length > 0) {
                hold.update(Math.max(...cells.map(cell => cell.offsetWidth)));
            }
        }
    });
}

const cataclysm_shard_hint_element = document.getElementById("cataclysm_shard_hint");
let last_cataclysm_shard_hint = null;

function render_cataclysm_shard_hint(enabled) {
    const html = enabled && player.alignment ? `Shard bonus: ${get_shard_scaling_html(player.alignment)}` : "";
    if (html !== last_cataclysm_shard_hint) {
        last_cataclysm_shard_hint = html;
        cataclysm_shard_hint_element.innerHTML = html;
    }
}

const cataclysm_panel_element = document.getElementById("cataclysm_panel");
const actives_panel_for_size = document.getElementById("actives_panel");
const CATACLYSM_PANEL_GAP_PX = 12;
let is_cataclysm_panel_shown = null; // null until the first render, which shows/hides without fading

const CATACLYSM_PANEL_TABS = {
    compress: {title: "Compress", icon: shard_icon()},
    cataclysm: {title: "Cataclysm", icon: `<svg class="rune_icon infusion_icon" role="img" aria-label="cataclysm"><use href="#infusion_icon"></use></svg>`},
};
const cataclysm_panel_tabs_element = document.getElementById("cataclysm_panel_tabs");
const cataclysm_panel_panes = [...cataclysm_panel_element.querySelectorAll(".cataclysm_panel_pane")];
let cataclysm_panel_tab = "cataclysm";

for (const [name, tab] of Object.entries(CATACLYSM_PANEL_TABS)) {
    const button = document.createElement("button");
    button.className = "actives_tab_button";
    button.dataset.tab = name;
    button.title = tab.title;
    button.innerHTML = tab.icon;
    button.addEventListener("click", () => { cataclysm_panel_tab = name; });
    cataclysm_panel_tabs_element.appendChild(button);
}

function render_cataclysm_panel_tabs() {
    for (const button of cataclysm_panel_tabs_element.children) {
        button.classList.toggle("is_active", button.dataset.tab === cataclysm_panel_tab);
    }
    for (const pane of cataclysm_panel_panes) {
        pane.hidden = pane.dataset.pane !== cataclysm_panel_tab;
    }
}

function render_cataclysm_panel() {
    const shown = player.cataclysms > 0 && !is_cataclysm_anim_playing;
    cataclysm_panel_element.style.display = shown && main_tabs_manager.current_tab === "generator_button" ? "" : "none";
    if (shown !== is_cataclysm_panel_shown) {
        const is_first_render = is_cataclysm_panel_shown === null;
        is_cataclysm_panel_shown = shown;
        if (!shown) {
            hide_element(cataclysm_panel_element);
        }
        else if (is_first_render) {
            cataclysm_panel_element.style.opacity = 1;
            cataclysm_panel_element.style.visibility = "visible";
        }
        else {
            fade_in(cataclysm_panel_element);
        }
    }
    if (shown) {
        render_cataclysm_panel_tabs();
        fit_cataclysm_panel();
    }
}

function fit_cataclysm_panel() {
    if (getComputedStyle(cataclysm_panel_element).position !== "absolute") {
        cataclysm_panel_element.style.right = "";
        cataclysm_panel_element.style.height = "";
        return;
    }
    const actives_height = actives_panel_for_size.getBoundingClientRect().height;
    if (actives_height > 0) {
        cataclysm_panel_element.style.height = actives_height + "px";
    }
    const boxes = [current_goal_container, document.getElementById("energy_container")].map(box => box.getBoundingClientRect()).filter(rect => rect.width > 0);
    if (boxes.length === 0) {
        return;
    }
    const boxes_left = Math.min(...boxes.map(rect => rect.left));
    cataclysm_panel_element.style.right = Math.ceil(document.documentElement.clientWidth - boxes_left - window.scrollX + CATACLYSM_PANEL_GAP_PX) + "px";
}

// into the same Element, without the animation, so frequent resets don't flicker
const auto_cataclysm_element = document.getElementById("auto_cataclysm");
const auto_cataclysm_checkbox = document.getElementById("auto_cataclysm_checkbox");
const auto_cataclysm_mode_buttons = auto_cataclysm_element.querySelectorAll(".auto_buy_mode");
const auto_cataclysm_amount_input = document.getElementById("auto_cataclysm_amount");
const AUTO_CATACLYSM_MODES = {
    remnants: {label: realm_remnant_icon(), prefix: "at", unit: realm_remnant_icon(), decimals: 0},
    seconds: {label: "SEC", prefix: "after", unit: "s", decimals: 2},
};
const has_auto_cataclysm = () => has_remnant_upgrade("auto_cataclysm");

function is_auto_cataclysm_due() {
    const settings = player.auto_cataclysm;
    if (settings.mode === "seconds") {
        return now_ms() - player.cataclysm_started_at >= settings.seconds * 1000;
    }
    return get_cataclysm_remnant_gain(get_cataclysm_energy()) >= settings.remnants;
}

function auto_cataclysm_tick() {
    // not in a Lord's realm: any Cataclysm would end it
    if (!has_auto_cataclysm() || !player.auto_cataclysm.is_on || !player.alignment || player.lord_realm || is_cataclysm_anim_playing || !cataclysm_modal.hidden) {
        return;
    }
    if (can_cataclysm() && is_auto_cataclysm_due()) {
        cataclysm(player.alignment);
    }
}

// offline catch-up with auto-Cataclysm: replays a sample of runs (10, or 10% of the absence), then skips up to 1000
// runs at that sample's averages, and samples again, so the runs' drift is followed
const SKIP_SAMPLE_RUNS = 10;
const SKIP_SAMPLE_SHARE = 0.1;
const SKIP_BLOCK_RUNS = 1000;

const take_run_snapshot = time => ({
    time,
    remnants: player.total_realm_remnants,
    quintessence: player.total_quintessence,
    minor_exp: Object.fromEntries(LORD_NAMES.map(name => [name, get_minor_total_exp(name)])),
});

// call after each tick that auto-Cataclysmed; learn_2_multiplier: the one the tick ran under. Returns the ms skipped
function create_auto_cataclysm_skipper(from_ms) {
    let start = null; // the run boundary the sample began at: the run in progress when the absence began isn't sampled
    let last = null;
    let runs = 0;
    let base_quintessence = 0; // before Learn 2, which grows with every Cataclysm
    const begin_sample = time => {
        start = last = take_run_snapshot(time);
        runs = 0;
        base_quintessence = 0;
    };
    return (time, to_ms, learn_2_multiplier) => {
        if (start === null) {
            begin_sample(time);
            return 0;
        }
        const now = take_run_snapshot(time);
        base_quintessence += (now.quintessence - last.quintessence) / learn_2_multiplier;
        runs += 1;
        last = now;
        if (runs < SKIP_SAMPLE_RUNS && time - start.time < SKIP_SAMPLE_SHARE * (to_ms - from_ms)) {
            return 0;
        }
        const run_ms = (time - start.time) / runs;
        const skipped_runs = Math.min(SKIP_BLOCK_RUNS, Math.floor((to_ms - time) / run_ms));
        if (skipped_runs < 1) {
            return 0;
        }
        // fire's comes from the Cataclysms themselves, added as each skipped one happens
        const minor_exp = Object.fromEntries(LORD_NAMES.filter(name => name !== "fire").map(name => [name,
            Math.max(0, now.minor_exp[name] - start.minor_exp[name]) / runs / (get_minor_exp_multiplier() * get_dominion_minor_exp_multiplier(name))]));
        const skipped_ms = skip_auto_cataclysm_runs({
            run_ms,
            remnants: (now.remnants - start.remnants) / runs,
            base_quintessence: base_quintessence / runs,
            minor_exp,
        }, skipped_runs);
        begin_sample(time + skipped_ms);
        return skipped_ms;
    };
}

// one at a time, so what grows with each Cataclysm (Learn 2, effective Cataclysms, Minor levels) keeps up
function skip_auto_cataclysm_runs({run_ms, remnants, base_quintessence, minor_exp}, runs) {
    for (let run = 0; run < runs; run++) {
        const quintessence = base_quintessence * get_learn_2_quintessence_multiplier();
        player.quintessence += quintessence;
        player.total_quintessence += quintessence;
        add_minor_exp("fire", FIRE_CATACLYSM_EXP * get_cataclysm_count_multiplier());
        for (const [name, exp] of Object.entries(minor_exp)) {
            add_minor_exp(name, exp);
        }
        player.cataclysms += 1;
        player.cataclysms_by_alignment[player.alignment] += 1;
    }
    check_remnant_gain_feat(remnants);
    const remnants_gained = Math.floor(runs * remnants);
    player.realm_remnants += remnants_gained;
    player.total_realm_remnants += remnants_gained;
    const skipped_ms = runs * run_ms;
    player.time_played_ms += skipped_ms;
    player.time_by_alignment_ms[player.alignment] += skipped_ms;
    shift_saved_times(skipped_ms);
    player.cataclysm_started_at += skipped_ms;
    if (player.water_undertow_at !== null) {
        player.water_undertow_at += skipped_ms;
    }
    return skipped_ms;
}

auto_cataclysm_checkbox.onchange = () => { player.auto_cataclysm.is_on = auto_cataclysm_checkbox.checked; };
for (const button of auto_cataclysm_mode_buttons) {
    button.innerHTML = AUTO_CATACLYSM_MODES[button.dataset.mode].label;
    button.onclick = () => {
        player.auto_cataclysm.mode = button.dataset.mode;
        paint_auto_cataclysm(true);
    };
}
auto_cataclysm_amount_input.onchange = () => {
    const scale = 10 ** AUTO_CATACLYSM_MODES[player.auto_cataclysm.mode].decimals;
    const amount = Math.floor(Number(auto_cataclysm_amount_input.value) * scale + 1e-9) / scale;
    if (amount > 0) {
        player.auto_cataclysm[player.auto_cataclysm.mode] = amount;
    }
    paint_auto_cataclysm(true);
};

// is_mode_change: also rewrites the input, which otherwise is left alone so typing isn't interrupted
function paint_auto_cataclysm(is_mode_change = false) {
    const settings = player.auto_cataclysm;
    const mode = AUTO_CATACLYSM_MODES[settings.mode];
    auto_cataclysm_checkbox.checked = settings.is_on;
    for (const button of auto_cataclysm_mode_buttons) {
        const is_selected = button.dataset.mode === settings.mode;
        button.classList.toggle("is_selected", is_selected);
        button.setAttribute("aria-checked", is_selected);
    }
    set_text(document.getElementById("auto_cataclysm_prefix"), mode.prefix);
    set_html_if_changed(document.getElementById("auto_cataclysm_unit"), mode.unit);
    if (is_mode_change) {
        auto_cataclysm_amount_input.min = auto_cataclysm_amount_input.step = 10 ** -mode.decimals;
        auto_cataclysm_amount_input.value = settings[settings.mode];
    }
}
paint_auto_cataclysm(true);

const auto_cataclysm_paused_element = document.getElementById("auto_cataclysm_paused");

function render_auto_cataclysm() {
    auto_cataclysm_element.hidden = !has_auto_cataclysm();
    if (auto_cataclysm_element.hidden) {
        return;
    }
    paint_auto_cataclysm();
    const is_paused = Boolean(player.lord_realm);
    auto_cataclysm_element.classList.toggle("is_paused", is_paused);
    auto_cataclysm_paused_element.hidden = !is_paused;
    if (is_paused) {
        set_text(auto_cataclysm_paused_element, `Paused while in ${LORD_REALM_NAMES[player.lord_realm]}`);
    }
}

const cataclysm_rune_reset_element = document.getElementById("cataclysm_rune_reset");

function cataclysm_render() {
    render_alignment_glow();
    render_cataclysm_panel();
    render_auto_cataclysm();
    set_text(cataclysm_rune_reset_element, has_remnant_upgrade("expedite_3") ? "rune levels above 1" : "all rune levels");
    const enabled = can_cataclysm();
    for (const button of cataclysm_buttons) {
        button.disabled = !enabled;
    }
    render_cataclysm_preview(enabled);
    render_cataclysm_shard_hint(enabled);
    if (cataclysm_hold_started_at === null || !cataclysm_modal.hidden) {
        return;
    }
    if (!enabled) {
        cancel_cataclysm_hold();
        return;
    }
    const fraction = Math.min(1, (Date.now() - cataclysm_hold_started_at) / CATACLYSM_HOLD_MS);
    for (const fill of cataclysm_fill_elements) {
        fill.style.transform = `scaleX(${fraction})`;
    }
    if (fraction >= 1) {
        open_cataclysm_modal();
    }
}
