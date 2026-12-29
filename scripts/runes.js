"use strict";

const runes_button = document.getElementById("runes_button");

class RuneEffect {
    // activatable: {duration_s = 0, cooldown_s: number | (level) => number, on_activate?, is_primed?, can_crit = true}
    constructor(id, rune_name, unlock_level, get_text, activatable = null, get_short_text = null) {
        this.id = id;
        this.rune_name = rune_name;
        this.unlock_level = unlock_level;
        this.get_text_for_level = get_text;
        this.activatable = activatable;
        this.get_short_text_for_level = get_short_text;
        this.row = null;
    }

    get_level() {
        return player.runes[this.rune_name].level;
    }

    get_formula_level() {
        return rune_level(this.rune_name);
    }

    is_unlocked() {
        return this.get_level() >= this.unlock_level;
    }

    get_text() {
        return this.get_text_for_level(this.get_formula_level());
    }

    get_short_text() {
        return this.get_short_text_for_level ? this.get_short_text_for_level(this.get_formula_level()) : this.get_text();
    }

    get_timers() {
        return player.activations[this.id] ?? {active_until: 0, ready_at: 0};
    }

    is_active() {
        return this.is_unlocked() && now_ms() < this.get_timers().active_until;
    }

    // how many casts a running timed effect landed (the Air Minor's double activation)
    get_power() {
        return this.is_active() ? this.get_timers().power ?? 1 : 1;
    }

    get_ready_in_ms() {
        return Math.max(0, this.get_timers().ready_at - now_ms());
    }

    get_cooldown_s() {
        const cooldown = this.activatable.cooldown_s;
        const base = typeof cooldown === "function" ? cooldown(this.get_formula_level()) : cooldown;
        return base * get_tribute_3_cooldown_multiplier() * get_lord_cooldown_multiplier(this.rune_name) * get_merge_3_cooldown_multiplier()
            * get_air_dominion_cooldown_multiplier();
    }

    is_primed() {
        return Boolean(this.activatable?.is_primed?.());
    }

    is_activatable() {
        return Boolean(this.activatable) && (this.activatable.is_available?.() ?? true);
    }

    activate() {
        if (!this.is_activatable() || !this.is_unlocked() || this.get_ready_in_ms() > 0 || this.is_primed()) {
            return;
        }
        // Lords water 4, judged before this one counts
        if (this.rune_name !== "water") {
            player.has_cast_non_water_this_cataclysm = true;
        }
        const now = now_ms();
        const is_timed = (this.activatable.duration_s ?? 0) > 0;
        const is_fire_first = is_fire_first_crit_ready(this);
        if (is_fire_first) {
            player.fire_first_crits_spent.push(this.id);
        }
        // a crit counts as that many activations everywhere
        const casts = this.activatable.can_crit === false ? 1
            : roll_activation_casts((is_fire_first ? FIRE_FIRST_CRIT_CHANCE : 0) + take_fire_spark_crit_chance(this));
        add_minor_exp("air", AIR_ACTIVATION_EXP * casts);
        const active_until = now + (this.activatable.duration_s ?? 0) * 1000;
        // the cooldown starts once the effect ends; a primed one starts it when used (start_cooldown)
        player.activations[this.id] = {
            active_until: active_until,
            ready_at: this.activatable.is_primed ? now : active_until + this.get_cooldown_s() * 1000,
            power: is_timed ? casts : 1, // a timed one cast twice is twice as strong (get_power)
        };
        for (let cast = 0; cast < (is_timed ? 1 : casts); cast++) {
            this.activatable.on_activate?.();
        }
        for (let cast = 0; cast < casts; cast++) {
            record_rune_activation();
        }
        player.total_rune_activations += casts;
        player.cataclysm_rune_activations += casts;
        player.total_rune_crits += casts - 1;
        player.cataclysm_rune_crits += casts - 1;
        if (casts > 1) {
            play_crit_burst(this, casts);
        }
    }

    start_cooldown() {
        const timers = this.get_timers();
        player.activations[this.id] = {active_until: timers.active_until, ready_at: now_ms() + this.get_cooldown_s() * 1000};
    }
}

const FIRE_BOOST_DURATION_S = 10;
const FIRE_BOOST_COOLDOWN_S = 60;
const AIR_SWITCH_MIN_S = 15;
const AIR_SWITCH_MAX_S = 30;
const AIR_LV1_EFFECT_PER_SHARD = 1;
const AIR_LV1_EFFECT_K = 0.5
const AIR_FORCE_DURATION_S = 10;
const AIR_FORCE_COOLDOWN_S = 120;
const AIR_SKIP_BASE_COOLDOWN_S = 360;
const AIR_SKIP_COOLDOWN_PER_LEVEL_S = 3;
const AIR_SKIP_MIN_COOLDOWN_S = 60;
const WATER_EBB_HALF_PERIOD_S = 25; // 0 -> max
const WATER_SURGE_COOLDOWN_S = 120;
const FIRE_TICK_DURATION_S = 10;
const FIRE_TICK_COOLDOWN_S = 120;
const EARTH_FOCUS_DURATION_S = 10;
const EARTH_FOCUS_COOLDOWN_S = 120;
const EARTH_FOCUS_SWITCH_S = 10;
const EARTH_FOCUS_ORDER = ["earth", "fire", "air", "water"];

const rune_level = name => player.runes[name].level;
const base_rune_level = rune_level; // the earned level; once could differ from rune_level

const LORD_COOLDOWN_MULTIPLIER = 0.5;
const get_lord_cooldown_multiplier = rune_name => rune_name === "fire" && has_lord_reward("fire", 0) ? LORD_COOLDOWN_MULTIPLIER : 1;

const LV30_LEVEL = 30;
const LV30_MULTIPLIER = 3;
const get_lv30_multiplier = rune_name => player.runes[rune_name].level >= LV30_LEVEL ? LV30_MULTIPLIER * get_rune_effect_multiplier(rune_name) : 1;
const get_rune_crit_chance = () => get_air_minor_double_cast_percent() / 100 * get_air_dominion_crit_multiplier()
    * get_air_surge_crit_multiplier() + get_ascendancy_crit_chance();
// extra_chance: added after the multipliers (Fire Minor lvl 5's first activation)
function roll_activation_casts(extra_chance = 0) {
    const chance = get_rune_crit_chance() + extra_chance;
    return 1 + Math.floor(chance) + (Math.random() < chance % 1 ? 1 : 0);
}

const get_rune_effect_multiplier = rune_name => rune_name === "fire" ? get_fire_minor_effect_multiplier()
    : rune_name === "water" ? get_water_minor_effect_multiplier() * get_water_dominion_effect_multiplier() * get_water_undertow_multiplier() : 1;
// "[formula]", or "[(formula) × factor × …]" listing each factor above 1
const factor_bracket = (formula, factors) => {
    const shown = factors.filter(factor => factor > 1);
    return shown.length ? `[(${formula}) × ${shown.map(factor => format_number(factor, Number.isInteger(factor) ? 0 : 2)).join(" × ")}]` : `[${formula}]`;
};
const effect_bracket = (rune_name, formula) => factor_bracket(formula, [get_rune_effect_multiplier(rune_name)]);
const lv1_formula = (rune_name, formula) => factor_bracket(formula, [get_lv30_multiplier(rune_name), get_rune_effect_multiplier(rune_name)]);

const get_air_feed_per_sec = L => AIR_LV1_EFFECT_PER_SHARD * player.empty_shards + AIR_LV1_EFFECT_K * L;

// the same for every rune: what "When held" and Afterburn show
const get_global_rune_exp_multiplier = () => get_runic_expansion_multiplier() * get_stone_carving_multiplier() * get_smelting_multiplier()
    * get_learn_1_exp_multiplier() * get_learn_4_exp_multiplier() * get_tailwind_exp_multiplier() * get_focus_exp_multiplier()
    * get_research_unleash_exp_multiplier() * get_water_minor_rune_exp_multiplier() * get_air_gale_exp_multiplier();

// every exp gain goes through add_progress, which applies this; new exp buffs belong here or in the global one only
function get_rune_exp_multiplier(rune_name) {
    return get_global_rune_exp_multiplier() * get_earth_focus_exp_multiplier(rune_name) * get_tribute_exp_multiplier(rune_name)
        * get_feat_exp_multiplier(rune_name) * get_shard_rune_exp_multiplier(rune_name) * get_dominion_rune_exp_multiplier(rune_name);
}

function get_rune_exp_value(base, rune_name, factors = []) {
    return factors.reduce((total, factor) => total * factor, base) * get_rune_exp_multiplier(rune_name);
}

// "+value [scaling]", the scaling listing every multiplier above 1 so the value adds up
function format_rune_exp(base, formula, rune_name, factors = [], digits = 0) {
    const shown_factors = [...factors, get_rune_exp_multiplier(rune_name)].filter(factor => factor > 1);
    const bracket = shown_factors.length ? `[(${formula}) × ${shown_factors.map(factor => format_number(factor, 2)).join(" × ")}]` : `[${formula}]`;
    return `+${format_number(get_rune_exp_value(base, rune_name, factors), digits)} ${bracket}`;
}
const get_air_skip_cooldown_s = L => Math.max(AIR_SKIP_MIN_COOLDOWN_S, AIR_SKIP_BASE_COOLDOWN_S - AIR_SKIP_COOLDOWN_PER_LEVEL_S * L);
const get_water_ebb_max_percent = L => (10 + 5 * L) * get_lv30_multiplier("water") * get_rune_effect_multiplier("water");
const get_fire_boost_percent = L => (20 + 10 * L) * get_lv30_multiplier("fire") * get_rune_effect_multiplier("fire");
const get_fire_tick_speed_percent = L => 10 * L * get_rune_effect_multiplier("fire");
const get_water_surge_amount = () => 20 * player.empty_shards * rune_level("water");

const earth_free_crystals_effect = new RuneEffect("earth_1", "earth", 1,
    L => `+${format_number(L)} [1 × ${rune_icon("earth")}] free crystals`);

const EARTH_POWER_PERCENT = 50;
const get_earth_power_percent = () => EARTH_POWER_PERCENT * get_earth_strata_multiplier();

const earth_power_effect = new RuneEffect("earth_5", "earth", 5,
    () => `+${format_number(get_earth_power_percent())}% Power`);

// the Lords' air 1 reward: while active, the studied rune is the target
const is_air_forced = () => air_feed_effect.is_active() && player.bought_upgrades.includes("up005") && Boolean(player.study_target);
const get_air_target = () => is_air_forced() ? player.study_target : player.air_target;

// a switch due mid-force waits for its end, so the announced next target is the one that follows it
function hold_air_switch_for_force() {
    const until = air_feed_effect.get_timers().active_until;
    if (is_air_forced() && player.air_switch_at < until) {
        player.air_switch_at = until;
    }
}

const air_feed_effect = new RuneEffect("air_1", "air", 1,
    L => {
        const formula = `${AIR_LV1_EFFECT_PER_SHARD} × ${shard_icon()} + ${AIR_LV1_EFFECT_K} × ${rune_icon("air")}`;
        const exp = format_rune_exp(get_air_feed_per_sec(L), formula, get_air_target(), undefined, 1);
        const active = air_feed_effect.is_activatable() ? `<br>Active: targets the studied rune for ${AIR_FORCE_DURATION_S}s` : "";
        return `${exp} exp/sec to ${rune_icon(get_air_target())}${get_air_next_text()}${active}`;
    },
    {duration_s: AIR_FORCE_DURATION_S, cooldown_s: AIR_FORCE_COOLDOWN_S, is_available: () => has_lord_reward("air", 0),
        on_activate: hold_air_switch_for_force, group_precedence: 3, can_crit: false},
    L => `+${format_number(get_rune_exp_value(get_air_feed_per_sec(L), get_air_target()), 1)} exp/sec to ${rune_icon(get_air_target())}${get_air_next_text()}`);

// while forced: what the target turns into when the force ends, if that's a change
function get_air_next_text() {
    let next = player.air_next_target;
    let next_at = player.air_switch_at;
    if (is_air_forced()) {
        next_at = air_feed_effect.get_timers().active_until;
        next = player.air_switch_at <= next_at ? player.air_next_target : player.air_target;
        if (next === player.study_target) {
            return "";
        }
    }
    if (!next) {
        return "";
    }
    const countdown_s = Math.max(0, Math.ceil((next_at - now_ms()) / 1000));
    return ` [next ${rune_icon(next)} ${countdown_s}s]`;
}

const air_skip_cooldown_effect = new RuneEffect("air_5", "air", 5,
    L => {
        const base_cooldown_s = get_air_skip_cooldown_s(L);
        const scaling = base_cooldown_s <= AIR_SKIP_MIN_COOLDOWN_S ? "capped" : `${AIR_SKIP_BASE_COOLDOWN_S} − ${AIR_SKIP_COOLDOWN_PER_LEVEL_S} × ${rune_icon("air")}`;
        return `Crystals skip next recharge (cooldown ${format_number(base_cooldown_s, 1)}s [${scaling}])`;
    },
    {
        cooldown_s: get_air_skip_cooldown_s,
        // primes even mid-recharge: the current recharge runs out, the next one is skipped (set_crystal_cooldown)
        on_activate: () => {
            if (player.crystal_skip_primed === 0) {
                player.crystal_skip_primed_at = now_ms();
            }
            player.crystal_skip_primed += 1;
        },
        is_primed: () => player.crystal_skip_primed > 0,
    },
    () => `Crystals skip next recharge`);

// while a crit runs: "+value%" × its casts, in the crit colour
function crit_percent(effect, percent) {
    return crit_value(effect, percent, 0, "%");
}

function crit_value(effect, value, digits = 0, suffix = "") {
    const power = effect.get_power();
    const text = `+${format_number(value * power, digits)}${suffix}`;
    return power > 1 ? `<span class="rune_crit_value rune_crit_${effect.rune_name}">${text}</span>` : text;
}

const fire_boost_effect = new RuneEffect("fire_1", "fire", 1,
    L => `${crit_percent(fire_boost_effect, get_fire_boost_percent(L))} ${lv1_formula("fire", `20% + 10% × ${rune_icon("fire")}`)} Power for ${FIRE_BOOST_DURATION_S}s`,
    {duration_s: FIRE_BOOST_DURATION_S, cooldown_s: FIRE_BOOST_COOLDOWN_S},
    L => `${crit_percent(fire_boost_effect, get_fire_boost_percent(L))} Power`);

const fire_afterburn_effect = new RuneEffect("fire_5", "fire", 5,
    () => {
        const global = get_global_rune_exp_multiplier();
        const bracket = factor_bracket(`0.25 × ${shard_icon()} + 0.15 × ${rune_icon("fire")}`, [get_rune_effect_multiplier("fire"), global]);
        return `+${format_number(get_afterburn_per_sec() * global, 2)} ${bracket} exp/sec to ALL runes`;
    });

const water_ebb_effect = new RuneEffect("water_1", "water", 1,
    L => `+${format_number(get_water_ebb_percent())}% Power (${format_number(get_water_ebb_min_percent(L))} – ${format_number(get_water_ebb_max_percent(L))}% ${lv1_formula("water", `10% + 5% × ${rune_icon("water")}`)} over ${WATER_EBB_HALF_PERIOD_S}s)`,
    null,
    L => `+${format_number(get_water_ebb_percent())}% Power (${format_number(get_water_ebb_min_percent(L))} – ${format_number(get_water_ebb_max_percent(L))}%)`);

const water_surge_effect = new RuneEffect("water_5", "water", 5,
    () => `${format_rune_exp(get_water_surge_amount(), `20 × ${shard_icon()} × ${rune_icon("water")}`, get_air_target(), [get_rune_effect_multiplier("water")])} exp to ${rune_icon(get_air_target())}${get_air_next_text()}`,
    {
        cooldown_s: WATER_SURGE_COOLDOWN_S,
        group_precedence: 1,
        holds_width_while: is_air_forced, // the [next] part drops out while Air 1's Active runs
        on_activate: () => {
            all_runes[get_air_target()].add_progress(get_water_surge_amount() * get_rune_effect_multiplier("water"));
            play_water_splash();
        },
    },
    () => `+${format_number(get_rune_exp_value(get_water_surge_amount(), get_air_target(), [get_rune_effect_multiplier("water")]))} exp to ${rune_icon(get_air_target())}${get_air_next_text()}`);

const fire_tick_speed_effect = new RuneEffect("fire_15", "fire", 15,
    L => `${crit_percent(fire_tick_speed_effect, get_fire_tick_speed_percent(L))} ${effect_bracket("fire", `10% × ${rune_icon("fire")}`)} tick speed for ${FIRE_TICK_DURATION_S}s`,
    {duration_s: FIRE_TICK_DURATION_S, cooldown_s: FIRE_TICK_COOLDOWN_S},
    L => `${crit_percent(fire_tick_speed_effect, get_fire_tick_speed_percent(L))} tick speed`);

const get_earth_focus_next = () => EARTH_FOCUS_ORDER[(EARTH_FOCUS_ORDER.indexOf(player.earth_focus.target) + 1) % EARTH_FOCUS_ORDER.length];

function get_earth_focus_next_text() {
    if (earth_focus_effect.is_active()) {
        return "";
    }
    const countdown_s = Math.max(0, Math.ceil((player.earth_focus.switch_at - now_ms()) / 1000));
    // padded to 2 characters (monospace): "10s" → " 9s" would narrow the chip and shift the centred row
    return ` [next ${rune_icon(get_earth_focus_next())} ${String(countdown_s).padStart(2, " ")}s]`;
}

// Lords earth 1: every rune at once, so the rotation no longer matters
const is_earth_focus_on_all = () => has_lord_reward("earth", 0);
const get_earth_focus_target_text = () => is_earth_focus_on_all() ? "ALL runes" : rune_icon(player.earth_focus.target) + get_earth_focus_next_text();

const earth_focus_effect = new RuneEffect("earth_15", "earth", 15,
    L => `${crit_percent(earth_focus_effect, 10 * L)} [10% × ${rune_icon("earth")}] exp to ${get_earth_focus_target_text()} for ${EARTH_FOCUS_DURATION_S}s`,
    {duration_s: EARTH_FOCUS_DURATION_S, cooldown_s: EARTH_FOCUS_COOLDOWN_S, group_precedence: 2, on_activate: () => {
        record_earth_focus_activation();
        strike_earth_focus();
    }},
    L => `${crit_percent(earth_focus_effect, 10 * L)} exp to ${get_earth_focus_target_text()}`);

const AIR_STREAK_BASE_PERCENT = 1;
const AIR_STREAK_SQRT_PERCENT = 0.5;

const air_streak_effect = new RuneEffect("air_15", "air", 15,
    () => `+${format_number(get_air_streak_percent())}% [(${AIR_STREAK_BASE_PERCENT} + ${AIR_STREAK_SQRT_PERCENT} × √seconds)% × ${rune_icon("air")}] Power while crystals stay active, resets on recharge`);

// floored so the text doesn't jitter every frame
function get_air_streak_percent() {
    if (!air_streak_effect.is_unlocked() || !are_crystals_generating) {
        return 0;
    }
    return Math.floor((AIR_STREAK_BASE_PERCENT + AIR_STREAK_SQRT_PERCENT * Math.sqrt(crystal_streak_s)) * rune_level("air"));
}

const get_water_depth_percent = () => water_depth_effect.is_unlocked()
    ? 0.5 * rune_level("water") * Decimal.max(1, player.energy).log10() * get_rune_effect_multiplier("water") : 0;

const water_depth_effect = new RuneEffect("water_15", "water", 15,
    () => `+${format_number(get_water_depth_percent(), 2)}% ${effect_bracket("water", `0.5% × ${rune_icon("water")} for every ×10 Energy`)} Power`);

// text only: get_lv30_multiplier applies the ×3 in each Lv1 formula
const make_lv30_effect = (rune_name, lv1_effect) => new RuneEffect(`${rune_name}_30`, rune_name, LV30_LEVEL,
    () => {
        const multiplier = LV30_MULTIPLIER * get_rune_effect_multiplier(rune_name);
        const value = multiplier === LV30_MULTIPLIER ? `${LV30_MULTIPLIER}`
            : `${format_number(multiplier, 2)} [${LV30_MULTIPLIER} × ${format_number(get_rune_effect_multiplier(rune_name), 2)}]`;
        return `×${value} to the [${rune_icon(rune_name)} ${lv1_effect.unlock_level}] effect`;
    });

const AIR_TICK_CAP_PERCENT_PER_LEVEL = 5;

const air_tick_cap_effect = new RuneEffect("air_30", "air", LV30_LEVEL,
    L => `+${AIR_TICK_CAP_PERCENT_PER_LEVEL * L}% [${AIR_TICK_CAP_PERCENT_PER_LEVEL}% × ${rune_icon("air")}] max ticks/sec`);

function get_air_tick_cap_multiplier() {
    return air_tick_cap_effect.is_unlocked() ? 1 + AIR_TICK_CAP_PERCENT_PER_LEVEL / 100 * rune_level("air") : 1;
}

const AIR_RUSH_LEVEL = 60;
const AIR_RUSH_BASE_COOLDOWN_S = 30;
const AIR_RUSH_COOLDOWN_PER_USE_S = 2;
const AIR_RUSH_MIN_COOLDOWN_S = 2;
const AIR_RUSH_LEVELS_PER_SECOND = 5;
const get_air_rush_seconds = L => L / AIR_RUSH_LEVELS_PER_SECOND * get_air_lv200_multiplier();
// Lords air 2 halves the floor
const get_air_rush_min_cooldown_s = () => AIR_RUSH_MIN_COOLDOWN_S / (has_lord_reward("air", 1) ? 2 : 1);
const get_air_rush_cooldown_s = () => Math.max(get_air_rush_min_cooldown_s(), AIR_RUSH_BASE_COOLDOWN_S - AIR_RUSH_COOLDOWN_PER_USE_S * player.air_rush_uses);

const air_rush_effect = new RuneEffect("air_60", "air", AIR_RUSH_LEVEL,
    L => `Gain ${format_number(get_air_rush_seconds(L), 1)}s [${rune_icon("air")} / ${AIR_RUSH_LEVELS_PER_SECOND}` +
        `${get_air_lv200_multiplier() > 1 ? ` × ${format_number(get_air_lv200_multiplier(), 2)}` : ""}] of Engine production` +
        ` (${format_number(get_per_second_production().mul(get_air_rush_seconds(L)))} Energy).<br>` +
        ` Cooldown ${format_number(get_air_rush_cooldown_s(), 1)}s, −${AIR_RUSH_COOLDOWN_PER_USE_S}s per use (min ${format_number(get_air_rush_min_cooldown_s(), 1)}s), resets when crystals run out`,
    {
        cooldown_s: get_air_rush_cooldown_s,
        on_activate: () => {
            gain_energy(get_per_second_production().mul(get_air_rush_seconds(rune_level("air"))));
            player.air_rush_uses += 1;
        },
    },
    L => `Gain ${format_number(get_air_rush_seconds(L), 1)}s of Engine production`);

const EARTH_CRYSTAL_PERCENT_PER_LEVEL = 1;

const earth_crystal_bonus_effect = new RuneEffect("earth_30", "earth", LV30_LEVEL,
    L => `+${EARTH_CRYSTAL_PERCENT_PER_LEVEL * L}% [${EARTH_CRYSTAL_PERCENT_PER_LEVEL}% × ${rune_icon("earth")}] crystals from all sources`);

function get_earth_crystal_multiplier() {
    return earth_crystal_bonus_effect.is_unlocked() ? 1 + EARTH_CRYSTAL_PERCENT_PER_LEVEL / 100 * rune_level("earth") : 1;
}

const EARTH_FREE_POWER_LEVEL = 60;
const EARTH_FREE_POWER_PER_RUNE_LEVEL = 1;

// counted with bought Power upgrades everywhere but the Power upgrade's own price
const earth_free_power_effect = new RuneEffect("earth_60", "earth", EARTH_FREE_POWER_LEVEL,
    () => `+${format_number(get_earth_free_power_upgrades())} [${EARTH_FREE_POWER_PER_RUNE_LEVEL} × ${rune_icon("earth")}] free Power upgrades`);

function get_earth_free_power_upgrades() {
    return earth_free_power_effect.is_unlocked() ? EARTH_FREE_POWER_PER_RUNE_LEVEL * rune_level("earth") : 0;
}

const WATER_SWELL_LEVEL = 60;
const WATER_SWELL_DURATION_S = 30;
const WATER_SWELL_COOLDOWN_S = 150;
const WATER_SWELL_START_PERCENT_PER_LEVEL = 1;
const WATER_SWELL_END_PERCENT_PER_LEVEL = 15;

const water_swell_effect = new RuneEffect("water_60", "water", WATER_SWELL_LEVEL,
    L => `Power rising from +${format_number(WATER_SWELL_START_PERCENT_PER_LEVEL * L * get_rune_effect_multiplier("water"))}%` +
        ` to +${format_number(WATER_SWELL_END_PERCENT_PER_LEVEL * L * get_rune_effect_multiplier("water"))}%` +
        ` ${effect_bracket("water", `${WATER_SWELL_START_PERCENT_PER_LEVEL}% → ${WATER_SWELL_END_PERCENT_PER_LEVEL}% × ${rune_icon("water")}`)} over ${WATER_SWELL_DURATION_S}s`,
    {duration_s: WATER_SWELL_DURATION_S, cooldown_s: WATER_SWELL_COOLDOWN_S, on_activate: () => record_water_swell_activation()},
    L => water_swell_effect.is_active() ? `${crit_percent(water_swell_effect, get_water_swell_percent() / water_swell_effect.get_power())} Power, rising`
        : `Power rising to +${format_number(WATER_SWELL_END_PERCENT_PER_LEVEL * L * get_rune_effect_multiplier("water"))}%`);

function get_water_swell_percent() {
    if (!water_swell_effect.is_active()) {
        return 0;
    }
    const left_s = (water_swell_effect.get_timers().active_until - now_ms()) / 1000;
    const progress = Math.min(1, Math.max(0, 1 - left_s / WATER_SWELL_DURATION_S));
    const start = WATER_SWELL_START_PERCENT_PER_LEVEL, end = WATER_SWELL_END_PERCENT_PER_LEVEL;
    return (start + (end - start) * progress) * rune_level("water") * get_rune_effect_multiplier("water") * water_swell_effect.get_power();
}

// one still running is ready the moment it ends (no recasting mid-run)
const FIRE_RESET_LEVEL = 60;
const FIRE_RESET_COOLDOWN_S = 300;

const fire_reset_effect = new RuneEffect("fire_60", "fire", FIRE_RESET_LEVEL,
    () => `All other rune Actives are ready again`,
    {cooldown_s: FIRE_RESET_COOLDOWN_S, on_activate: () => reset_rune_cooldowns(fire_reset_effect)});

function reset_rune_cooldowns(skip_effect = null) {
    const now = now_ms();
    for (const effect of activatable_rune_effects) {
        const timers = player.activations[effect.id];
        if (effect !== skip_effect && timers) {
            timers.ready_at = Math.min(timers.ready_at, Math.max(now, timers.active_until));
        }
    }
}

const LV100_LEVEL = 100;
const LV100_COOLDOWN_S = 300;
const WATER_FILL_PERCENT_PER_LEVEL = 0.25;
const FIRE_TORRENT_PERCENT_PER_LEVEL = 1;
const FIRE_TORRENT_DURATION_S = 10;
const AIR_QUICKEN_PERCENT_PER_LEVEL = 0.5;
const EARTH_EMPOWER_PERCENT_PER_LEVEL = 0.5;

const get_water_fill_percent = L => Math.min(100, WATER_FILL_PERCENT_PER_LEVEL * L * get_rune_effect_multiplier("water"));
const water_fill_effect = new RuneEffect("water_100", "water", LV100_LEVEL,
    L => `Fill ${format_number(get_water_fill_percent(L), 1)}% ${effect_bracket("water", `${WATER_FILL_PERCENT_PER_LEVEL}% × ${rune_icon("water")}`)} of max Core Essence`,
    {
        cooldown_s: LV100_COOLDOWN_S,
        group_precedence: 2,
        on_activate: () => {
            const capacity = get_core_capacity();
            player.core_fill = Math.min(capacity, player.core_fill + capacity * get_water_fill_percent(rune_level("water")) / 100);
        },
    },
    L => `Fill ${format_number(get_water_fill_percent(L), 1)}% of max Core Essence`);

const fire_torrent_effect = new RuneEffect("fire_100", "fire", LV100_LEVEL,
    L => `${crit_percent(fire_torrent_effect, get_fire_torrent_percent(L))} ${effect_bracket("fire", `${FIRE_TORRENT_PERCENT_PER_LEVEL}% × ${rune_icon("fire")}`)} Essence Unleashed for ${FIRE_TORRENT_DURATION_S}s`,
    {duration_s: FIRE_TORRENT_DURATION_S, cooldown_s: LV100_COOLDOWN_S, group_precedence: 3},
    L => `${crit_percent(fire_torrent_effect, get_fire_torrent_percent(L))} Essence Unleashed`);
const get_fire_torrent_percent = L => FIRE_TORRENT_PERCENT_PER_LEVEL * L * get_rune_effect_multiplier("fire");
const get_fire_torrent_multiplier = () => fire_torrent_effect.is_active()
    ? 1 + get_fire_torrent_percent(rune_level("fire")) / 100 * fire_torrent_effect.get_power() : 1;

const air_quicken_effect = new RuneEffect("air_100", "air", LV100_LEVEL,
    L => `+${format_number(AIR_QUICKEN_PERCENT_PER_LEVEL * L, 1)}% [${AIR_QUICKEN_PERCENT_PER_LEVEL}% × ${rune_icon("air")}] Quicken base bonus`);
const get_air_quicken_multiplier = () => air_quicken_effect.is_unlocked() ? 1 + AIR_QUICKEN_PERCENT_PER_LEVEL / 100 * rune_level("air") : 1;

const earth_empower_effect = new RuneEffect("earth_100", "earth", LV100_LEVEL,
    L => `+${format_number(EARTH_EMPOWER_PERCENT_PER_LEVEL * L, 1)}% [${EARTH_EMPOWER_PERCENT_PER_LEVEL}% × ${rune_icon("earth")}] Empower base bonus`);
const get_earth_empower_multiplier = () => earth_empower_effect.is_unlocked() ? 1 + EARTH_EMPOWER_PERCENT_PER_LEVEL / 100 * rune_level("earth") : 1;

// level 200: grow with time spent in one Cataclysm. The total is base × log₂(1 + casts) this Cataclysm, so cooldown cuts
// and Fire 60 resets help without running away: ×2 casts is about +1 step. Fire at level 200: base +70%, 48 casts (8h at 600s) make +393%
const LV200_LEVEL = 200;
const LV200_COOLDOWN_S = 600;
const EARTH_LV200_COOLDOWN_S = 1800; // Extend levels compound
const LV200_PERCENT_PER_LEVEL = {fire: 0.35, water: 0.7};
const EARTH_LV200_EXTEND_LEVELS = 3; // 16 casts (8h): ~12 levels
const AIR_LV200_PERCENT_PER_LEVEL = 0.5;

function make_lv200_effect(rune_name, get_text, get_short_text, cooldown_s = LV200_COOLDOWN_S) {
    return new RuneEffect(`${rune_name}_200`, rune_name, LV200_LEVEL, get_text, {
        cooldown_s,
        on_activate: () => player.lv200_casts[rune_name] += 1,
    }, get_short_text);
}

const get_lv200_casts = rune_name => player.lv200_casts[rune_name];
const get_lv200_total = (rune_name, base) => base * Math.log2(1 + get_lv200_casts(rune_name)) * get_lv200_factors(rune_name).reduce((a, b) => a * b);
// the Water Minor's on every Lv 200 effect, and the rune's own (the Fire Minor's)
const get_lv200_factors = rune_name => [get_rune_effect_multiplier(rune_name), get_water_minor_lv200_multiplier()];
const lv200_bracket = (rune_name, formula) => factor_bracket(formula, get_lv200_factors(rune_name));
const get_lv200_percent = (rune_name, L) => LV200_PERCENT_PER_LEVEL[rune_name] * L;

// tooltip only: the lane shows the short text
const activations_line = count => `<br>Activations = ${format_number(count)}`;

const lv200_percent_text = (rune_name, L, stat) =>
    `+${format_number(get_lv200_total(rune_name, get_lv200_percent(rune_name, L)), 1)}% ${lv200_bracket(rune_name, `${LV200_PERCENT_PER_LEVEL[rune_name]}% × ${rune_icon(rune_name)} × log₂(1 + activations)`)} ${stat} this Cataclysm` +
    activations_line(get_lv200_casts(rune_name));
const lv200_short_text = (rune_name, L, stat) =>
    `+${format_number(get_lv200_total(rune_name, get_lv200_percent(rune_name, L)), 1)}% ${stat} this Cataclysm`;

const water_reservoir_effect = make_lv200_effect("water",
    L => lv200_percent_text("water", L, "max Core Essence"),
    L => lv200_short_text("water", L, "max Core Essence"));
const get_water_lv200_capacity_multiplier = () => water_reservoir_effect.is_unlocked()
    ? 1 + get_lv200_total("water", get_lv200_percent("water", rune_level("water"))) / 100 : 1;

const fire_kindling_effect = make_lv200_effect("fire",
    L => lv200_percent_text("fire", L, "Core Essence gain"),
    L => lv200_short_text("fire", L, "Core Essence gain"));
const get_fire_lv200_core_multiplier = () => fire_kindling_effect.is_unlocked()
    ? 1 + get_lv200_total("fire", get_lv200_percent("fire", rune_level("fire"))) / 100 : 1;

const earth_bedding_effect = make_lv200_effect("earth",
    () => `+${format_number(get_lv200_total("earth", EARTH_LV200_EXTEND_LEVELS), 1)} ${lv200_bracket("earth", `${EARTH_LV200_EXTEND_LEVELS} × log₂(1 + activations)`)} free Extend levels this Cataclysm` +
        activations_line(player.lv200_casts.earth),
    () => `+${format_number(get_lv200_total("earth", EARTH_LV200_EXTEND_LEVELS), 1)} free Extend levels this Cataclysm`,
    EARTH_LV200_COOLDOWN_S);
const get_earth_lv200_extend_levels = () => earth_bedding_effect.is_unlocked() ? get_lv200_total("earth", EARTH_LV200_EXTEND_LEVELS) : 0;

const get_air_lv200_percent = L => AIR_LV200_PERCENT_PER_LEVEL * L * Math.log10(1 + player.cataclysm_rune_activations)
    * get_lv200_factors("air").reduce((a, b) => a * b);
const air_rising_wind_effect = new RuneEffect("air_200", "air", LV200_LEVEL,
    L => `+${format_number(get_air_lv200_percent(L), 1)}% ${lv200_bracket("air", `${AIR_LV200_PERCENT_PER_LEVEL}% × ${rune_icon("air")} × log10(activations)`)}` +
        ` [${rune_icon("air")} ${AIR_RUSH_LEVEL}] production seconds this Cataclysm` + activations_line(player.cataclysm_rune_activations),
    null,
    L => `+${format_number(get_air_lv200_percent(L), 1)}% [${rune_icon("air")} ${AIR_RUSH_LEVEL}] effect this Cataclysm`);
function get_air_lv200_multiplier() {
    return air_rising_wind_effect.is_unlocked() ? 1 + get_air_lv200_percent(rune_level("air")) / 100 : 1;
}

const LV300_LEVEL = 300;

const FIRE_SPARK_COOLDOWN_S = 360;
const FIRE_SPARK_LEVELS_PER_CRIT = 1000;
const get_fire_spark_crit_chance = L => L / FIRE_SPARK_LEVELS_PER_CRIT * get_rune_effect_multiplier("fire");
// fire_spark_primed counts the casts it was primed with (a crit stacks them); Number() reads pre-crit boolean saves
const get_fire_spark_power = () => Math.max(1, Number(player.fire_spark_primed));
function fire_spark_text(L) {
    const power = get_fire_spark_power();
    const text = `+${format_number(get_fire_spark_crit_chance(L) * power * 100, 1)}%`;
    return power > 1 ? `<span class="rune_crit_value rune_crit_fire">${text}</span>` : text;
}
const fire_spark_effect = new RuneEffect("fire_300", "fire", LV300_LEVEL,
    L => `${fire_spark_text(L)} ${effect_bracket("fire", `${rune_icon("fire")} / ${FIRE_SPARK_LEVELS_PER_CRIT / 100} %`)} crit chance on next other active`,
    {
        cooldown_s: FIRE_SPARK_COOLDOWN_S,
        group_precedence: 4,
        on_activate: () => { player.fire_spark_primed = Number(player.fire_spark_primed) + 1; },
        is_primed: () => Number(player.fire_spark_primed) > 0,
    },
    L => `${fire_spark_text(L)} crit chance on next other active`);

function take_fire_spark_crit_chance(effect) {
    if (effect === fire_spark_effect || !fire_spark_effect.is_primed()) {
        return 0;
    }
    const chance = get_fire_spark_crit_chance(rune_level("fire")) * get_fire_spark_power();
    player.fire_spark_primed = 0;
    fire_spark_effect.start_cooldown();
    return chance;
}

const EARTH_BEDROCK_DIVISOR = 3e4;
const get_earth_bedrock_multiplier_at = L => 1 + L * L / EARTH_BEDROCK_DIVISOR;
const earth_bedrock_effect = new RuneEffect("earth_300", "earth", LV300_LEVEL,
    L => `×${format_number(get_earth_bedrock_multiplier_at(L), 2)} [1 + ${rune_icon("earth")}² / ${EARTH_BEDROCK_DIVISOR}] ${realm_remnant_icon()} gain on Cataclysm`,
    null,
    L => `×${format_number(get_earth_bedrock_multiplier_at(L), 2)} ${realm_remnant_icon()} gain`);
const get_earth_bedrock_remnant_multiplier = () => earth_bedrock_effect.is_unlocked() ? get_earth_bedrock_multiplier_at(rune_level("earth")) : 1;

const WATER_UNDERTOW_DURATION_S = 20;
const WATER_UNDERTOW_COOLDOWN_S = 3000;
const WATER_UNDERTOW_LEVELS_PER_PERCENT = 300;
const get_water_undertow_seconds = () => Math.max(0, now_ms() - (player.water_undertow_at ?? player.cataclysm_started_at)) / 1000;
// while active: the seconds counted when it was activated
const get_water_undertow_percent = L => L / WATER_UNDERTOW_LEVELS_PER_PERCENT
    * Math.sqrt(water_undertow_effect.is_active() ? player.water_undertow_locked_s : get_water_undertow_seconds());
const water_undertow_text = L => `${crit_value(water_undertow_effect, get_water_undertow_percent(L), 1, "%")}`;
const water_undertow_effect = new RuneEffect("water_300", "water", LV300_LEVEL,
    L => `${water_undertow_text(L)} [1% × ${rune_icon("water")} / ${WATER_UNDERTOW_LEVELS_PER_PERCENT} × √seconds] all other ${rune_icon("water")} effects` +
        ` for ${WATER_UNDERTOW_DURATION_S}s<br>Seconds since the last activation = ${format_number(get_water_undertow_seconds())}`,
    {
        duration_s: WATER_UNDERTOW_DURATION_S,
        cooldown_s: WATER_UNDERTOW_COOLDOWN_S,
        on_activate: () => {
            player.water_undertow_locked_s = get_water_undertow_seconds();
            player.water_undertow_at = water_undertow_effect.get_timers().active_until;
        },
    },
    L => `${water_undertow_text(L)} all other ${rune_icon("water")} effects`);
const get_water_undertow_multiplier = () => water_undertow_effect.is_active()
    ? 1 + get_water_undertow_percent(rune_level("water")) / 100 * water_undertow_effect.get_power() : 1;

const AIR_GUST_DURATION_S = 20;
const AIR_GUST_COOLDOWN_S = 600;
const AIR_GUST_LEVELS_DIVISOR = 100;
const get_air_gust_levels = L => L / AIR_GUST_LEVELS_DIVISOR;

function pick_air_gust_infusion(excluded) {
    const ids = Object.keys(INFUSIONS).filter(is_infusion_available);
    const others = ids.length > 1 ? ids.filter(id => id !== excluded) : ids;
    return others[Math.floor(Math.random() * others.length)] ?? null;
}

// the target holds until a gust on it ends, then the next one takes over
function settle_air_gust_targets() {
    if (player.air_gust_spent && !air_gust_effect.is_active()) {
        player.air_gust_target = player.air_gust_next;
        player.air_gust_next = null;
        player.air_gust_spent = false;
    }
    if (!air_gust_effect.is_active() && (!player.air_gust_target || !is_infusion_available(player.air_gust_target))) {
        player.air_gust_target = pick_air_gust_infusion(null);
    }
    if (!player.air_gust_next || player.air_gust_next === player.air_gust_target || !is_infusion_available(player.air_gust_next)) {
        player.air_gust_next = pick_air_gust_infusion(player.air_gust_target);
    }
}

const gust_infusion_name = id => id ? INFUSIONS[id].name : "an infusion";

function get_air_gust_text(L, is_tooltip) {
    settle_air_gust_targets();
    const levels = crit_value(air_gust_effect, get_air_gust_levels(L), 1);
    const target = `${gust_infusion_name(player.air_gust_target)} levels`;
    if (!is_tooltip) {
        return `${levels} ${target}`;
    }
    return `${levels} [${rune_icon("air")} / ${AIR_GUST_LEVELS_DIVISOR}] ${target} for ${AIR_GUST_DURATION_S}s` +
        ` [next: ${gust_infusion_name(player.air_gust_next)}]`;
}

const air_gust_effect = new RuneEffect("air_300", "air", LV300_LEVEL,
    L => get_air_gust_text(L, true),
    {
        duration_s: AIR_GUST_DURATION_S,
        cooldown_s: AIR_GUST_COOLDOWN_S,
        on_activate: () => {
            settle_air_gust_targets();
            player.air_gust_spent = true;
        },
    },
    L => get_air_gust_text(L, false));
const get_air_gust_infusion_levels = id => air_gust_effect.is_active() && player.air_gust_target === id
    ? get_air_gust_levels(rune_level("air")) * air_gust_effect.get_power() : 0;

// in unlock order: revealed_effects indexes into these
const rune_effects = {
    earth: [earth_free_crystals_effect, earth_power_effect, earth_focus_effect, earth_crystal_bonus_effect, earth_free_power_effect, earth_empower_effect, earth_bedding_effect,
        earth_bedrock_effect],
    air: [air_feed_effect, air_skip_cooldown_effect, air_streak_effect, air_tick_cap_effect, air_rush_effect, air_quicken_effect, air_rising_wind_effect,
        air_gust_effect],
    fire: [fire_boost_effect, fire_afterburn_effect, fire_tick_speed_effect, make_lv30_effect("fire", fire_boost_effect), fire_reset_effect, fire_torrent_effect, fire_kindling_effect,
        fire_spark_effect],
    water: [water_ebb_effect, water_surge_effect, water_depth_effect, make_lv30_effect("water", water_ebb_effect), water_swell_effect, water_fill_effect, water_reservoir_effect,
        water_undertow_effect],
};

function get_earth_free_crystals() {
    return earth_free_crystals_effect.is_unlocked() ? rune_level("earth") : 0;
}

function get_earth_power_multiplier() {
    return earth_power_effect.is_unlocked() ? 1 + get_earth_power_percent() / 100 : 1;
}

function get_fire_power_multiplier() {
    return fire_boost_effect.is_active() ? 1 + get_fire_boost_percent(rune_level("fire")) / 100 * fire_boost_effect.get_power() : 1;
}

function get_fire_tick_speed_multiplier() {
    return fire_tick_speed_effect.is_active() ? 1 + get_fire_tick_speed_percent(rune_level("fire")) / 100 * fire_tick_speed_effect.get_power() : 1;
}

function get_air_power_multiplier() {
    return 1 + get_air_streak_percent() / 100;
}

function get_earth_focus_exp_multiplier(rune_name) {
    const is_target = is_earth_focus_on_all() || player.earth_focus.target === rune_name;
    return earth_focus_effect.is_active() && is_target ? 1 + 0.1 * rune_level("earth") * earth_focus_effect.get_power() : 1;
}

// holds the target (and restarts the countdown) while active
function earth_focus_tick() {
    if (!earth_focus_effect.is_unlocked()) {
        return;
    }
    const focus = player.earth_focus;
    const now = now_ms();
    if (earth_focus_effect.is_active() || focus.switch_at === 0) {
        focus.switch_at = now + EARTH_FOCUS_SWITCH_S * 1000;
    }
    else if (now >= focus.switch_at) {
        focus.target = get_earth_focus_next();
        focus.switch_at = now + EARTH_FOCUS_SWITCH_S * 1000;
    }
}

function get_water_ebb_percent() {
    const ebb = player.water_ebb;
    if (!water_ebb_effect.is_unlocked() || ebb.half_period_s <= 0) {
        return 0;
    }
    const phase = Math.min(2, (now_ms() - ebb.started_at) / (ebb.half_period_s * 1000));
    const floor = get_water_ebb_floor();
    // rounded so power steps instead of jittering every tick
    return Math.round(get_water_ebb_max_percent(rune_level("water")) * (floor + (1 - floor) * (1 - Math.cos(Math.PI * phase)) / 2));
}

// the low point, as a share of the max: half once Lords water 1 is done
const LORD_WATER_EBB_FLOOR = 0.5;
const get_water_ebb_floor = () => has_lord_reward("water", 0) ? LORD_WATER_EBB_FLOOR : 0;
const get_water_ebb_min_percent = L => Math.round(get_water_ebb_max_percent(L) * get_water_ebb_floor());
const is_water_ebb_at_max = () => water_ebb_effect.is_unlocked() && get_water_ebb_percent() >= Math.round(get_water_ebb_max_percent(rune_level("water")));

function get_water_power_multiplier() {
    const depth_percent = water_depth_effect.is_unlocked() ? get_water_depth_percent() : 0;
    return (1 + get_water_ebb_percent() / 100) * (1 + depth_percent / 100) * (1 + get_water_swell_percent() / 100);
}

const get_afterburn_per_sec = () => (0.25 * player.empty_shards + 0.15 * rune_level("fire")) * get_rune_effect_multiplier("fire");

// Runic Math (up004)
const ATTUNEMENT_WINDOW_MS = 10000;

function record_rune_activation() {
    player.rune_activation_times.push(now_ms());
}

function prune_rune_activations() {
    const cutoff = now_ms() - ATTUNEMENT_WINDOW_MS;
    player.rune_activation_times = player.rune_activation_times.filter(time => time > cutoff);
}

// every part, applied or not (the up004 card shows them all); get_attunement_percent picks the applied ones
function get_attunement_parts() {
    return {
        earth: Math.sqrt(get_total_crystals()) * rune_level("earth"),
        water: Math.pow(rune_level("water"), 1.75),
        air: rune_level("air") * get_max_speed_upgrade_count(),
        fire: rune_level("fire") * player.empty_shards,
    };
}

function is_attunement_fire_active() {
    const last_rune_activation = player.rune_activation_times.at(-1);
    return last_rune_activation !== undefined && now_ms() - last_rune_activation < ATTUNEMENT_WINDOW_MS;
}

function get_attunement_percent() {
    const parts = get_attunement_parts();
    return parts.earth + parts.water + (are_crystals_generating ? parts.air : 0) + (is_attunement_fire_active() ? parts.fire : 0);
}

function get_attunement_power_multiplier() {
    return player.bought_upgrades.includes("up004") ? 1 + get_attunement_percent() / 100 : 1;
}

// Runic Literacy (up005)
function get_study_rate() {
    return 5 * player.empty_shards;
}

function study_tick(dt) {
    if (!player.bought_upgrades.includes("up005") || !player.study_target) {
        return;
    }
    all_runes[player.study_target].add_progress(get_study_rate() * dt / 1000);
}

function get_defrag_multiplier() {
    if (!player.bought_upgrades.includes("up006")) {
        return 1;
    }
    return 1 + (20 + 2 * resource_interfaces["Rune Levels"].get_value()) / 100;
}

function afterburn_tick(dt) {
    if (!fire_afterburn_effect.is_unlocked()) {
        return;
    }
    for (const rune_object of Object.values(all_runes)) {
        rune_object.add_progress(get_afterburn_per_sec() * dt / 1000);
    }
}

function water_ebb_tick() {
    if (!water_ebb_effect.is_unlocked()) {
        return;
    }
    const ebb = player.water_ebb;
    const now = now_ms();
    if (now >= ebb.started_at + 2 * ebb.half_period_s * 1000) {
        ebb.started_at = now;
        ebb.half_period_s = WATER_EBB_HALF_PERIOD_S;
    }
}

function pick_air_next_target() {
    const other_runes = Object.keys(all_runes).filter(name => name !== player.air_target);
    return other_runes[Math.floor(Math.random() * other_runes.length)];
}

function air_effect_tick(dt) {
    if (!air_feed_effect.is_unlocked()) {
        return;
    }
    const now = now_ms();
    if (now >= player.air_switch_at) {
        player.air_target = player.air_next_target ?? pick_air_next_target();
        player.air_next_target = null;
        player.air_switch_at = now + (AIR_SWITCH_MIN_S + Math.random() * (AIR_SWITCH_MAX_S - AIR_SWITCH_MIN_S)) * 1000;
    }
    if (player.air_next_target === null || player.air_next_target === player.air_target) {
        player.air_next_target = pick_air_next_target();
    }
    const per_sec = get_air_feed_per_sec(rune_level("air"));
    all_runes[get_air_target()].add_progress(per_sec * dt / 1000);
}

const RUNE_EFFECT_DECRYPT_MS = 2000;

function get_effect_level_html(effect) {
    return `${rune_icon(effect.rune_name)} <span class="rune_effect_level_number">${effect.unlock_level}</span>`;
}

function are_runes_visible() {
    return main_tabs_manager.current_tab === "generator_button" && sub_tabs_manager.current_tab === "runes_button";
}

function add_activate_button(effect) {
    if (!effect.is_activatable() || effect.row.button) {
        return;
    }
    const button = create_activate_button(effect);
    effect.row.button = button;
    const action = document.createElement("span");
    action.className = "rune_effect_action";
    action.appendChild(button);
    add_auto_active_listener(action, effect);
    if (is_touch_device) {
        effect.row.auto_button = create_corner_button("auto_active_button", "AUTO", () => toggle_auto_active(effect));
        action.appendChild(effect.row.auto_button);
    }
    effect.row.element.appendChild(action);
}

// strips [formula] brackets but keeps live ones like "[next ⟨rune⟩ 17s]"
function get_lane_text(effect) {
    if (effect.get_short_text_for_level) {
        return effect.get_short_text();
    }
    return effect.get_text().replace(/\s*\[[^\]]*(×|−|capped)[^\]]*\]/g, "");
}

function build_effect_row(effect, encrypted) {
    const element = document.createElement("div");
    element.className = "rune_effect_row";
    element.classList.toggle("is_locked", encrypted);
    element.innerHTML = `<span class="rune_effect_level"></span><span class="rune_effect_text"></span><span class="rune_effect_detail"></span>`;
    effect.row?.size_hold.release();
    effect.row = {
        element: element,
        level_element: element.children[0],
        text_element: element.children[1],
        detail_element: element.children[2],
        last_detail: null,
        button: null,
        is_encrypted: encrypted,
        is_animating: false,
        last_plain_text: null,
        shown_text: "", // exact string in text_element, the start point for the decrypt animation
    };
    const row = effect.row;
    // a chip doesn't narrow when its text briefly gets shorter, so the lanes don't reflow.
    // remeasure: false, as a collapsed chip measures too small; the cleared text makes the next render measure it
    row.size_hold = create_size_hold(element, {
        axis: "width",
        measure: () => get_natural_chip_width(row),
        apply: (target, px) => { target.style.minWidth = px === null ? "" : `min(${px}px, 100% - 22px)`; }, // 100%: the lane; 22px: the connector margin
        shrink_after_ms: SIZE_SHRINK_AFTER_MS,
        on_reset: () => { row.last_plain_text = null; },
        remeasure: false,
    });
    effect.row.level_element.innerHTML = get_effect_level_html(effect);
    effect.row.level_element.addEventListener("click", () => toggle_effect_fold(effect));
    element.addEventListener("mouseenter", () => place_effect_detail(effect.row));
    if (!encrypted) {
        add_activate_button(effect);
    }
    return element;
}

// below by default; above when it would run past the window bottom (a scroll bar would shift the page).
// Likewise anchored to the row's other edge when it would run past the window's side
function place_effect_detail(row) {
    const detail = row.detail_element;
    const row_bottom = row.element.getBoundingClientRect().bottom;
    row.element.classList.toggle("detail_above", row_bottom + 6 + detail.offsetHeight > document.documentElement.clientHeight);
    detail.style.left = detail.style.right = "";
    const rect = detail.getBoundingClientRect();
    if (rect.right > document.documentElement.clientWidth) {
        detail.style.left = "auto";
        detail.style.right = "-1px";
    }
    else if (rect.left < 0) {
        detail.style.left = "-1px";
        detail.style.right = "auto";
    }
}

function update_effect_row(effect) {
    const row = effect.row;
    const plain_text = get_lane_text(effect);
    const detail = row.is_encrypted ? "" : effect.get_text();
    if (detail !== row.last_detail) {
        row.last_detail = detail;
        row.detail_element.innerHTML = detail;
        row.element.classList.toggle("has_detail", detail !== plain_text && detail !== "");
        if (row.element.matches(":hover")) {
            place_effect_detail(row); // a live value can grow it while shown
        }
    }
    // encrypted rows scramble once and then hold still; a live value (e.g. water Lv15) would twitch otherwise
    const needs_update = row.is_encrypted ? row.last_plain_text === null : plain_text !== row.last_plain_text;
    const is_width_held = Boolean(!row.is_encrypted && effect.activatable && (effect.is_active() || effect.activatable.holds_width_while?.()));
    row.element.classList.toggle("is_width_held", is_width_held);
    if (needs_update) {
        row.last_plain_text = plain_text;
        row.shown_text = row.is_encrypted ? encrypt_html(plain_text, effect.rune_name) : plain_text;
        row.text_element.innerHTML = cipher_html(row.shown_text);
        if (!row.is_encrypted) {
            keep_widest_chip_width(row, is_width_held);
        }
    }
    const is_folded = is_effect_folded(effect);
    if (is_folded !== row.element.classList.contains("is_collapsed")) {
        row.element.classList.toggle("is_collapsed", is_folded);
        place_effect_detail(row);
    }
    const fold_title = row.is_encrypted ? "" : is_folded ? "Click to unfold" : "Click to fold";
    if (row.level_element.title !== fold_title) {
        row.level_element.title = fold_title;
    }
    row.element.classList.toggle("is_off", !row.is_encrypted && !effect.is_unlocked());
    // an Active can come and go mid-run (a Lord's reward, on or off in a realm): added when it comes, hidden while gone
    if (effect.activatable && !row.is_encrypted && !row.is_animating) {
        add_activate_button(effect);
    }
    if (row.button) {
        row.button.parentElement.hidden = !effect.is_activatable();
    }
    if (row.button && effect.is_activatable()) {
        render_activate_button(effect, row.button);
        row.element.classList.toggle("is_active", effect.is_active());
    }
}

// folding chips down to their level badge: UI preferences, not game state, kept in localStorage like folded panels.
// The switch sets every passive's default; a click on a badge overrides it for that effect (folded_effect_choices)
const COLLAPSE_PASSIVE_KEY = "primordial_elements_collapse_passive";
const FOLDED_EFFECTS_KEY = "primordial_elements_folded_effects";
const collapse_passive_checkbox = document.getElementById("collapse_passive_checkbox");
const expand_all_effects_button = document.getElementById("expand_all_effects_button");
let is_passive_collapsed = false;
let folded_effect_choices = {}; // effect id: true folded / false unfolded
try {
    is_passive_collapsed = localStorage.getItem(COLLAPSE_PASSIVE_KEY) === "1";
    folded_effect_choices = JSON.parse(localStorage.getItem(FOLDED_EFFECTS_KEY)) ?? {};
}
catch (error) {}
collapse_passive_checkbox.checked = is_passive_collapsed;

function save_fold_choices() {
    try {
        localStorage.setItem(COLLAPSE_PASSIVE_KEY, is_passive_collapsed ? "1" : "0");
        localStorage.setItem(FOLDED_EFFECTS_KEY, JSON.stringify(folded_effect_choices));
    }
    catch (error) {}
}

// unknown (scrambled) rows never fold: that would tell whether they're passive
function is_effect_folded(effect) {
    return !effect.row.is_encrypted && (folded_effect_choices[effect.id] ?? (is_passive_collapsed && !effect.activatable));
}

function toggle_effect_fold(effect) {
    if (effect.row.is_encrypted) {
        return;
    }
    folded_effect_choices[effect.id] = !is_effect_folded(effect);
    save_fold_choices();
}

collapse_passive_checkbox.onchange = () => {
    is_passive_collapsed = collapse_passive_checkbox.checked;
    // the switch is about all passives at once: their single choices give way
    for (const id of Object.keys(folded_effect_choices)) {
        if (!get_rune_effect_by_id(id)?.activatable) {
            delete folded_effect_choices[id];
        }
    }
    save_fold_choices();
};

expand_all_effects_button.onclick = () => {
    is_passive_collapsed = false;
    collapse_passive_checkbox.checked = false;
    folded_effect_choices = {};
    save_fold_choices();
};

const COLLAPSE_PASSIVE_SHOWN_LEVEL = 100; // before that there are few passives to fold
const collapse_passive_toggle = document.getElementById("collapse_passive_toggle");

function render_fold_controls() {
    collapse_passive_toggle.hidden = !Object.values(player.all_time_best.rune_levels).some(level => level >= COLLAPSE_PASSIVE_SHOWN_LEVEL);
    expand_all_effects_button.hidden = !Object.values(rune_effects).flat().some(effect => effect.row && is_effect_folded(effect));
}

const text_range = document.createRange();

// its width without the held min-width: the text column stretches with the chip, so the text's own extent is read
// instead. Reads only, no style writes in between. ceil: a fraction of a pixel too narrow wraps the contents
function get_natural_chip_width(row) {
    text_range.selectNodeContents(row.text_element);
    return Math.ceil(row.element.getBoundingClientRect().width - row.text_element.getBoundingClientRect().width
        + text_range.getBoundingClientRect().width);
}

// is_active: a shorter text while an Active runs keeps the width (text centred, style.css), so the lane doesn't shift
function keep_widest_chip_width(row, is_active = false) {
    // collapsed measures too small; the next text change once unfolded measures it
    if (!row.element.classList.contains("is_collapsed")) {
        row.size_hold.update(is_active ? Math.max(get_natural_chip_width(row), row.size_hold.held_px) : undefined);
    }
}

// for a text that lost a part for good: the next render measures it afresh
function reset_chip_width(row) {
    row?.size_hold.reset();
}

// the orbit outline is an SVG rect dash, not a rotating conic gradient: even speed all the way round
function create_activate_button(effect) {
    const button = document.createElement("button");
    button.className = `rune_effect_button rune_crit_${effect.rune_name}`;
    button.dataset.effect = effect.id;
    button.onclick = () => effect.activate();
    button.innerHTML = `<span class="rune_effect_button_label"></span>` +
        `<svg class="auto_active_orbit" aria-hidden="true"><rect width="100%" height="100%" pathLength="100"/></svg>` +
        `<span class="rune_crit_burst" aria-hidden="true"></span>`;
    button.label_element = button.firstChild;
    button.crit_burst = button.querySelector(".rune_crit_burst");
    button.crit_burst.addEventListener("animationend", () => button.crit_burst.classList.remove("is_playing"));
    return button;
}

const CRIT_FLYER_MAX = 5;
const CRIT_FLYER_SPREAD_PX = 18;
const CRIT_FLYER_MS = 800; // its rise in style.css

// a running ring is never restarted (at 15-20 casts/s it would only strobe); a "×N" per crit, at most one per
// fifth of its life, so fast crits make an even stream
function play_crit_burst(effect, casts) {
    const now = performance.now();
    for (const button of document.querySelectorAll(`.rune_effect_button[data-effect="${effect.id}"]`)) {
        button.crit_burst.classList.add("is_playing");
        if (now - (button.last_flyer_at ?? -Infinity) < CRIT_FLYER_MS / CRIT_FLYER_MAX
            || button.querySelectorAll(".rune_crit_flyer").length >= CRIT_FLYER_MAX) {
            continue;
        }
        button.last_flyer_at = now;
        const flyer = document.createElement("span");
        flyer.className = "rune_crit_flyer";
        flyer.setAttribute("aria-hidden", "true");
        flyer.textContent = `×${casts}`;
        flyer.style.setProperty("--flyer_x", `${Math.round((Math.random() * 2 - 1) * CRIT_FLYER_SPREAD_PX)}px`);
        setTimeout(() => flyer.remove(), CRIT_FLYER_MS); // not animationend: a button in a hidden tab never animates
        button.appendChild(flyer);
    }
}

// auto-cast on a cycle shorter than this, the button shows the cast rate instead of flicking Activate ⇄ Ready in 1s
const AUTO_RATE_VIEW_MAX_CYCLE_S = 1;

function get_auto_cast_cycle_s(effect) {
    return (effect.activatable.duration_s ?? 0) + effect.get_cooldown_s();
}

// touch devices' AUTO corner button, in the rune lanes and the Actives panel
function render_auto_button(effect, button) {
    button.hidden = !has_auto_active();
    button.classList.toggle("is_selected", is_auto_active(effect));
    button.style.setProperty("--auto_color", get_auto_cast_color(effect));
}

function render_activate_button(effect, button) {
    // first: a row below its level still has to drop the orbit when auto moves elsewhere
    button.classList.toggle("is_auto", is_auto_active(effect));
    const auto_color = get_auto_cast_color(effect);
    if (is_auto_active(effect) && button.style.getPropertyValue("--auto_color") !== auto_color) {
        button.style.setProperty("--auto_color", auto_color);
    }
    if (effect.row?.auto_button) {
        render_auto_button(effect, effect.row.auto_button);
    }
    const ready_in_ms = effect.get_ready_in_ms();
    let label = "Activate";
    button.classList.toggle("is_fire_first_crit", effect.is_unlocked() && is_fire_first_crit_ready(effect));
    if (!effect.is_unlocked()) {
        set_text(button.label_element, `Reach lvl ${effect.unlock_level}`);
        button.disabled = true;
        return;
    }
    const is_rate_view = is_auto_active(effect) && !effect.is_primed() && get_auto_cast_cycle_s(effect) < AUTO_RATE_VIEW_MAX_CYCLE_S;
    if (is_rate_view) {
        label = `${format_number(1 / get_auto_cast_cycle_s(effect), 2)} casts/s`;
    }
    else if (effect.is_primed()) {
        label = "Primed";
    }
    else if (effect.is_active()) {
        const power = effect.get_power();
        label = `Active${power > 1 ? `[×${power}]` : ""} ${Math.ceil((effect.get_timers().active_until - now_ms()) / 1000)}s`;
    }
    else if (ready_in_ms > 0) {
        label = `Ready in ${Math.ceil(ready_in_ms / 1000)}s`;
    }
    set_text(button.label_element, label);
    button.disabled = !is_rate_view && (ready_in_ms > 0 || effect.is_primed()); // steady look while it auto-casts
}

// Automate 3: rune Actives that fire themselves whenever ready; one, plus the REFINE re-buyable's
const has_auto_active = () => has_remnant_upgrade("automate_3");
const get_max_auto_actives = () => 1 + get_remnant_level("auto_targets");
const get_auto_active_ids = () => player.auto_actives.slice(-get_max_auto_actives());
const is_auto_active = effect => has_auto_active() && get_auto_active_ids().includes(effect.id);
const activatable_rune_effects = Object.values(rune_effects).flat().filter(effect => effect.activatable);
const get_rune_effect_by_id = id => Object.values(rune_effects).flat().find(effect => effect.id === id) ?? null;

// on the button's wrapper: a disabled button (cooling down) gets no mouse events (style.css lets them through)
function add_auto_active_listener(element, effect) {
    element.addEventListener("contextmenu", event => {
        if (!has_auto_active()) {
            return;
        }
        event.preventDefault();
        event.stopPropagation(); // not the rune tile's Runic Literacy pick
        toggle_auto_active(effect);
    });
}

// groups that cast together once all their members are ready; one per level of the REFINE re-buyable
const AUTO_CAST_GROUP_COLORS = ["#ff6ec7", "#4fe3c1", "#a98bff", "#ff9b4f", "#7fd4ff"];
const AUTO_CAST_GROUP_COUNT = AUTO_CAST_GROUP_COLORS.length; // the most there can be
const AUTO_CAST_MODES_HINT = "ASAP: activates whenever ready.<br>A group activates all its Actives together once every one of them is ready.";
const ASAP_COLOR = "#ffd75e";
const get_auto_cast_group_count = () => has_auto_active() ? get_remnant_level("auto_groups") : 0;
const has_auto_cast_modes = () => get_auto_cast_group_count() > 0;
// a mode or group past the unlocked count: asap
const get_auto_cast_mode = () => player.auto_cast_mode <= get_auto_cast_group_count() ? player.auto_cast_mode : 0;
const get_auto_active_group = id => {
    const group = player.auto_active_groups[id] ?? 0;
    return group <= get_auto_cast_group_count() ? group : 0;
};
const get_auto_cast_color = effect => get_auto_active_group(effect.id) ? AUTO_CAST_GROUP_COLORS[get_auto_active_group(effect.id) - 1] : ASAP_COLOR;

// a new pick past the max drops the oldest; marking a picked one in another mode moves it there
function toggle_auto_active(effect) {
    const ids = get_auto_active_ids();
    const mode = get_auto_cast_mode();
    const is_picked = ids.includes(effect.id);
    if (is_picked && get_auto_active_group(effect.id) === mode) {
        player.auto_actives = ids.filter(id => id !== effect.id);
    }
    else if (!is_picked) {
        player.auto_actives = [...ids, effect.id].slice(-get_max_auto_actives());
    }
    if (mode) {
        player.auto_active_groups[effect.id] = mode;
    }
    else {
        delete player.auto_active_groups[effect.id];
    }
}

const is_ready_to_cast = effect => effect.is_activatable() && effect.is_unlocked() && effect.get_ready_in_ms() === 0 && !effect.is_primed();
// a group waits on no member that's still running: it casts with the ready ones
const is_group_ready = effect => is_ready_to_cast(effect) || effect.is_active();

function auto_active_tick() {
    if (!has_auto_active() || player.auto_cast_paused) {
        return;
    }
    const groups = Array.from({length: AUTO_CAST_GROUP_COUNT + 1}, () => []);
    for (const id of get_auto_active_ids()) {
        const effect = get_rune_effect_by_id(id);
        if (effect) {
            groups[get_auto_active_group(id)].push(effect);
        }
    }
    // higher group_precedence casts first (fire 300 primes its group, air 1 retargets water 5, earth 15 boosts it, fire 300 → fire 100 → water 100); stable, so ties keep their order
    groups.forEach(group => group.sort((a, b) => (b.activatable.group_precedence ?? 0) - (a.activatable.group_precedence ?? 0)));
    groups[0].forEach(effect => effect.activate());
    for (const group of groups.slice(1)) {
        if (group.length && group.every(is_group_ready)) {
            group.forEach(effect => effect.activate());
        }
    }
}

const auto_cast_modes_element = document.getElementById("auto_cast_modes");
auto_cast_modes_element.innerHTML = `<button id="auto_cast_pause"></button>` +
    `<span class="auto_cast_modes_label">Auto-activation<span class="auto_cast_count_wrap"> (<span id="auto_cast_count"></span>)</span>` +
    `<span class="auto_cast_modes_colon">:</span></span>` +
    [ASAP_COLOR, ...AUTO_CAST_GROUP_COLORS].map((color, mode) =>
        `<button class="auto_cast_mode_button" style="--auto_color: ${color}" data-mode="${mode}">${mode ? `Group ${mode}` : "ASAP"}</button>`).join("") +
    `<span class="hover_hint">${is_touch_device ? "Tap AUTO next to a rune Active" : "Right-click a rune Active"} to mark it in the selected mode.<br>` +
    `${AUTO_CAST_MODES_HINT}</span>`;
for (const button of auto_cast_modes_element.querySelectorAll(".auto_cast_mode_button")) {
    button.addEventListener("click", () => { player.auto_cast_mode = Number(button.dataset.mode); });
}
const auto_cast_count_element = document.getElementById("auto_cast_count");
const auto_cast_pause_button = document.getElementById("auto_cast_pause");
auto_cast_pause_button.addEventListener("click", () => { player.auto_cast_paused = !player.auto_cast_paused; });

function render_auto_cast_modes() {
    // on body: the Actives tab's orbits pause too
    document.body.classList.toggle("auto_cast_paused", player.auto_cast_paused);
    auto_cast_modes_element.hidden = !has_auto_active();
    if (auto_cast_modes_element.hidden) {
        return;
    }
    auto_cast_modes_element.classList.toggle("has_modes", has_auto_cast_modes());
    auto_cast_modes_element.classList.toggle("has_count", get_max_auto_actives() > 1);
    const used = get_auto_active_ids().filter(get_rune_effect_by_id).length;
    auto_cast_count_element.textContent = `${used}/${get_max_auto_actives()}`;
    const mode = get_auto_cast_mode();
    for (const button of auto_cast_modes_element.querySelectorAll(".auto_cast_mode_button")) {
        button.hidden = Number(button.dataset.mode) > get_auto_cast_group_count();
        button.classList.toggle("is_selected", Number(button.dataset.mode) === mode);
    }
    set_text(auto_cast_pause_button, player.auto_cast_paused ? "Resume" : "Pause");
    auto_cast_pause_button.classList.toggle("is_selected", player.auto_cast_paused);
}

class Rune {
    constructor(name, player_rune_object) {
        this.name = name;
        this.rune_element = document.getElementById(`${name}_rune`);
        this.effect_element = document.getElementById(`${name}_rune_effect`);
        this.progress_element = document.getElementById(`${name}_rune_progress`);
        this.amount_element = document.getElementById(`${name}_rune_amount`);
        this.player_rune_object = player_rune_object;
        this.is_held = false;
        this.last_fill_percentage = null;
        this.effects = rune_effects[name];
        this.is_revealing = false;
        this.rune_element.insertAdjacentHTML("beforeend", `<svg class="study_ring" aria-hidden="true"><rect pathLength="100"></rect></svg>`);
        this.build_effect_table();
    }

    build_effect_table() {
        this.effect_element.innerHTML = "";
        const revealed = this.player_rune_object.revealed_effects;
        this.effects.forEach((effect, index) => {
            if (index <= revealed) {
                this.effect_element.appendChild(build_effect_row(effect, index === revealed));
            }
        });
    }

    render_effects() {
        const revealed = this.player_rune_object.revealed_effects;
        this.effects.forEach((effect, index) => {
            if (index <= revealed && !effect.row.is_animating) {
                update_effect_row(effect);
            }
        });

        const next_effect = this.effects[revealed];
        if (next_effect && next_effect.is_unlocked() && !this.is_revealing && are_runes_visible()) {
            this.reveal_effect(next_effect);
        }
    }

    reveal_effect(effect) {
        const row = effect.row;
        this.is_revealing = true;
        row.is_animating = true;
        row.is_encrypted = false;
        row.element.classList.remove("is_locked");
        // the held scramble may be from an older text: re-scramble the current one so the decrypt animates from equal length
        row.last_plain_text = get_lane_text(effect);
        row.shown_text = encrypt_html(row.last_plain_text, effect.rune_name);
        show_decrypted(row.text_element, row.shown_text, row.last_plain_text, RUNE_EFFECT_DECRYPT_MS);

        this.player_rune_object.revealed_effects += 1;
        const following_effect = this.effects[this.player_rune_object.revealed_effects];
        if (following_effect) {
            this.effect_element.appendChild(build_effect_row(following_effect, true));
        }

        setTimeout(() => {
            row.last_plain_text = null; // force a refresh in case the text scaled during the animation
            add_activate_button(effect);
            row.is_animating = false;
            this.is_revealing = false;
        }, RUNE_EFFECT_DECRYPT_MS);
    }

    get_fill_increment() {
        return EXP_PER_SHARD * player.empty_shards;
    }

    get_fill_requirement(level = this.player_rune_object.level) {
        let requirement = 100;
        requirement *= Math.pow(1.3, level);
        return requirement / get_defrag_multiplier();
    }

    get_total_exp() {
        let total = this.player_rune_object.progress;
        for (let level = 0; level < this.player_rune_object.level; level++) {
            total += this.get_fill_requirement(level);
        }
        return total;
    }

    progress_rune(dt){
        this.add_progress(this.get_fill_increment() * dt / 1000);
    }

    add_progress(amount) {
        const rune = this.player_rune_object;
        if (!is_element_allowed(this.name)) { // in another Lord's realm: held at level 0
            return;
        }
        rune.progress += amount * get_rune_exp_multiplier(this.name);
        while (rune.progress >= this.get_fill_requirement()) {
            rune.progress -= this.get_fill_requirement();
            rune.level += 1;
        }
    }

    remove_exp(amount) {
        const rune = this.player_rune_object;
        rune.progress -= amount;
        while (rune.progress < 0 && rune.level > 0) {
            rune.level -= 1;
            rune.progress += this.get_fill_requirement();
        }
        rune.progress = Math.max(0, rune.progress);
    }

    render() {
        const requirement = this.get_fill_requirement();
        set_text(this.amount_element, format_number(this.player_rune_object.level));
        const progress_text = `${format_number(this.player_rune_object.progress)}/${format_number(requirement)}`;
        set_text(this.progress_element, progress_text);
        if (progress_text.length !== this.last_progress_chars) {
            this.last_progress_chars = progress_text.length;
            this.progress_element.style.setProperty("--progress_chars", progress_text.length);
        }

        const fill_percentage = this.player_rune_object.progress / requirement * 100;
        if (fill_percentage !== this.last_fill_percentage) {
            this.last_fill_percentage = fill_percentage;
            this.rune_element.style.backgroundImage = `linear-gradient(to top, rgb(0, 0, 0, 0.8) ${fill_percentage}%, rgb(255, 255, 255, 0) ${fill_percentage}%, rgb(255, 255, 255, 0) ${100-fill_percentage}%)`
        }
    }
}

const all_runes = {
    air: new Rune("air", player.runes.air),
    fire: new Rune("fire", player.runes.fire),
    water: new Rune("water", player.runes.water),
    earth: new Rune("earth", player.runes.earth),
}

function unlock_runes() {
    fade_in(runes_button);
}
if (!player.unlocked_goals.includes("go003")) {
    hide_element(runes_button);
}

for (const rune_object of Object.values(all_runes)) {
    const channel_rune = () => { rune_object.is_held = true; };
    const stop_channeling_rune = () => { rune_object.is_held = false; };
    const element = rune_object.rune_element;
    element.addEventListener("mousedown", channel_rune, false);
    element.addEventListener("mouseup", stop_channeling_rune, false);
    element.addEventListener("mouseleave", stop_channeling_rune, false);

    element.addEventListener("touchstart", channel_rune, false);
    element.addEventListener("touchend", stop_channeling_rune, false);
    add_mouseover_hold(element, channel_rune, stop_channeling_rune);

    // Runic Literacy: right-click (or the STUDY corner button on touch devices) picks the studied rune
    element.addEventListener("contextmenu", event => {
        if (player.bought_upgrades.includes("up005")) {
            event.preventDefault();
            player.study_target = rune_object.name;
        }
    });
    if (is_touch_device) {
        rune_object.study_button = create_corner_button("rune_study_button", "STUDY", () => { player.study_target = rune_object.name; });
        element.appendChild(rune_object.study_button);
    }
}

// a cooldown's end is fixed when it starts, so when its length changes mid-way (Air DOMINION picked or dropped, any
// other cooldown reduction), the part still to run is scaled by new / old
const last_cooldown_s = {};

function rescale_running_cooldowns() {
    const now = now_ms();
    for (const effect of activatable_rune_effects) {
        const cooldown_s = effect.get_cooldown_s();
        const old_s = last_cooldown_s[effect.id];
        last_cooldown_s[effect.id] = cooldown_s;
        const timers = player.activations[effect.id];
        if (!timers || old_s === undefined || old_s === cooldown_s || old_s <= 0) {
            continue;
        }
        const start = Math.max(now, timers.active_until); // a running timed Active's cooldown hasn't started yet
        const remaining_ms = timers.ready_at - start;
        if (remaining_ms > 0) {
            timers.ready_at = start + remaining_ms * cooldown_s / old_s;
        }
    }
}

function runes_tick(dt) {
    rescale_running_cooldowns();
    for (const rune_object of Object.values(all_runes)) {
        if (rune_object.is_held){
            rune_object.progress_rune(dt);
        }
    }
    afterburn_tick(dt);
    study_tick(dt);
    auto_active_tick();
    air_effect_tick(dt);
    water_ebb_tick();
    earth_focus_tick();
    prune_rune_activations();
}

function place_over_rune(element, rune_name) {
    const tile = all_runes[rune_name].rune_element;
    const size = tile.offsetWidth * 1.15;
    element.style.width = size + "px";
    element.style.height = size + "px";
    element.style.left = tile.offsetLeft + tile.offsetWidth / 2 + "px";
    element.style.top = tile.offsetTop + tile.offsetHeight / 2 + "px";
}

const air_wind_element = document.getElementById("air_wind");
let air_wind_shown_target = null;
let is_air_wind_snap_needed = false; // the layout moved: jump onto the tile instead of gliding
document.fonts.ready.then(() => { air_wind_shown_target = null; }); // tiles resize once the web font loads: re-measure
new ResizeObserver(() => {
    air_wind_shown_target = null;
    is_air_wind_snap_needed = true;
}).observe(document.getElementById("runes_grid"));
function render_air_wind() {
    if (player.runes.air.revealed_effects === 0 || !rune_effects.air[0].is_unlocked()) {
        // by the class, not air_wind_shown_target: a resize clears that (to re-measure) while the swirl stays shown
        if (air_wind_element.classList.contains("is_visible")) {
            air_wind_element.classList.remove("is_visible");
            air_wind_shown_target = null;
            is_air_wind_snap_needed = true;
        }
        return;
    }
    const target = get_air_target();
    if (!are_runes_visible() || air_wind_shown_target === target) {
        return;
    }
    if (is_air_wind_snap_needed) {
        is_air_wind_snap_needed = false;
        air_wind_element.style.transition = "opacity 2s"; // keep the fade-in, drop the glide
        requestAnimationFrame(() => requestAnimationFrame(() => { air_wind_element.style.transition = ""; })); // glide again after this jump is drawn
    }
    place_over_rune(air_wind_element, target);
    if (air_wind_shown_target !== null) {
        air_wind_element.classList.add("is_gusting");
        setTimeout(() => air_wind_element.classList.remove("is_gusting"), 600);
    }
    air_wind_element.classList.add("is_visible");
    air_wind_shown_target = target;
}

const WATER_SPLASH_MS = 1150; // the runoff's delay plus its run, in style.css
const water_splash_element = document.getElementById("water_splash");

// Water 5: a drop falls from the viewer onto the air target and washes off its sides; a running one is never restarted (auto-cast)
function play_water_splash() {
    if (!are_runes_visible() || water_splash_element.classList.contains("is_playing")) {
        return;
    }
    place_over_rune(water_splash_element, get_air_target());
    water_splash_element.classList.add("is_playing");
    setTimeout(() => water_splash_element.classList.remove("is_playing"), WATER_SPLASH_MS);
}

// Earth 15: a hammer swings onto the focused rune (every rune with Lords earth 1), striking twice
const HAMMER_HITS = [{at_ms: 624, power: 1}, {at_ms: 756, power: 0.45}]; // 52% and 63% of the 1.2s swing in style.css
const HAMMER_SWING_MS = 1250;
const HAMMER_ALL_STAGGER_MS = 90;
const runes_fx_host = air_wind_element.parentElement;
const earth_sparks_canvas = document.createElement("canvas");
earth_sparks_canvas.id = "earth_sparks";
earth_sparks_canvas.setAttribute("aria-hidden", "true");
runes_fx_host.appendChild(earth_sparks_canvas);
const struck_tiles = new Set();

function strike_earth_focus() {
    if (!are_runes_visible()) {
        return;
    }
    const targets = is_earth_focus_on_all() ? EARTH_FOCUS_ORDER : [player.earth_focus.target];
    targets.forEach((rune_name, index) => setTimeout(() => strike_rune(all_runes[rune_name].rune_element), index * HAMMER_ALL_STAGGER_MS));
}

function strike_rune(tile) {
    if (struck_tiles.has(tile)) {
        return;
    }
    struck_tiles.add(tile);
    setTimeout(() => struck_tiles.delete(tile), HAMMER_SWING_MS);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        flash_struck_tile(tile);
        return;
    }
    const size = tile.offsetWidth * 0.9;
    const scale = size / 120;
    // the impact point on the tile's top edge; the hammer's box sits so its face lands there after the -90deg swing
    const x = tile.offsetLeft + tile.offsetWidth / 2;
    const y = tile.offsetTop;
    const hammer = document.createElement("img");
    hammer.className = "earth_hammer";
    hammer.src = "assets/icons/runes/earth-hammer.svg";
    hammer.alt = "";
    Object.assign(hammer.style, {width: size + "px", height: size + "px", left: x + 31 * scale + "px", top: y - 143 * scale + "px"});
    runes_fx_host.appendChild(hammer);
    setTimeout(() => hammer.remove(), HAMMER_SWING_MS);
    for (const {at_ms, power} of HAMMER_HITS) {
        setTimeout(() => hammer_hit(tile, x, y, power), at_ms);
    }
}

function flash_struck_tile(tile) {
    tile.classList.remove("is_struck");
    void tile.offsetWidth; // restart the animation for the second hit
    tile.classList.add("is_struck");
}

function hammer_hit(tile, x, y, power) {
    flash_struck_tile(tile);
    const ring = document.createElement("div");
    ring.className = "earth_ring";
    Object.assign(ring.style, {left: x + "px", top: y + "px"});
    ring.style.setProperty("--power", power);
    runes_fx_host.appendChild(ring);
    setTimeout(() => ring.remove(), 600);
    // the canvas reaches above the grid (style.css) so sparks off the top tile aren't cut
    spawn_earth_sparks(x - earth_sparks_canvas.offsetLeft, y - earth_sparks_canvas.offsetTop, Math.round(16 * power));
}

const earth_sparks = [];
let is_earth_sparks_running = false;

function spawn_earth_sparks(x, y, count) {
    for (let i = 0; i < count; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
        const speed = 60 + Math.random() * 160;
        earth_sparks.push({x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: 1.5 + Math.random() * 2.5,
            t: 0, life: 0.4 + Math.random() * 0.5, rot: Math.random() * 6, color: Math.random() < 0.35 ? "#f2ffc8" : "#86c43c"});
    }
    if (is_earth_sparks_running) {
        return;
    }
    is_earth_sparks_running = true;
    let last = performance.now();
    const context = earth_sparks_canvas.getContext("2d");
    const tick = now => {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const dpr = devicePixelRatio || 1;
        const width = earth_sparks_canvas.clientWidth;
        const height = earth_sparks_canvas.clientHeight;
        if (earth_sparks_canvas.width !== Math.round(width * dpr) || earth_sparks_canvas.height !== Math.round(height * dpr)) {
            earth_sparks_canvas.width = Math.round(width * dpr);
            earth_sparks_canvas.height = Math.round(height * dpr);
        }
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        context.clearRect(0, 0, width, height);
        context.globalCompositeOperation = "lighter";
        for (let i = earth_sparks.length - 1; i >= 0; i--) {
            const spark = earth_sparks[i];
            spark.t += dt;
            if (spark.t > spark.life) {
                earth_sparks.splice(i, 1);
                continue;
            }
            spark.vy += 420 * dt;
            spark.vx *= 0.98;
            spark.x += spark.vx * dt;
            spark.y += spark.vy * dt;
            spark.rot += dt * 8;
            context.globalAlpha = 1 - spark.t / spark.life;
            context.fillStyle = spark.color;
            context.save();
            context.translate(spark.x, spark.y);
            context.rotate(spark.rot);
            context.fillRect(-spark.r / 2, -spark.r / 2, spark.r, spark.r);
            context.restore();
        }
        if (earth_sparks.length) {
            requestAnimationFrame(tick);
        } else {
            context.clearRect(0, 0, width, height);
            is_earth_sparks_running = false;
        }
    };
    requestAnimationFrame(tick);
}

const rune_held_rate_value_element = document.getElementById("rune_held_rate_value");

const rune_held_all_element = document.getElementById("rune_held_all");

const rune_held_scaling_element = document.getElementById("rune_held_scaling");

function render_rune_held_rate() {
    const global = get_global_rune_exp_multiplier();
    set_text(rune_held_rate_value_element, `${format_number(get_condense_display_rate(all_runes.fire.get_fill_increment()) * global, 2)} exp/sec`);
    set_html_if_changed(rune_held_scaling_element, factor_bracket(`${EXP_PER_SHARD} × ${shard_icon()}`, [global]));
    set_text(rune_held_all_element, "");
    render_rune_crit_chance();
}

const rune_crit_chance_element = document.getElementById("rune_crit_chance");
const rune_crit_chance_value_element = document.getElementById("rune_crit_chance_value");

function render_rune_crit_chance() {
    const chance = get_rune_crit_chance();
    rune_crit_chance_element.hidden = chance <= 0;
    if (chance > 0) {
        set_text(rune_crit_chance_value_element, `${format_number(chance * 100, 2)}%`);
    }
}

const runes_visibility_elements = [document.getElementById("rune_held_rate"), document.getElementById("runes_blocks")];
let are_runes_shown = null; // null until the first render, which shows/hides without fading

function render_runes_visibility() {
    const shown = player.empty_shards > 0 || ALIGNMENTS.some(name => player.runes[name].level > 0);
    if (shown === are_runes_shown) {
        return;
    }
    const is_first_render = are_runes_shown === null;
    are_runes_shown = shown;
    for (const element of runes_visibility_elements) {
        if (!shown) {
            hide_element(element);
        }
        else if (is_first_render) {
            element.style.opacity = 1;
            element.style.visibility = "visible";
        }
        else {
            fade_in(element);
        }
    }
}

function runes_render() {
    render_runes_visibility();
    render_rune_held_rate();
    render_auto_cast_modes();
    render_fold_controls();
    const is_studying = player.bought_upgrades.includes("up005");
    for (const rune_object of Object.values(all_runes)) {
        rune_object.render();
        rune_object.render_effects();
        rune_object.rune_element.classList.toggle("is_studied", is_studying && player.study_target === rune_object.name);
        if (rune_object.study_button) {
            rune_object.study_button.hidden = !is_studying;
            rune_object.study_button.classList.toggle("is_selected", player.study_target === rune_object.name);
        }
        rune_object.rune_element.classList.toggle("is_empowered", get_earth_focus_exp_multiplier(rune_object.name) > 1);
        // in another Lord's realm: held at level 0
        const is_off = !is_element_allowed(rune_object.name);
        rune_object.rune_element.classList.toggle("is_disabled", is_off);
        rune_object.effect_element.classList.toggle("is_disabled", is_off);
        rune_object.rune_element.title = is_off ? `Off in ${LORD_REALM_NAMES[player.lord_realm]}` : "";
    }
    const any_unrevealed = Object.values(all_runes).some(rune_object => {
        const next_effect = rune_object.effects[rune_object.player_rune_object.revealed_effects];
        return next_effect && next_effect.is_unlocked();
    });
    runes_button.classList.toggle("has_notification", any_unrevealed && !are_runes_visible());
    render_air_wind();
}
