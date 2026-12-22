"use strict";

const FEAT_ICON_DIR = "assets/feats/";
const FEAT_EXP_MULTIPLIER = 2;

const feats_grid_element = document.getElementById("feats_grid");
const secret_feats_grid_element = document.getElementById("secret_feats_grid");
const feats_views_element = document.getElementById("feats_views");
const feats_view_main_button = document.getElementById("feats_view_main");
const feats_view_secret_button = document.getElementById("feats_view_secret");

// leaving an alignment always earns its first shard, so owning one means it was done
function cataclysm_feat(title, alignment, icon) {
    return {
        title: title,
        icon: icon,
        condition_html: `Cataclysm while in ${alignment_small_icon(alignment)} realm`,
        is_met: () => player.elemental_shards[alignment] >= 1,
        reward_parts: ["×2", "exp"],
        exp_rune: alignment,
    };
}

const SWEET_MEMORIES_PERCENT_PER_ORDER = 5;
const PYRAMID_SCHEME_SHARDS = 100;
const SELF_CONTROL_FREE_CRYSTALS = 5;
const SELF_CONTROL_FREE_POWER_UPGRADES = 5;
const BLINK_CATACLYSM_MS = 1000;
const BLINK_BASE_REMNANTS = 1;
const LONG_SHLONG_DAYS = 100;
const LONG_SHLONG_DURATION_PERCENT = 10;
const TOUCH_GRASS_HOURS = 8;
const TOUCH_GRASS_PERCENT_PER_DOUBLING = 25; // +25% at 1 day, +50% at 3, +75% at 7
const MINORS_FEAT_EXP_PERCENT = 25;
const SEE_SOMETHING_CHALLENGES = 10;
const SEE_SOMETHING_QUINTESSENCE_PERCENT = 10;
const EXPAND_BASE_PER_LEVEL = 1.3; // here, not infusions.js: that loads after this
const NO_DIRTY_JOKE_EXPAND_PER_LEVEL = 1.33;
const INDECISIVE_SWITCHES = 4;
const INDECISIVE_WINDOW_S = 200;
const SAW_ALL_OVER_MAX_TRANSLATIONS = 5;
const TRUE_PASSION_MINOR_LEVEL = 25;
const MASSIVE_QUADS_REMNANTS = 1e15;
const MASSIVE_QUADS_PERCENT_PER_ORDER = 2;

// lords_words: scrambled in the condition until the Lords are unlocked (goal 6).
// reward_parts: reward_icon, or else the rune icon (exp_rune), sits between the first two. Feats with is_met false are awarded by an event (award_feat).
// has_formula: the last part goes on its own line, and get_live_reward rewrites it
const feats = {
    "fe001": cataclysm_feat("Check out my mixtape", "fire", "fire.png"),
    "fe002": cataclysm_feat("Taken for Granite", "earth", "stone.jpg"),
    "fe003": cataclysm_feat("Air to the Throne", "air", "wind.png"),
    "fe004": cataclysm_feat("Squirtle Cosplay", "water", "water.png"),
    "fe005": {
        title: "Wait, it's all Nodebuster?",
        icon: "always_has_been.jpg",
        is_image_squeezed: true,
        condition_html: "Unlock Primordial Knowledge",
        is_met: () => player.unlocked_goals.includes("go005"),
        reward_parts: [],
        has_star: false,
    },
    "fe006": {
        title: "Maidenless and Runeless",
        icon: "nyet.jpg",
        condition_html: `Cataclysm without any ${shard_icon()}`,
        is_met: () => false,
        reward_parts: ["×2 all rune exp"],
        exp_rune: "all",
    },
    "fe007": {
        title: "Sweet Memories",
        icon: "rember.png",
        condition_html: "Buy every Remnants upgrade",
        is_met: () => Object.keys(REMNANT_ITEMS).every(has_remnant_upgrade),
        reward_parts: ["Power bonus based on unspent", `+[${SWEET_MEMORIES_PERCENT_PER_ORDER}% × log₁₀(${realm_remnant_icon()})]`],
        reward_icon: realm_remnant_icon(),
        has_formula: true,
        get_live_reward: () => `+${format_number((get_feat_power_multiplier() - 1) * 100, 2)}% ` +
            `[${SWEET_MEMORIES_PERCENT_PER_ORDER}% × log₁₀(${realm_remnant_icon()})]`,
    },
    "fe008": {
        title: "Self Control",
        icon: "monk.jpg",
        condition_html: "Cataclysm without buying any Power, crystal or ticks/sec upgrades",
        is_met: () => false,
        reward_parts: [`+${SELF_CONTROL_FREE_CRYSTALS} free crystals, +${SELF_CONTROL_FREE_POWER_UPGRADES} free Power upgrades`],
    },
    "fe010": {
        title: "YouShowSpeed",
        icon: "speed.jpeg",
        condition_html: `Cataclysm in under ${BLINK_CATACLYSM_MS / 1000} second`,
        is_met: () => false,
        reward_parts: [`+${BLINK_BASE_REMNANTS}`, "on all Cataclysms"],
        reward_icon: realm_remnant_icon(),
    },
    "fe011": {
        title: "Touch Grass",
        icon: "mimir.jpeg",
        condition_html: `Spend ${TOUCH_GRASS_HOURS} hours in a single Cataclysm`,
        // not before the first Cataclysm: there's no realm to be in yet
        is_met: () => Boolean(player.alignment) && get_cataclysm_hours() >= TOUCH_GRASS_HOURS,
        reward_parts: ["More", "gain based on time in Cataclysm", `+[${TOUCH_GRASS_PERCENT_PER_DOUBLING}% × log₂(1 + days)]`],
        has_formula: true,
        get_live_reward: () => `+${format_number((get_feat_remnant_multiplier() - 1) * 100)}% [${TOUCH_GRASS_PERCENT_PER_DOUBLING}% × log₂(1 + days)]`,
        reward_icon: realm_remnant_icon(),
    },
    "fe015": {
        title: "I See Something",
        icon: "see_something.jpg",
        condition_html: `Complete ${SEE_SOMETHING_CHALLENGES} Lord Challenges`,
        lords_words: ["Lord"],
        is_met: () => get_completed_lord_challenge_count() >= SEE_SOMETHING_CHALLENGES,
        reward_parts: ["More Quintessence for each completed Lord Challenge", `+[${SEE_SOMETHING_QUINTESSENCE_PERCENT}% × challenges]`],
        has_formula: true,
        get_live_reward: () => `+${format_number(get_feat_quintessence_percent())}% [${SEE_SOMETHING_QUINTESSENCE_PERCENT}% × challenges]`,
    },
    "fe012": {
        title: "Truly an Idle Game",
        icon: "long_shlong.jpg",
        condition_html: `Have ${LONG_SHLONG_DAYS} days of Unleashed Essence time left`,
        is_met: () => get_unleash_seconds_left() >= LONG_SHLONG_DAYS * 86400,
        reward_parts: [`+${LONG_SHLONG_DURATION_PERCENT}%`, " Unleash duration"],
    },
    "fe013": {
        title: "I like minors! :3 Oh sh*t, wait...",
        icon: "sus.jpeg",
        condition_html: "Unlock all Minors",
        lords_words: ["Minors"],
        is_met: () => LORD_NAMES.every(is_minor_unlocked),
        reward_parts: [`+${MINORS_FEAT_EXP_PERCENT}% Minor exp`],
    },
    "fe014": {
        title: "No dirty joke here",
        icon: "does_not_fit.jpeg",
        condition_html: "Have Core Essence/sec higher than max Core Essence",
        is_met: () => get_core_capacity() > 0 && get_core_uncapped_rate() > get_core_capacity(),
        reward_parts: [`Expand infusion base<br>×${EXPAND_BASE_PER_LEVEL.toFixed(2)} → ×${NO_DIRTY_JOKE_EXPAND_PER_LEVEL.toFixed(2)}`],
    },
    "fe016": {
        title: "Indecisive",
        icon: "decide.jpg",
        condition_html: `Switch DOMINION ${INDECISIVE_SWITCHES} times within ${INDECISIVE_WINDOW_S}s`,
        lords_words: ["DOMINION"],
        is_met: () => false,
        reward_parts: ["Switching DOMINION resets all rune cooldowns"],
    },
    "fe017": {
        title: "Massive Quads",
        icon: "quad.jpg",
        condition_html: `Get 1Qa ${realm_remnant_icon()} in a single Cataclysm`,
        is_met: () => false,
        reward_parts: ["Minor exp bonus based on unspent", `+[${MASSIVE_QUADS_PERCENT_PER_ORDER}% × log₁₀(${realm_remnant_icon()})]`],
        reward_icon: realm_remnant_icon(),
        has_formula: true,
        get_live_reward: () => `+${format_number((get_feat_quads_minor_exp_multiplier() - 1) * 100, 2)}% ` +
            `[${MASSIVE_QUADS_PERCENT_PER_ORDER}% × log₁₀(${realm_remnant_icon()})]`,
    },
    "fe009": {
        title: "For The Cause!",
        icon: "rune_pyramid.png",
        is_secret: true,
        condition_html: `${PYRAMID_SCHEME_SHARDS} ${shard_icon()} on a Cataclysm's first Compress`,
        is_met: () => player.all_time_best.first_compress_shards >= PYRAMID_SCHEME_SHARDS,
        reward_parts: [],
        has_star: false,
    },
    "fe018": {
        title: "And then he saw all over the place",
        icon: "nathan.jpg",
        is_secret: true,
        condition_html: `Complete a Lord Challenge with ${SAW_ALL_OVER_MAX_TRANSLATIONS} or fewer translations`,
        is_met: () => false,
        reward_parts: [],
        has_star: false,
    },
    "fe019": {
        title: "True Passion",
        icon: "years.jpg",
        is_secret: true,
        condition_html: `Reach lvl ${TRUE_PASSION_MINOR_LEVEL} on any Minor`,
        is_met: () => LORD_NAMES.some(name => player.minor_levels[name] >= TRUE_PASSION_MINOR_LEVEL),
        reward_parts: [],
        has_star: false,
    },
    "fe020": {
        title: "Cuz she is the best",
        icon: "yeva.svg",
        has_white_background: true,
        is_secret: true,
        condition_html: "Export a save named after her",
        is_met: () => false,
        reward_parts: [],
        has_star: false,
    },
};

for (const feat of Object.values(feats)) {
    feat.cryptic_title = cryptic_string(feat.title);
    feat.cryptic_reward_parts = feat.reward_parts.map(part => encrypt_html(part)); // keeps tags (icons, <br>), so they decrypt back
    feat.cryptic_lords_words = (feat.lords_words ?? []).map(word => encrypt_html(word));
}

const are_lords_known = () => player.unlocked_goals.includes("go006");

function get_feat_condition_html(feat) {
    return (feat.lords_words ?? []).reduce((html, word, index) => html.replace(word,
        `<span class="feat_lords_word">${are_lords_known() ? word : cipher_html(feat.cryptic_lords_words[index])}</span>`), feat.condition_html);
}

// once the Lords are known, a card's scrambled words play their decrypt the first time the tab shows them
function reveal_feat_lords_words(feat_id) {
    const feat = feats[feat_id];
    const card = document.getElementById(feat_id);
    if (!feat.lords_words || card.dataset.lords_words_revealed) {
        return;
    }
    card.dataset.lords_words_revealed = "1";
    card.querySelectorAll(".feat_lords_word").forEach((element, index) =>
        show_decrypted(element, feat.cryptic_lords_words[index], feat.lords_words[index]));
}

player.feats = player.feats.filter(feat_id => feat_id in feats);
player.decrypted_feats = player.decrypted_feats.filter(feat_id => feat_id in feats);

function get_feat_exp_multiplier(rune_name) {
    return player.feats.reduce((total, feat_id) => [rune_name, "all"].includes(feats[feat_id].exp_rune) ? total * FEAT_EXP_MULTIPLIER : total, 1);
}

const has_feat = feat_id => player.feats.includes(feat_id);

function award_feat(feat_id) {
    if (!has_feat(feat_id)) {
        player.feats.push(feat_id);
    }
}

const get_feat_power_multiplier = () => has_feat("fe007")
    ? 1 + SWEET_MEMORIES_PERCENT_PER_ORDER / 100 * Math.log10(Math.max(1, player.realm_remnants)) : 1;
const get_feat_free_crystals = () => has_feat("fe008") ? SELF_CONTROL_FREE_CRYSTALS : 0;
const get_feat_free_power_upgrades = () => has_feat("fe008") ? SELF_CONTROL_FREE_POWER_UPGRADES : 0;
const get_feat_base_remnants = () => has_feat("fe010") ? BLINK_BASE_REMNANTS : 0;
const get_feat_unleash_duration_multiplier = () => has_feat("fe012") ? 1 + LONG_SHLONG_DURATION_PERCENT / 100 : 1;
const get_feat_expand_per_level = () => has_feat("fe014") ? NO_DIRTY_JOKE_EXPAND_PER_LEVEL : EXPAND_BASE_PER_LEVEL;
const get_feat_quads_minor_exp_multiplier = () => has_feat("fe017")
    ? 1 + MASSIVE_QUADS_PERCENT_PER_ORDER / 100 * Math.log10(Math.max(1, player.realm_remnants)) : 1;
const get_feat_minor_exp_multiplier = () => (has_feat("fe013") ? 1 + MINORS_FEAT_EXP_PERCENT / 100 : 1) * get_feat_quads_minor_exp_multiplier();

function check_remnant_gain_feat(remnants_gained) {
    if (remnants_gained >= MASSIVE_QUADS_REMNANTS) {
        award_feat("fe017");
    }
}
const get_completed_lord_challenge_count = () => Object.values(player.lord_challenges).reduce((total, done) => total + done.length, 0);
const get_feat_quintessence_percent = () => has_feat("fe015") ? SEE_SOMETHING_QUINTESSENCE_PERCENT * get_completed_lord_challenge_count() : 0;
const get_feat_quintessence_multiplier = () => 1 + get_feat_quintessence_percent() / 100;
const get_feat_remnant_multiplier =() => has_feat("fe011") ? 1 + TOUCH_GRASS_PERCENT_PER_DOUBLING / 100 * Math.log2(1 + get_cataclysm_hours() / 24) : 1;

// judged on the realm being left, before cataclysm() resets it; not on the first Cataclysm, from outside any realm
function check_cataclysm_feats() {
    if (!player.alignment) {
        return;
    }
    if (player.empty_shards === 0) {
        award_feat("fe006");
    }
    if (!player.bought_basics_this_cataclysm) {
        award_feat("fe008");
    }
    if (now_ms() - player.cataclysm_started_at < BLINK_CATACLYSM_MS) {
        award_feat("fe010");
    }}

function check_dominion_switch_feat() {
    const times = [...player.dominion_switch_times, now_ms()].slice(-INDECISIVE_SWITCHES);
    player.dominion_switch_times = times;
    if (times.length === INDECISIVE_SWITCHES && times[times.length - 1] - times[0] <= INDECISIVE_WINDOW_S * 1000) {
        award_feat("fe016");
    }
}

const BEST_SAVE_NAMES = ["yeva", "yevo4ka", "yevochka"];

function check_export_name_feat(file_name) {
    if (BEST_SAVE_NAMES.includes(file_name.toLowerCase())) {
        award_feat("fe020");
    }
}

function mark_basic_purchase() {
    player.bought_basics_this_cataclysm = true;
}

function feats_tick() {
    for (const [feat_id, feat] of Object.entries(feats)) {
        if (!player.feats.includes(feat_id) && feat.is_met()) {
            player.feats.push(feat_id);
        }
    }
}

function fill_feats_grid() {
    let html = "";
    let secret_html = "";
    for (const [feat_id, feat] of Object.entries(feats)) {
        const is_decrypted = player.decrypted_feats.includes(feat_id);
        const parts = is_decrypted ? feat.reward_parts : feat.cryptic_reward_parts;
        const reward_icon = feat.reward_icon ?? (feat.exp_rune && feat.exp_rune !== "all" ? rune_icon(feat.exp_rune) : "");
        const reward_html = parts.map((part, index) =>
            `<span class="feat_text${feat.has_formula && index === parts.length - 1 ? " feat_formula" : ""}">${cipher_html(part)}</span>` +
            (index === 0 && reward_icon ? ` <span class="feat_reward_icon">${reward_icon}</span> ` : "")).join("");
        const card_html = (
            `<div class="feat${is_decrypted ? " is_unlocked is_revealed" : ""}${feat.has_star === false ? " no_star" : ""}" id="${feat_id}"${feat.is_secret && !has_feat(feat_id) ? " hidden" : ""}${are_lords_known() ? ` data-lords_words_revealed="1"` : ""}>` +
            `<div class="feat_art"><img class="feat_image${feat.is_image_squeezed ? " is_squeezed" : ""}${feat.has_white_background ? " has_white_background" : ""}" src="${FEAT_ICON_DIR}${feat.icon}" alt=""></div>` +
            // inner span: one flex item, so scrambled glyphs (a span each) wrap at spaces like plain text
            `<p class="feat_title"><span class="feat_title_text">${cipher_html(is_decrypted ? feat.title : feat.cryptic_title)}</span></p>` +
            `<div class="hover_hint">` +
            `<p>${get_feat_condition_html(feat)}</p>` +
            (reward_html ? `<p class="feat_reward">${reward_html}</p>` : "") +
            "</div></div>"
        );
        if (feat.is_secret) {
            secret_html += card_html;
        }
        else {
            html += card_html;
        }
    }
    feats_grid_element.innerHTML = html;
    secret_feats_grid_element.innerHTML = secret_html;
    // the hint goes below; above when it would run past the window bottom (a scroll bar would shift the page)
    for (const card of document.querySelectorAll("#feats_grid .feat, #secret_feats_grid .feat")) {
        card.addEventListener("mouseenter", () => {
            // forced visible: :hover may not apply yet on mouseenter, and a hidden hint measures 0
            const hint = card.querySelector(".hover_hint");
            hint.style.display = "block";
            const hint_height = hint.offsetHeight;
            hint.style.display = "";
            // 8px slack: decrypt and live rewards can grow the hint after this
            card.classList.toggle("hint_above", card.getBoundingClientRect().bottom + 4 + hint_height > document.documentElement.clientHeight - 8);
        });
    }
}

let is_secret_feats_view = false;

function set_secret_feats_view(is_secret) {
    is_secret_feats_view = is_secret;
    feats_view_main_button.classList.toggle("is_selected", !is_secret);
    feats_view_secret_button.classList.toggle("is_selected", is_secret);
    feats_grid_element.hidden = is_secret;
    secret_feats_grid_element.hidden = !is_secret;
}
feats_view_main_button.onclick = () => set_secret_feats_view(false);
feats_view_secret_button.onclick = () => set_secret_feats_view(true);

const is_feat_undecrypted = feat_id => !player.decrypted_feats.includes(feat_id);

function decrypt_feat(feat_id) {
    const feat = feats[feat_id];
    const card = document.getElementById(feat_id);
    card.classList.add("is_unlocked");
    show_decrypted(card.querySelector(".feat_title_text"), feat.cryptic_title, feat.title);
    card.querySelectorAll(".feat_text").forEach((element, index) => show_decrypted(element, feat.cryptic_reward_parts[index], feat.reward_parts[index]));
    setTimeout(() => card.classList.add("is_revealed"), GOAL_DECRYPT_MS);
}

let is_feats_tab_shown = null; // null until the first render, which hides it without fading

function render_feats_tab_visibility(button) {
    const shown = player.feats.length > 0;
    if (shown === is_feats_tab_shown) {
        return;
    }
    if (!shown) {
        hide_element(button);
    }
    else if (is_feats_tab_shown === false) {
        fade_in(button);
    }
    is_feats_tab_shown = shown;
}

function feats_render() {
    // looked up here: menus.js, which makes the button, loads later
    const feats_button = document.getElementById("feats_button");
    render_feats_tab_visibility(feats_button);
    const is_open = main_tabs_manager.current_tab === "feats_button";
    feats_button.classList.toggle("has_notification", !is_open && player.feats.some(is_feat_undecrypted));
    if (!is_open) {
        return;
    }
    const owned_secrets = player.feats.filter(feat_id => feats[feat_id].is_secret);
    feats_views_element.hidden = owned_secrets.length === 0;
    for (const feat_id of owned_secrets) {
        document.getElementById(feat_id).hidden = false;
    }
    const shown_feats = player.feats.filter(feat_id => Boolean(feats[feat_id].is_secret) === is_secret_feats_view);
    const hidden_feats = player.feats.filter(feat_id => Boolean(feats[feat_id].is_secret) !== is_secret_feats_view);
    (is_secret_feats_view ? feats_view_main_button : feats_view_secret_button).classList.toggle("has_notification", hidden_feats.some(is_feat_undecrypted));
    (is_secret_feats_view ? feats_view_secret_button : feats_view_main_button).classList.remove("has_notification");
    if (are_lords_known()) {
        Object.keys(feats).forEach(reveal_feat_lords_words);
    }
    for (const feat_id of shown_feats) {
        if (is_feat_undecrypted(feat_id)) {
            player.decrypted_feats.push(feat_id);
            decrypt_feat(feat_id);
        }
        render_live_feat_reward(feat_id);
    }
}

// after the decrypt animation, which writes reward_parts
function render_live_feat_reward(feat_id) {
    const feat = feats[feat_id];
    const card = document.getElementById(feat_id);
    if (!feat.get_live_reward || !card.classList.contains("is_revealed")) {
        return;
    }
    set_html_if_changed(card.querySelector(".feat_formula") ?? card.querySelector(".feat_text"), feat.get_live_reward());
}

fill_feats_grid();
