"use strict";

const remnants_tab_button = document.getElementById("remnants_button");
const remnants_balance_element = document.getElementById("remnants_balance");
const remnants_columns_element = document.getElementById("remnants_columns");

const REMNANT_ROW_COSTS = [1, 5, 10, 20];
const LEARN_1_EXP_PERCENT_PER_CATACLYSM = 10;
const LEARN_2_QUINTESSENCE_PERCENT_PER_CATACLYSM = 5;
const LEARN_4_QUINTESSENCE_EXPONENT = 0.05;
const LEARN_4_QUINTESSENCE_DIVISOR = 2;
// get_current (optional) replaces the price once bought; get_description: in place of description, for one that changes
const REMNANT_SHOP = {
    expedite: {title: "EXPEDITE", items: [
        {id: "expedite_1", description: "Keep bought Upgrades on Compress", cost: REMNANT_ROW_COSTS[0]},
        {id: "expedite_2", description: "Keep half of bought Acceleration upgrades on Cataclysm", cost: REMNANT_ROW_COSTS[1]},
        {id: "expedite_3", description: "Keep 1 level of every rune on Cataclysm", cost: REMNANT_ROW_COSTS[2]},
        {id: "expedite_4", description: "Compress only resets Energy", cost: REMNANT_ROW_COSTS[3]},
    ]},
    automate: {title: "AUTOMATE", items: [
        {id: "automate_1", description: "Auto-buy toggles for Power and tick speed upgrades", cost: REMNANT_ROW_COSTS[0]},
        {id: "automate_2", description: "Auto-buy toggles for Crystals and Upgrades", cost: REMNANT_ROW_COSTS[1]},
        {id: "automate_3", get_description: () => `${is_touch_device ? "Tap AUTO next to a rune Active" : "Right-click a rune Active"} to auto-activate it ` +
            `(at most ${get_max_auto_actives() === 1 ? "one" : format_number(get_max_auto_actives())})`, cost: REMNANT_ROW_COSTS[2],
            get_current: get_auto_active_text},
        {id: "automate_4", description: "Toggle to auto-Unleash", cost: REMNANT_ROW_COSTS[3]},
    ]},
    expand: {title: "LEARN", items: [
        {id: "expand_1", description: `+${LEARN_1_EXP_PERCENT_PER_CATACLYSM}% rune exp gain per Cataclysm (all time)`, cost: REMNANT_ROW_COSTS[0],
            get_current: () => `Currently ×${format_number(get_learn_1_exp_multiplier(), 2)}`},
        {id: "expand_2", description: `+${LEARN_2_QUINTESSENCE_PERCENT_PER_CATACLYSM}% Quintessence gain per Cataclysm (all time)`, cost: REMNANT_ROW_COSTS[1],
            get_current: () => `Currently ×${format_number(get_learn_2_quintessence_multiplier(), 2)}`},
        {id: "expand_3", description: "Defragmentation also affects Infusion costs", cost: REMNANT_ROW_COSTS[2]},
        {id: "expand_4", description: "Rune exp bonus based on unspent Quintessence", cost: REMNANT_ROW_COSTS[3],
            hint: `×(1 + Quintessence^${LEARN_4_QUINTESSENCE_EXPONENT} / ${LEARN_4_QUINTESSENCE_DIVISOR})`,
            get_current: () => `Currently ×${format_number(get_learn_4_exp_multiplier(), 2)}`},
    ]},
};
const REMNANT_CAPSTONE = {id: "auto_cataclysm", description: "Unlock auto-CATACLYSM", cost: 100};
const REMNANT_ITEMS = Object.fromEntries([...Object.values(REMNANT_SHOP).flatMap(column => column.items), REMNANT_CAPSTONE].map(item => [item.id, item]));

function has_remnant_upgrade(id) {
    return player.remnant_upgrades.includes(id);
}

// REFINE: bought again and again, each level costing cost_growth times the last; max: the most levels, if any
const REMNANT_REBUYABLES = {
    auto_targets: {description: "+1 max auto-activated rune", base_cost: 100, cost_growth: 5, is_shown: () => has_auto_active(),
        get_current: () => `Currently ${format_number(get_max_auto_actives())}`},
    auto_groups: {description: "+1 auto-activation group", base_cost: 1000, cost_growth: 10, max: AUTO_CAST_GROUP_COUNT,
        is_shown: () => has_auto_active(), hint: AUTO_CAST_MODES_HINT,
        get_current: () => `Currently ${format_number(get_remnant_level("auto_groups"))}/${AUTO_CAST_GROUP_COUNT}`},
    quintessence: {description: "×2 Quintessence gain", base_cost: 1000, cost_growth: 100,
        get_current: () => `Currently ×${format_number(get_remnant_quintessence_multiplier())}`},
};

const get_remnant_level = id => player.remnant_levels[id];
const get_remnant_quintessence_multiplier = () => 2 ** get_remnant_level("quintessence");
const get_rebuyable_cost = id => REMNANT_REBUYABLES[id].base_cost * REMNANT_REBUYABLES[id].cost_growth ** get_remnant_level(id);
const is_rebuyable_maxed = id => get_remnant_level(id) >= (REMNANT_REBUYABLES[id].max ?? Infinity);
const is_refine_unlocked = () => has_remnant_upgrade("auto_cataclysm");
const can_buy_rebuyable = id => is_refine_unlocked() && (REMNANT_REBUYABLES[id].is_shown?.() ?? true) && !is_rebuyable_maxed(id)
    && player.realm_remnants >= get_rebuyable_cost(id);

function buy_rebuyable(id) {
    if (!can_buy_rebuyable(id)) {
        return;
    }
    player.realm_remnants -= get_rebuyable_cost(id);
    player.remnant_levels[id] += 1;
}

function get_learn_1_exp_multiplier() {
    return has_remnant_upgrade("expand_1") ? 1 + LEARN_1_EXP_PERCENT_PER_CATACLYSM / 100 * get_effective_cataclysms() : 1;
}

function get_learn_2_quintessence_multiplier() {
    return has_remnant_upgrade("expand_2") ? 1 + LEARN_2_QUINTESSENCE_PERCENT_PER_CATACLYSM / 100 * get_effective_cataclysms() : 1;
}

function get_learn_4_exp_multiplier() {
    return has_remnant_upgrade("expand_4") ? 1 + Math.pow(player.quintessence, LEARN_4_QUINTESSENCE_EXPONENT) / LEARN_4_QUINTESSENCE_DIVISOR : 1;
}

function get_auto_active_text() {
    const effects = get_auto_active_ids().map(get_rune_effect_by_id).filter(Boolean);
    const max = get_max_auto_actives();
    if (max > 1) {
        return `Currently: auto-activating ${effects.length}/${max}`;
    }
    if (effects.length === 0) {
        return "Currently: not selected";
    }
    const [effect] = effects;
    const group = get_auto_active_group(effect.id);
    return `Currently: ${capitalize(effect.rune_name)}[${effect.unlock_level}]${group ? ` (Group ${group})` : ""}`;
}

function can_buy_remnant_upgrade(id) {
    return !has_remnant_upgrade(id) && player.realm_remnants >= REMNANT_ITEMS[id].cost;
}

function buy_remnant_upgrade(id) {
    if (!can_buy_remnant_upgrade(id)) {
        return;
    }
    player.realm_remnants -= REMNANT_ITEMS[id].cost;
    player.remnant_upgrades.push(id);
}

const remnant_cards = {};
const remnant_card_parts = {};

function create_remnant_card_element(item, parent, cost_html, buy) {
    const card = document.createElement("div");
    card.className = "upgrade remnant_upgrade";
    card.innerHTML =
        `<p class="upgrade_description">${item.description ?? ""}</p>` +
        `<div class="upgrade_cost"><p>${cost_html}</p></div>` +
        `<p class="upgrade_effect"></p>` +
        (item.hint ? `<span class="hover_hint">${item.hint}</span>` : "");
    card.onclick = buy;
    parent.appendChild(card);
    return card;
}

function create_remnant_card(item, parent) {
    const card = create_remnant_card_element(item, parent, realm_remnant_amount(format_number(item.cost)), () => buy_remnant_upgrade(item.id));
    remnant_cards[item.id] = card;
    remnant_card_parts[item.id] = {effect_element: card.querySelector(".upgrade_effect"), description_element: card.querySelector(".upgrade_description")};
    return card;
}

for (const column of Object.values(REMNANT_SHOP)) {
    const column_element = document.createElement("div");
    column_element.className = "remnants_column";
    column_element.innerHTML = `<p class="remnants_column_title">${column.title}</p>`;
    for (const item of column.items) {
        create_remnant_card(item, column_element);
    }
    remnants_columns_element.appendChild(column_element);
}
create_remnant_card(REMNANT_CAPSTONE, document.getElementById("remnants_container")).classList.add("remnant_capstone");

const refine_element = document.createElement("div");
refine_element.id = "remnants_refine";
refine_element.innerHTML = `<p class="remnants_column_title">REFINE</p><div id="remnants_refine_cards"></div>`;
document.getElementById("remnants_container").appendChild(refine_element);
const rebuyable_cards = Object.fromEntries(Object.entries(REMNANT_REBUYABLES).map(([id, item]) => {
    const card = create_remnant_card_element(item, refine_element.lastElementChild, "", () => buy_rebuyable(id));
    return [id, {card, cost_element: card.querySelector(".upgrade_cost > p"), effect_element: card.querySelector(".upgrade_effect")}];
}));

function render_rebuyables() {
    refine_element.hidden = !is_refine_unlocked();
    if (refine_element.hidden) {
        return;
    }
    for (const [id, {card, cost_element, effect_element}] of Object.entries(rebuyable_cards)) {
        card.hidden = !(REMNANT_REBUYABLES[id].is_shown?.() ?? true);
        if (card.hidden) {
            continue;
        }
        const is_maxed = is_rebuyable_maxed(id);
        set_html_if_changed(cost_element, is_maxed ? "MAX" : realm_remnant_amount(format_number(get_rebuyable_cost(id))));
        set_text(effect_element, get_remnant_level(id) > 0 ? REMNANT_REBUYABLES[id].get_current() : "");
        card.classList.toggle("upgrade_bought", is_maxed);
        card.classList.toggle("object_clickable", can_buy_rebuyable(id));
        card.classList.toggle("object_non_clickabale", !is_maxed && !can_buy_rebuyable(id));
    }
}

let is_remnants_tab_shown = player.cataclysms > 0;
if (!is_remnants_tab_shown) {
    hide_element(remnants_tab_button);
}

// is_engine: in the Engine area, so AUTO ALL switches it
const are_speed_upgrades_unlocked = () => player.unlocked_goals.includes("go002");
const AUTO_BUY_TOGGLES = {
    power: {is_engine: true, is_available: () => has_remnant_upgrade("automate_1")},
    max_speed: {is_engine: true, is_available: () => has_remnant_upgrade("automate_1") && are_speed_upgrades_unlocked()},
    min_speed: {is_engine: true, is_available: () => has_remnant_upgrade("automate_1") && are_speed_upgrades_unlocked()},
    crystals: {is_engine: true, is_available: () => has_remnant_upgrade("automate_2") && player.unlocked_goals.includes("go001")},
    upgrades: {is_engine: false, is_available: () => has_remnant_upgrade("automate_2")},
};
const is_auto_buying = key => player.auto_buy[key] && AUTO_BUY_TOGGLES[key].is_available();

function show_auto_buy_toggle(toggle, is_shown) {
    toggle.is_shown = is_shown;
    if (is_shown) {
        toggle.element.style.display = "";
        fade_in(toggle.element);
    }
    else {
        toggle.element.style.display = "none";
        hide_element(toggle.element);
    }
}

for (const [key, toggle] of Object.entries(AUTO_BUY_TOGGLES)) {
    toggle.element = document.getElementById(`${key}_auto_buy_toggle`);
    const checkbox = document.getElementById(`${key}_auto_buy_checkbox`);
    toggle.checkbox = checkbox;
    checkbox.checked = player.auto_buy[key];
    checkbox.onchange = () => { player.auto_buy[key] = checkbox.checked; };
    toggle.is_shown = toggle.is_available();
    if (!toggle.is_shown) {
        show_auto_buy_toggle(toggle, false);
    }
}

const available_auto_buy_toggles = () => Object.entries(AUTO_BUY_TOGGLES).filter(([key, toggle]) => toggle.is_engine && toggle.is_available());
const all_auto_buy_toggle = {
    element: document.getElementById("all_auto_buy_toggle"),
    checkbox: document.getElementById("all_auto_buy_checkbox"),
    is_available: () => available_auto_buy_toggles().length > 0,
};
all_auto_buy_toggle.checkbox.onchange = () => {
    for (const [key, toggle] of available_auto_buy_toggles()) {
        player.auto_buy[key] = all_auto_buy_toggle.checkbox.checked;
        toggle.checkbox.checked = all_auto_buy_toggle.checkbox.checked;
    }
};
all_auto_buy_toggle.is_shown = all_auto_buy_toggle.is_available();
if (!all_auto_buy_toggle.is_shown) {
    show_auto_buy_toggle(all_auto_buy_toggle, false);
}

function auto_buy_speed_upgrades() {
    const options = [];
    if (is_auto_buying("max_speed")) {
        options.push({get_cost: get_max_speed_upgrade_cost, buy: buy_max_speed_upgrade});
    }
    if (is_auto_buying("min_speed")) {
        options.push({get_cost: get_min_speed_upgrade_cost, buy: buy_min_speed_upgrade});
    }
    while (options.length > 0) {
        const cheapest = options.reduce((a, b) => b.get_cost().lt(a.get_cost()) ? b : a);
        if (player.energy.lt(cheapest.get_cost())) {
            return;
        }
        cheapest.buy();
    }
}

// during offline replay only once a game second, not every tick: it runs millions of ticks
const AUTO_BUY_UPGRADES_INTERVAL_MS = 1000;
let last_auto_buy_upgrades_at = 0;

function auto_buy_upgrades() {
    const now = now_ms();
    if (is_catching_up && Math.abs(now - last_auto_buy_upgrades_at) < AUTO_BUY_UPGRADES_INTERVAL_MS) {
        return;
    }
    last_auto_buy_upgrades_at = now;
    const bought = new Set(player.bought_upgrades);
    let has_bought = false;
    for (const id of Object.keys(currently_unlockable_upgrades)) {
        if (!bought.has(id) && buy_upgrade_by_id(id, false)) {
            has_bought = true;
        }
    }
    if (has_bought) {
        draw_upgrades();
    }
}

const AUTO_BUY_SETTLE_ROUNDS = 4;

// rarer buys first: Power auto-buy would otherwise spend every bit of Energy. Upgrades come first of all, as soon as
// they're affordable; nothing waits for one that isn't yet
function remnants_tick() {
    if (is_auto_buying("upgrades")) {
        auto_buy_upgrades();
    }
    auto_buy_speed_upgrades();
    // Power lowers the crystal price (Actuation): repeat until neither buys, or each tick ends with crystals newly affordable
    for (let round = 0; round < AUTO_BUY_SETTLE_ROUNDS; round++) {
        const crystals_before = player.crystals_bought;
        const power_before = player.increments_bought;
        if (is_auto_buying("crystals")) {
            buy_max_crystals();
        }
        if (is_auto_buying("power")) {
            buy_max_power_upgrades();
        }
        if (player.crystals_bought === crystals_before && player.increments_bought === power_before) {
            break;
        }
    }
}

function remnants_render() {
    if (!is_remnants_tab_shown && player.cataclysms > 0) {
        is_remnants_tab_shown = true;
        fade_in(remnants_tab_button);
    }
    for (const toggle of [...Object.values(AUTO_BUY_TOGGLES), all_auto_buy_toggle]) {
        const is_available = toggle.is_available();
        if (is_available !== toggle.is_shown) {
            show_auto_buy_toggle(toggle, is_available);
        }
    }
    const available = available_auto_buy_toggles();
    all_auto_buy_toggle.checkbox.checked = available.length > 0 && available.every(([key]) => player.auto_buy[key]);
    const is_open = main_tabs_manager.current_tab === "remnants_button";
    // a re-buyable by level, so each newly affordable level notifies again
    const affordable = [...Object.keys(REMNANT_ITEMS).filter(can_buy_remnant_upgrade),
        ...Object.keys(REMNANT_REBUYABLES).filter(can_buy_rebuyable).map(id => `${id}_${get_remnant_level(id)}`)];
    player.seen_affordable_remnants = is_open ? affordable : player.seen_affordable_remnants.filter(id => affordable.includes(id));
    const has_new_affordable = affordable.some(id => !player.seen_affordable_remnants.includes(id));
    remnants_tab_button.classList.toggle("has_notification", is_remnants_tab_shown && has_new_affordable);
    if (!is_open) {
        return;
    }
    set_html_if_changed(remnants_balance_element, realm_remnant_amount(format_number(player.realm_remnants)));
    render_rebuyables();
    for (const [id, card] of Object.entries(remnant_cards)) {
        const parts = remnant_card_parts[id];
        const is_bought = has_remnant_upgrade(id);
        const {get_current, get_description} = REMNANT_ITEMS[id];
        if (get_description) {
            set_text(parts.description_element, get_description());
        }
        set_text(parts.effect_element, is_bought && get_current ? get_current() : "");
        card.classList.toggle("upgrade_bought", is_bought);
        card.classList.toggle("object_clickable", !is_bought && can_buy_remnant_upgrade(id));
        card.classList.toggle("object_non_clickabale", !is_bought && !can_buy_remnant_upgrade(id));
    }
}
