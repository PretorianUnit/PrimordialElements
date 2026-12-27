"use strict";

const crystal_purchase_button = document.getElementById("crystals_buy");
const crystals_cost_object = document.getElementById("crystals_cost");
const crystals_number_object = document.getElementById("crystals_number");
const crystal_timer_object = document.getElementById("crystal_timer");
const crystals_container = document.getElementById("crystals_container");
const crystal_seconds_per_crystal_object = document.getElementById("crystal_seconds_per_crystal");
const crystal_active_time_object = document.getElementById("crystal_active_time");
const crystal_cooldown_time_object = document.getElementById("crystal_cooldown_time");

const crystal_seconds_per_crystal = 1;
const crystal_cooldown_seconds = 10;
let crystal_cooldown = new Date(now_ms());
let crystals_active_untill = now_ms(); // ms, not a Date: a long enough burst runs past the last date a Date can hold
let are_crystals_generating = false;
let crystal_streak_s = 0;

const crystal_cost_increment = Math.SQRT2;
const BASE_CRYSTAL_COST = 400;

function unlock_crystals() {
    fade_in(crystals_container);
}
if (!player.unlocked_goals.includes("go001")) {
    hide_element(crystals_container);
}

function get_total_crystals () {
    return Math.floor((player.crystals_bought + player.extra_crystals + get_earth_free_crystals() + get_earth_shard_free_crystals()
        + get_feat_free_crystals())
        * get_earth_crystal_multiplier() * get_tribute_crystal_multiplier());
}

function get_current_ctystal_cost() {
    const steps = player.bought_upgrades.includes("up003") ? get_current_upgrade_effect("up003") : 0;
    return Decimal.pow(crystal_cost_increment, player.crystals_bought - steps).mul(BASE_CRYSTAL_COST);
}

function get_crystal_seconds_per_crystal() {
    return crystal_seconds_per_crystal;
}

// every crystal gained during a burst extends it, whatever the source: crystals_tick compares the total with the last tick's
let last_total_crystals = null;

function extend_burst_by_new_crystals() {
    const total = get_total_crystals();
    if (are_crystals_generating && last_total_crystals !== null && total > last_total_crystals) {
        crystals_active_untill += (total - last_total_crystals) * get_crystal_seconds_per_crystal() * 1000;
    }
    last_total_crystals = total;
}

function buy_a_crystal() {
    const cost = get_current_ctystal_cost();
    if (player.energy.lt(cost)) {
        return;
    }
    spend_energy(cost);
    mark_basic_purchase();
    player.crystals_bought += 1;
    player.has_bought_crystal_this_cataclysm = true;
}
set_buy_button(crystal_purchase_button, buy_a_crystal);

const crystals_buy_max_button = document.getElementById("crystals_buy_max");
const crystals_buy_max_count_element = document.getElementById("crystals_buy_max_count");
const crystals_buy_max_noun_element = document.getElementById("crystals_buy_max_noun");
const crystals_buy_max_cost_element = document.getElementById("crystals_buy_max_cost");
// one line each: a price or count changing length would re-centre the whole label. The drawer holds its whole
// label (left-aligned inside): its parts held separately add up wider than the drawer
hold_largest_size([crystals_cost_object, document.getElementById("crystals_buy_max_label")]);

// in one go: a flood of Energy (and Actuation's discount) can afford millions, too many to buy one by one
function buy_max_crystals() {
    const {count, total_cost} = get_buy_max_preview(get_current_ctystal_cost(), crystal_cost_increment);
    if (count === 0) {
        return;
    }
    spend_energy(total_cost);
    mark_basic_purchase();
    player.crystals_bought += count;
    player.has_bought_crystal_this_cataclysm = true;
}
crystals_buy_max_button.onclick = buy_max_crystals;

function set_crystal_cooldown () {
    are_crystals_generating=false;
    player.air_rush_uses = 0;
    if (player.crystal_skip_primed > 0) {
        player.crystal_skip_primed -= 1;
        if (player.crystal_skip_primed === 0) {
            air_skip_cooldown_effect.start_cooldown();
        }
        return;
    }
    crystal_streak_s = 0;
    const new_time = new Date(now_ms());
    new_time.setSeconds(new_time.getSeconds() + crystal_cooldown_seconds);
    crystal_cooldown = new_time;
}

function are_crystals_on_cooldown() {
    return crystal_cooldown >= new Date(now_ms())
}

function get_crystal_burst_seconds() {
    return get_total_crystals() * get_crystal_seconds_per_crystal();
}

// generator_tick can start a burst before crystals_tick runs: syncing the total stops those crystals extending it again
function activate_crystals() {
    last_total_crystals = get_total_crystals();
    are_crystals_generating = true;
    crystals_active_untill = now_ms() + get_crystal_burst_seconds() * 1000;
}

function monitor_crystals() {
    if (!player.unlocked_goals.includes("go001"))
    {
        return;
    }
    if (!get_total_crystals())
    {
        return;
    }
    if (!are_crystals_on_cooldown())
    {
        const already_generating = is_generator_powered();

        if (!already_generating)
        {
            activate_crystals();
        }
        else if(are_crystals_generating && (crystals_active_untill < now_ms())) {
            set_crystal_cooldown();
        }
    }
}

let crystal_growth_timer = null;
const CRYSTAL_GROWTH_PERIOD_S = 30;
// the Earth Minor's speed adds to Geological Activity's (only to speed, not to the Lattice's size)
const get_crystal_growth_period_s = () => CRYSTAL_GROWTH_PERIOD_S / get_stability_multiplier()
    / (get_geological_activity_multiplier() + get_earth_minor_lattice_speed_percent() / 100) / get_earth_dominion_lattice_speed();

function set_growth_cooldown() {
    crystal_growth_timer = new Date(now_ms() + get_crystal_growth_period_s() * 1000);
}

function get_crystal_growth_remaining_ms() {
    if (!crystal_growth_timer || player.extra_crystals >= get_lattice_cap()) {
        return null;
    }
    return Math.max(0, crystal_growth_timer - now_ms());
}

function crystal_growth_monitor() {
    if (!player.bought_upgrades.includes("up002")) {
        return;
    }
    if (player.extra_crystals >= get_lattice_cap()) {
        crystal_growth_timer = null;
        return;
    }
    if (!crystal_growth_timer){
        set_growth_cooldown();
    }
    else if (crystal_growth_timer < new Date(now_ms())) {
        player.extra_crystals += 1;
        add_minor_exp("earth", EARTH_GROWTH_EXP);
        if (player.lord_realm === "earth" && are_crystals_on_cooldown()) {
            player.rockstead_dark_growths += 1;
        }
        set_growth_cooldown();
    }
}

function crystals_tick(dt) {
    extend_burst_by_new_crystals(); // first: a burst that starts below already counts the current total
    monitor_crystals();
    crystal_growth_monitor();
    if (player.bought_upgrades.includes("up003")) {
        player.actuation_peak_steps = get_actuation_price_steps();
    }
    if (are_crystals_generating) {
        crystal_streak_s += dt / 1000;
    }
}

const crystal_tooltip_line_1 = document.getElementById("crystal_tooltip_line_1");
const crystal_tooltip_line_2 = document.getElementById("crystal_tooltip_line_2");

function crystals_render() {
    const cost = get_current_ctystal_cost();
    set_text(crystals_cost_object, format_energy_cost(cost));
    crystal_purchase_button.disabled = player.energy.lt(cost);
    crystals_buy_max_button.disabled = player.energy.lt(cost);
    const buy_max = get_buy_max_preview(cost, crystal_cost_increment);
    set_text(crystals_buy_max_count_element, format_number(buy_max.count));
    set_text(crystals_buy_max_noun_element, buy_max.count === 1 ? "Crystal" : "Crystals");
    set_text(crystals_buy_max_cost_element, format_number(Decimal.ceil(buy_max.count ? buy_max.total_cost : cost)));

    const bonus_crystals = get_total_crystals() - player.crystals_bought;
    set_text(crystals_number_object, format_long_number(player.crystals_bought) + (bonus_crystals ? ` + ${format_long_number(bonus_crystals)}` : ""));

    set_text_gliding(crystal_seconds_per_crystal_object, format_seconds(get_crystal_seconds_per_crystal()), crystal_tooltip_line_1);
    set_text_gliding(crystal_active_time_object, format_seconds(get_crystal_burst_seconds()), crystal_tooltip_line_1);
    set_text_gliding(crystal_cooldown_time_object, format_seconds(crystal_cooldown_seconds), crystal_tooltip_line_2);

    const current_time = new Date(now_ms());
    if (crystal_cooldown > current_time){
        set_text(crystal_timer_object, "Recharging: " + ((crystal_cooldown - current_time) / 1000).toFixed(2));
    }
    else if (crystals_active_untill > current_time.getTime()) {
        set_text(crystal_timer_object, "Active: " + format_long_number((crystals_active_untill - current_time.getTime()) / 1000, 2));
    }
    else {
        set_text(crystal_timer_object, get_total_crystals() ? "Ready!" : " ");
    }
}
