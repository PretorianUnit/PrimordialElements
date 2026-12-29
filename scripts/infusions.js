"use strict";

const infusions_list_element = document.getElementById("infusions_list");
const quintessence_text_element = document.getElementById("quintessence_text");
const quintessence_gain_element = document.getElementById("quintessence_gain");

const INFUSION_ICON_DIR = "assets/icons/infusions/";

// Quintessence/sec = (product of each rune's all-time best level) / this
const QUINTESSENCE_LEVEL_PRODUCT_DIVISOR = 1e5;

const INFUSIONS = {
    empower: {
        name: "Empower",
        icon: "empower.svg",
        base_cost: 1e3,
        get_per_level: () => 1.1,
        effect: "Power upgrades",
    },
    quicken: {
        name: "Quicken",
        icon: "quicken.svg",
        base_cost: 1.5e3,
        get_per_level: () => 1.1,
        effect: "ticks/sec",
    },
    expand: {
        name: "Expand",
        icon: "expand.svg",
        base_cost: 1.5e3,
        get_per_level: () => get_feat_expand_per_level(),
        effect: "max Core Essence",
    },
    recharge: {
        name: "Recharge",
        icon: "recharge.svg",
        base_cost: 2e3,
        get_per_level: () => 1.15,
        effect: "Core Essence gain",
    },
    etch: { // shown as "Focus"
        name: "Focus",
        icon: "focus.svg",
        requires_node: "origin",
        base_cost: 5e3,
        get_per_level: () => 1.25,
        effect: "rune exp",
    },
    extend: {
        name: "Extend",
        icon: "prolong.svg",
        is_unlocked: () => has_lord_reward("earth", 1),
        base_cost: 1e8,
        get_per_level: () => 1.1,
        effect: "Unleash duration",
    },
};

function is_infusion_available(id) {
    const {requires_node, is_unlocked} = INFUSIONS[id];
    return player.cataclysms > 0 && (!requires_node || is_node_active(requires_node)) && (!is_unlocked || is_unlocked());
}

function get_infusion_level(id) {
    return player.infusion_levels[id];
}

const INFUSION_COST_GROWTH = 2;

function get_infusion_cost(id) {
    const infusion = INFUSIONS[id];
    return infusion.base_cost * Math.pow(INFUSION_COST_GROWTH, get_infusion_level(id))
        / (has_remnant_upgrade("expand_3") ? get_defrag_multiplier() : 1);
}

function get_infusion_per_level(id) {
    const rune_multiplier = id === "quicken" ? get_air_quicken_multiplier() : id === "empower" ? get_earth_empower_multiplier() : 1;
    return 1 + (INFUSIONS[id].get_per_level() - 1) * rune_multiplier;
}

// bonus levels (Lord offerings, earth 200, air 300, Ascendancy, In Fusion) can be fractional; only bought levels set the cost
const get_flat_bonus_infusion_levels = id => get_offering_infusion_levels(id) + (id === "extend" ? get_earth_lv200_extend_levels() : 0)
    + (is_infusion_available(id) ? get_stabilisation_levels() + get_air_gust_infusion_levels(id) + get_ascendancy_infusion_levels() : 0);
// In Fusion's % applies to bought and flat bonus levels alike
const get_bonus_infusion_levels = id => get_flat_bonus_infusion_levels(id) + (is_infusion_available(id)
    ? (get_infusion_level(id) + get_flat_bonus_infusion_levels(id)) * (get_stabilisation_level_multiplier() - 1) : 0);

function get_infusion_multiplier(id) {
    return Math.pow(get_infusion_per_level(id), get_infusion_level(id) + get_bonus_infusion_levels(id));
}

const get_empower_power_upgrade_multiplier = () => get_infusion_multiplier("empower");
const get_infusion_speed_multiplier = () => get_infusion_multiplier("quicken");
const get_infusion_capacity_multiplier = () => get_infusion_multiplier("expand");
const get_focus_exp_multiplier = () => is_node_active("origin") ? get_infusion_multiplier("etch") : 1;
const get_recharge_core_multiplier = () => get_infusion_multiplier("recharge");
const get_extend_duration_multiplier = () => get_infusion_multiplier("extend");
const get_best_rune_level_product = () => Object.values(player.all_time_best.rune_levels).reduce((product, level) => product * level, 1);
const get_quintessence_per_sec = () => player.alignment
    ? get_best_rune_level_product() / QUINTESSENCE_LEVEL_PRODUCT_DIVISOR * get_quintessence_multiplier() : 0;
const get_quintessence_multiplier = () => get_learn_2_quintessence_multiplier() * get_feat_quintessence_multiplier()
    * get_remnant_quintessence_multiplier();

function quintessence_tick(dt) {
    const gained = get_quintessence_per_sec() * dt / 1000;
    player.quintessence += gained;
    player.total_quintessence += gained;
}

function buy_infusion(id) {
    const cost = get_infusion_cost(id);
    if (!is_infusion_available(id) || player.quintessence < cost) {
        return false;
    }
    player.quintessence -= cost;
    player.infusion_levels[id] += 1;
    return true;
}

function create_infusion_card(id) {
    const infusion = INFUSIONS[id];
    const element = document.createElement("div");
    element.className = "infusion";
    element.innerHTML =
        `<img class="infusion_image" src="${INFUSION_ICON_DIR}${infusion.icon}" alt="" draggable="false">` +
        `<div class="infusion_text"><p class="infusion_title"></p><p class="infusion_effect"></p><p class="infusion_effect infusion_scaling"></p></div>` +
        `<button class="infusion_buy"></button>`;
    const button = element.querySelector(".infusion_buy");
    set_buy_button(button, () => buy_infusion(id));
    return {
        id: id,
        title_element: element.querySelector(".infusion_title"),
        effect_element: element.querySelector(".infusion_effect"),
        scaling_element: element.querySelector(".infusion_scaling"),
        button: button,
        element: element,
    };
}

function render_infusion_cards(cards) {
    for (const card of cards) {
        const infusion = INFUSIONS[card.id];
        card.element.hidden = !is_infusion_available(card.id);
        if (card.element.hidden) {
            continue;
        }
        const cost = get_infusion_cost(card.id);
        const bonus_levels = get_bonus_infusion_levels(card.id);
        const bonus_text = bonus_levels > 0 ? ` + ${format_number(bonus_levels, 2)}` : "";
        set_text(card.title_element, `${infusion.name} [lvl ${format_number(get_infusion_level(card.id))}${bonus_text}]`);
        set_text(card.effect_element, `×${format_number(get_infusion_multiplier(card.id), 2)} ${infusion.effect}`);
        set_text(card.scaling_element, `[×${format_number(get_infusion_per_level(card.id), 2)} per level]`);
        set_text(card.button, format_number(Math.ceil(cost)));
        card.button.disabled = player.quintessence < cost;
    }
}

const get_quintessence_text = () => `${format_number(player.quintessence)} Quintessence`;

const QUINTESSENCE_RUNES = ["fire", "earth", "air", "water"];
function get_quintessence_gain_html() {
    const best = name => player.all_time_best.rune_levels[name];
    const cells = render_cell => QUINTESSENCE_RUNES.map(render_cell).join("");
    const now_cell = name => {
        const level = base_rune_level(name);
        const is_record = level > 0 && level >= best(name);
        return `<td${is_record ? ` class="is_record"` : ""}>${format_number(level)}</td>`;
    };
    const total_multiplier = get_quintessence_multiplier();
    const factors = QUINTESSENCE_RUNES.map(name => format_number(best(name))).join(" × ");
    const multiplier = total_multiplier > 1 ? ` × ${format_number(total_multiplier, 2)}` : "";
    return `<table class="quintessence_table">` +
        `<tr><th></th>${cells(name => `<td>${rune_icon(name)}</td>`)}</tr>` +
        `<tr><th>Now</th>${cells(now_cell)}</tr>` +
        `<tr><th>Best</th>${cells(name => `<td>${format_number(best(name))}</td>`)}</tr>` +
        `</table>` +
        `<p class="quintessence_formula">${factors} / ${QUINTESSENCE_LEVEL_PRODUCT_DIVISOR / 1e3}K${multiplier} =+${format_number(get_quintessence_per_sec(), 2)}/s</p>`;
}

const infusion_cards = Object.keys(INFUSIONS).map(create_infusion_card);
for (const card of infusion_cards) {
    infusions_list_element.appendChild(card.element);
}

const can_buy_infusion = id => is_infusion_available(id) && player.quintessence >= get_infusion_cost(id);

function buy_max_infusions() {
    const ids = Object.keys(INFUSIONS).filter(is_infusion_available);
    while (ids.length > 0) {
        const cheapest = ids.reduce((a, b) => get_infusion_cost(b) < get_infusion_cost(a) ? b : a);
        if (!buy_infusion(cheapest)) {
            return;
        }
    }
}
const infusions_buy_max_button = document.getElementById("infusions_buy_max");
infusions_buy_max_button.onclick = buy_max_infusions;

function infusions_render() {
    realm_button.classList.toggle("has_notification", is_core_section_shown && Object.keys(INFUSIONS).some(can_buy_infusion));
    if (!is_core_section_shown) {
        return;
    }
    set_html_if_changed(quintessence_gain_element, get_quintessence_gain_html());
    set_text(quintessence_text_element, get_quintessence_text());
    infusions_buy_max_button.disabled = !Object.keys(INFUSIONS).some(can_buy_infusion);
    render_infusion_cards(infusion_cards);
}
