"use strict";

const lords_button = document.getElementById("lords_button");
const lords_grid_element = document.getElementById("lords_grid");
const lords_switcher_element = document.getElementById("lords_switcher");

const LORD_DIR = "assets/lords/";
const LORD_SCENE_WIDTH = 680;
const LORD_SCENE_HEIGHT = 460;
const LORD_PAGE_WIDTH = 210; // the drawings' A4 viewBox
const LORD_PAGE_HEIGHT = 297;
const LORD_EDGE_WARP = 20;
const LORD_BLUR = 3;
const LORD_GLOW = 1.5;
const LORD_HIDDEN_EXTRA_WARP = 55; // added in full at reveal 0
const LORD_HIDDEN_EXTRA_BLUR = 12;
const LORD_EYES_BASE_REVEAL = 0.35;
const LORD_EYES_FULL_AT = 2; // challenges
const LORD_CHALLENGE_COUNT = 5;

// size: % of the scene the drawing fills; box: its visible part of the page; tint: black → mid-grey
const LORDS = {
    fire: {size: 80, box: [58.51, 79.74, 79.89, 58.21], tint: ["#e8622a", "#ffc07a"]},
    earth: {size: 80, box: [59.85, 48.11, 90.29, 63.11], tint: ["#6fa32e", "#cfe88a"]},
    air: {size: 85, box: [39.8, 69.8, 130.38, 98.46], tint: ["#7fb9dc", "#e2f5ff"]},
    water: {size: 90, box: [51.23, 70.98, 107.37, 85.54], tint: ["#2f6fe0", "#9cc8ff"]},
};

const LORD_NAMES = Object.keys(LORDS); // ALIGNMENTS loads later, with cataclysm.js

const AIR_MATCH_WINDOW_S = 300;
const AIR_MATCH_GOAL_S = 250;

// rolling window: one bucket per second of time played, so it follows the catch-up too
function air_study_match_tick(dt) {
    const second = Math.floor(player.time_played_ms / 1000);
    let buckets = player.air_study_match_ms;
    if (buckets.length !== AIR_MATCH_WINDOW_S || second - player.air_study_match_second >= AIR_MATCH_WINDOW_S) {
        buckets = player.air_study_match_ms = new Array(AIR_MATCH_WINDOW_S).fill(0);
    }
    else {
        for (let s = player.air_study_match_second + 1; s <= second; s++) {
            buckets[s % AIR_MATCH_WINDOW_S] = 0;
        }
    }
    player.air_study_match_second = second;
    if (player.bought_upgrades.includes("up005") && air_feed_effect.is_unlocked() && player.study_target === player.air_target) {
        buckets[second % AIR_MATCH_WINDOW_S] += dt;
    }
}

const get_air_study_match_s = () => player.air_study_match_ms.reduce((sum, ms) => sum + ms, 0) / 1000;

// get_requirement is shown encrypted (numbers aside) until bought for its row's LORD_DECRYPT_COSTS Remnants or done;
// tick runs until done; name is optional ("Challenge N" without one)
const TBD_LORD_CHALLENGE = {get_requirement: () => "TBD", get_reward: () => "TBD", is_met: () => false};

const LORD_DECRYPT_COSTS = [1000, 5000, 25000, 1e6, 1e8]; // by row; rows without one have no Translate button
// a TBD requirement (also in challenges that only have their reward so far) has nothing to decrypt
const get_lord_decrypt_cost = (name, index) =>
    LORD_CHALLENGES[name][index].get_requirement === TBD_LORD_CHALLENGE.get_requirement ? null : LORD_DECRYPT_COSTS[index] ?? null;

const LORD_CHALLENGES = Object.fromEntries(LORD_NAMES.map(name =>
    [name, Array.from({length: LORD_CHALLENGE_COUNT}, () => TBD_LORD_CHALLENGE)]));

const FIRE_EARLY_ACTIVATIONS = 15;
const FIRE_EARLY_WINDOW_S = 20;

// checked every tick, so the count is caught while still inside the window
const get_fire_early_seconds_left = () => FIRE_EARLY_WINDOW_S - Math.max(0, now_ms() - player.cataclysm_started_at) / 1000;

LORD_CHALLENGES.fire[0] = {
    name: "Burnout",
    get_requirement: () => `Activate ${FIRE_EARLY_ACTIVATIONS} rune effects in the first ${FIRE_EARLY_WINDOW_S}s of a Cataclysm`,
    get_reward: () => `×${LORD_COOLDOWN_MULTIPLIER} ${rune_icon("fire")} Active cooldowns`,
    is_met: () => get_fire_early_seconds_left() >= 0 && player.cataclysm_rune_activations >= FIRE_EARLY_ACTIVATIONS,
    get_progress: () => get_fire_early_seconds_left() >= 0
        ? `Currently: ${format_number(player.cataclysm_rune_activations)} (${Math.ceil(get_fire_early_seconds_left())}s left)`
        : `Currently: too late in this Cataclysm`,
};

const FIRE_RISING_CATACLYSMS = 10; // all of CATACLYSM_HISTORY_LENGTH
const STOKE_CORE_SHARE = 0.5; // at or below this share of max Core Essence
const STOKE_CORE_MULTIPLIER = 2;
const get_stoke_core_multiplier = () => has_lord_reward("fire", 1) && player.core_fill <= get_core_capacity() * STOKE_CORE_SHARE
    ? STOKE_CORE_MULTIPLIER : 1;

// how many of the latest Cataclysms (newest first in the history) each rose over the one before
function get_rising_history_run(is_rise) {
    const history = player.cataclysm_history;
    let run = Math.min(1, history.length);
    while (run < history.length && is_rise(history[run - 1], history[run])) {
        run += 1;
    }
    return run;
}

const get_rising_remnants_run = () => get_rising_history_run((newer, older) => newer.remnants > older.remnants);

LORD_CHALLENGES.fire[1] = {
    name: "Stoke",
    get_requirement: () => `Have ${FIRE_RISING_CATACLYSMS} Cataclysms in a row, where each gave more ${realm_remnant_icon()} than the one before`,
    get_reward: () => `×${STOKE_CORE_MULTIPLIER} Core Essence gain while the Core is at least half empty`,
    is_met: () => get_rising_remnants_run() >= FIRE_RISING_CATACLYSMS,
    get_progress: () => `Currently: ${get_rising_remnants_run()} in a row`,
};

const BACKBURN_ENERGY = 1e30;

// its reward (the Offering) is added with the other Lords' challenge 3s
LORD_CHALLENGES.fire[2] = {
    name: "Backburn",
    get_requirement: () => `Reach ${format_number(BACKBURN_ENERGY)} total Energy this Cataclysm without unleashing`,
    is_met: () => player.unleashed_this_cataclysm === 0 && get_cataclysm_energy().gte(BACKBURN_ENERGY),
    get_progress: () => player.unleashed_this_cataclysm > 0
        ? "Currently: already unleashed this Cataclysm"
        : `Currently: ${format_number(get_cataclysm_energy())} Energy`,
};

const EARTH_FOCUS_SEQUENCE = ["earth", "fire", "air", "water"];

// earth 15's on_activate: a wrong target starts over (or counts as the first, if it's earth)
function record_earth_focus_activation() {
    if (!player.unlocked_goals.includes("go006") || is_lord_challenge_done("earth", 0)) {
        return;
    }
    const target = player.earth_focus.target;
    player.earth_focus_sequence = target === EARTH_FOCUS_SEQUENCE[player.earth_focus_sequence]
        ? player.earth_focus_sequence + 1
        : Number(target === EARTH_FOCUS_SEQUENCE[0]);
}

LORD_CHALLENGES.earth[0] = {
    name: "Rumbling",
    get_requirement: () => `Activate [${rune_icon("earth")} 15] on ${EARTH_FOCUS_SEQUENCE.map(rune_icon).join(" ")} in that order`,
    get_reward: () => `[${rune_icon("earth")} 15] affects all runes at once`,
    is_met: () => player.earth_focus_sequence >= EARTH_FOCUS_SEQUENCE.length,
    get_progress: () => `Currently: ${player.earth_focus_sequence}/${EARTH_FOCUS_SEQUENCE.length}`,
    on_done: () => reset_chip_width(earth_focus_effect.row), // the [next …] countdown is gone
};

const EARTH_RISING_CATACLYSMS = 5;
const EARTH_RISING_STEP_S = 30 * 60;

// unleash_s_left is missing from older history entries, so those never count
const get_rising_unleash_run = () => get_rising_history_run((newer, older) => newer.unleash_s_left >= older.unleash_s_left + EARTH_RISING_STEP_S);

LORD_CHALLENGES.earth[1] = {
    name: "Rolling Stone",
    get_requirement: () => `Have ${EARTH_RISING_CATACLYSMS} Cataclysms in a row, where each ended with Unleashed Essence lasting at least ` +
        `${format_duration(EARTH_RISING_STEP_S * 1000)} longer than the one before`,
    get_reward: () => "Unlock the Extend infusion",
    is_met: () => get_rising_unleash_run() >= EARTH_RISING_CATACLYSMS,
    get_progress: () => {
        const last_s = player.cataclysm_history[0]?.unleash_s_left;
        const run = `Currently: ${get_rising_unleash_run()} in a row`;
        return last_s === undefined ? run : `${run}, last: ${format_duration(last_s * 1000)}`;
    },
};

const GROUNDING_ENERGY = 1e33;

LORD_CHALLENGES.earth[2] = {
    name: "Grounding",
    get_requirement: () => `Reach ${format_number(GROUNDING_ENERGY)} total Energy this Cataclysm without buying any crystals`,
    is_met: () => !player.has_bought_crystal_this_cataclysm && get_cataclysm_energy().gte(GROUNDING_ENERGY),
    get_progress: () => player.has_bought_crystal_this_cataclysm
        ? "Currently: already bought a crystal this Cataclysm"
        : `Currently: ${format_number(get_cataclysm_energy())} Energy`,
};

// water 60's on_activate
function record_water_swell_activation() {
    if (player.unlocked_goals.includes("go006") && is_water_ebb_at_max()) {
        player.has_swelled_at_ebb_peak = true;
    }
}

LORD_CHALLENGES.water[0] = {
    name: "Interference",
    get_requirement: () => `Activate [${rune_icon("water")} 60] exactly when [${rune_icon("water")} 1] is at its maximum`,
    get_reward: () => `[${rune_icon("water")} 1] never drops below half its maximum`,
    is_met: () => player.has_swelled_at_ebb_peak,
};

const WATER_FULL_CORE_CATACLYSMS = 3;
const ACCUMULATION_CORE_SHARE = 0.5; // at or above this share of max Core Essence
const ACCUMULATION_CORE_MULTIPLIER = 2;
const get_accumulation_core_multiplier = () => has_lord_reward("water", 1) && player.core_fill >= get_core_capacity() * ACCUMULATION_CORE_SHARE
    ? ACCUMULATION_CORE_MULTIPLIER : 1;

LORD_CHALLENGES.water[1] = {
    name: "Accumulation",
    get_requirement: () => `Cataclysm with a full Core ${WATER_FULL_CORE_CATACLYSMS} times in a row`,
    get_reward: () => `×${ACCUMULATION_CORE_MULTIPLIER} Core Essence gain while the Core is at least half full`,
    is_met: () => player.full_core_cataclysm_run >= WATER_FULL_CORE_CATACLYSMS,
    get_progress: () => `Currently: ${player.full_core_cataclysm_run} in a row`,
};

const STILL_WATERS_ENERGY = 1e15;

function get_still_waters_breach() {
    if (player.bought_basics_this_cataclysm || player.has_bought_upgrade_this_cataclysm) {
        return "bought something";
    }
    if (player.has_compressed_this_cataclysm) {
        return "compressed";
    }
    if (player.cataclysm_rune_activations > 0) {
        return "activated a rune";
    }
    return player.unleashed_this_cataclysm > 0 ? "unleashed" : null;
}

LORD_CHALLENGES.water[2] = {
    name: "Still Waters",
    get_requirement: () => `Reach ${format_number(STILL_WATERS_ENERGY)} total Energy this Cataclysm without buying anything, compressing, ` +
        "activating runes or unleashing",
    is_met: () => !get_still_waters_breach() && get_cataclysm_energy().gte(STILL_WATERS_ENERGY),
    get_progress: () => {
        const breach = get_still_waters_breach();
        return breach ? `Currently: already ${breach} this Cataclysm` : `Currently: ${format_number(get_cataclysm_energy())} Energy`;
    },
};

LORD_CHALLENGES.air[0] = {
    name: "Chasing",
    get_requirement: () => `Spend at least ${AIR_MATCH_GOAL_S}s of the last ${AIR_MATCH_WINDOW_S}s with the studied rune and [${rune_icon("air")} 1] on the same target`,
    get_reward: () => `[${rune_icon("air")} 1] Active: targets the studied rune for ${AIR_FORCE_DURATION_S}s`,
    tick: air_study_match_tick,
    is_met: () => get_air_study_match_s() >= AIR_MATCH_GOAL_S,
    get_progress: () => `Currently: ${format_number(Math.floor(get_air_study_match_s()))}s`,
    on_done: () => {
        if (air_feed_effect.row && !air_feed_effect.row.is_encrypted) {
            add_activate_button(air_feed_effect);
        }
    },
};

const AIR_DOUBLING_CATACLYSMS = 5;

// rune_activations is missing from older history entries, so those never count; > 0: 0 and 0 isn't a doubling
const get_doubling_activations_run = () => get_rising_history_run((newer, older) =>
    older.rune_activations > 0 && newer.rune_activations === 2 * older.rune_activations);

function get_gathering_storm_progress() {
    const text = `Currently: ${get_doubling_activations_run()} in a row`;
    const last = player.cataclysm_history[0]?.rune_activations;
    return last > 0 ? `${text}, ${format_number(player.cataclysm_rune_activations)}/${format_number(2 * last)} activations` : text;
}

LORD_CHALLENGES.air[1] = {
    name: "Gathering Storm",
    get_requirement: () => `Have ${AIR_DOUBLING_CATACLYSMS} Cataclysms in a row, where each had exactly twice as many rune activations as the one before`,
    get_reward: () => `[${rune_icon("air")} 60] minimum cooldown −50%`,
    is_met: () => get_doubling_activations_run() >= AIR_DOUBLING_CATACLYSMS,
    get_progress: get_gathering_storm_progress,
};

const DOLDRUMS_ENERGY = 1e36;

LORD_CHALLENGES.air[2] = {
    name: "Doldrums",
    get_requirement: () => `Reach ${format_number(DOLDRUMS_ENERGY)} total Energy this Cataclysm without buying Max Speed or Acceleration`,
    is_met: () => !player.has_bought_speed_this_cataclysm && get_cataclysm_energy().gte(DOLDRUMS_ENERGY),
    get_progress: () => player.has_bought_speed_this_cataclysm
        ? "Currently: already bought Max Speed or Acceleration this Cataclysm"
        : `Currently: ${format_number(get_cataclysm_energy())} Energy`,
};

const realm_only_progress = name => `Currently: only in a ${alignment_small_icon(name)} Cataclysm`;

const FIRE_HEARTH_CASTS = 50;

LORD_CHALLENGES.fire[3] = {
    name: "Hearth",
    get_requirement: () => `Activate [${rune_icon("fire")} ${LV200_LEVEL}] ${FIRE_HEARTH_CASTS} times in a ${alignment_small_icon("fire")} Cataclysm`,
    get_reward: () => "TBD",
    is_met: () => player.alignment === "fire" && player.lv200_casts.fire >= FIRE_HEARTH_CASTS,
    get_progress: () => player.alignment === "fire"
        ? `Currently: ${format_number(player.lv200_casts.fire)}/${FIRE_HEARTH_CASTS}`
        : realm_only_progress("fire"),
};

LORD_CHALLENGES.water[3] = {
    name: "Slack Water",
    get_requirement: () => `Reach ${rune_icon("water")} level ${LV200_LEVEL} in a ${alignment_small_icon("water")} Cataclysm, activating only ${rune_icon("water")} Actives`,
    get_reward: () => "TBD",
    is_met: () => player.alignment === "water" && !player.has_cast_non_water_this_cataclysm && base_rune_level("water") >= LV200_LEVEL,
    get_progress: () => {
        if (player.alignment !== "water") {
            return realm_only_progress("water");
        }
        return player.has_cast_non_water_this_cataclysm
            ? "Currently: already activated another rune's Active this Cataclysm"
            : `Currently: ${rune_icon("water")} ${format_number(base_rune_level("water"))}`;
    },
};

const SEDIMENT_EARTH_LEVEL = 180; // mega_late, earth run without Compress: 176 at 1h, 181 at 2h

LORD_CHALLENGES.earth[3] = {
    name: "Sediment",
    get_requirement: () => `Reach ${rune_icon("earth")} level ${SEDIMENT_EARTH_LEVEL} in a ${alignment_small_icon("earth")} Cataclysm without any ${shard_icon()}`,
    get_reward: () => "TBD",
    is_met: () => player.alignment === "earth" && player.empty_shards === 0 && base_rune_level("earth") >= SEDIMENT_EARTH_LEVEL,
    get_progress: () => {
        if (player.alignment !== "earth") {
            return realm_only_progress("earth");
        }
        return player.empty_shards > 0
            ? `Currently: already have ${shard_icon()} this Cataclysm`
            : `Currently: ${rune_icon("earth")} ${format_number(base_rune_level("earth"))}`;
    },
};

const AIR_BELLOWS_UNLEASHES = 3;
const AIR_BELLOWS_WINDOW_S = 60;
const get_bellows_cutoff = () => now_ms() - AIR_BELLOWS_WINDOW_S * 1000;
const get_recent_full_unleashes = () => player.full_unleash_times.filter(time => time > get_bellows_cutoff()).length;

function record_full_unleash() {
    player.full_unleash_times = player.full_unleash_times.filter(time => time > get_bellows_cutoff());
    player.full_unleash_times.push(now_ms());
}

LORD_CHALLENGES.air[3] = {
    name: "Bellows",
    get_requirement: () => `Unleash a full Core at 100% ${AIR_BELLOWS_UNLEASHES} times within ${AIR_BELLOWS_WINDOW_S}s in a ${alignment_small_icon("air")} Cataclysm`,
    get_reward: () => "TBD",
    is_met: () => player.alignment === "air" && get_recent_full_unleashes() >= AIR_BELLOWS_UNLEASHES,
    get_progress: () => player.alignment === "air"
        ? `Currently: ${get_recent_full_unleashes()} in the last ${AIR_BELLOWS_WINDOW_S}s`
        : realm_only_progress("air"),
};

// challenge 3 unlocks the Lord's offering: Remnants poured in give bonus levels of one infusion
const OFFERING_CHALLENGE_INDEX = 2;
const LORD_OFFERING_INFUSIONS = {fire: "recharge", earth: "empower", air: "quicken", water: "expand"};
const OFFERING_POUR_PER_SEC = 0.1;
const OFFERING_MIN_TOTAL = 10; // log10(offered) from here: +1 level per ×10

for (const name of LORD_NAMES) {
    LORD_CHALLENGES[name][OFFERING_CHALLENGE_INDEX] = {
        ...LORD_CHALLENGES[name][OFFERING_CHALLENGE_INDEX],
        get_reward: () => `Unlock Offerings to the ${capitalize(name)} Lord`,
    };
}

// challenge 4 unlocks the element's Minor (minors.js)
const MINOR_CHALLENGE_INDEX = 3;

for (const name of LORD_NAMES) {
    LORD_CHALLENGES[name][MINOR_CHALLENGE_INDEX] = {
        ...LORD_CHALLENGES[name][MINOR_CHALLENGE_INDEX],
        get_reward: () => `Unlock ${capitalize(name)} Minor`,
        on_done: () => unlock_minors(),
    };
}

// challenge 5: a Cataclysm into the Lord's realm, where only its element works (is_element_allowed), to reach its goal.
const TRIBUTE_6_CHALLENGE_INDEX = 4;
const LORD_REALM_NAMES = {fire: "Scorchland", earth: "Rockstead", air: "Skyfront", water: "Sunkenreach"};

for (const name of LORD_NAMES) {
    LORD_CHALLENGES[name][TRIBUTE_6_CHALLENGE_INDEX] = {
        name: LORD_REALM_NAMES[name],
        // under the Enter realm button; encrypted with the requirement
        get_realm_rules: () => `In ${LORD_REALM_NAMES[name]}: only ${rune_icon(name)} runes level up, ` +
            `and only ${alignment_small_icon(name)} Knowledge, Upgrades, Lord and Minor work`,
        get_reward: () => "TBD",
        has_realm_button: true,
    };
}

// each realm's own goal
Object.assign(LORD_CHALLENGES.fire[TRIBUTE_6_CHALLENGE_INDEX], {
    get_requirement: () => `Fill a full Core while in ${LORD_REALM_NAMES.fire}`,
    is_met: () => player.lord_realm === "fire" && player.core_fill >= get_core_capacity(),
    get_progress: () => player.lord_realm === "fire"
        ? `Currently: ${format_number(player.core_fill)}/${format_number(get_core_capacity())} Core Essence`
        : "Currently: not in this realm",
});

const ROCKSTEAD_CRYSTALS = 20e6;

Object.assign(LORD_CHALLENGES.earth[TRIBUTE_6_CHALLENGE_INDEX], {
    get_requirement: () => `Reach ${format_number(ROCKSTEAD_CRYSTALS)} total crystals while in ${LORD_REALM_NAMES.earth}`,
    is_met: () => player.lord_realm === "earth" && get_total_crystals() >= ROCKSTEAD_CRYSTALS,
    get_progress: () => player.lord_realm === "earth"
        ? `Currently: ${format_number(get_total_crystals())}/${format_number(ROCKSTEAD_CRYSTALS)} crystals`
        : "Currently: not in this realm",
});

const SKYFRONT_CRITS = 1000;

Object.assign(LORD_CHALLENGES.air[TRIBUTE_6_CHALLENGE_INDEX], {
    get_requirement: () => `Get ${format_number(SKYFRONT_CRITS)} crits while in ${LORD_REALM_NAMES.air}`,
    is_met: () => player.lord_realm === "air" && player.cataclysm_rune_crits >= SKYFRONT_CRITS,
    get_progress: () => player.lord_realm === "air"
        ? `Currently: ${format_number(player.cataclysm_rune_crits)}/${format_number(SKYFRONT_CRITS)} crits`
        : "Currently: not in this realm",
});

Object.assign(LORD_CHALLENGES.water[TRIBUTE_6_CHALLENGE_INDEX], {
    get_requirement: () => `Activate [${rune_icon("water")} ${LV200_LEVEL}] as your first rune while in ${LORD_REALM_NAMES.water}`,
    is_met: () => player.lord_realm === "water" && player.first_rune_activation === water_reservoir_effect.id,
    get_progress: () => {
        if (player.lord_realm !== "water") {
            return "Currently: not in this realm";
        }
        const first = player.first_rune_activation && get_rune_effect_by_id(player.first_rune_activation);
        return first ? `Currently: failed, first was [${rune_icon(first.rune_name)} ${first.unlock_level}]` : "Currently: no rune activated yet";
    },
});

// a Cataclysm like any other (it pays out), then the new run is the realm's
function enter_lord_realm(name) {
    if (!can_cataclysm() || is_cataclysm_anim_playing) {
        return;
    }
    play_cataclysm_animation(name, () => cataclysm(name, name));
}

const is_offering_unlocked = name => is_lord_challenge_done(name, OFFERING_CHALLENGE_INDEX);
const can_offer = name => has_lord_reward(name, OFFERING_CHALLENGE_INDEX);
const get_offering_levels = name => can_offer(name) && player.lord_offerings[name] >= OFFERING_MIN_TOTAL ? Math.log10(player.lord_offerings[name]) : 0;
function get_offering_infusion_levels(infusion_id) {
    const name = LORD_NAMES.find(lord => LORD_OFFERING_INFUSIONS[lord] === infusion_id);
    return name ? get_offering_levels(name) : 0;
}

let held_offering = null; // the Lord being poured into

// whole Remnants, at least 1 a tick, so the balance stays a whole number
function offering_tick(dt) {
    if (!held_offering || !can_offer(held_offering) || player.realm_remnants < 1) {
        return;
    }
    const amount = Math.min(player.realm_remnants, Math.max(1, Math.floor(player.realm_remnants * OFFERING_POUR_PER_SEC * dt / 1000)));
    player.realm_remnants -= amount;
    player.lord_offerings[held_offering] += amount * get_earth_minor_offering_multiplier();
}

const is_lord_challenge_done = (name, index) => player.lord_challenges[name].includes(index);
const is_lord_requirement_shown = (name, index) => is_lord_challenge_done(name, index) || player.lord_decrypted[name].includes(index);

function lords_tick(dt) {
    if (!player.unlocked_goals.includes("go006")) {
        return;
    }
    offering_tick(dt);
    if (player.lord_realm) {
        const records = player.lord_realm_best_energy;
        records[player.lord_realm] = Decimal.max(records[player.lord_realm], player.max_energy_this_cataclysm);
    }
    for (const name of LORD_NAMES) {
        LORD_CHALLENGES[name].forEach((challenge, index) => {
            if (is_lord_challenge_done(name, index)) {
                return;
            }
            challenge.tick?.(dt);
            if (challenge.is_met()) {
                player.lord_challenges[name].push(index);
                if (player.tracked_lord_challenge === `${name}:${index}`) {
                    player.tracked_lord_challenge = null;
                }
                challenge.on_done?.();
            }
        });
    }
}

function decrypt_lord_challenge(name, index) {
    const cost = get_lord_decrypt_cost(name, index);
    if (cost === null || is_lord_requirement_shown(name, index) || player.realm_remnants < cost) {
        return;
    }
    player.realm_remnants -= cost;
    player.lord_decrypted[name].push(index);
}

// encrypt_html keeps the length, so numbers can be put back by index
function encrypt_keeping_numbers(html, dictionary) {
    const plain = html.split("");
    return encrypt_html(html, dictionary).split("").map((char, index) => /\d/.test(plain[index]) ? plain[index] : char).join("");
}

function unlock_lords() {
    fade_in(lords_button);
}
if (!player.unlocked_goals.includes("go006")) {
    hide_element(lords_button);
}

// the drawings' black → the dark colour at half opacity, mid-grey and lighter → the light one, as in the try-on:
// m = min(1, 2 × luminance), colour = dark + (light − dark) × m², alpha × (0.5 + 0.5 m)
function get_lord_tint_tables(tint) {
    const [dark, light] = tint.map(hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255));
    const steps = Array.from({length: 9}, (_, i) => Math.min(1, i / 4) ** 2);
    return [0, 1, 2].map(k => steps.map(m => (dark[k] + (light[k] - dark[k]) * m).toFixed(3)).join(" "));
}

function get_lord_tint_html(tint) {
    const [red, green, blue] = get_lord_tint_tables(tint);
    return `<feColorMatrix in="SourceGraphic" values=".3 .59 .11 0 0  .3 .59 .11 0 0  .3 .59 .11 0 0  .3 .59 .11 .5 0" result="luminance"/>` +
        `<feComponentTransfer result="tinted"><feFuncR type="table" tableValues="${red}"/><feFuncG type="table" tableValues="${green}"/>` +
        `<feFuncB type="table" tableValues="${blue}"/></feComponentTransfer>`;
}

function get_lord_filter_html(id, tint) {
    return `<filter id="${id}" filterUnits="userSpaceOnUse" x="0" y="0" width="${LORD_SCENE_WIDTH}" height="${LORD_SCENE_HEIGHT}" color-interpolation-filters="sRGB">` +
        get_lord_tint_html(tint) +
        `<feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="3" seed="8" result="noise"/>` +
        `<feDisplacementMap class="lord_warp" in="tinted" in2="noise" xChannelSelector="R" yChannelSelector="G" result="warped"/>` +
        `<feGaussianBlur class="lord_blur" in="warped" result="sharp"/>` +
        `<feGaussianBlur in="warped" stdDeviation="22" result="wide"/>` +
        `<feComponentTransfer in="wide" result="glow"><feFuncA type="linear" slope="${LORD_GLOW}"/></feComponentTransfer>` +
        `<feMerge><feMergeNode in="glow"/><feMergeNode in="sharp"/></feMerge></filter>`;
}

// overlay_html: laid over the foot of the picture
function get_lord_scene_html(name, overlay_html) {
    const {size, box: [x, y, width, height], tint} = LORDS[name];
    const scale = Math.min(LORD_SCENE_WIDTH / width, LORD_SCENE_HEIGHT / height) * size / 100;
    const placed = `x="${(LORD_SCENE_WIDTH - width * scale) / 2}" y="${(LORD_SCENE_HEIGHT - height * scale) / 2}" ` +
        `width="${width * scale}" height="${height * scale}" viewBox="${x} ${y} ${width} ${height}"`;
    const layer = (part, file) => `<g class="lord_layer_${part}" filter="url(#lord_${name}_${part})"><svg ${placed}>` +
        `<image href="${LORD_DIR}${file}" width="${LORD_PAGE_WIDTH}" height="${LORD_PAGE_HEIGHT}"/></svg></g>`;
    // which patch of the fog lights the glow, different per lord, as for the Knowledge nodes
    const index = LORD_NAMES.indexOf(name);
    const fog_offset = `${(index * 173) % 600}px ${(index * 311) % 600}px`;
    return `<div class="lord_scene"><div class="lord_glow" style="--fog_offset: ${fog_offset}"></div>` +
        `<div class="lord_figure"><svg viewBox="0 0 ${LORD_SCENE_WIDTH} ${LORD_SCENE_HEIGHT}" role="img" aria-label="${capitalize(name)} Lord">` +
        `<defs>${get_lord_filter_html(`lord_${name}_body`, tint)}${get_lord_filter_html(`lord_${name}_eyes`, tint)}</defs>` +
        layer("body", `${name}_lord.svg`) + layer("eyes", `${name}_lord_eyes.svg`) + `</svg></div>${overlay_html}</div>`;
}

const get_lord_opacity = reveal => reveal * (0.3 + 0.7 * reveal);

function set_lord_layer_reveal(layer, reveal, opacity) {
    const filter = document.getElementById(layer.getAttribute("filter").slice(5, -1));
    filter.querySelector(".lord_warp").setAttribute("scale", LORD_EDGE_WARP + (1 - reveal) * LORD_HIDDEN_EXTRA_WARP);
    filter.querySelector(".lord_blur").setAttribute("stdDeviation", LORD_BLUR + (1 - reveal) * LORD_HIDDEN_EXTRA_BLUR);
    layer.style.opacity = opacity;
}

// the eyes come through first; once the body is as clear, the eyes layer fades out so they don't show twice.
// done can be fractional, mid-tween
function render_lord_reveal(card, done) {
    card.reveal_done = done;
    const body = done / LORD_CHALLENGE_COUNT;
    const eyes = LORD_EYES_BASE_REVEAL + (1 - LORD_EYES_BASE_REVEAL) * Math.min(1, done / LORD_EYES_FULL_AT);
    set_lord_layer_reveal(card.body_layer, body, get_lord_opacity(body));
    set_lord_layer_reveal(card.eyes_layer, eyes, Math.max(0, get_lord_opacity(eyes) - get_lord_opacity(body)));
}

const LORD_REVEAL_TWEEN_MS = 2000;

// frames only while it runs; a new one takes over from wherever the last one got to
function tween_lord_reveal(card, to) {
    const from = card.reveal_done;
    const started = performance.now();
    const tween_id = card.tween_id = (card.tween_id ?? 0) + 1;
    const step = now => {
        if (card.tween_id !== tween_id) {
            return;
        }
        const t = Math.min(1, (now - started) / LORD_REVEAL_TWEEN_MS);
        const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
        render_lord_reveal(card, from + (to - from) * eased);
        if (t < 1) {
            requestAnimationFrame(step);
        }
    };
    requestAnimationFrame(step);
}

const get_affordable_lord_translations = () => LORD_NAMES.flatMap(name => LORD_CHALLENGES[name].flatMap((_, index) => {
    const cost = get_lord_decrypt_cost(name, index);
    return cost !== null && !is_lord_requirement_shown(name, index) && player.realm_remnants >= cost ? [`${name}:${index}`] : [];
}));
const get_lord_challenge_name = (name, index) => LORD_CHALLENGES[name][index].name ?? `Challenge ${index + 1}`;
const has_unseen_lord_challenge = name => player.lord_challenges[name].some(index => !player.lord_seen_challenges[name].includes(index));

const lord_cards = {};
let selected_lord = LORD_NAMES[0];

function select_lord(name) {
    selected_lord = name;
    for (const [card_name, card] of Object.entries(lord_cards)) {
        card.element.classList.toggle("is_selected", card_name === name);
        card.switch_button.classList.toggle("is_active", card_name === name);
    }
}

// built on the first visit, so the art only loads once the tab is opened
function build_lord_cards() {
    for (const name of LORD_NAMES) {
        const element = document.createElement("div");
        element.className = "lord_card";
        element.style.setProperty("--lord_colour", LORDS[name].tint[0]);
        element.style.setProperty("--core_bright", LORDS[name].tint[1]); // the completion trace
        for (const property of ["--node_mix", "--node_left", "--node_right"]) {
            element.style.setProperty(property, RESEARCH_COLOURS[name]);
        }
        const infusion_name = INFUSIONS[LORD_OFFERING_INFUSIONS[name]].name;
        element.innerHTML = get_lord_scene_html(name,
            `<div class="lord_offering" hidden><p class="lord_offering_text lord_offered"></p>` +
            `<button class="lord_offering_button">OFFER ${realm_remnant_icon()}` +
            `<span class="hover_hint">Hold to pour ${OFFERING_POUR_PER_SEC * 100}% of your ${realm_remnant_icon()} per second<br>` +
            `+1 ${infusion_name} level per ×10 ${realm_remnant_icon()} offered, from ${OFFERING_MIN_TOTAL}</span></button>` +
            `<p class="lord_offering_text lord_offering_bonus"></p></div>`) +
            `<div class="lord_challenges">` +
            LORD_CHALLENGES[name].map((challenge, index) => `<div class="research_panel lord_challenge">` +
                `<p class="research_reward_name">${get_lord_challenge_name(name, index)}<span class="lord_completed_tag">Completed</span>` +
                `<button class="lord_track_button">Track</button></p>` +
                // always there, decrypted, done or not: decrypting only tells what to do inside
                (challenge.has_realm_button ? `<button class="lord_decrypt_button lord_realm_button"></button>` +
                    `<p class="research_reward_description lord_realm_rules"></p>` : "") +
                `<p class="research_reward_description lord_requirement"></p>` +
                `<p class="research_reward_current"></p>` +
                (get_lord_decrypt_cost(name, index) === null ? "" : `<button class="lord_decrypt_button">Translate: ${realm_remnant_amount(format_number(get_lord_decrypt_cost(name, index)))}</button>`) +
                `<p class="lord_reward">Reward: <span class="lord_reward_value"></span>` +
                (challenge.reward_hint ? `<span class="hover_hint">${challenge.reward_hint}</span>` : "") + `</p>` +
                `</div>`).join("") +
            `</div>`;
        lords_grid_element.appendChild(element);
        const challenge_states = [...element.querySelectorAll(".lord_challenge")].map((panel, index) => {
            const plain = LORD_CHALLENGES[name][index].get_requirement();
            const button = panel.querySelector(".lord_decrypt_button:not(.lord_realm_button)");
            if (button) {
                button.onclick = () => decrypt_lord_challenge(name, index);
            }
            const track_button = panel.querySelector(".lord_track_button");
            track_button.onclick = () => {
                const key = `${name}:${index}`;
                player.tracked_lord_challenge = player.tracked_lord_challenge === key ? null : key;
            };
            // two clicks: entering is a Cataclysm
            const realm_button = panel.querySelector(".lord_realm_button");
            if (realm_button) {
                realm_button.onclick = () => {
                    if (realm_confirm_until > performance.now() && realm_confirm_name === name) {
                        realm_confirm_until = 0;
                        enter_lord_realm(name);
                    }
                    else {
                        realm_confirm_name = name;
                        realm_confirm_until = performance.now() + REALM_CONFIRM_MS;
                    }
                };
            }
            // the Lord changes once the trace is done (cancelled: the tab was left mid-trace)
            const on_trace_over = event => {
                if (event.animationName === "tribute_complete_trace") {
                    panel.classList.remove("just_completed");
                    const card = lord_cards[name];
                    card.shown_done += 1;
                    tween_lord_reveal(card, card.shown_done);
                }
            };
            panel.addEventListener("animationend", on_trace_over);
            panel.addEventListener("animationcancel", on_trace_over);
            const is_done_shown = player.lord_seen_challenges[name].includes(index);
            panel.classList.toggle("is_done", is_done_shown);
            return {
                panel,
                requirement_element: panel.querySelector(".lord_requirement"),
                progress_element: panel.querySelector(".research_reward_current"),
                reward_element: panel.querySelector(".lord_reward_value"),
                button,
                track_button,
                realm_button,
                plain,
                cryptic: encrypt_keeping_numbers(plain, name),
                rules_element: panel.querySelector(".lord_realm_rules"),
                rules_plain: LORD_CHALLENGES[name][index].get_realm_rules?.() ?? "",
                rules_cryptic: encrypt_keeping_numbers(LORD_CHALLENGES[name][index].get_realm_rules?.() ?? "", name),
                is_shown: null,
                is_done_shown,
            };
        });
        const offering_button = element.querySelector(".lord_offering_button");
        const start_offering = () => { held_offering = is_offering_unlocked(name) ? name : null; };
        const stop_offering = () => { held_offering = null; };
        offering_button.addEventListener("mousedown", start_offering);
        offering_button.addEventListener("touchstart", start_offering);
        for (const event_name of ["mouseup", "mouseleave", "touchend", "touchcancel"]) {
            offering_button.addEventListener(event_name, stop_offering);
        }
        const switch_button = document.createElement("button");
        switch_button.className = "actives_tab_button";
        switch_button.innerHTML = alignment_small_icon(name);
        switch_button.onclick = () => select_lord(name);
        lords_switcher_element.appendChild(switch_button);
        lord_cards[name] = {
            element,
            switch_button,
            body_layer: element.querySelector(".lord_layer_body"),
            eyes_layer: element.querySelector(".lord_layer_eyes"),
            offering_element: element.querySelector(".lord_offering"),
            offering_button,
            offered_element: element.querySelector(".lord_offered"),
            offering_bonus_element: element.querySelector(".lord_offering_bonus"),
            infusion_name,
            challenge_states,
            shown_done: challenge_states.filter(state => state.is_done_shown).length,
            reveal_done: 0,
        };
        render_lord_reveal(lord_cards[name], lord_cards[name].shown_done);
    }
    select_lord(selected_lord);
}

const REALM_CONFIRM_MS = 3000;
let realm_confirm_name = null;
let realm_confirm_until = 0;

function render_realm_button(name, button) {
    const is_in = player.lord_realm === name;
    const is_confirming = realm_confirm_name === name && realm_confirm_until > performance.now();
    button.disabled = is_in || !can_cataclysm();
    set_text(button, is_in ? "In the realm" : !can_cataclysm() ? "Enter realm: needs a Cataclysm" : is_confirming ? "Confirm: Cataclysm now" : "Enter realm");
}

// a beat in the "not completed" look first, when the tab is opened onto a fresh completion
const LORD_COMPLETE_DELAY_MS = 600;
let lords_opened_at = null;

function lords_render() {
    const is_open = main_tabs_manager.current_tab === "lords_button";
    const affordable = get_affordable_lord_translations();
    player.seen_affordable_lord_translations = is_open ? affordable : player.seen_affordable_lord_translations.filter(key => affordable.includes(key));
    const has_new_affordable = affordable.some(key => !player.seen_affordable_lord_translations.includes(key));
    lords_button.classList.toggle("has_notification", !is_open && (LORD_NAMES.some(has_unseen_lord_challenge) || has_new_affordable));
    render_tracked_lord_challenge();
    if (!is_open) {
        lords_opened_at = null;
        return;
    }
    lords_opened_at ??= performance.now();
    if (!lord_cards[selected_lord]) {
        build_lord_cards();
    }
    const can_complete = performance.now() - lords_opened_at >= LORD_COMPLETE_DELAY_MS;
    for (const name of LORD_NAMES) {
        lord_cards[name].element.classList.toggle("is_disabled", !is_element_allowed(name)); // in another Lord's realm
        lord_cards[name].challenge_states.forEach((state, index) => {
            const is_done = is_lord_challenge_done(name, index);
            if (can_complete && is_done && !player.lord_seen_challenges[name].includes(index)) {
                player.lord_seen_challenges[name].push(index);
                state.is_done_shown = true;
                state.panel.classList.add("is_done", "just_completed");
            }
            // only the dev script takes a completion back
            else if (state.is_done_shown && !is_done) {
                player.lord_seen_challenges[name] = player.lord_seen_challenges[name].filter(seen => seen !== index);
                state.is_done_shown = false;
                state.panel.classList.remove("is_done", "just_completed");
                lord_cards[name].shown_done -= 1;
                tween_lord_reveal(lord_cards[name], lord_cards[name].shown_done);
            }
            render_lord_challenge(name, index, state);
        });
        render_lord_offering(name, lord_cards[name]);
    }
}

const tracked_challenge_element = document.getElementById("tracked_challenge");
const tracked_challenge_title_element = document.getElementById("tracked_challenge_title");
const tracked_challenge_requirement_element = document.getElementById("tracked_challenge_requirement");
const tracked_challenge_progress_element = document.getElementById("tracked_challenge_progress");
document.getElementById("tracked_challenge_untrack").onclick = () => { player.tracked_lord_challenge = null; };
// key, plain and cryptic requirement, and whether it was shown plain, so translating it plays the decrypt
let tracked_challenge_shown = null;

function render_tracked_lord_challenge() {
    const key = player.tracked_lord_challenge;
    tracked_challenge_element.hidden = !key;
    if (!key) {
        tracked_challenge_shown = null;
        return;
    }
    const [name, index_text] = key.split(":");
    const index = Number(index_text);
    const challenge = LORD_CHALLENGES[name][index];
    const is_shown = is_lord_requirement_shown(name, index);
    if (tracked_challenge_shown?.key !== key) {
        const plain = challenge.get_requirement();
        tracked_challenge_shown = {key, plain, cryptic: encrypt_keeping_numbers(plain, name), is_shown};
        set_html_if_changed(tracked_challenge_title_element, `${alignment_small_icon(name)} ${get_lord_challenge_name(name, index)}`);
        tracked_challenge_requirement_element.innerHTML = is_shown ? plain : cipher_html(tracked_challenge_shown.cryptic);
    }
    else if (is_shown && !tracked_challenge_shown.is_shown) {
        tracked_challenge_shown.is_shown = true;
        show_decrypted(tracked_challenge_requirement_element, tracked_challenge_shown.cryptic, tracked_challenge_shown.plain);
    }
    const progress = is_shown && !is_lord_challenge_done(name, index) && challenge.get_progress ? challenge.get_progress() : "";
    set_html_if_changed(tracked_challenge_progress_element, progress);
    tracked_challenge_progress_element.hidden = !progress;
}

function render_lord_offering(name, card) {
    card.offering_element.hidden = !is_offering_unlocked(name);
    if (card.offering_element.hidden) {
        return;
    }
    const is_pouring = held_offering === name && can_offer(name) && player.realm_remnants >= 1;
    card.offering_button.classList.toggle("is_held", is_pouring);
    card.offering_button.disabled = !can_offer(name) || (player.realm_remnants < 1 && held_offering !== name);
    set_html_if_changed(card.offered_element, `Offered ${realm_remnant_amount(format_number(player.lord_offerings[name]))}`);
    set_html_if_changed(card.offering_bonus_element, `+${format_number(get_offering_levels(name), 2)} ${card.infusion_name} levels`);
}

function render_lord_challenge(name, index, state) {
    const challenge = LORD_CHALLENGES[name][index];
    const is_done = state.is_done_shown;
    const is_shown = is_done || player.lord_decrypted[name].includes(index);
    if (is_shown !== state.is_shown) {
        // the realm rules (challenge 5) decrypt along with the requirement
        const parts = [[state.requirement_element, state.plain, state.cryptic]];
        if (state.rules_element) {
            parts.push([state.rules_element, state.rules_plain, state.rules_cryptic]);
        }
        for (const [element, plain, cryptic] of parts) {
            if (is_shown && state.is_shown === false) {
                show_decrypted(element, cryptic, plain);
            }
            else {
                element.innerHTML = is_shown ? plain : cipher_html(cryptic);
            }
        }
        state.is_shown = is_shown;
    }
    if (state.button) {
        state.button.hidden = is_shown;
        state.button.disabled = player.realm_remnants < get_lord_decrypt_cost(name, index);
    }
    const is_tracked = player.tracked_lord_challenge === `${name}:${index}`;
    state.track_button.hidden = is_done;
    state.track_button.classList.toggle("is_tracked", is_tracked);
    set_text(state.track_button, is_tracked ? "Tracked" : "Track");
    if (state.realm_button) {
        render_realm_button(name, state.realm_button);
    }
    const progress = is_shown && !is_done && challenge.get_progress ? challenge.get_progress() : "";
    set_html_if_changed(state.progress_element, progress);
    set_html_if_changed(state.reward_element, challenge.get_reward());
}
