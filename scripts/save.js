"use strict";

const SAVE_KEY = "primordial_elements_save";
const SAVE_VERSION = 3;
const AUTOSAVE_INTERVAL_MS = 10000;

let is_leaving_without_save = false; // set by import/reset so the page-close autosave doesn't undo them
let offline_since = null;
let is_offline_capped = false;

const SKIP_OFFLINE_SETTING_KEY = "primordial_elements_skip_offline_on_import";
const SKIP_OFFLINE_ONCE_KEY = "primordial_elements_skip_offline_once";
const skip_offline_checkbox = document.getElementById("skip_offline_checkbox");
let skip_offline_once = false;
try {
    skip_offline_checkbox.checked = localStorage.getItem(SKIP_OFFLINE_SETTING_KEY) === "1";
    skip_offline_once = sessionStorage.getItem(SKIP_OFFLINE_ONCE_KEY) === "1";
    sessionStorage.removeItem(SKIP_OFFLINE_ONCE_KEY);
}
catch (error) {}
skip_offline_checkbox.onchange = () => {
    try {
        localStorage.setItem(SKIP_OFFLINE_SETTING_KEY, skip_offline_checkbox.checked ? "1" : "0");
    }
    catch (error) {}
};

const MOUSEOVER_MODE_KEY = "primordial_elements_mouseover_mode";
const mouseover_mode_checkbox = document.getElementById("mouseover_mode_checkbox");
let stored_mouseover_mode = null;
try {
    stored_mouseover_mode = localStorage.getItem(MOUSEOVER_MODE_KEY);
}
catch (error) {}
let is_mouseover_mode = stored_mouseover_mode !== "0";
mouseover_mode_checkbox.checked = is_mouseover_mode;

function set_mouseover_mode(enabled) {
    is_mouseover_mode = enabled;
    mouseover_mode_checkbox.checked = enabled;
    if (!enabled) {
        release_latched_hold();
        mouseover_hold_stops.forEach(stop => stop());
    }
    try {
        localStorage.setItem(MOUSEOVER_MODE_KEY, enabled ? "1" : "0");
    }
    catch (error) {}
}
mouseover_mode_checkbox.onchange = () => set_mouseover_mode(mouseover_mode_checkbox.checked);

// touch devices: the same setting, as tap mode (see add_mouseover_hold)
if (is_touch_device) {
    document.getElementById("mouseover_mode_label").textContent = "Tap mode: a tap keeps holding until your next tap";
    document.getElementById("welcome_hover_label").textContent = "A tap keeps holding until your next tap";
    document.querySelectorAll(".hold_mode_short").forEach(element => { element.textContent = "tap-to-hold"; });
}

// phones: the Resets and Actives boxes fold to one line (style.css only folds them on narrow screens)
const FOLDED_PANELS_KEY = "primordial_elements_folded_panels";
let folded_panel_ids = [];
try {
    folded_panel_ids = JSON.parse(localStorage.getItem(FOLDED_PANELS_KEY)) ?? [];
}
catch (error) {}
for (const panel of document.querySelectorAll(".foldable")) {
    const toggle = panel.querySelector(".fold_toggle");
    const set_folded = folded => {
        panel.classList.toggle("is_folded", folded);
        toggle.textContent = folded ? "▸" : "▾";
    };
    set_folded(folded_panel_ids.includes(panel.id));
    toggle.addEventListener("click", () => {
        const folded = !panel.classList.contains("is_folded");
        set_folded(folded);
        folded_panel_ids = folded ? [...folded_panel_ids, panel.id] : folded_panel_ids.filter(id => id !== panel.id);
        try {
            localStorage.setItem(FOLDED_PANELS_KEY, JSON.stringify(folded_panel_ids));
        }
        catch (error) {}
    });
}

const welcome_modal = document.getElementById("welcome_modal");
const welcome_ok_button = document.getElementById("welcome_ok_button");
welcome_ok_button.onclick = () => {
    set_mouseover_mode(document.getElementById("welcome_hover_radio").checked);
    welcome_modal.hidden = true;
};
if (stored_mouseover_mode === null) {
    welcome_modal.hidden = false;
    welcome_ok_button.focus();
}

function capture_engine_state() {
    player.engine_state = {
        generator_speed: generator_speed,
        tick_progress: tick_progress,
        last_speed_lift: last_speed_lift,
        crystal_cooldown: crystal_cooldown.getTime(),
        crystals_active_until: crystals_active_untill,
        are_crystals_generating: are_crystals_generating,
        crystal_streak_s: crystal_streak_s,
    };
}

function encode_save() {
    capture_engine_state();
    return btoa(JSON.stringify({version: SAVE_VERSION, saved_at: catch_up_reached_ms ?? Date.now(), player: player}));
}

function decode_save(code) {
    try {
        const data = JSON.parse(atob(code.trim()));
        return data && typeof data.player === "object" ? data : null;
    }
    catch (error) {
        return null;
    }
}

function is_plain_object(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

// new fields keep their defaults, removed fields are dropped
function merge_save(defaults, saved) {
    for (const key of Object.keys(defaults)) {
        if (!(key in saved)) {
            continue;
        }
        const is_nested = is_plain_object(defaults[key]) && Object.keys(defaults[key]).length > 0;
        if (defaults[key] instanceof Decimal) {
            defaults[key] = to_decimal(saved[key], defaults[key]); // a string in new saves, a number in old ones
        }
        else if (is_nested && is_plain_object(saved[key])) {
            merge_save(defaults[key], saved[key]);
        }
        else {
            defaults[key] = saved[key];
        }
    }
}

// upgrades an older save's data in place, one version step at a time; saves without a version are version 1
function migrate_save(data) {
    let version = typeof data.version === "number" ? data.version : 1;
    // when SAVE_VERSION goes up, add a step here, e.g.
    // if (version === 1) { ...change data.player...; version = 2; }
    // the one auto-activated rune Active became a list (the Air Minor allows more)
    if (data.player && "auto_active" in data.player && !("auto_actives" in data.player)) {
        data.player.auto_actives = data.player.auto_active ? [data.player.auto_active] : [];
    }
    // Tribute 6 came later
    if (Array.isArray(data.player?.tributes)) {
        while (data.player.tributes.length < 6) {
            data.player.tributes.push(0);
        }
    }
    // saves from before the long-run Remnant nerfs: their first catch-up is capped (loop.js)
    if (version === 1) {
        is_offline_capped = true;
        version = 2;
    }
    // Lord translations went from 10 steps to 5 at double the price; a half-paid step counts as whole
    if (version === 2) {
        for (const steps of Object.values(data.player?.lord_decrypt_steps ?? {})) {
            for (const index of Object.keys(steps)) {
                steps[index] = Math.ceil(steps[index] / 2);
            }
        }
        version = 3;
    }
    data.version = version;
}

function read_stored_save() {
    try {
        return localStorage.getItem(SAVE_KEY);
    }
    catch (error) {
        return null;
    }
}

function load_saved_game() {
    const code = read_stored_save();
    if (!code) {
        return;
    }
    const data = decode_save(code);
    if (data) {
        migrate_save(data);
        merge_save(player, data.player);
        player.energy = Decimal.max(0, player.energy); // repairs saves written mid Decimal migration, when spending could overdraw
        if (typeof data.saved_at === "number") {
            offline_since = data.saved_at;
        }
    }
    else {
        console.warn("Save code could not be read, starting fresh");
    }
}

function save_game() {
    if (is_leaving_without_save) {
        return false;
    }
    try {
        localStorage.setItem(SAVE_KEY, encode_save());
        return true;
    }
    catch (error) {
        return false;
    }
}

function reload_without_saving() {
    is_leaving_without_save = true;
    window.location.reload();
}

const save_status_object = document.getElementById("save_status");
const save_file_name_input = document.getElementById("save_file_name");
const import_file_input = document.getElementById("import_file_input");
const save_text_input = document.getElementById("save_text");
const DEFAULT_SAVE_FILE_NAME = "primordial_elements";

function set_save_status(text) {
    save_status_object.textContent = text;
}

function save_now() {
    if (save_game()) {
        set_save_status("Saved at " + new Date().toLocaleTimeString());
    }
}

function export_save() {
    const base_name = (save_file_name_input.value.trim() || DEFAULT_SAVE_FILE_NAME).replace(/\.txt$/i, "");
    check_export_name_feat(base_name);
    const name = base_name + ".txt";
    const url = URL.createObjectURL(new Blob([encode_save()], {type: "text/plain"}));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
    set_save_status(`Exported ${name}`);
}

async function export_save_to_clipboard() {
    const code = encode_save();
    save_text_input.value = code;
    try {
        await navigator.clipboard.writeText(code);
        set_save_status("Save copied to clipboard");
    }
    catch (error) {
        set_save_status("Couldn't copy to clipboard — copy it from the box");
    }
}

async function load_save_from_paste() {
    let code = save_text_input.value.trim();
    if (!code) {
        try {
            code = (await navigator.clipboard.readText()).trim();
        }
        catch (error) {}
    }
    if (!code) {
        set_save_status("Paste a save into the box first");
        return;
    }
    load_save_code(code, "That text isn't a readable save");
}

function import_save() {
    import_file_input.value = ""; // so picking the same file again still fires change
    import_file_input.click();
}

async function import_save_file(file) {
    load_save_code(await file.text(), `${file.name} isn't a readable save`);
}

function load_save_code(code, unreadable_status) {
    if (!decode_save(code)) {
        set_save_status(unreadable_status);
        return;
    }
    if (!confirm("Load this save? Your current progress will be replaced.")) {
        return;
    }
    try {
        localStorage.setItem(SAVE_KEY, code.trim());
        if (skip_offline_checkbox.checked) {
            sessionStorage.setItem(SKIP_OFFLINE_ONCE_KEY, "1");
        }
    }
    catch (error) {
        set_save_status("Browser storage is unavailable");
        return;
    }
    reload_without_saving();
}

function hard_reset() {
    if (!confirm("Erase your save and start over? This can't be undone.")) {
        return;
    }
    try {
        localStorage.removeItem(SAVE_KEY);
    }
    catch (error) {}
    reload_without_saving();
}

document.getElementById("save_now_button").onclick = save_now;
document.getElementById("export_button").onclick = export_save;
document.getElementById("export_clipboard_button").onclick = export_save_to_clipboard;
document.getElementById("load_paste_button").onclick = load_save_from_paste;
document.getElementById("import_button").onclick = import_save;
import_file_input.addEventListener("change", () => {
    if (import_file_input.files[0]) {
        import_save_file(import_file_input.files[0]);
    }
});
document.getElementById("reset_button").onclick = hard_reset;

setInterval(save_game, AUTOSAVE_INTERVAL_MS);
window.addEventListener("beforeunload", save_game);
document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
        save_game();
    }
});
