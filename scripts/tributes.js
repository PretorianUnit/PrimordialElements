"use strict";

const tributes_column_element = document.getElementById("tributes_column");

const TRIBUTE_REQUIREMENTS = [1e3, 500, 1e5, 1e9, 1e11, 1e4];
const TRIBUTE_CURRENCIES = ["energy", "rune_exp", "rune_exp", "energy", "energy", "minor_exp"];
const TRIBUTE_6_INDEX = 5; // hidden until it has a source again
const TRIBUTE_CHARGE_PER_SEC = 0.1;
const TRIBUTE_DECRYPT_MS = 2000;
// defined before TRIBUTE_REWARDS, which uses them while this file loads
const TRIBUTE_3_FIRE_CORE_PERCENT_PER_LEVEL = 1;
const TRIBUTE_3_WATER_CAPACITY_PERCENT_EXPONENT = 1.2;
const TRIBUTE_3_EARTH_REVERB_PER_LEVEL = 0.01;
const TRIBUTE_3_AIR_COOLDOWN_PER_LEVEL = 0.99;
const TRIBUTE_1_FIRE_CORE_PER_SEC = 10;
const TRIBUTE_1_FIRE_POWER_CORE_RATE_DIVISOR = 20;
const TRIBUTE_1_FIRE_POWER_EXPONENT = 0.8;
const TRIBUTE_1_WATER_CAPACITY_MULTIPLIER = 2;
const TRIBUTE_1_WATER_POWER_CAPACITY_DIVISOR = 1e5;
const TRIBUTE_1_WATER_POWER_EXPONENT = 0.6;
const TRIBUTE_1_EARTH_CRYSTAL_MULTIPLIER = 1.1;
const TRIBUTE_1_EARTH_POWER_CRYSTAL_DIVISOR = 50;
const TRIBUTE_1_AIR_TICK_CAP_MULTIPLIER = 1.5;
const TRIBUTE_1_AIR_POWER_PER_MAX_SPEED = 30;
const TRIBUTE_1_TEXTS = {
    air: {bonus: `×${TRIBUTE_1_AIR_TICK_CAP_MULTIPLIER} max ticks/sec`, scaling: `×√(1 + max ticks/sec / ${TRIBUTE_1_AIR_POWER_PER_MAX_SPEED})`},
    fire: {bonus: `+${TRIBUTE_1_FIRE_CORE_PER_SEC} Core Essence/sec`, scaling: `×(1 + (Core Essence/sec / ${TRIBUTE_1_FIRE_POWER_CORE_RATE_DIVISOR})^${TRIBUTE_1_FIRE_POWER_EXPONENT})`},
    earth: {bonus: `×${TRIBUTE_1_EARTH_CRYSTAL_MULTIPLIER} crystals`, scaling: `×√(1 + crystals / ${TRIBUTE_1_EARTH_POWER_CRYSTAL_DIVISOR})`},
    water: {bonus: `×${TRIBUTE_1_WATER_CAPACITY_MULTIPLIER} max Core Essence`, scaling: `×(1 + max Core Essence / ${format_number(TRIBUTE_1_WATER_POWER_CAPACITY_DIVISOR)})^${TRIBUTE_1_WATER_POWER_EXPONENT}`},
};
const TRIBUTE_4_TEXT = "Unlock 3 new upgrades";
// the locked previews; complete ones show live values (tributes_render)
const TRIBUTE_REWARDS = Object.fromEntries(Object.entries(TRIBUTE_1_TEXTS).map(([alignment, texts]) =>
    [alignment, [`${texts.bonus}<br>Power ${texts.scaling}`, null, tribute_3_text(alignment), TRIBUTE_4_TEXT, tribute_5_text(alignment), "TBD"]]));

// Tribute 2 follows Extension, so it is read live
function get_tribute_reward_text(alignment, index) {
    return index === 1 ? tribute_2_text(alignment) : TRIBUTE_REWARDS[alignment][index];
}

function tribute_2_text(alignment) {
    return `×${format_number(get_tribute_2_exp_value())} ${rune_icon(alignment)} exp gain`;
}

function tribute_5_text(alignment) {
    switch (alignment) {
        case "fire":
            return "Boosts all Essence unleashed based on rune activations, all time and this Cataclysm";
        case "water":
            return "Unleashed Essence drains slower the bigger your Core";
        case "earth":
            return "Unleashed Essence drains slower with more Power upgrades";
        case "air":
            return "Boosts all Essence unleashed based on ticks/sec";
    }
    return "";
}

function tribute_3_text(alignment) {
    const icon = rune_icon(alignment);
    switch (alignment) {
        case "fire":
            return `+[${TRIBUTE_3_FIRE_CORE_PERCENT_PER_LEVEL}% × ${icon}] Core Essence gain`;
        case "water":
            return `+[${icon}^${TRIBUTE_3_WATER_CAPACITY_PERCENT_EXPONENT}]% max Core Essence`;
        case "earth":
            return `Reverb bonus +[${TRIBUTE_3_EARTH_REVERB_PER_LEVEL} × ${icon}]`;
        case "air":
            return `Rune Active cooldowns ×${TRIBUTE_3_AIR_COOLDOWN_PER_LEVEL}^${icon}`;
    }
    return "";
}

let held_tribute_index = null;

function is_tribute_complete(index) {
    return player.tributes[index] >= TRIBUTE_REQUIREMENTS[index] || index < (player.tributes_unlocked[player.alignment] ?? 0);
}

const is_tribute_6_available = () => false;
const get_tribute_count = () => is_tribute_6_available() ? TRIBUTE_REQUIREMENTS.length : TRIBUTE_6_INDEX;

// tributes complete in order, so the open index is how many this alignment has done
function record_unlocked_tributes() {
    if (!player.alignment) {
        return;
    }
    const completed = get_open_tribute_index() ?? get_tribute_count();
    player.tributes_unlocked[player.alignment] = Math.max(player.tributes_unlocked[player.alignment], completed);
}

function get_open_tribute_index() {
    const index = TRIBUTE_REQUIREMENTS.slice(0, get_tribute_count()).findIndex((requirement, i) => !is_tribute_complete(i));
    return index === -1 ? null : index;
}

// Knowledge row 3: playing an element, one Tribute of the element its tube crosses from works too, on top of your own
const TRIBUTE_BORROW = {
    fire: {from: "air", node: "fire_3"},
    earth: {from: "water", node: "earth_3"},
    air: {from: "fire", node: "air_3"},
    water: {from: "earth", node: "water_3"},
};
const BORROWABLE_TRIBUTE_INDICES = [1, 2, 4]; // Tributes 2, 3 and 5

const can_borrow_tribute = alignment => Boolean(TRIBUTE_BORROW[alignment]) && is_node_researched(TRIBUTE_BORROW[alignment].node);

// {alignment, index} of the one in effect this run, or null; picked only between Cataclysms (the alignment dialog)
function get_borrowed_tribute() {
    const index = player.borrowed_tributes[player.alignment];
    // in a Lord's realm, the other element's Tribute is off with the rest of it
    if (player.lord_realm || !can_borrow_tribute(player.alignment) || !BORROWABLE_TRIBUTE_INDICES.includes(index)) {
        return null;
    }
    return {alignment: TRIBUTE_BORROW[player.alignment].from, index};
}

function is_tribute_borrowed(alignment, index) {
    const borrowed = get_borrowed_tribute();
    return borrowed !== null && borrowed.alignment === alignment && borrowed.index === index;
}

// index is 0-based
function has_tribute_reward(alignment, index) {
    return (player.alignment === alignment && is_tribute_complete(index)) || is_tribute_borrowed(alignment, index);
}

function get_tribute_tick_cap_multiplier() {
    return has_tribute_reward("air", 0) ? TRIBUTE_1_AIR_TICK_CAP_MULTIPLIER : 1;
}

function get_tribute_capacity_multiplier() {
    return has_tribute_reward("water", 0) ? TRIBUTE_1_WATER_CAPACITY_MULTIPLIER : 1;
}

function get_tribute_crystal_multiplier() {
    return has_tribute_reward("earth", 0) ? TRIBUTE_1_EARTH_CRYSTAL_MULTIPLIER : 1;
}

function get_tribute_1_core_per_sec() {
    return has_tribute_reward("fire", 0) ? TRIBUTE_1_FIRE_CORE_PER_SEC : 0;
}

const get_tribute_2_exp_value = () => Math.pow(TRIBUTE_EXP_MULTIPLIER, is_node_active("apex") ? EXTENSION_TRIBUTE_2_POWER : 1);

function get_tribute_exp_multiplier(rune_name) {
    return has_tribute_reward(rune_name, 1) ? get_tribute_2_exp_value() : 1;
}

function get_tribute_1_power_multiplier() {
    if (!player.alignment || !is_tribute_complete(0)) {
        return 1;
    }
    switch (player.alignment) {
        case "fire":
            // uncapped: a full core keeps its bonus instead of dropping to ×1
            return 1 + Math.pow(get_core_uncapped_rate() / TRIBUTE_1_FIRE_POWER_CORE_RATE_DIVISOR, TRIBUTE_1_FIRE_POWER_EXPONENT);
        case "water":
            return Math.pow(1 + get_core_capacity() / TRIBUTE_1_WATER_POWER_CAPACITY_DIVISOR, TRIBUTE_1_WATER_POWER_EXPONENT);
        case "earth":
            return Math.sqrt(1 + get_total_crystals() / TRIBUTE_1_EARTH_POWER_CRYSTAL_DIVISOR);
        case "air":
            return Math.sqrt(1 + get_powered_max_speed() / TRIBUTE_1_AIR_POWER_PER_MAX_SPEED);
    }
    return 1;
}

const get_tribute_3_core_multiplier = () => has_tribute_reward("fire", 2) ? 1 + TRIBUTE_3_FIRE_CORE_PERCENT_PER_LEVEL / 100 * rune_level("fire") : 1;
const get_tribute_3_capacity_multiplier = () => has_tribute_reward("water", 2) ? 1 + Math.pow(rune_level("water"), TRIBUTE_3_WATER_CAPACITY_PERCENT_EXPONENT) / 100 : 1;
const get_tribute_3_reverb_per_crystal = () => has_tribute_reward("earth", 2) ? TRIBUTE_3_EARTH_REVERB_PER_LEVEL * rune_level("earth") : 0;
const get_tribute_3_cooldown_multiplier = () => has_tribute_reward("air", 2) ? Math.pow(TRIBUTE_3_AIR_COOLDOWN_PER_LEVEL, rune_level("air")) : 1;

function get_tribute_core_per_sec() {
    return get_tribute_1_core_per_sec();
}

function reset_tributes() {
    player.tributes = TRIBUTE_REQUIREMENTS.map(() => 0);
}

function tributes_tick(dt) {
    record_unlocked_tributes();
    if (held_tribute_index === null || held_tribute_index !== get_open_tribute_index()) {
        return;
    }
    const index = held_tribute_index;
    const remaining = TRIBUTE_REQUIREMENTS[index] - player.tributes[index];
    const share = TRIBUTE_CHARGE_PER_SEC * dt / 1000;
    let amount;
    if (TRIBUTE_CURRENCIES[index] === "rune_exp") {
        const rune = all_runes[player.alignment];
        if (!rune) {
            return;
        }
        amount = Math.min(rune.get_total_exp() * share, remaining);
        rune.remove_exp(amount);
    }
    else if (TRIBUTE_CURRENCIES[index] === "minor_exp") {
        if (!is_minor_unlocked(player.alignment)) {
            return;
        }
        amount = Math.min(get_minor_total_exp(player.alignment) * share, remaining);
        remove_minor_exp(player.alignment, amount);
    }
    else {
        amount = Decimal.min(player.energy.mul(share), remaining).toNumber(); // tribute progress stays a Number: capped by its requirement
        spend_energy(amount);
    }
    player.tributes[index] += amount;
    if (amount >= remaining) {
        player.tributes[index] = TRIBUTE_REQUIREMENTS[index]; // exact, so float rounding can't leave it a hair short
    }
}

function get_tribute_currency_name(index) {
    switch (TRIBUTE_CURRENCIES[index]) {
        case "rune_exp":
            return `${rune_icon(player.alignment ?? "fire")} exp`;
        case "minor_exp":
            return `${capitalize(player.alignment ?? "fire")} Minor exp`;
    }
    return "Energy";
}

const tribute_cards = TRIBUTE_REQUIREMENTS.map((requirement, index) => {
    const element = document.createElement("div");
    element.className = "tribute";
    element.innerHTML =
        `<span class="tribute_fill"></span>` +
        `<p class="tribute_title">Tribute ${index + 1}</p>` +
        `<p class="tribute_progress"></p>` +
        `<p class="tribute_reward"></p>` +
        `<span class="hover_hint"></span>`;
    element.addEventListener("mousedown", () => { held_tribute_index = index; });
    element.addEventListener("touchstart", () => { held_tribute_index = index; });
    for (const event_name of ["mouseup", "mouseleave", "touchend", "touchcancel"]) {
        element.addEventListener(event_name, () => { held_tribute_index = null; });
    }
    element.addEventListener("animationend", event => {
        if (event.animationName === "tribute_complete_trace") {
            element.classList.remove("just_completed");
        }
    });
    tributes_column_element.appendChild(element);
    return {
        element: element,
        was_complete: null, // null until the first render, so a save loaded with it done doesn't play the trace
        fill_element: element.querySelector(".tribute_fill"),
        progress_element: element.querySelector(".tribute_progress"),
        reward_element: element.querySelector(".tribute_reward"),
        hint_element: element.querySelector(".hover_hint"),
        last_hint: null,
        last_progress: null,
        reward_key: null,
    };
});

// the borrowed Tribute (Knowledge row 3): under the others, complete from the start, never poured
const borrowed_tribute_card = (() => {
    const element = document.createElement("div");
    element.className = "tribute is_complete has_scaling_hint tribute_borrowed";
    element.hidden = true;
    element.innerHTML = `<p class="tribute_title"></p><p class="tribute_progress">Borrowed</p><p class="tribute_reward"></p><span class="hover_hint"></span>`;
    tributes_column_element.appendChild(element);
    return {
        element: element,
        title_element: element.querySelector(".tribute_title"),
        reward_element: element.querySelector(".tribute_reward"),
        hint_element: element.querySelector(".hover_hint"),
    };
})();

function get_tribute_live_text(alignment, index) {
    switch (index) {
        case 1:
            return tribute_2_text(alignment);
        case 2:
            return get_tribute_3_live_text(alignment);
        case 4:
            return get_tribute_5_live_text(alignment);
    }
    return "";
}

function get_tribute_scaling_hint(alignment, index) {
    switch (index) {
        case 2:
            return tribute_3_text(alignment);
        case 4:
            return get_tribute_5_hint(alignment);
    }
    return is_node_active("apex")
        ? `×${TRIBUTE_EXP_MULTIPLIER}^${EXTENSION_TRIBUTE_2_POWER} [Extension] ${rune_icon(alignment)} exp gain`
        : tribute_2_text(alignment);
}

function render_borrowed_tribute() {
    const borrowed = get_borrowed_tribute();
    const card = borrowed_tribute_card;
    card.element.hidden = !borrowed;
    if (!borrowed) {
        return;
    }
    card.element.style.setProperty("--core_bright", RESEARCH_COLOURS[borrowed.alignment]);
    set_html_if_changed(card.title_element, `${alignment_small_icon(borrowed.alignment)} Tribute ${borrowed.index + 1}`);
    set_html_if_changed(card.reward_element, "Reward: " + get_tribute_live_text(borrowed.alignment, borrowed.index));
    set_html_if_changed(card.hint_element, get_tribute_scaling_hint(borrowed.alignment, borrowed.index));
}

function get_tribute_3_live_text(alignment = player.alignment ?? "fire") {
    switch (alignment) {
        case "fire":
            return `×${format_number(get_tribute_3_core_multiplier(), 2)} Core Essence gain`;
        case "water":
            return `×${format_number(get_tribute_3_capacity_multiplier(), 2)} max Core Essence`;
        case "earth":
            return `Reverb bonus +${format_number(get_tribute_3_reverb_per_crystal(), 2)}`;
        case "air":
            return `Rune Active cooldowns ×${format_number(get_tribute_3_cooldown_multiplier(), 3)}`;
    }
}

function get_tribute_5_live_text(alignment = player.alignment ?? "fire") {
    if (alignment === "fire") {
        return `×${format_number(get_fire_tribute_5_multiplier(), 2)} Essence unleashed`;
    }
    if (alignment === "air") {
        return `×${format_number(get_air_tribute_5_multiplier(), 2)} Essence unleashed`;
    }
    return `×${format_number(TRIBUTE_5_DURATION_FACTORS[alignment](), 2)} Unleash duration`;
}

function get_tribute_5_hint(alignment = player.alignment ?? "fire") {
    if (alignment === "fire") {
        return get_fire_tribute_5_formula();
    }
    if (alignment === "air") {
        return `Essence unleashed ${AIR_TRIBUTE_5_FORMULA}`;
    }
    return `Unleash duration ${TRIBUTE_5_DURATION_FORMULAS[alignment]}`;
}

function tributes_render() {
    if (!is_core_section_shown) {
        return;
    }
    render_borrowed_tribute();
    const open_index = get_open_tribute_index();
    const rewards_alignment = TRIBUTE_REWARDS[player.alignment] ? player.alignment : "fire";
    tribute_cards.forEach((card, index) => {
        card.element.hidden = index >= get_tribute_count();
        if (card.element.hidden) {
            return;
        }
        const requirement = TRIBUTE_REQUIREMENTS[index];
        const complete = is_tribute_complete(index);
        card.element.classList.toggle("is_complete", complete);
        const just_completed = complete && card.was_complete === false;
        if (just_completed) {
            card.element.classList.add("just_completed");
        }
        card.was_complete = complete;
        card.element.classList.toggle("is_open", index === open_index);
        card.element.classList.toggle("is_locked", !complete && index !== open_index);
        card.element.classList.toggle("is_held", index === open_index && held_tribute_index === index);
        // a tribute unlocked in an earlier Cataclysm is complete with nothing poured this time
        const fill = complete ? 1 : Math.min(1, player.tributes[index] / requirement);
        card.fill_element.style.width = (fill * 100).toFixed(2) + "%";
        // only rewritten on a change, since innerHTML reads back differently
        const progress = complete ? "Complete" : `${format_number(player.tributes[index])}/${format_number(requirement)} ${get_tribute_currency_name(index)}`;
        if (card.last_progress !== progress) {
            card.last_progress = progress;
            card.progress_element.innerHTML = progress;
        }
        const tribute_1_texts = TRIBUTE_1_TEXTS[player.alignment] ?? TRIBUTE_1_TEXTS.fire;
        const is_live_tribute_1 = complete && index === 0;
        const is_live_tribute_3 = complete && index === 2;
        const is_live_tribute_5 = complete && index === 4;
        card.element.classList.toggle("has_scaling_hint", is_live_tribute_1 || is_live_tribute_3 || is_live_tribute_5);
        const hint = is_live_tribute_1
            ? `Power ${tribute_1_texts.scaling}`
            : is_live_tribute_3
            ? tribute_3_text(player.alignment ?? "fire")
            : is_live_tribute_5
            ? get_tribute_5_hint()
            : `Hold to pour<br>Pours ${TRIBUTE_CHARGE_PER_SEC * 100}% of your current ${get_tribute_currency_name(index)} per second`;
        if (card.last_hint !== hint) {
            card.last_hint = hint;
            card.hint_element.innerHTML = hint;
        }
        // redrawn only on a change, or the scramble would re-roll every frame
        const live_text = is_live_tribute_1 ? `${tribute_1_texts.bonus}<br>Power ×${format_number(get_tribute_1_power_multiplier(), 2)}`
            : complete && index === 1 ? tribute_2_text(player.alignment ?? "fire")
            : is_live_tribute_3 ? get_tribute_3_live_text()
            : is_live_tribute_5 ? get_tribute_5_live_text() : "";
        const reward_key = `${player.alignment}|${complete}|${live_text}`;
        const reward = live_text || get_tribute_reward_text(rewards_alignment, index);
        const dictionary = player.alignment ?? "default";
        if (just_completed) {
            // live values hold still until the decrypt finishes
            card.reward_key = reward_key;
            card.decrypting_until = now_ms() + TRIBUTE_DECRYPT_MS;
            card.reward_element.innerHTML = "Reward: <span></span>";
            show_decrypted(card.reward_element.lastChild, encrypt_html(reward, dictionary), reward, TRIBUTE_DECRYPT_MS);
        }
        else if (card.reward_key !== reward_key && !(now_ms() < card.decrypting_until)) {
            card.reward_key = reward_key;
            card.reward_element.innerHTML = "Reward: " + (complete ? reward : cipher_html(encrypt_html(reward, dictionary)));
        }
    });
}
