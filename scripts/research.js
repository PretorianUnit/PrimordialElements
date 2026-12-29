"use strict";

// a node opens once ALL its prerequisites are researched, and researches itself once every requirement is met.
// Nothing is ever spent

const research_button = document.getElementById("research_button");
const research_tree_element = document.getElementById("research_tree");
const research_lines_element = document.getElementById("research_lines");

// here, not in tributes.js: RESEARCH_NODES reads them while this file loads
const TRIBUTE_EXP_MULTIPLIER = 10;
const EXTENSION_TRIBUTE_2_POWER = 3;

// row 3: the borrowed Tribute (TRIBUTE_BORROW in tributes.js)
function get_borrow_description(played, from) {
    return `While playing ${alignment_small_icon(played)}, also use one ${alignment_small_icon(from)} Tribute (2, 3 or 5), picked at Cataclysm`;
}

function get_borrow_current(played, from) {
    const index = player.borrowed_tributes[played];
    return index === null ? "Currently none picked" : `Currently ${alignment_small_icon(from)} Tribute ${index + 1}`;
}
const WILDFIRE_FULL_CATACLYSMS = 10000; // +100% here, then by the square root
const EXTENSION_REMNANT_PRODUCT_SCALE = 1e7; // product of the 4 rune levels
const BEDROCK_HOURS_DIVISOR = 6; // of Unleashed Essence left
const BEDROCK_EXPONENT = 0.9;
const TEMPEST_ACTIVATIONS_DIVISOR = 200;
const TEMPEST_EXPONENT = 0.9;
const DELUGE_SCALE = 1e6;
const DELUGE_DOUBLINGS_DIVISOR = 12;
const DELUGE_EXPONENT = 2;
const MERGE_3_COOLDOWN_BASE = 0.933;
const get_merge_3_cooldown_multiplier = () => is_node_active("merge_3")
    ? Math.pow(MERGE_3_COOLDOWN_BASE, Math.log10(Math.max(1, get_effective_cataclysms()))) : 1;
const MERGE_4_DURATION_POWER = 0.1; // "a reduced rate": ×1024 duration gives ×2
const get_merge_4_unleash_multiplier = () => is_node_active("merge_4") ? Math.pow(get_unleash_duration_multiplier(), MERGE_4_DURATION_POWER) : 1;
const RESEARCH_NODES = [
    {id: "origin", requires: [], shards: {fire: 1, earth: 1, air: 1, water: 1}, reach: [], name: "Interaction",
        description: "Unlock the <span class=\"research_keyword_focus\">Focus infusion</span>.<br><br>Unleashed Essence also boosts rune exp gain at a reduced rate",
        get_current: () => `Currently ×${format_number(get_research_unleash_exp_multiplier(), 2)} rune exp`},
    {id: "fire_1", requires: ["origin"], shards: {fire: 6}, reach: [{type: "rune_level", rune: "fire", amount: 60}], name: "Spreading",
        description: "Unleashed Essence's multiplier also affects Core Essence gain at a reduced rate",
        get_current: () => `Currently ×${format_number(get_research_unleash_core_multiplier(), 2)} Core Essence gain`},
    {id: "earth_1", requires: ["origin"], shards: {earth: 6}, reach: [{type: "rune_level", rune: "earth", amount: 60}], name: "Stability",
        description: "Double effect of Reverb, Crystalline Lattice and Actuation"},
    {id: "air_1", requires: ["origin"], shards: {air: 6}, reach: [{type: "rune_level", rune: "air", amount: 60}], name: "Momentum",
        description: "Each Acceleration upgrade also gives a free max ticks/sec upgrade",
        get_current: () => `Currently +${format_number(get_momentum_free_max_speed_upgrades())} free max ticks/sec upgrades`},
    {id: "water_1", requires: ["origin"], shards: {water: 6}, reach: [{type: "rune_level", rune: "water", amount: 60}], name: "Overflow",
        description: "Your best Unleashed Essence this Cataclysm also boosts max Core Essence at a reduced rate",
        get_current: () => `Currently ×${format_number(get_research_unleash_capacity_multiplier(), 2)} max Core Essence`},
    {id: "merge_1", requires: ["fire_1", "earth_1"], shards: {}, elements: ["fire", "earth"], reach: [{type: "first_compress_shards", amount: 12}, {type: "crystals", amount: 2500}], name: "Forge",
        description: `Compress gives ${FORGE_SHARDS_PER_ORDER} ${shard_icon()} per ×10 Energy instead of ${CONDENSE_SHARDS_PER_ORDER}`},
    {id: "merge_2", requires: ["air_1", "water_1"],
        shards: {}, elements: ["air", "water"], reach: [{type: "max_core", amount: 3e8}, {type: "ticks_per_sec", amount: 30000}], name: "Confluence",
        description: "Improve Unleash scaling based on time spent in current Cataclysm",
        get_current: () => `Currently (Unleashed / ${format_number(UNLEASH_SCALE)})^${format_number(get_unleash_exponent(), 3)}`},
    {id: "apex", requires: ["merge_1", "merge_2"], shards: {fire: 10, earth: 10, air: 10, water: 10}, reach: [], name: "Extension",
        description: `All Tribute 2 effects ×${TRIBUTE_EXP_MULTIPLIER} → ×${format_number(Math.pow(TRIBUTE_EXP_MULTIPLIER, EXTENSION_TRIBUTE_2_POWER))}<br><br>` +
            `Gain more ${realm_remnant_icon()} based on the product of rune levels`,
        get_current: () => `Currently ×${format_number(get_extension_remnant_multiplier(), 2)} ${realm_remnant_icon()} gain`},
    {id: "fire_2", requires: ["apex"], shards: {}, elements: ["fire"], reach: [{type: "cataclysms", amount: 10000}], name: "Wildfire",
        description: `Gain more ${realm_remnant_icon()} based on total Cataclysms`,
        get_current: () => `Currently ×${format_number(get_wildfire_bonus(), 2)} ${realm_remnant_icon()} gain`},
    {id: "earth_2", requires: ["apex"], shards: {}, elements: ["earth"], reach: [{type: "unleash_seconds_left", amount: 6 * 3600}], name: "Bedrock",
        description: `Gain more ${realm_remnant_icon()} based on Unleashed Essence time left`,
        get_current: () => `Currently ×${format_number(get_bedrock_bonus(), 2)} ${realm_remnant_icon()} gain`},
    {id: "air_2", requires: ["apex"], shards: {}, elements: ["air"], reach: [{type: "cataclysm_rune_activations", amount: 1e4}], name: "Tempest",
        description: `Gain more ${realm_remnant_icon()} based on rune activations this Cataclysm`,
        get_current: () => `Currently ×${format_number(get_tempest_bonus(), 2)} ${realm_remnant_icon()} gain`},
    {id: "water_2", requires: ["apex"], shards: {}, elements: ["water"], reach: [{type: "total_unleashed", amount: 1e14}], name: "Deluge",
        description: `Gain more ${realm_remnant_icon()} based on Essence unleashed this Cataclysm`,
        get_current: () => `Currently ×${format_number(get_deluge_bonus(), 2)} ${realm_remnant_icon()} gain`},
    // each fed from another element's column, so their tubes cross. Borrowing brings in another element's Tribute,
    // so they're off in every Lord's realm (is_node_active)
    {id: "fire_3", requires: ["air_2"], shards: {air: 20}, elements: ["air", "fire"], is_off_in_realm: true, reach: [], name: "Fanning",
        description: get_borrow_description("fire", "air"), get_current: () => get_borrow_current("fire", "air")},
    {id: "earth_3", requires: ["water_2"], shards: {water: 20}, elements: ["water", "earth"], is_off_in_realm: true, reach: [], name: "Landslide",
        description: get_borrow_description("earth", "water"), get_current: () => get_borrow_current("earth", "water")},
    {id: "air_3", requires: ["fire_2"], shards: {fire: 20}, elements: ["fire", "air"], is_off_in_realm: true, reach: [], name: "Convection",
        description: get_borrow_description("air", "fire"), get_current: () => get_borrow_current("air", "fire")},
    {id: "water_3", requires: ["earth_2"], shards: {earth: 20}, elements: ["earth", "water"], is_off_in_realm: true, reach: [], name: "Trenching",
        description: get_borrow_description("water", "earth"), get_current: () => get_borrow_current("water", "earth")},
    // requirements are placeholders (TBD), likely the Minors' levels
    {id: "merge_3", requires: ["fire_3", "air_3"], shards: {}, elements: ["fire", "air"],
        reach: [{type: "minor_level", minor: "fire", amount: 5}, {type: "minor_level", minor: "air", amount: 5}], name: "Inferno",
        description: `Rune Active cooldowns ×${MERGE_3_COOLDOWN_BASE} per ×10 total Cataclysms`,
        get_current: () => `Currently ×${format_number(get_merge_3_cooldown_multiplier(), 3)} rune Active cooldowns`},
    {id: "merge_4", requires: ["earth_3", "water_3"], shards: {}, elements: ["earth", "water"],
        reach: [{type: "minor_level", minor: "earth", amount: 5}, {type: "minor_level", minor: "water", amount: 5}], name: "Accumulation",
        description: "Boosts Unleashed Essence based on Unleashed Essence duration",
        get_current: () => `Currently ×${format_number(get_merge_4_unleash_multiplier(), 2)} Unleashed Essence gain`},
    {id: "apex_2", requires: ["merge_3", "merge_4"], shards: {fire: 35, earth: 35, air: 35, water: 35}, reach: [], name: "Ascendancy",
        description: "Each Elemental Shard gains a new effect",
        get_current: () => "Currently:" + ALIGNMENTS.map(name => `<br>${elemental_shard_icon(name)} - ${get_ascendancy_shard_text(name)}`).join("")},
];

const RESEARCH_COLOURS = {
    fire: "rgb(235, 110, 40)",
    water: "rgb(70, 140, 230)",
    air: "rgb(160, 205, 235)",
    earth: "rgb(123, 169, 62)",
    neutral: "rgb(168, 159, 207)",
};

const get_node_elements = node => node.elements ?? Object.keys(node.shards);
function get_node_colours(node) {
    const elements = get_node_elements(node);
    if (elements.length === 1) {
        return {left: RESEARCH_COLOURS[elements[0]], right: RESEARCH_COLOURS[elements[0]]};
    }
    if (elements.length === 2) {
        return {left: RESEARCH_COLOURS[elements[0]], right: RESEARCH_COLOURS[elements[1]]};
    }
    return {left: RESEARCH_COLOURS.neutral, right: RESEARCH_COLOURS.neutral};
}

// REACH requirements read best-ever records, so once met they stay met
const RESEARCH_REACH_TYPES = {
    energy_in_cataclysm: {
        get_best: () => player.all_time_best.energy_in_cataclysm,
        text: req => `${format_number(req.amount)} Energy in a single Cataclysm`,
    },
    ticks_per_sec: {
        get_best: () => player.all_time_best.ticks_per_sec,
        text: req => `${format_number(req.amount)} ticks/sec`,
    },
    rune_level: {
        get_best: req => player.all_time_best.rune_levels[req.rune],
        text: req => `${rune_icon(req.rune)} lvl ${format_number(req.amount)}`,
    },
    // recorded by condense() only when it's the first Compress of a Cataclysm
    first_compress_shards: {
        get_best: () => player.all_time_best.first_compress_shards,
        text: req => `${format_number(req.amount)} ${shard_icon()} in your <u>first</u> Compress`,
    },
    crystals: {
        get_best: () => player.all_time_best.crystals,
        text: req => `${format_number(req.amount)} total crystals`,
    },
    max_core: {
        get_best: () => player.all_time_best.max_core,
        text: req => `${format_number(req.amount)} max Core Essence`,
    },
    cataclysms: {
        get_best: () => player.cataclysms,
        text: req => `${format_number(req.amount)} total Cataclysms`,
    },
    unleash_seconds_left: {
        get_best: () => player.all_time_best.unleash_seconds_left,
        text: req => `Unleashed Essence lasting ${format_duration(req.amount * 1000)}`,
    },
    cataclysm_rune_activations: {
        get_best: () => player.all_time_best.cataclysm_rune_activations,
        text: req => `${format_number(req.amount)} rune activations in a single Cataclysm`,
    },
    total_unleashed: {
        get_best: () => player.total_unleashed,
        text: req => `${format_number(req.amount)} total Unleashed Essence`,
    },
    minor_level: {
        get_best: req => player.minor_levels[req.minor],
        text: req => `${capitalize(req.minor)} Minor lvl ${format_number(req.amount)}`,
    },
};

function unlock_research() {
    fade_in(research_button);
}
if (!player.unlocked_goals.includes("go005")) {
    hide_element(research_button);
}

const is_node_researched = id => player.researched_nodes.includes(id);
const RESEARCH_NODES_BY_ID = Object.fromEntries(RESEARCH_NODES.map(node => [node.id, node]));
// for a node's effect: in a Lord's realm, only nodes of that element (alone or with others) work.
// is_node_researched for the tree itself
const is_node_on_in_realm = node => !node.is_off_in_realm && get_node_elements(node).includes(player.lord_realm);
const is_node_active = id => is_node_researched(id) && (!player.lord_realm || is_node_on_in_realm(RESEARCH_NODES_BY_ID[id]));
const get_wildfire_bonus = () => 1 + Math.sqrt(get_effective_cataclysms() / WILDFIRE_FULL_CATACLYSMS);
const get_bedrock_bonus = () => 1 + Math.pow(get_unleash_seconds_left() / 3600 / BEDROCK_HOURS_DIVISOR, BEDROCK_EXPONENT);
const get_tempest_bonus = () => 1 + Math.pow(player.cataclysm_rune_activations / TEMPEST_ACTIVATIONS_DIVISOR, TEMPEST_EXPONENT);
const get_deluge_bonus = () => 1 + Math.pow(Math.log2(1 + player.unleashed_this_cataclysm / DELUGE_SCALE) / DELUGE_DOUBLINGS_DIVISOR, DELUGE_EXPONENT);
const ASCENDANCY_FIRE_UNLEASH_PERCENT = 2;
const ASCENDANCY_EARTH_SHARDS_PER_LEVEL = 10;
const ASCENDANCY_AIR_CRIT_PERCENT = 1;
const ASCENDANCY_WATER_MINOR_EXP_PERCENT = 2;
const get_ascendancy_unleash_percent = () => is_node_active("apex_2") ? ASCENDANCY_FIRE_UNLEASH_PERCENT * get_shard_count("fire") : 0;
const get_ascendancy_unleash_multiplier = () => 1 + get_ascendancy_unleash_percent() / 100;
const get_ascendancy_infusion_levels = () => is_node_active("apex_2") ? get_shard_count("earth") / ASCENDANCY_EARTH_SHARDS_PER_LEVEL : 0;
const get_ascendancy_crit_chance = () => is_node_active("apex_2") ? ASCENDANCY_AIR_CRIT_PERCENT / 100 * get_shard_count("air") : 0;
const get_ascendancy_minor_exp_percent = () => is_node_active("apex_2") ? ASCENDANCY_WATER_MINOR_EXP_PERCENT * get_shard_count("water") : 0;
const get_ascendancy_minor_exp_multiplier = () => 1 + get_ascendancy_minor_exp_percent() / 100;
const get_rune_level_product = () => ALIGNMENTS.reduce((product, name) => product * rune_level(name), 1);
const get_extension_remnant_multiplier = () =>
    Math.pow(Math.log10(10 + get_rune_level_product() / EXTENSION_REMNANT_PRODUCT_SCALE), 2);
const get_research_remnant_multiplier = () => (is_node_active("apex") ? get_extension_remnant_multiplier() : 1)
    * (is_node_active("fire_2") ? get_wildfire_bonus() : 1)
    * (is_node_active("earth_2") ? get_bedrock_bonus() : 1)
    * (is_node_active("air_2") ? get_tempest_bonus() : 1)
    * (is_node_active("water_2") ? get_deluge_bonus() : 1);
const is_node_open = node => !is_node_researched(node.id) && node.requires.every(is_node_researched);
const is_shard_requirement_met = (name, amount) => player.elemental_shards[name] >= amount;
const is_reach_requirement_met = req => Decimal.gte(RESEARCH_REACH_TYPES[req.type].get_best(req), req.amount);

function are_node_requirements_met(node) {
    return Object.entries(node.shards).every(([name, amount]) => is_shard_requirement_met(name, amount))
        && node.reach.every(is_reach_requirement_met);
}

function update_all_time_best() {
    const records = player.all_time_best;
    records.energy_in_cataclysm = Decimal.max(records.energy_in_cataclysm, player.max_energy_this_cataclysm);
    records.ticks_per_sec = Math.max(records.ticks_per_sec, generator_speed);
    records.crystals = Math.max(records.crystals, get_total_crystals());
    records.max_core = Math.max(records.max_core, get_core_capacity());
    records.cataclysm_rune_activations = Math.max(records.cataclysm_rune_activations, player.cataclysm_rune_activations);
    if (player.unleashed > 0) {
        records.unleash_seconds_left = Math.max(records.unleash_seconds_left, get_unleash_seconds_left());
    }
    for (const name of ALIGNMENTS) {
        records.rune_levels[name] = Math.max(records.rune_levels[name], player.runes[name].level);
    }
}

// loops so a chain whose requirements are all met completes in one tick
function research_tick() {
    update_all_time_best();
    let node = RESEARCH_NODES.find(entry => is_node_open(entry) && are_node_requirements_met(entry));
    while (node) {
        player.researched_nodes.push(node.id);
        node = RESEARCH_NODES.find(entry => is_node_open(entry) && are_node_requirements_met(entry));
    }
}

// layer 0: no prerequisites; otherwise one below the deepest prerequisite
const research_layers = [];
const research_node_layer = {};
for (const node of RESEARCH_NODES) {
    const layer = node.requires.length === 0 ? 0 : 1 + Math.max(...node.requires.map(id => research_node_layer[id]));
    research_node_layer[node.id] = layer;
    (research_layers[layer] ??= []).push(node);
}

// (row, place in its row), both from 0: how goals and players can name a node
const get_node_index_text = node => `(${research_node_layer[node.id]}, ${research_layers[research_node_layer[node.id]].indexOf(node)})`;

function get_node_reward_html(node) {
    return `<p class="research_reward_name">${node.name}</p><p class="research_reward_description">${node.description}</p>`;
}

function get_node_current_html(node) {
    if (is_node_researched(node.id) && !is_node_active(node.id)) {
        return `Off in ${LORD_REALM_NAMES[player.lord_realm]}`;
    }
    return node.get_current && is_node_researched(node.id) ? node.get_current() : "";
}

// the panel goes on the side away from the tree's centre, where no tubes run (rows are centred, so a node's
// place in its row says which side it's on). On the centre line: above if nothing leads in, below if nothing
// leads out, else right
function get_panel_side(node, index_in_layer, layer_size) {
    if (node.panel_side) {
        return node.panel_side;
    }
    const offset = index_in_layer - (layer_size - 1) / 2;
    if (offset !== 0) {
        return offset < 0 ? "left" : "right";
    }
    if (node.requires.length === 0) {
        return "top";
    }
    if (!RESEARCH_NODES.some(other => other.requires.includes(node.id))) {
        return "bottom";
    }
    return "right";
}

function get_node_dictionary(node) {
    return get_mixed_dictionary(get_node_elements(node));
}

// the hint's copy of the reward, shown on narrow screens where panels are hidden
function get_hint_reward_html(node, reward_html, has_current = true) {
    const current = has_current ? get_node_current_html(node) : "";
    return `<div class="research_hint_reward">${reward_html}` +
        (current ? `<p class="research_reward_current">${current}</p>` : "") + `</div>`;
}

function get_node_requirements_html(node, is_coloured) {
    const line = (html, is_met) => {
        const state = !is_coloured ? "" : is_met ? " is_met" : " is_unmet";
        return `<p class="research_requirement${state}">${html}</p>`;
    };
    const shard_lines = Object.entries(node.shards).map(([name, amount]) =>
        line(`${format_number(amount)} ${elemental_shard_icon(name)}`, is_shard_requirement_met(name, amount)));
    const reach_lines = node.reach.map(req =>
        line(`REACH: ${RESEARCH_REACH_TYPES[req.type].text(req)}`, is_reach_requirement_met(req)));
    const shards_row = shard_lines.length > 0 ? `<div class="research_shards">${shard_lines.join("")}</div>` : "";
    return shards_row + reach_lines.join("");
}

function get_node_body_html(node, card) {
    const reward_html = card.is_reward_revealed ? get_node_reward_html(node) : card.panel_cryptic_html;
    return cipher_html(get_hint_reward_html(node, reward_html, !card.is_current_hidden) + get_node_requirements_html(node, true));
}

// two reveals, each decrypting in place: the requirements (hover hint) when the node opens, the reward (panel) when
// it's researched. Saved, so one that happens while the tab is closed still plays when it's next open
const research_cards = {};
let research_node_index = 0;
let previous_layer_sides = [];
const RESEARCH_WIDEST_LAYER_SIZE = Math.max(...research_layers.map(layer => layer.length));
for (const layer of research_layers) {
    const row = document.createElement("div");
    row.className = "research_layer";
    const layer_sides = layer.map((node, index_in_layer) => get_panel_side(node, index_in_layer, layer.length));
    for (const [index_in_layer, node] of layer.entries()) {
        const element = document.createElement("div");
        const panel_side = layer_sides[index_in_layer];
        // a side panel under another on the same side hangs down from its node instead of centring on it,
        // so a tall one doesn't reach up into the row above. A lone node's panel sits by the centre line, clear of it
        const is_hanging = (panel_side === "left" || panel_side === "right") && previous_layer_sides.length > 1
            && previous_layer_sides.includes(panel_side);
        // nothing beyond the widest row's outer panels but the page's edge, so they widen
        const is_outer = layer.length === RESEARCH_WIDEST_LAYER_SIZE && (index_in_layer === 0 || index_in_layer === layer.length - 1);
        // between two nodes of the widest row: only the gap's width, even when hanging
        const is_inner = layer.length === RESEARCH_WIDEST_LAYER_SIZE && !is_outer;
        element.className = `research_node has_panel_${panel_side}`;
        element.innerHTML = `<div class="research_body hover_hint"></div>` +
            `<div class="research_panel research_panel_${panel_side}${is_hanging ? " is_hanging" : ""}${is_outer ? " is_outer" : ""}${is_inner ? " is_inner" : ""}">` +
            `<span class="research_index">${get_node_index_text(node)}</span>` +
            `<div class="research_panel_reward"></div><p class="research_reward_current"></p></div>`;
        const colours = get_node_colours(node);
        element.style.setProperty("--node_left", colours.left);
        element.style.setProperty("--node_right", colours.right);
        // which patch of the fog tile its backglow lights: fixed per node, different between neighbours
        element.style.setProperty("--fog_offset", `${(research_node_index * 173) % 600}px ${(research_node_index * 311) % 600}px`);
        research_node_index++;
        row.appendChild(element);
        const card = {
            element: element,
            body_element: element.querySelector(".research_body"),
            panel_reward_element: element.querySelector(".research_panel_reward"),
            // scrambled once, so its decrypt starts from what's on screen
            panel_cryptic_html: encrypt_html(get_node_reward_html(node), get_node_dictionary(node)),
            panel_current_element: element.querySelector(".research_panel .research_reward_current"),
            is_revealed: player.revealed_research.includes(node.id),
            is_reward_revealed: player.decrypted_research.includes(node.id),
            is_animating: false,
            last_state: null,
        };
        card.panel_reward_element.innerHTML = card.is_reward_revealed ? get_node_reward_html(node) : cipher_html(card.panel_cryptic_html);
        // revealed once but locked again (a node added before it): back to encrypted, to decrypt anew when it opens
        if (card.is_revealed && !is_node_researched(node.id) && !is_node_open(node)) {
            card.is_revealed = false;
            player.revealed_research = player.revealed_research.filter(id => id !== node.id);
        }
        // no "Currently …" yet: it can read effects from scripts that load after this one, and the reveal redraws it
        if (!card.is_revealed) {
            card.body_element.innerHTML = cipher_html(get_hint_reward_html(node, card.panel_cryptic_html, false) +
                encrypt_html(get_node_requirements_html(node, false), get_node_dictionary(node)));
        }
        research_cards[node.id] = card;
    }
    research_tree_element.appendChild(row);
    previous_layer_sides = layer_sides;
}

const RESEARCH_TUBE_GLOW_FILTER = `<filter id="research_tube_glow" filterUnits="userSpaceOnUse" x="-50%" y="-50%" width="200%" height="200%">` +
    `<feGaussianBlur stdDeviation="1.2"/></filter>`;

// matches --node_mix in style.css
function get_node_mix(node) {
    const colours = get_node_colours(node);
    return `color-mix(in srgb, ${colours.left} 50%, ${colours.right})`;
}

// strictly: segments that only touch at an end (two tubes leaving one node) don't count
function segments_cross(a, b) {
    const side = (segment, x, y) => Math.sign((segment.x2 - segment.x1) * (y - segment.y1) - (segment.y2 - segment.y1) * (x - segment.x1));
    return side(a, b.x1, b.y1) * side(a, b.x2, b.y2) < 0 && side(b, a.x1, a.y1) * side(b, a.x2, a.y2) < 0;
}

// a wide wall stroke with a narrower black one on top leaves two thin walls. All walls go down before all hollows,
// so tubes meeting at a node merge instead of cutting through each other. Tubes that cross another are drawn whole,
// one after another, so they pass over each other instead of merging into a junction
let last_research_lines_html = "";

function draw_research_lines() {
    const tree_rect = research_tree_element.getBoundingClientRect();
    if (tree_rect.width === 0) {
        return; // tab hidden: nothing to measure
    }
    research_lines_element.setAttribute("width", tree_rect.width);
    research_lines_element.setAttribute("height", tree_rect.height);
    const gradients = [];
    const tubes = [];
    for (const node of RESEARCH_NODES) {
        const to = research_cards[node.id].element.getBoundingClientRect();
        for (const id of node.requires) {
            const from = research_cards[id].element.getBoundingClientRect();
            const is_researched = is_node_researched(node.id);
            const state = is_researched ? " is_researched" : is_node_open(node) ? " is_open" : "";
            // centres, then pulled in to each rim (1px under the ring, so the flat ends tuck beneath it)
            const from_x = from.left + from.width / 2 - tree_rect.left;
            const from_y = from.top + from.height / 2 - tree_rect.top;
            const to_x = to.left + to.width / 2 - tree_rect.left;
            const to_y = to.top + to.height / 2 - tree_rect.top;
            const length = Math.hypot(to_x - from_x, to_y - from_y);
            if (length === 0) {
                continue;
            }
            const unit_x = (to_x - from_x) / length;
            const unit_y = (to_y - from_y) / length;
            const from_radius = from.width / 2 - 1;
            const to_radius = to.width / 2 - 1;
            const x1 = from_x + unit_x * from_radius;
            const y1 = from_y + unit_y * from_radius;
            const x2 = to_x - unit_x * to_radius;
            const y2 = to_y - unit_y * to_radius;
            const coordinates = `x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"`;
            const gradient_id = `research_tube_${id}_${node.id}`;
            gradients.push(`<linearGradient id="${gradient_id}" gradientUnits="userSpaceOnUse" ${coordinates}>` +
                `<stop offset="0" style="stop-color: ${get_node_mix(RESEARCH_NODES.find(n => n.id === id))}"/>` +
                `<stop offset="1" style="stop-color: ${get_node_mix(node)}"/>` +
                `</linearGradient>`);
            tubes.push({
                x1, y1, x2, y2,
                wall: `<line class="research_tube_wall${state}" ${coordinates} stroke="url(#${gradient_id})"/>`,
                hollow: `<line class="research_tube_hollow" ${coordinates}/>`,
                fill: is_researched ? `<line class="research_tube_fill" ${coordinates} stroke="url(#${gradient_id})"/>` : "",
            });
        }
    }
    const crossing = tubes.filter(tube => tubes.some(other => other !== tube && segments_cross(tube, other)));
    const merging = tubes.filter(tube => !crossing.includes(tube));
    const glow = fills => fills ? `<g filter="url(#research_tube_glow)">${fills}</g>` : "";
    const html = `<defs>${gradients.join("")}${RESEARCH_TUBE_GLOW_FILTER}</defs>` +
        merging.map(tube => tube.wall).join("") + merging.map(tube => tube.hollow).join("") + glow(merging.map(tube => tube.fill).join("")) +
        crossing.map(tube => tube.wall + tube.hollow + glow(tube.fill)).join("");
    if (html !== last_research_lines_html) { // unchanged: keep the rasterised tubes and blur
        last_research_lines_html = html;
        research_lines_element.innerHTML = html;
    }
}

// several triggers can land in one frame (first open: the observer, the node states and the top padding)
let is_research_lines_scheduled = false;
function schedule_research_lines() {
    if (is_research_lines_scheduled) {
        return;
    }
    is_research_lines_scheduled = true;
    requestAnimationFrame(() => {
        is_research_lines_scheduled = false;
        draw_research_lines();
    });
}

new ResizeObserver(schedule_research_lines).observe(research_tree_element);

const RESEARCH_DECRYPT_MS = 4000;
const RESEARCH_CURRENT_FADE_MS = 1000;

// opening the tab paints every node's state at once (the first time, from none): without this, all of them would
// run their 1s fades together. Real changes while it's open still animate
let was_research_open = false;
function settle_research_tree() {
    research_tree_element.classList.add("is_settling");
    requestAnimationFrame(() => requestAnimationFrame(() => research_tree_element.classList.remove("is_settling")));
}

function research_render() {
    const is_open = main_tabs_manager.current_tab === "research_button";
    research_button.classList.toggle("has_notification",
        !is_open && player.researched_nodes.some(id => !player.decrypted_research.includes(id)));
    if (!is_open) {
        was_research_open = false;
        return;
    }
    if (!was_research_open) {
        was_research_open = true;
        settle_research_tree();
    }
    let has_changed = false;
    for (const node of RESEARCH_NODES) {
        const card = research_cards[node.id];
        const is_researched = is_node_researched(node.id);
        const is_open = is_node_open(node);
        const state = is_researched ? "researched" : is_open ? "open" : "encrypted";
        if (state !== card.last_state) {
            card.last_state = state;
            has_changed = true;
            card.element.classList.toggle("is_researched", is_researched);
            card.element.classList.toggle("is_open", is_open);
            card.element.classList.toggle("is_encrypted", state === "encrypted");
        }
        card.element.classList.toggle("is_disabled", is_researched && !is_node_active(node.id)); // in another Lord's realm
        if (state === "encrypted") {
            continue;
        }
        if (!card.is_revealed) {
            // encrypted from the coloured text, so the lengths match
            card.is_revealed = true;
            player.revealed_research.push(node.id);
            card.is_animating = true;
            const reward_html = get_hint_reward_html(node, card.panel_cryptic_html);
            const requirements_html = get_node_requirements_html(node, true);
            show_decrypted(card.body_element, reward_html + encrypt_html(requirements_html, get_node_dictionary(node)),
                reward_html + requirements_html, RESEARCH_DECRYPT_MS);
            setTimeout(() => { card.is_animating = false; }, RESEARCH_DECRYPT_MS);
        }
        if (is_researched && !card.is_reward_revealed) {
            card.is_reward_revealed = true;
            player.decrypted_research.push(node.id);
            show_decrypted(card.panel_reward_element, card.panel_cryptic_html, get_node_reward_html(node), RESEARCH_DECRYPT_MS);
            // "Currently …" would give the reward away mid-decrypt: it fades in once the decrypt is done
            card.is_current_hidden = true;
            hide_element(card.panel_current_element);
            setTimeout(() => {
                card.is_current_hidden = false;
                fade_in(card.panel_current_element, RESEARCH_CURRENT_FADE_MS);
            }, RESEARCH_DECRYPT_MS);
        }
        if (!card.is_animating) {
            set_html_if_changed(card.body_element, get_node_body_html(node, card));
        }
        set_html_if_changed(card.panel_current_element, get_node_current_html(node));
    }
    if (has_changed) {
        schedule_research_lines();
    }
    fit_top_panel_room();
    fit_layer_gaps();
}

// a tall panel hanging below its row can reach into the next one: that row moves down just far enough to clear
// whatever above it actually overlaps it sideways. Measured again only when a panel's height changes
const LAYER_PANEL_CLEARANCE_PX = 12;
let last_panel_heights = null;
function fit_layer_gaps() {
    const panels = Array.from(research_tree_element.querySelectorAll(".research_panel"));
    const heights = panels.map(panel => panel.offsetHeight).join();
    if (heights === last_panel_heights || panels.every(panel => panel.offsetHeight === 0)) {
        return; // unchanged, or the tab is hidden
    }
    last_panel_heights = heights;
    const rows = Array.from(research_tree_element.querySelectorAll(".research_layer"));
    let has_moved = false;
    for (let i = 1; i < rows.length; i++) {
        const above = Array.from(rows[i - 1].querySelectorAll(".research_panel"), panel => panel.getBoundingClientRect());
        const here = Array.from(rows[i].querySelectorAll(".research_node, .research_panel"), element => element.getBoundingClientRect());
        let needed = -Infinity;
        for (const a of above) {
            for (const h of here) {
                if (a.left < h.right && h.left < a.right) {
                    needed = Math.max(needed, a.bottom + LAYER_PANEL_CLEARANCE_PX - h.top);
                }
            }
        }
        const current = parseFloat(rows[i].style.marginTop) || 0;
        const margin = Math.max(0, current + (needed === -Infinity ? -current : needed));
        if (margin !== current) {
            rows[i].style.marginTop = `${margin}px`; // read again below, so later rows see this one's move
            has_moved = true;
        }
    }
    if (has_moved) {
        schedule_research_lines();
    }
}

// the top node's panel grows upward into #research_tree's top padding; padding by its measured height keeps it
// below the fixed resources bar whatever its text
const TOP_PANEL_MIN_ROOM_PX = 90;
const TOP_PANEL_GAP_PX = 28; // its 16px offset from the node + 12px clear of the bar
let last_top_panel_room = null;
function fit_top_panel_room() {
    const panels = research_tree_element.querySelectorAll(".research_panel_top");
    const tallest = Math.max(0, ...Array.from(panels, panel => panel.offsetHeight));
    const room = Math.max(TOP_PANEL_MIN_ROOM_PX, tallest + TOP_PANEL_GAP_PX);
    if (room !== last_top_panel_room) {
        last_top_panel_room = room;
        research_tree_element.style.paddingTop = `${room}px`;
        // the nodes moved, but padding doesn't resize the content box, so the ResizeObserver stays quiet
        schedule_research_lines();
    }
}
