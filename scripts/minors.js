"use strict";

const minors_button = document.getElementById("minors_button");
const minors_grid_element = document.getElementById("minors_grid");
const minors_switcher_element = document.getElementById("minors_switcher");

// the look grows and sharpens from Lv 0, fully formed here; levels go on, the look doesn't
const MINOR_FULL_LOOK_LEVEL = 10;
// c: main colour, c2: highlight; ramp: the drawing's black → white; part: particle motion
const MINOR_LOOKS = {
    fire: {c: "#ff6a26", c2: "#ffc078", idle: "minor_idle_fire", part: "rise",
        ramp: ["#b0300a", "#e0521c", "#ff8a3a", "#ffc580", "#fff2d8"]},
    earth: {c: "#7fc23f", c2: "#d6f59a", idle: "minor_idle_earth", part: "orbit", tilt: 0.42, spin: [16, 26],
        ramp: ["#2a5512", "#4c8a24", "#7fbf3f", "#c6ef80", "#f6ffdc"]},
    // thin, stroke-like art loses its shape to blur early on: it goes easier on it at low levels
    air: {c: "#9fbad2", c2: "#eef6ff", idle: "minor_idle_air", part: "orbit", tilt: 0.3, spin: [5, 9],
        ramp: ["#2b3f57", "#5f7c99", "#a2bdd5", "#dfecf7", "#ffffff"], thin: {scale: 1.1, wobble: 0.3, soft: 0.35}},
    water: {c: "#3f86f0", c2: "#bfe0ff", idle: "minor_idle_water", part: "bubble",
        ramp: ["#0d2f86", "#1f55c8", "#4b8ff2", "#9cc9ff", "#ecf6ff"]},
};
// the drawings a Minor grows through, each from its level on (assets/lords/). size: its box on the A4 page (mm),
// centre: that box's centre on the page. mass: where the drawing looks centred from its box centre (mm), measured in
// its tinted glow at Lv 1–5: the aura and particles go there, or a big mouth makes the face look off-centre.
// pupils: the drawing's lightest grey (#999 → 0.6) is its eyes, which shine through the haze; new art must keep its
// eyes its lightest shade, and nothing else that light
const MINOR_PAGE_CENTRE = [105, 148.5];
const MINOR_ARTS = {
    fire: [{from: 0, file: "fire_wisp.svg", size: [86.8, 72.8], centre: [106.58, 134.67], mass: [0, 0], pupils: 0.6},
        {from: 4, file: "fire_minor_2.svg", size: [86.1, 66.8], centre: [105.94, 139.97], mass: [0, 0], pupils: 0.6},
        {from: 8, file: "fire_minor.svg", size: [100.2, 99.8], centre: MINOR_PAGE_CENTRE, mass: [2.81, 3.33], pupils: 0.6}],
    earth: [{from: 0, file: "earth_wisp.svg", size: [30, 18], centre: [105.03, 138.94], mass: [0, 0], pupils: 0.7},
        {from: 4, file: "earth_minor_2.svg", size: [11.4, 6.9], centre: [105.01, 159.32], mass: [0, 0], pupils: 0.6},
        {from: 8, file: "earth_minor.svg", size: [134.7, 74.3], centre: MINOR_PAGE_CENTRE, mass: [-0.11, -3.8], pupils: 0.7}],
    air: [{from: 0, file: "air_wisp.svg", size: [26.1, 11.7], centre: [105, 135.04], mass: [0, 0], pupils: 0.5},
        {from: 4, file: "air_minor_2.svg", size: [80.4, 18.6], centre: [105, 129.37], mass: [0, 0], pupils: 0.5},
        {from: 8, file: "air_minor.svg", size: [127.1, 52.6], centre: [107.98, 104.42], mass: [0, 0], pupils: 0.5}],
    water: [{from: 0, file: "water_wisp.svg", size: [76, 92.1], centre: [105, 140.41], mass: [0, 0], pupils: 0.7},
        {from: 4, file: "water_minor_2.svg", size: [151.7, 119.9], centre: [101.02, 141.56], mass: [0, 0], pupils: 0.6},
        {from: 8, file: "water_minor.svg", size: [112.8, 79.4], centre: [100.62, 134.49], mass: [0, 0], pupils: 0.6}],
};
// how sharply the pupils' brightness cut separates them from the next grey down (0.1 darker at the closest)
const MINOR_PUPIL_CUT = 20;
const MINOR_PUPIL_MARGIN = 0.06;
// the haze a Minor sits in: thick at Lv 0, thinning to its end value at full look, never gone
const MINOR_HAZE_START = 0.7;
const MINOR_HAZE_ENDS = {fire: 0.5, earth: 0.5, air: 0.5, water: 0.5};
const MINOR_HAZE_CURVE = 1.2;
const MINOR_HAZE_SIZE = 1.5;
const get_minor_art = (name, level) => MINOR_ARTS[name].findLast(art => level >= art.from);
const MINOR_WOBBLE_SEEDS = {fire: 3, earth: 7, air: 11, water: 5};
// by area, not the longest side: a square fire would otherwise look much bigger than a wide air at the same level.
// 62: the widest (air) still fits the stage at full size
const MINOR_ART_AREA_FIT = 62;
const get_minor_art_scale = (art, look) => look.scale * MINOR_ART_AREA_FIT / Math.sqrt(art.size[0] * art.size[1]); // stage units per mm

// t: 0 at Lv 0, 1 at full look
function get_minor_look(name, level) {
    const t = Math.min(1, level / MINOR_FULL_LOOK_LEVEL);
    const inv = 1 - t;
    const look = {
        scale: 0.12 + 0.88 * Math.pow(t, 1.15),
        opacity: Math.min(1, 0.85 + t * 0.5),
        wobble: 0.5 + 4 * Math.pow(inv, 1.6), // formless low, crisp at full
        soft: 0.12 + 0.75 * Math.pow(inv, 2), // blur on the shape itself
        glow_radius: 1.2 + 2.6 * t,
        glow_alpha: 0.8 + 0.7 * t,
        aura_radius: `${30 + 40 * t}%`,
        aura_opacity: 0.12 + 0.4 * t,
        particles: [0, 0, 1, 2, 3, 4, 5, 6, 8, 10][Math.round(t * 9)],
        rings: t >= 1 ? 2 : t >= 7 / 9 ? 1 : 0,
    };
    const thin = MINOR_LOOKS[name].thin;
    if (thin) {
        const weight = Math.pow(inv, 1.5);
        look.scale = Math.min(1, look.scale * (1 + (thin.scale - 1) * weight));
        look.wobble *= thin.wobble + (1 - thin.wobble) * t;
        look.soft *= thin.soft + (1 - thin.soft) * t;
    }
    // blur and wobble are in stage units: shrink them with the drawing, or a tiny Minor melts
    look.shrink = 0.3 + 0.7 * look.scale;
    look.wobble *= look.shrink;
    look.soft *= look.shrink;
    return look;
}

const get_ramp_table = (ramp, channel) => ramp.map(hex => (parseInt(hex.slice(1 + channel * 2, 3 + channel * 2), 16) / 255).toFixed(3)).join(" ");

// the drawing on the stage through a filter, tinted and wobbled; the same seed keeps the body and its eyes aligned
function get_minor_art_svg(name, level, id, input, after_wobble_html, opacity) {
    const {ramp} = MINOR_LOOKS[name];
    const look = get_minor_look(name, level);
    const art = get_minor_art(name, level);
    const scale = get_minor_art_scale(art, look);
    return `<svg viewBox="0 0 100 100"><defs>` +
        `<filter id="${id}" filterUnits="userSpaceOnUse" x="0" y="0" width="100" height="100" color-interpolation-filters="sRGB">` +
        (input === "pupils_src" ? `<feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${MINOR_PUPIL_CUT} 0 0 0 ` +
            `${(-MINOR_PUPIL_CUT * (art.pupils - MINOR_PUPIL_MARGIN)).toFixed(2)}" result="pupil_cut"/>` +
            `<feComposite in="SourceGraphic" in2="pupil_cut" operator="in" result="pupils_src"/>` : "") +
        `<feComponentTransfer in="${input}" result="tinted"><feFuncR type="table" tableValues="${get_ramp_table(ramp, 0)}"/>` +
        `<feFuncG type="table" tableValues="${get_ramp_table(ramp, 1)}"/><feFuncB type="table" tableValues="${get_ramp_table(ramp, 2)}"/></feComponentTransfer>` +
        `<feTurbulence type="fractalNoise" baseFrequency="0.07" numOctaves="2" seed="${MINOR_WOBBLE_SEEDS[name]}" result="noise"/>` +
        `<feDisplacementMap in="tinted" in2="noise" scale="${look.wobble.toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="wobbled"/>` +
        after_wobble_html + `</filter></defs>` +
        `<g filter="url(#${id})" opacity="${opacity.toFixed(2)}">` +
        `<g transform="translate(50 50) scale(${scale.toFixed(4)}) translate(${-art.centre[0]} ${-art.centre[1]})">` +
        `<image href="${LORD_DIR}${art.file}" width="${LORD_PAGE_WIDTH}" height="${LORD_PAGE_HEIGHT}"/></g></g></svg>`;
}

// a dark cloud around the mass point, never smaller than a set share of the stage: a Lv 0 Minor is a speck inside it
function get_minor_haze_html(name, level) {
    const t = Math.min(1, level / MINOR_FULL_LOOK_LEVEL);
    const look = get_minor_look(name, level);
    const art = get_minor_art(name, level);
    const scale = get_minor_art_scale(art, look);
    const rx = Math.max(26, art.size[0] * scale / 2 * 1.25) * MINOR_HAZE_SIZE;
    const ry = Math.max(22, art.size[1] * scale / 2 * 1.7) * MINOR_HAZE_SIZE;
    const thickness = MINOR_HAZE_START + (MINOR_HAZE_ENDS[name] - MINOR_HAZE_START) * Math.pow(t, MINOR_HAZE_CURVE);
    return `<div class="minor_haze" style="--haze_rx: ${rx.toFixed(1)}%; --haze_ry: ${ry.toFixed(1)}%; --haze: ${thickness.toFixed(3)}">` +
        `<div class="minor_haze_base"></div><div class="minor_haze_sheet"></div><div class="minor_haze_sheet is_second"></div></div>`;
}

// drawn once per level change, never per frame: the body, the haze over it, and the eyes shining through the haze
function get_minor_body_html(name, level) {
    const t = Math.min(1, level / MINOR_FULL_LOOK_LEVEL);
    const look = get_minor_look(name, level);
    const eye_glow = 1 - 0.6 * t; // brightest while the haze is thick
    const body = get_minor_art_svg(name, level, `minor_filter_${name}`, "SourceGraphic",
        `<feGaussianBlur in="wobbled" stdDeviation="${look.soft.toFixed(2)}" result="body"/>` +
        `<feGaussianBlur in="wobbled" stdDeviation="${look.glow_radius.toFixed(2)}" result="wide"/>` +
        `<feComponentTransfer in="wide" result="glow"><feFuncA type="linear" slope="${look.glow_alpha.toFixed(2)}"/></feComponentTransfer>` +
        `<feMerge><feMergeNode in="glow"/><feMergeNode in="body"/></feMerge>`, look.opacity);
    const eyes = get_minor_art_svg(name, level, `minor_eyes_filter_${name}`, "pupils_src",
        `<feGaussianBlur in="wobbled" stdDeviation="${(0.12 * look.shrink).toFixed(3)}" result="eyes"/>` +
        `<feGaussianBlur in="eyes" stdDeviation="${(1.6 * look.shrink).toFixed(2)}" result="wide"/>` +
        `<feComponentTransfer in="wide" result="glow"><feFuncA type="linear" slope="${(2.5 * eye_glow).toFixed(2)}"/></feComponentTransfer>` +
        `<feMerge><feMergeNode in="glow"/><feMergeNode in="eyes"/></feMerge>`, 1);
    return body + get_minor_haze_html(name, level) + eyes;
}

function get_minor_particles_html(name, level, stage_px) {
    const {part, tilt, spin} = MINOR_LOOKS[name];
    const {particles, scale} = get_minor_look(name, level);
    const random = (low, high) => low + Math.random() * (high - low);
    let html = "";
    if (part === "orbit") {
        for (let i = 0; i < particles; i++) {
            const duration = random(spin[0], spin[1]);
            const radius = stage_px * random(0.22, 0.42) * (0.55 + 0.45 * scale);
            html += `<i class="minor_orbit" style="--d: ${duration}s; --dl: ${-random(0, duration)}s; --r: ${radius.toFixed(0)}px; --ps: ${random(3, 6).toFixed(1)}px"><b></b></i>`;
        }
        return `<div class="minor_orbit_plane" style="--tilt: ${tilt}">${html}</div>`;
    }
    for (let i = 0; i < particles; i++) {
        const duration = part === "rise" ? random(1.4, 2.6) : random(3, 5);
        const spread = stage_px * 0.3 * (0.4 + 0.6 * scale);
        html += `<i class="minor_${part}" style="--d: ${duration}s; --dl: ${-random(0, duration)}s; --x0: ${random(-spread, spread).toFixed(0)}px;` +
            ` --y0: ${(stage_px * random(0, 0.15)).toFixed(0)}px; --dx: ${random(-stage_px * 0.08, stage_px * 0.08).toFixed(0)}px;` +
            ` --h: ${(stage_px * random(0.25, 0.45)).toFixed(0)}px; --ps: ${random(3, 6).toFixed(1)}px"><b></b></i>`;
    }
    return html;
}

// level: the one drawn, so a level-up repaints once and plays the burst
function paint_minor_stage(name, level) {
    const parts = minor_cards[name];
    const look = get_minor_look(name, level);
    const art = get_minor_art(name, level);
    const [mass_x, mass_y] = art.mass.map(mm => `${(mm * get_minor_art_scale(art, look)).toFixed(2)}%`); // stage units are %
    for (const [property, value] of [["--aura_radius", look.aura_radius], ["--aura_opacity", look.aura_opacity], ["--mass_x", mass_x], ["--mass_y", mass_y]]) {
        parts.stage.style.setProperty(property, value);
    }
    parts.ring_1.style.opacity = look.rings >= 1 ? 0.45 : 0;
    parts.ring_2.style.opacity = look.rings >= 2 ? 0.35 : 0;
    parts.body.innerHTML = get_minor_body_html(name, level);
    parts.particles.innerHTML = get_minor_particles_html(name, level, parts.stage.clientWidth || 260);
    if (parts.painted_level !== null && level > parts.painted_level) {
        parts.burst.classList.remove("is_going");
        parts.body.classList.remove("is_popping");
        void parts.burst.offsetWidth; // restart the animations
        parts.burst.classList.add("is_going");
        parts.body.classList.add("is_popping");
        setTimeout(() => parts.body.classList.remove("is_popping"), 650); // back to its idle motion
        // else a tab switch (display: none and back) replays it
        setTimeout(() => parts.burst.classList.remove("is_going"), 800);
    }
    parts.painted_level = level;
}

const MINOR_EXP_BASE = 100;
const FIRE_EFFECT_PERCENT_PER_LEVEL = 0.1;
const FIRE_CATACLYSM_COUNT_PERCENT = 20;
const EARTH_LATTICE_SPEED_PERCENT = 5; // adds to Geological Activity's
const EARTH_OFFERING_PERCENT_PER_LEVEL = 100;
const AIR_DOUBLE_CAST_PERCENT_PER_LEVEL = 0.1;
const AIR_MAX_SPEED_UPGRADE_PERCENT_PER_LEVEL = 50;
const WATER_RUNE_EXP_PERCENT = 5;
const WATER_LV200_PERCENT_PER_LEVEL = 10;

const FIRE_CATACLYSM_EXP = 2;
const EARTH_GROWTH_EXP = 2;
const AIR_ACTIVATION_EXP = 0.2;
const WATER_EBB_EXP_POWER = 0.8;
const WATER_EBB_EXP_DIVISOR = 400;
const get_water_ebb_exp_per_sec = () => Math.pow(get_water_ebb_percent(), WATER_EBB_EXP_POWER) / WATER_EBB_EXP_DIVISOR;

const is_minor_unlocked = name => is_lord_challenge_done(name, MINOR_CHALLENGE_INDEX);
const get_unlocked_minors = () => LORD_NAMES.filter(is_minor_unlocked);
// its level's effects and exp gain: off in another Lord's realm
const is_minor_active = name => is_minor_unlocked(name) && is_element_allowed(name);
const get_minor_exp_requirement = level => MINOR_EXP_BASE * Math.pow(2, level);
const MINOR_SHARD_SCALING = {fire: {power: 1.5, divisor: 5}, earth: {power: 2, divisor: 20},
    air: {power: 1.5, divisor: 5}, water: {power: 2, divisor: 20}};
const get_minor_shard_factor = name => 1 + Math.pow(get_shard_count(name), MINOR_SHARD_SCALING[name].power) / MINOR_SHARD_SCALING[name].divisor;
const minor_shard_factor_hint = name => {
    const {power, divisor} = MINOR_SHARD_SCALING[name];
    return `(1 + ${elemental_shard_icon(name)}${power === 2 ? "²" : `^${power}`} / ${divisor})`;
};
const get_fire_minor_effect_percent = () => is_minor_active("fire")
    ? FIRE_EFFECT_PERCENT_PER_LEVEL * get_minor_shard_factor("fire") * player.minor_levels.fire : 0;
const get_fire_minor_effect_multiplier = () => 1 + get_fire_minor_effect_percent() / 100;
const get_fire_minor_cataclysm_count_percent = () => is_minor_active("fire") ? FIRE_CATACLYSM_COUNT_PERCENT * player.minor_levels.fire : 0;
// for effects that scale on the Cataclysm count; requirements and Statistics keep the real one
const get_cataclysm_count_multiplier = () => 1 + get_fire_minor_cataclysm_count_percent() / 100;
const get_effective_cataclysms = () => player.cataclysms * get_cataclysm_count_multiplier();
const get_earth_minor_lattice_speed_percent = () => is_minor_active("earth")
    ? EARTH_LATTICE_SPEED_PERCENT * get_minor_shard_factor("earth") * player.minor_levels.earth : 0;
const get_water_minor_rune_exp_percent = () => is_minor_active("water")
    ? WATER_RUNE_EXP_PERCENT * get_minor_shard_factor("water") * player.minor_levels.water : 0;
const get_water_minor_rune_exp_multiplier = () => 1 + get_water_minor_rune_exp_percent() / 100;
const get_water_minor_lv200_percent = () => is_minor_active("water") ? WATER_LV200_PERCENT_PER_LEVEL * player.minor_levels.water : 0;
const get_water_minor_lv200_multiplier = () => 1 + get_water_minor_lv200_percent() / 100;
const get_air_minor_max_speed_upgrade_percent = () => is_minor_active("air") ? AIR_MAX_SPEED_UPGRADE_PERCENT_PER_LEVEL * player.minor_levels.air : 0;
// past 100%, the rest is the chance of one more on top
const get_air_minor_double_cast_percent = () => is_minor_active("air") ? AIR_DOUBLE_CAST_PERCENT_PER_LEVEL * get_minor_shard_factor("air")
    * player.minor_levels.air : 0;
const get_earth_minor_offering_percent = () => is_minor_active("earth") ? EARTH_OFFERING_PERCENT_PER_LEVEL * player.minor_levels.earth : 0;
const get_earth_minor_offering_multiplier = () => 1 + get_earth_minor_offering_percent() / 100;

// all exp earned and not spent: what the levels cost (a geometric series) plus the exp toward the next one
const get_minor_total_exp = name => MINOR_EXP_BASE * (Math.pow(2, player.minor_levels[name]) - 1) + player.minor_exp[name];

// like a rune's remove_exp (Tribute 6): crossing a level boundary takes the level away
function remove_minor_exp(name, amount) {
    const total = Math.max(0, get_minor_total_exp(name) - amount);
    let level = Math.floor(Math.log2(total / MINOR_EXP_BASE + 1));
    if (MINOR_EXP_BASE * (Math.pow(2, level) - 1) > total) { // float edge: log2 came out a hair high
        level -= 1;
    }
    player.minor_levels[name] = level;
    player.minor_exp[name] = total - MINOR_EXP_BASE * (Math.pow(2, level) - 1);
}

// on every Minor's exp, and the gains their cards show
const get_minor_exp_multiplier = () => get_feat_minor_exp_multiplier() * get_water_tide_exp_multiplier() * get_fire_pyre_exp_multiplier()
    * get_ascendancy_minor_exp_multiplier();

function add_minor_exp(name, amount) {
    if (!is_minor_active(name)) {
        return;
    }
    player.minor_exp[name] += amount * get_minor_exp_multiplier() * get_dominion_minor_exp_multiplier(name);
    while (player.minor_exp[name] >= get_minor_exp_requirement(player.minor_levels[name])) {
        player.minor_exp[name] -= get_minor_exp_requirement(player.minor_levels[name]);
        player.minor_levels[name] += 1;
    }
    player.minor_best_levels[name] = Math.max(player.minor_best_levels[name], player.minor_levels[name]);
}
for (const name of LORD_NAMES) { // saves from before best levels were kept
    player.minor_best_levels[name] = Math.max(player.minor_best_levels[name], player.minor_levels[name]);
}

// reached once, kept for good (Tribute 6 lowers only the level); off with the rest of the Minor in another Lord's realm
const has_minor_milestone = (name, level) => is_minor_active(name) && player.minor_best_levels[name] >= level;

const EARTH_SHARD_CREEP_PERCENT_PER_SEC = 1; // of the shards a Compress would add
const get_water_tide_exp_multiplier = () => has_minor_milestone("water", 5) ? 1 + Math.cbrt(get_cataclysm_hours()) : 1;
const FIRE_PYRE_DOUBLE_CATACLYSMS = 1e5; // Fire Lv 10: all Minors' exp × (1 + log10(1 + effective Cataclysms) / log10(this))
const get_fire_pyre_exp_multiplier = () => has_minor_milestone("fire", 10)
    ? 1 + Math.log10(1 + get_effective_cataclysms()) / Math.log10(FIRE_PYRE_DOUBLE_CATACLYSMS) : 1;
const AIR_SURGE_DIVISOR = 10; // Air Lv 10: crit chance × (1 + log10(1 + crits this Cataclysm) / this), ×1.5 at 100K
const get_air_surge_crit_multiplier = () => has_minor_milestone("air", 10)
    ? 1 + Math.log10(1 + player.cataclysm_rune_crits) / AIR_SURGE_DIVISOR : 1;
const WATER_CURRENT_DIVISOR = 60; // Water Lv 10: water effects × (1 + log10(1 + total Unleashed Essence) / this)
const get_water_minor_effect_multiplier = () => has_minor_milestone("water", 10)
    ? 1 + Math.log10(1 + player.total_unleashed) / WATER_CURRENT_DIVISOR : 1;
// Air lvl 5: while Air 5 is primed, rune exp × (1 + 1 + log10(seconds primed)); from the first second, so never below ×2
// primed in a save from before the timestamp: counted from this load
if (player.crystal_skip_primed > 0 && player.crystal_skip_primed_at === 0) {
    player.crystal_skip_primed_at = now_ms();
}
const get_air_gale_primed_seconds = () => Math.max(1, (now_ms() - player.crystal_skip_primed_at) / 1000);
const get_air_gale_exp_multiplier = () => has_minor_milestone("air", 5) && player.crystal_skip_primed > 0
    ? 2 + Math.log10(get_air_gale_primed_seconds()) : 1;
// Earth Lv 10: earth rune 5 × (1 + √Crystalline Lattice grown)
const get_earth_strata_multiplier = () => has_minor_milestone("earth", 10) ? 1 + Math.sqrt(player.extra_crystals) : 1;

// Fire Lv 5: the first cast of each Fire Active in a Cataclysm gets +100% crit chance
const FIRE_FIRST_CRIT_CHANCE = 1;
const is_fire_first_crit_ready = effect => effect.rune_name === "fire" && has_minor_milestone("fire", 5)
    && !player.fire_first_crits_spent.includes(effect.id);

// Earth Lv 5: shards keep growing toward what a Compress would give; the player can turn it off for no-shard runs
function earth_shard_creep_tick(dt) {
    if (!has_minor_milestone("earth", 5) || player.is_shard_creep_off) {
        return;
    }
    const pending = get_condense_shards(get_condense_energy()) - player.empty_shards;
    if (pending <= 0) {
        return;
    }
    player.shard_creep += pending * EARTH_SHARD_CREEP_PERCENT_PER_SEC / 100 * dt / 1000;
    const whole = Math.min(pending, Math.floor(player.shard_creep));
    player.empty_shards += whole;
    player.shard_creep -= whole;
}

// level: the milestone's; text: what it does, null while it's still to come; value: its live amount once reached;
// toggle: an on/off switch once reached
const MINOR_MILESTONES = {
    fire: [{level: 5, get_text: () => `+${FIRE_FIRST_CRIT_CHANCE * 100}% crit chance on the first activation of each ${rune_icon("fire")} in a Cataclysm`},
        {level: 10, get_text: () => `Minors exp gain bonus based on Cataclysms`,
        get_value: () => `Currently ×${format_number(get_fire_pyre_exp_multiplier(), 2)}`,
        hint: `× (1 + log10(1 + Cataclysms) / ${format_number(Math.log10(FIRE_PYRE_DOUBLE_CATACLYSMS))})`}],
    earth: [{level: 5, get_text: () => `Passively compress ${shard_icon()}`,
        hint: `${EARTH_SHARD_CREEP_PERCENT_PER_SEC}% ${shard_icon()} / second`,
        toggle: {is_on: () => !player.is_shard_creep_off, set: is_on => { player.is_shard_creep_off = !is_on; }}},
        {level: 10, get_text: () => `[${rune_icon("earth")} 5] effect bonus based on Crystalline Lattice`,
        get_value: () => `Currently ×${format_number(get_earth_strata_multiplier(), 2)}`,
        hint: `× (1 + √grown)`}],
    air: [{level: 5, get_text: () => `Rune exp gain grows while <br> [${rune_icon("air")} 5] is primed`,
        get_value: () => `Currently ×${format_number(get_air_gale_exp_multiplier(), 2)}`,
        hint: `+100% × (1 + log10(seconds primed))`},
        {level: 10, get_text: () => `Crit chance bonus based on crits this Cataclysm`,
        get_value: () => `Currently ×${format_number(get_air_surge_crit_multiplier(), 2)}`,
        hint: `× (1 + log10(1 + crits this Cataclysm) / ${AIR_SURGE_DIVISOR})`}],
    water: [{level: 5, get_text: () => `Minors exp gain grows over the Cataclysm`,
        get_value: () => `Currently ×${format_number(get_water_tide_exp_multiplier(), 2)}`,
        hint: `× (1 + ∛hours this Cataclysm)`},
        {level: 10, get_text: () => `${rune_icon("water")} effects stronger based on total Unleashed Essence`,
        get_value: () => `Currently +${format_number((get_water_minor_effect_multiplier() - 1) * 100, 1)}%`,
        hint: `+${format_number(100 / WATER_CURRENT_DIVISOR, 2)}% × log10(1 + total Unleashed)`}],
};
for (const name of LORD_NAMES) {
    if (!MINOR_MILESTONES[name].some(milestone => milestone.level === 10)) {
        MINOR_MILESTONES[name].push({level: 10, get_text: () => null});
    }
}

const MINOR_LEVEL_EFFECTS = {
    fire: [
        {get_text: () => `+${format_number(get_fire_minor_effect_percent(), 1)}% all ${rune_icon("fire")} effects`,
            hint: `${FIRE_EFFECT_PERCENT_PER_LEVEL}% × ${minor_shard_factor_hint("fire")} × level`},
        {get_text: () => `+${format_number(get_fire_minor_cataclysm_count_percent())}% effective Cataclysms`,
            hint: `${FIRE_CATACLYSM_COUNT_PERCENT}% × level`},
    ],
    earth: [
        {get_text: () => `+${format_number(get_earth_minor_lattice_speed_percent())}% Crystalline Lattice speed`,
            hint: `${EARTH_LATTICE_SPEED_PERCENT}% × ${minor_shard_factor_hint("earth")} × level`},
        {get_text: () => `+${format_number(get_earth_minor_offering_percent())}% Offerings poured`,
            hint: `${EARTH_OFFERING_PERCENT_PER_LEVEL}% × level`},
    ],
    air: [
        {get_text: () => `+${format_number(get_air_minor_double_cast_percent(), 1)}% rune Active crit chance`,
            hint: `${AIR_DOUBLE_CAST_PERCENT_PER_LEVEL}% × ${minor_shard_factor_hint("air")} × level`},
        {get_text: () => `+${format_number(get_air_minor_max_speed_upgrade_percent())}% max ticks/sec upgrade effect`,
            hint: `${AIR_MAX_SPEED_UPGRADE_PERCENT_PER_LEVEL}% × level`},
    ],
    water: [
        {get_text: () => `+${format_number(get_water_minor_rune_exp_percent())}% All rune exp`,
            hint: `${WATER_RUNE_EXP_PERCENT}% × ${minor_shard_factor_hint("water")} × level`},
        {get_text: () => `+${format_number(get_water_minor_lv200_percent())}% all rune level 200 effects`,
            hint: `${WATER_LV200_PERCENT_PER_LEVEL}% × level`},
    ],
};

function minors_tick(dt) {
    const water_exp_per_sec = get_water_ebb_exp_per_sec();
    if (water_exp_per_sec > 0) {
        add_minor_exp("water", water_exp_per_sec * dt / 1000);
    }
    earth_shard_creep_tick(dt);
}

function unlock_minors() {
    if (minors_button.style.visibility === "hidden") {
        fade_in(minors_button);
    }
}
if (get_unlocked_minors().length === 0) {
    hide_element(minors_button);
}

// fixed decimals: the multiplier drifts, and trimmed zeros would make the lines jump in width
const minor_exp_amount = base => format_number(base * get_minor_exp_multiplier(), 2);
const MINOR_EXP_SOURCES = {
    fire: {get_text: () => `+${minor_exp_amount(FIRE_CATACLYSM_EXP)} exp per Cataclysm`},
    earth: {get_text: () => `+${minor_exp_amount(EARTH_GROWTH_EXP)} exp per Lattice growth`},
    air: {get_text: () => `+${minor_exp_amount(AIR_ACTIVATION_EXP)} exp per rune activation`},
    water: {get_text: () => `+${minor_exp_amount(get_water_ebb_exp_per_sec())} exp/s from [${rune_icon("water")} 1]`,
        hint: `([${rune_icon("water")} 1] %)^${WATER_EBB_EXP_POWER} / ${WATER_EBB_EXP_DIVISOR}`},
};

function get_minor_card_html(name) {
    const label = `${capitalize(name)} Minor`;
    const {c, c2, idle} = MINOR_LOOKS[name];
    return `<div class="minor_card is_locked" style="--minor_color: ${c}; --minor_highlight: ${c2}">` +
        `<div class="minor_portrait"><div class="minor_stage" role="img" aria-label="${label}"><div class="minor_aura"></div>` +
        `<div class="minor_ring_plane"><div class="minor_ring"></div><div class="minor_ring minor_ring_inner"></div></div>` +
        `<div class="minor_body ${idle}"></div><div class="minor_particles"></div><div class="minor_burst"></div></div>` +
        `<div class="minor_plate"><p class="minor_name">${label} <span class="minor_level"></span></p>` +
        `<div class="minor_bar minor_exp_bar"><span class="minor_bar_fill"></span><span class="minor_bar_text"></span></div>` +
        `<p class="minor_bonus realm_feature_hint"><span class="minor_exp_source"></span>` +
        (MINOR_EXP_SOURCES[name].hint ? `<span class="hover_hint">${MINOR_EXP_SOURCES[name].hint}</span>` : "") + `</p></div>` +
        `<div class="minor_level_effects">` + MINOR_LEVEL_EFFECTS[name].map(effect => `<p class="minor_bonus">` +
            `<span class="minor_bonus_text"></span><span class="hover_hint">${effect.hint}</span></p>`).join("") + `</div>` +
        `<div class="minor_milestones">` + MINOR_MILESTONES[name].map(milestone => `<div class="minor_milestone minor_bonus">` +
            `<span class="minor_milestone_badge">lvl ${milestone.level}</span><div class="minor_milestone_body">` +
            `<span class="minor_milestone_text"></span>` +
            (milestone.toggle ? `<label class="auto_buy_toggle auto_buy_toggle_inline auto_cataclysm_switch minor_milestone_toggle" hidden>` +
                `<input type="checkbox"><span class="auto_buy_switch"></span></label>` : "") +
            `<span class="minor_milestone_value" hidden></span></div>` +
            (milestone.hint ? `<span class="hover_hint">${milestone.hint}</span>` : "") + `</div>`).join("") + `</div></div></div>`;
}

// every slot is always there, so a Minor keeps its place in the row; a locked one is just invisible
minors_grid_element.innerHTML = LORD_NAMES.map(get_minor_card_html).join("");
const minor_cards = Object.fromEntries(LORD_NAMES.map((name, index) => {
    const card = minors_grid_element.children[index];
    const part = selector => card.querySelector(selector);
    const switch_button = document.createElement("button");
    switch_button.className = "actives_tab_button";
    switch_button.innerHTML = alignment_small_icon(name);
    switch_button.onclick = () => select_minor(name);
    minors_switcher_element.appendChild(switch_button);
    return [name, {card, switch_button, level: part(".minor_level"), bonus_texts: [...card.querySelectorAll(".minor_bonus_text")],
        milestones: [...card.querySelectorAll(".minor_milestone")].map((element, index) => {
            const toggle = element.querySelector(".minor_milestone_toggle");
            const checkbox = toggle?.querySelector("input");
            checkbox?.addEventListener("change", () => MINOR_MILESTONES[name][index].toggle.set(checkbox.checked));
            return {element, text: element.querySelector(".minor_milestone_text"), value: element.querySelector(".minor_milestone_value"), toggle, checkbox};
        }),
        exp_source: part(".minor_exp_source"), exp_fill: part(".minor_exp_bar .minor_bar_fill"), exp_text: part(".minor_exp_bar .minor_bar_text"),
        stage: part(".minor_stage"), body: part(".minor_body"), particles: part(".minor_particles"), burst: part(".minor_burst"),
        ring_1: part(".minor_ring"), ring_2: part(".minor_ring_inner"), painted_level: null}];
}));
// particle paths are in px of the stage: a resize repaints them at the new size (null: no level-up burst)
window.addEventListener("resize", () => {
    for (const parts of Object.values(minor_cards)) {
        parts.painted_level = null;
    }
});

let selected_minor = null;

function select_minor(name) {
    selected_minor = name;
    for (const [card_name, parts] of Object.entries(minor_cards)) {
        parts.card.classList.toggle("is_selected", card_name === name);
        parts.switch_button.classList.toggle("is_active", card_name === name);
    }
}

function minors_render() {
    const is_open = main_tabs_manager.current_tab === "generator_button" && sub_tabs_manager.current_tab === "minors_button";
    const unlocked = get_unlocked_minors();
    if (is_open) {
        player.seen_minors = unlocked;
    }
    minors_button.classList.toggle("has_notification", unlocked.some(name => !player.seen_minors.includes(name)));
    if (!is_open) {
        return;
    }
    if (!unlocked.includes(selected_minor) && unlocked.length) {
        select_minor(unlocked[0]);
    }
    minors_switcher_element.hidden = unlocked.length < 2;
    for (const name of LORD_NAMES) {
        const parts = minor_cards[name];
        const is_unlocked = is_minor_unlocked(name);
        parts.card.classList.toggle("is_locked", !is_unlocked);
        parts.card.classList.toggle("is_disabled", is_unlocked && !is_minor_active(name)); // in another Lord's realm
        parts.switch_button.hidden = !is_unlocked;
        if (!is_unlocked) {
            continue;
        }
        const level = player.minor_levels[name];
        if (parts.painted_level !== level) {
            paint_minor_stage(name, level);
        }
        set_text(parts.level, `lvl ${format_number(level)}`);
        const requirement = get_minor_exp_requirement(level);
        parts.exp_fill.style.width = `${100 * player.minor_exp[name] / requirement}%`;
        set_text(parts.exp_text, `${format_number(player.minor_exp[name])} / ${format_number(requirement)} exp`);
        set_html_if_changed(parts.exp_source, MINOR_EXP_SOURCES[name].get_text());
        MINOR_LEVEL_EFFECTS[name].forEach((effect, index) => set_html_if_changed(parts.bonus_texts[index], effect.get_text()));
        MINOR_MILESTONES[name].forEach((milestone, index) => {
            const {element, text, value, toggle, checkbox} = parts.milestones[index];
            const is_reached = player.minor_best_levels[name] >= milestone.level;
            element.classList.toggle("is_reached", is_reached);
            set_html_if_changed(text, milestone.get_text() ?? "???");
            // has_minor_milestone, not is_reached: in another Lord's realm the bonus is off
            value.hidden = !milestone.get_value || !has_minor_milestone(name, milestone.level);
            if (!value.hidden) {
                set_html_if_changed(value, milestone.get_value());
            }
            if (toggle) {
                toggle.hidden = !is_reached;
                checkbox.checked = milestone.toggle.is_on();
            }
        });
    }
}
