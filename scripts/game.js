"use strict";

// Energy-side values are Decimals (break_infinity.js): compare and combine them with methods, never < + Math.max, which
// would silently work on strings
const player = {
    energy: new Decimal(0),
    increments_bought: 0,
    max_speed_bought: 0,
    start_speed_bought: 0, // Acceleration upgrades
    crystals_bought: 0,
    extra_crystals: 0,
    current_goal: null,
    unlocked_goals: [],
    decrypted_goals: [],
    bought_upgrades: [],
    buy_max_unlocked: false,
    runes: {
        fire: {level: 0, progress: 0, revealed_effects: 0},
        earth: {level: 0, progress: 0, revealed_effects: 0},
        water: {level: 0, progress: 0, revealed_effects: 0},
        air: {level: 0, progress: 0, revealed_effects: 0},
    },
    air_target: "air",
    air_switch_at: 0,
    air_next_target: null,
    activations: {}, // {effect_id: {active_until, ready_at}} in ms
    crystal_skip_primed: 0,
    air_rush_uses: 0,
    lv200_casts: {fire: 0, water: 0, earth: 0}, // the level-200 rune Actives this Cataclysm
    has_cast_non_water_this_cataclysm: false, // Lords water 4
    first_rune_activation: null, // the effect id of this Cataclysm's first rune Active (Sunkenreach)
    full_unleash_times: [], // Lords air 4: auto-Unleashes at 100% within its window
    water_ebb: {started_at: 0, half_period_s: 0},
    cataclysm_started_at: Date.now(),
    rune_activation_times: [], // last 10s only
    total_rune_activations: 0, // never reset
    total_rune_crits: 0, // never reset; a crit adds its extra casts
    cataclysm_rune_activations: 0,
    cataclysm_rune_crits: 0, // extra casts from crits (Skyfront)
    empty_shards: 0,
    has_condensed: false, // never reset
    study_target: null,
    auto_actives: [], // effect ids, oldest first; kept through Cataclysm
    auto_active_groups: {}, // {effect_id: group 1..AUTO_CAST_GROUP_COUNT}; absent: cast asap
    auto_cast_mode: 0, // what a right-click marks: 0 asap, else that group
    auto_unleash_mode: "off",
    auto_unleash_full_percent: "100",
    auto_cataclysm: {is_on: false, mode: "remnants", remnants: 10, seconds: 600},
    max_energy_this_reset: new Decimal(0), // since the last Compress
    max_energy_this_cataclysm: new Decimal(0), // kept through Compress
    energy_earned_this_cataclysm: new Decimal(0), // never lowered by spending
    elemental_shards: {fire: 0, earth: 0, air: 0, water: 0}, // never reset
    realm_remnants: 0, // never reset
    total_realm_remnants: 0, // all-time gained, never reduced
    remnant_upgrades: [], // never reset
    seen_affordable_remnants: [], // no notification dot for these
    researched_nodes: [], // never reset
    revealed_research: [], // never reset
    decrypted_research: [], // never reset
    all_time_best: {energy_in_cataclysm: new Decimal(0), ticks_per_sec: 0, rune_levels: {fire: 0, earth: 0, air: 0, water: 0}, first_compress_shards: 0, crystals: 0, max_core: 0, unleash_seconds_left: 0}, // never reset
    auto_buy: {power: false, max_speed: false, min_speed: false, crystals: false, upgrades: false, infusions: false},
    actives_sort: "level", // or "element"
    feats: [], // never reset
    // true until the first cataclysm() clears it, so the run before the first Cataclysm never counts for Self Control
    bought_basics_this_cataclysm: true,
    decrypted_feats: [], // never reset
    earth_focus: {target: "earth", switch_at: 0},
    alignment: null,
    lord_realm: null, // the element of a Lord challenge 5 run (lords.js), null otherwise; any Cataclysm ends it
    // the most Energy held in each Lord's realm, as all_time_best.energy_in_cataclysm; for future bonuses. Never reset
    lord_realm_best_energy: {fire: new Decimal(0), earth: new Decimal(0), air: new Decimal(0), water: new Decimal(0)},
    // stats, never reset
    time_played_ms: 0,
    cataclysms: 0,
    cataclysms_by_alignment: {fire: 0, earth: 0, air: 0, water: 0},
    time_by_alignment_ms: {fire: 0, earth: 0, air: 0, water: 0}, // counted since this stat was added
    cataclysm_history: [], // newest first, at most CATACLYSM_HISTORY_LENGTH
    condenses: 0,
    total_energy_earned: new Decimal(0),
    total_unleashed: 0,
    total_quintessence: 0,
    fastest_cataclysm_ms: null,
    lord_challenges: {fire: [], earth: [], air: [], water: []}, // done challenge indices, never reset
    lord_decrypted: {fire: [], earth: [], air: [], water: []}, // challenge indices whose requirement was bought
    lord_seen_challenges: {fire: [], earth: [], air: [], water: []}, // done ones whose completion was shown
    seen_affordable_lord_translations: [], // "name:index", no notification dot for these
    tracked_lord_challenge: null, // "name:index", shown beside the goal
    lord_offerings: {fire: 0, earth: 0, air: 0, water: 0}, // Remnants ever offered to each Lord, never reset
    // Minors, never reset
    minor_levels: {fire: 0, earth: 0, air: 0, water: 0},
    minor_exp: {fire: 0, earth: 0, air: 0, water: 0},
    minor_best_levels: {fire: 0, earth: 0, air: 0, water: 0}, // milestones stay once reached, through Tribute 6
    fire_first_crits_spent: [], // Fire Minor Lv 5: effect ids that used their first crit this Cataclysm
    shard_creep: 0, // Earth Minor Lv 5: the fraction of a shard grown so far
    is_shard_creep_off: false, // Earth Minor Lv 5, turned off by the player (for no-shard runs)
    air_study_match_ms: [], // per second of time played, the last 300 (Lords air 1)
    air_study_match_second: 0,
    earth_focus_sequence: 0, // how far into earth, fire, air, water (Lords earth 1)
    has_swelled_at_ebb_peak: false, // Lords water 1
    full_core_cataclysm_run: 0, // Cataclysms in a row that ended with a full Core (Lords water 2)
    core_fill: 0,
    unleashed: 0,
    unleashed_this_cataclysm: 0,
    // true until the next Cataclysm, so a save from mid-Cataclysm can't count for the Lords' "without …" challenges
    has_bought_crystal_this_cataclysm: true, // crystals_bought also resets on Compress
    has_bought_speed_this_cataclysm: true, // Max Speed or Acceleration; Expedite 2's kept Acceleration isn't bought
    has_bought_upgrade_this_cataclysm: true,
    has_compressed_this_cataclysm: true,
    best_unleashed: 0,
    quintessence: 0, // never reset
    infusion_levels: {empower: 0, quicken: 0, expand: 0, etch: 0, recharge: 0, extend: 0}, // never reset
    tributes: [0, 0, 0, 0, 0, 0], // kept through Compress, cleared by Cataclysm
    tributes_unlocked: {fire: 0, earth: 0, air: 0, water: 0}, // never reset
    borrowed_tributes: {fire: null, earth: null, air: null, water: null}, // per played element: the crossing element's Tribute index (Knowledge row 3)
    engine_state: {}, // ticks/sec and crystal timers, copied in by save.js and back out by loop.js
};
load_saved_game(); // before anything below reads player

// in a Lord's realm (challenge 5, lords.js), everything of the other elements is off. Here, not in lords.js:
// runes.js and others call these while loading
const is_element_allowed = name => !player.lord_realm || player.lord_realm === name;
// a Lord challenge's reward taking effect; is_lord_challenge_done for whether it was done
const has_lord_reward = (name, index) => player.lord_challenges[name].includes(index) && is_element_allowed(name);

// every Energy gain goes through here; spending doesn't lower energy_earned_this_cataclysm
function gain_energy(amount) {
    player.energy = player.energy.add(amount);
    player.energy_earned_this_cataclysm = player.energy_earned_this_cataclysm.add(amount);
    player.total_energy_earned = player.total_energy_earned.add(amount);
}

function spend_energy(amount) {
    player.energy = player.energy.sub(amount);
}

const resource_interfaces = {
    "Energy": {
        get_value: function(){return player.energy},
        add: function(value){gain_energy(value);},
        subtract: spend_energy,
        multiply: function(value){player.energy = player.energy.mul(value);},
        divide: function(value){player.energy = player.energy.div(value);},
    },
    "Crystals": {
        get_value: function(){return player.crystals_bought},
        add: function(value){player.crystals_bought += value;},
        subtract: function(value){player.crystals_bought -= value;},
        multiply: function(value){player.crystals_bought *= value;},
        divide: function(value){player.crystals_bought /= value;},
    },
    "Rune Levels": {
        get_value: function(){
            return Object.values(player.runes).reduce((sum, rune) => sum + rune.level, 0);
        },
    },
}

class ResourceRequirement{
    constructor(name, value){
        this.name = name;
        this.value = value;
    }

    check() {
        return Decimal.gte(resource_interfaces[this.name].get_value(), this.value);
    }
}

const POWER_UPGRADE_SCALING = 1.17;

const farm_button = document.getElementById("farm_button");
const farm_speed_element = document.getElementById("speed");
const increment_upgrade_button = document.getElementById("increment_upgrade_button");
const increment_upgrade_cost_object = document.getElementById("increment_upgrade_cost");
const increment_upgrade_value_object = document.getElementById("increment_upgrade_value");
const energy_number_object = document.getElementById("energy_number");
const production_value_object = document.getElementById("production_value");
const power_production_element = document.getElementById("power_production");
const power_upgrades_bought_object = document.getElementById("power_upgrades_bought");
const power_buy_max_button = document.getElementById("power_buy_max_button");
const power_buy_max_count_element = document.getElementById("power_buy_max_count");
const power_buy_max_noun_element = document.getElementById("power_buy_max_noun");
const power_buy_max_cost_element = document.getElementById("power_buy_max_cost");
hold_largest_size([power_buy_max_count_element, power_buy_max_noun_element]); // share a line: a longer count would re-centre it

const BUY_MAX_UNLOCK_ENERGY = 100;

const BASE_POWER = 1;

// free Power upgrades count everywhere bought ones do except the Power upgrade's own price; Empower multiplies the
// whole count, bought and free
function get_free_power_upgrades() {
    const free = get_earth_free_power_upgrades() + get_feat_free_power_upgrades();
    return free + Math.floor((player.increments_bought + free) * (get_empower_power_upgrade_multiplier() - 1));
}
const get_power_upgrade_count = () => player.increments_bought + get_free_power_upgrades();

// a Decimal; each multiplier is a Number, only their product can outgrow one
function get_generation_value() {
    return new Decimal(BASE_POWER + get_per_increment_value() * get_power_upgrade_count())
        .mul(get_fire_power_multiplier() * get_water_power_multiplier() * get_earth_power_multiplier() * get_air_power_multiplier())
        .mul(get_attunement_power_multiplier())
        .mul(get_tribute_1_power_multiplier())
        .mul(get_unleash_power_multiplier())
        .mul(get_feat_power_multiplier());
}

function get_per_increment_value() {
    let increment_upgrade_value = 1;

    if (player.bought_upgrades.includes("up001")) {
        increment_upgrade_value += get_current_upgrade_effect("up001");
    }

    return increment_upgrade_value;
}

function get_increment_upgrade_cost() {
    return Decimal.pow(POWER_UPGRADE_SCALING, player.increments_bought).mul(10);
}

// `ticks` is usually 1 but can be large (offline catch-up), so listeners must scale by it
const generator_tick_listeners = [];
function on_generator_ticks(listener) {
    generator_tick_listeners.push(listener);
}

function run_generator_ticks(ticks) {
    gain_energy(get_generation_value().mul(ticks));
    for (const listener of generator_tick_listeners) {
        listener(ticks);
    }
}

function increase_increment()
{
    const cost = get_increment_upgrade_cost();
    if (player.energy.lt(cost)) {
        return;
    }
    spend_energy(cost);
    mark_basic_purchase();
    player.increments_bought += 1;
}
set_buy_button(increment_upgrade_button, increase_increment);

// ceil: never show a price you can't pay yet
function format_energy_cost(cost) {
    return format_number(Decimal.ceil(cost)) + " Energy";
}

// geometric series in closed form: cost × (scaling^n − 1) / (scaling − 1) <= energy
function get_buy_max_preview(first_cost, scaling) {
    const total_of = n => Decimal.pow(scaling, n).sub(1).div(scaling - 1).mul(first_cost);
    let count = Math.max(0, Math.floor(player.energy.mul(scaling - 1).div(first_cost).add(1).log10() / Math.log10(scaling)));
    while (count > 0 && total_of(count).gt(player.energy)) { // float edge: log10 came out a hair high
        count -= 1;
    }
    return {count, total_cost: total_of(count)};
}

// in one go, as with crystals: a flood of Energy can afford too many to buy one by one
function buy_max_power_upgrades() {
    const {count, total_cost} = get_buy_max_preview(get_increment_upgrade_cost(), POWER_UPGRADE_SCALING);
    if (count === 0) {
        return;
    }
    spend_energy(total_cost);
    mark_basic_purchase();
    player.increments_bought += count;
}
power_buy_max_button.onclick = buy_max_power_upgrades;

if (!player.buy_max_unlocked) {
    hide_element(power_buy_max_button);
}

function generator_unlocks_tick() {
    if (!player.buy_max_unlocked && player.energy.gte(BUY_MAX_UNLOCK_ENERGY)) {
        player.buy_max_unlocked = true;
        fade_in(power_buy_max_button);
    }
}

// Powered, the speed ramps toward the max; unpowered, it idles at the min.
// A lift raises the max and current speed together; when it ends, the decay brings the speed down.

const BASE_MAX_SPEED = 10;
const BASE_MIN_SPEED = 1;
const SPEED_DECAY_BASE = 1;
const SPEED_DECAY_PER_GAP = 1.3;
const UNPOWERED_DECAY_MULTIPLIER = 2;
const UNPOWERED_GRACE_DECAY_MULTIPLIER = 0.05;
const UNPOWERED_DECAY_EASE_START_MS = 660;
const UNPOWERED_DECAY_EASE_END_MS = 2000;

const MAX_SPEED_UPGRADE_BASE_COST = 1e3;
const MIN_SPEED_UPGRADE_BASE_COST = 2e3;
const SPEED_UPGRADE_SCALING = 10;
const MAX_SPEED_PER_UPGRADE = 1;
const ACCELERATION_MULTIPLIER_PER_UPGRADE = 1.5;

// free max upgrades count everywhere bought ones do except the max upgrade's own price
const get_momentum_free_max_speed_upgrades = () => is_node_active("air_1") ? player.start_speed_bought : 0;
const get_alteration_free_max_speed_upgrades = () => has_upgrade("air_up003") ? Math.floor(get_total_infusion_levels()) : 0;
const get_free_max_speed_upgrades = () => get_momentum_free_max_speed_upgrades() + get_alteration_free_max_speed_upgrades();
const get_max_speed_upgrade_count = () => player.max_speed_bought + get_free_max_speed_upgrades();

function get_max_speed_upgrade_cost() {
    return Decimal.pow(SPEED_UPGRADE_SCALING, player.max_speed_bought).mul(MAX_SPEED_UPGRADE_BASE_COST);
}

function get_min_speed_upgrade_cost() {
    return Decimal.pow(SPEED_UPGRADE_SCALING, player.start_speed_bought).mul(MIN_SPEED_UPGRADE_BASE_COST);
}

function buy_max_speed_upgrade() {
    const cost = get_max_speed_upgrade_cost();
    if (player.energy.lt(cost)) {
        return;
    }
    spend_energy(cost);
    mark_basic_purchase();
    player.has_bought_speed_this_cataclysm = true;
    player.max_speed_bought += 1;
}

function buy_min_speed_upgrade() {
    const cost = get_min_speed_upgrade_cost();
    if (player.energy.lt(cost)) {
        return;
    }
    spend_energy(cost);
    mark_basic_purchase();
    player.has_bought_speed_this_cataclysm = true;
    player.start_speed_bought += 1;
}

const max_speed_upgrade_button = document.getElementById("max_speed_upgrade_button");
const max_speed_upgrade_cost_object = document.getElementById("max_speed_upgrade_cost");
const min_speed_upgrade_button = document.getElementById("min_speed_upgrade_button");
const min_speed_upgrade_cost_object = document.getElementById("min_speed_upgrade_cost");
const max_speed_value_object = document.getElementById("max_speed_value_number");
const min_speed_value_object = document.getElementById("min_speed_value_number");
const max_speed_bought_object = document.getElementById("max_speed_bought_number");
const min_speed_bought_object = document.getElementById("min_speed_bought_number");
set_buy_button(max_speed_upgrade_button, buy_max_speed_upgrade);
set_buy_button(min_speed_upgrade_button, buy_min_speed_upgrade);

let is_button_held = false;
let generator_speed = 0;
let tick_progress = 0; // fraction of a tick carried between logic steps
let last_speed_lift = 1;
let unpowered_ms = 0;

function is_generator_powered() {
    return is_button_held || are_crystals_generating;
}

function is_generator_running() {
    return generator_speed > 0;
}

function get_speed_lift_multiplier() {
    return get_fire_tick_speed_multiplier();
}

function get_max_speed() {
    return is_generator_powered() ? get_powered_max_speed() : get_min_speed();
}

function get_min_speed() {
    return Math.min(get_powered_max_speed(), get_uncapped_min_speed());
}

function get_powered_max_speed() {
    return (BASE_MAX_SPEED + MAX_SPEED_PER_UPGRADE * get_max_speed_upgrade_count())
        * get_tribute_tick_cap_multiplier()
        * get_air_tick_cap_multiplier()
        * get_infusion_speed_multiplier()
        * get_air_shard_speed_multiplier()
        * get_speed_lift_multiplier();
}

function get_uncapped_min_speed() {
    return BASE_MIN_SPEED * get_infusion_speed_multiplier() * get_air_shard_speed_multiplier();
}

function get_acceleration_multiplier() {
    return Math.pow(ACCELERATION_MULTIPLIER_PER_UPGRADE, player.start_speed_bought);
}

function get_per_second_production() {
    return get_generation_value().mul(generator_speed);
}

// per tick, speed × 1.08^(Acceleration / speed^1.5): 1.08 at 1 tick/sec without Acceleration, shrinking as it grows.
// Stepped exactly while a step is big; once they're tiny, speed^1.5 just grows by 1.5 × Acceleration × ln 1.08 a tick,
// so the rest goes in one step (a fast Engine far below Max Speed runs millions of ticks a second)
const SPEED_RAMP_BASE = 1.08;
const SPEED_RAMP_EXACT_MIN_EXPONENT = 0.01; // below it the closed form is off by under 0.5% a step; at most ~900 exact steps
function ramp_generator_speed(ticks, max_speed) {
    const acceleration = get_acceleration_multiplier();
    let step = 0;
    for (; step < ticks && generator_speed < max_speed; step++) {
        const exponent = acceleration * Math.pow(generator_speed, -1.5);
        if (exponent < SPEED_RAMP_EXACT_MIN_EXPONENT) {
            break;
        }
        generator_speed = Math.min(max_speed, generator_speed * Math.pow(SPEED_RAMP_BASE, exponent));
    }
    if (step < ticks && generator_speed < max_speed) {
        const grown = Math.pow(generator_speed, 1.5) + 1.5 * acceleration * Math.log(SPEED_RAMP_BASE) * (ticks - step);
        generator_speed = Math.min(max_speed, Math.pow(grown, 2 / 3));
    }
}

// solved exactly (not stepped), so big offline steps can't overshoot
function decay_speed_gap(gap, rate_multiplier, dt) {
    const rate = SPEED_DECAY_PER_GAP * rate_multiplier;
    const offset = SPEED_DECAY_BASE / SPEED_DECAY_PER_GAP;
    return Math.max(0, (gap + offset) * Math.exp(-rate * dt / 1000) - offset);
}

// After letting go the decay multiplier holds at the grace value, then smoothsteps up to the full
// unpowered value between the ease start and end. This is its integral over time since letting go.
function get_unpowered_decay_integral(t) {
    const low = UNPOWERED_GRACE_DECAY_MULTIPLIER;
    const high = UNPOWERED_DECAY_MULTIPLIER;
    const ease_ms = UNPOWERED_DECAY_EASE_END_MS - UNPOWERED_DECAY_EASE_START_MS;
    const x = Math.min(1, Math.max(0, (t - UNPOWERED_DECAY_EASE_START_MS) / ease_ms));
    const after_ms = Math.max(0, t - UNPOWERED_DECAY_EASE_END_MS);
    return low * t + (high - low) * (ease_ms * (x ** 3 - x ** 4 / 2) + after_ms);
}

function decay_unpowered_speed_gap(gap, dt) {
    const weighted_dt = get_unpowered_decay_integral(unpowered_ms + dt) - get_unpowered_decay_integral(unpowered_ms);
    return decay_speed_gap(gap, 1, weighted_dt);
}

function stop_generator() {
    generator_speed = 0;
    tick_progress = 0;
}

function generator_tick(dt) {
    if (!is_generator_powered() && is_generator_running() && get_total_crystals() && !are_crystals_on_cooldown()) {
        activate_crystals();
    }
    const powered = is_generator_powered();
    if (generator_speed < get_min_speed()) {
        generator_speed = get_min_speed();
    }

    const lift = get_speed_lift_multiplier();
    if (lift > last_speed_lift && is_generator_running()) {
        generator_speed *= lift / last_speed_lift;
    }
    last_speed_lift = lift;

    const max_speed = get_max_speed();
    if (generator_speed > max_speed) {
        const gap = generator_speed - max_speed;
        generator_speed = max_speed + (powered ? decay_speed_gap(gap, 1, dt) : decay_unpowered_speed_gap(gap, dt));
    }
    unpowered_ms = powered ? 0 : unpowered_ms + dt;
    if (!is_generator_running()) {
        tick_progress = 0;
        return;
    }

    tick_progress += generator_speed * dt / 1000;
    const ticks = Math.floor(tick_progress);
    if (ticks === 0) {
        return;
    }
    tick_progress -= ticks;
    run_generator_ticks(ticks);
    ramp_generator_speed(ticks, max_speed);
}

const GLOW_SLOWEST_HALF_PULSE_S = 2.4; // at 1 tick/sec
const GLOW_FASTEST_HALF_PULSE_S = 0.6; // at 10+ ticks/sec; must match style.css

function update_held_glow_speed() {
    const is_focused = is_generator_powered();
    if (farm_button.classList.contains("is_focused") !== is_focused) {
        farm_button.classList.toggle("is_focused", is_focused);
    }
    if (!is_focused) {
        return;
    }
    const glow = farm_button.getAnimations().find(a => a.animationName === "held_glow_pulse");
    if (!glow) {
        return;
    }
    const ramp = Math.min(1, Math.max(0, (generator_speed - 1) / 9));
    const half_pulse_s = GLOW_SLOWEST_HALF_PULSE_S + (GLOW_FASTEST_HALF_PULSE_S - GLOW_SLOWEST_HALF_PULSE_S) * ramp;
    const rate = GLOW_FASTEST_HALF_PULSE_S / half_pulse_s;
    // changing playbackRate keeps the current position, so the glow never jumps
    if (Math.abs(glow.playbackRate - rate) > 0.001) {
        glow.playbackRate = rate;
    }
}

function button_is_held() {
    is_button_held = true;
    update_held_glow_speed();
}

function button_is_not_held() {
    is_button_held = false;
    update_held_glow_speed();
}

farm_button.addEventListener("mousedown", function(event) {
    if (event.button === 0) {
        button_is_held();
    }
}, false);
window.addEventListener("mouseup", function(event) {
    if (event.button === 0) {
        button_is_not_held();
    }
}, false);

window.addEventListener("blur", button_is_not_held, false);

farm_button.addEventListener("touchstart", button_is_held, false);
window.addEventListener("touchend", button_is_not_held, false);
window.addEventListener("touchcancel", button_is_not_held, false);
add_mouseover_hold(farm_button, button_is_held, button_is_not_held);

farm_speed_element.style.visibility = "hidden";

function generator_render() {
    set_text(energy_number_object, "Energy: " + format_number(player.energy));
    update_held_glow_speed();

    const speed_visibility = is_generator_running() ? "visible" : "hidden";
    if (farm_speed_element.style.visibility !== speed_visibility) {
        farm_speed_element.style.visibility = speed_visibility;
    }
    if (is_generator_running()) {
        set_text(farm_speed_element, format_number(generator_speed, 2) + " ticks/sec");
    }

    const upgrade_cost = get_increment_upgrade_cost();
    set_text(increment_upgrade_cost_object, format_energy_cost(upgrade_cost));
    increment_upgrade_button.disabled = player.energy.lt(upgrade_cost);
    power_buy_max_button.disabled = player.energy.lt(upgrade_cost);
    const buy_max = get_buy_max_preview(upgrade_cost, POWER_UPGRADE_SCALING);
    const shown_cost = buy_max.count ? buy_max.total_cost : upgrade_cost;
    set_text(power_buy_max_count_element, format_number(buy_max.count));
    set_text(power_buy_max_noun_element, buy_max.count === 1 ? "upgrade" : "upgrades");
    set_text(power_buy_max_cost_element, format_number(shown_cost.ceil()));
    const free_power = get_free_power_upgrades();
    set_text(power_upgrades_bought_object, format_number(player.increments_bought) + (free_power ? ` (+${format_number(free_power)} free)` : ""));

    const max_speed_cost = get_max_speed_upgrade_cost();
    set_text(max_speed_upgrade_cost_object, format_energy_cost(max_speed_cost));
    max_speed_upgrade_button.disabled = player.energy.lt(max_speed_cost);
    const min_speed_cost = get_min_speed_upgrade_cost();
    set_text(min_speed_upgrade_cost_object, format_energy_cost(min_speed_cost));
    min_speed_upgrade_button.disabled = player.energy.lt(min_speed_cost);
    set_text(max_speed_value_object, format_number(get_powered_max_speed(), 2));
    set_text(min_speed_value_object, format_number(get_acceleration_multiplier(), 2));
    const free_max_speed = get_free_max_speed_upgrades();
    set_text(max_speed_bought_object, format_number(player.max_speed_bought) + (free_max_speed ? ` (+${format_number(free_max_speed)} free)` : ""));
    set_text(min_speed_bought_object, format_number(player.start_speed_bought));

    set_text(increment_upgrade_value_object, format_number(get_per_increment_value(), 2));
    set_text_gliding(production_value_object, format_number(get_generation_value(), 2), power_production_element);
}
