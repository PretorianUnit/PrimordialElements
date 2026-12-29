"use strict";

const CATACLYSM_HISTORY_LENGTH = 10;
const statistics_tab_button = document.getElementById("statistics_button");
const cataclysm_history_rows_element = document.getElementById("cataclysm_history_rows");
const stats_rows_element = document.getElementById("stats_rows");
const element_stats_rows_element = document.getElementById("element_stats_rows");
const element_stats_realm_header = document.getElementById("element_stats_realm_header");
// besides the totals, only values that feed a formula without being shown anywhere else
const STAT_GROUPS = [
    [
        {label: () => "Total Energy earned", value: () => format_number(player.total_energy_earned)},
        {label: () => "Best Energy in a Cataclysm", value: () => format_number(player.all_time_best.energy_in_cataclysm)},
        {label: () => "Energy earned this Cataclysm", value: () => format_number(player.energy_earned_this_cataclysm)},
        {label: () => "Best ticks/sec", value: () => format_number(player.all_time_best.ticks_per_sec)},
        {label: () => "Best total crystals", value: () => format_number(player.all_time_best.crystals)},
    ],
    [
        {label: () => "Cataclysms", value: () => format_number(player.cataclysms)},
        {label: () => "Fastest Cataclysm", value: () => player.fastest_cataclysm_ms === null ? "–" : format_cataclysm_duration(player.fastest_cataclysm_ms)},
        {label: () => "Time in this Cataclysm", value: () => format_cataclysm_duration(Math.max(0, now_ms() - player.cataclysm_started_at))},
        {label: () => `Total ${realm_remnant_icon()} gained`, value: () => format_number(player.total_realm_remnants)},
    ],
    [
        {label: () => "Rune activations", value: () => format_number(player.total_rune_activations)},
        {label: () => "Rune activations this Cataclysm", value: () => format_number(player.cataclysm_rune_activations)},
        {label: () => "Best rune activations in a Cataclysm", value: () => format_number(player.all_time_best.cataclysm_rune_activations)},
        {label: () => "Rune crits", value: () => format_number(player.total_rune_crits), is_shown: () => player.total_rune_crits > 0},
    ],
    [
        {label: () => "Highest max Core Essence", value: () => format_number(player.all_time_best.max_core)},
        {label: () => "Total Unleashed Essence ever", value: () => format_number(player.total_unleashed)},
        {label: () => "Total Unleashed Essence this Cataclysm", value: () => format_number(player.unleashed_this_cataclysm)},
        {label: () => "Highest Unleashed Essence this Cataclysm", value: () => format_number(player.best_unleashed)},
        {label: () => "Longest-lasting Unleashed Essence", value: () => format_duration(player.all_time_best.unleash_seconds_left * 1000)},
        {label: () => "Total Quintessence earned", value: () => format_number(player.total_quintessence)},
    ],
];

// called by cataclysm() before it resets anything
function record_cataclysm_history() {
    const energy = get_cataclysm_energy();
    const duration_ms = Math.max(0, now_ms() - player.cataclysm_started_at);
    player.fastest_cataclysm_ms = Math.min(player.fastest_cataclysm_ms ?? Infinity, duration_ms);
    player.cataclysm_history.unshift({
        duration_ms,
        alignment: player.alignment,
        remnants: get_cataclysm_remnant_gain(energy),
        shards: player.alignment ? get_new_elemental_shards(player.alignment, energy) : 0,
        unleash_s_left: get_unleash_seconds_left(),
        rune_activations: player.cataclysm_rune_activations,
    });
    player.cataclysm_history.length = Math.min(player.cataclysm_history.length, CATACLYSM_HISTORY_LENGTH);
}

let is_statistics_tab_shown = player.cataclysms > 0;
if (!is_statistics_tab_shown) {
    hide_element(statistics_tab_button);
}

// format_duration, but under a minute with 2 decimals; floored, so 59.999 doesn't round up to "60.00s"
function format_cataclysm_duration(ms) {
    return ms < 60000 ? `${(Math.floor(ms / 10) / 100).toFixed(2)}s` : format_duration(ms);
}

let last_cataclysm_history_html = null;

function statistics_render() {
    if (!is_statistics_tab_shown && player.cataclysms > 0) {
        is_statistics_tab_shown = true;
        fade_in(statistics_tab_button);
    }
    if (main_tabs_manager.current_tab !== "statistics_button") {
        return;
    }
    set_html_if_changed(stats_rows_element, STAT_GROUPS.map(group =>
        group.filter(stat => stat.is_shown?.() ?? true).map(stat => `<tr><td>${stat.label()}</td><td>${stat.value()}</td></tr>`).join("")).join(`<tr class="stats_gap"></tr>`));
    // the Lords' realms (challenge 5): only once any has a record, so the column doesn't give them away
    const realm_records = player.lord_realm_best_energy;
    const has_realm_records = ALIGNMENTS.some(name => realm_records[name].gt(0));
    element_stats_realm_header.hidden = !has_realm_records;
    set_html_if_changed(element_stats_rows_element, ALIGNMENTS.map(name =>
        `<tr><td>${alignment_small_icon(name)}</td>` +
        `<td>${format_duration(player.time_by_alignment_ms[name])}</td>` +
        `<td>${format_number(player.cataclysms_by_alignment[name])}</td>` +
        (has_realm_records ? `<td>${realm_records[name].gt(0) ? format_number(realm_records[name]) : "–"}</td>` : "") + `</tr>`).join(""));
    const html =player.cataclysm_history.map(entry =>
        `<tr><td>${format_cataclysm_duration(entry.duration_ms)}</td>` +
        `<td>${entry.alignment ? alignment_small_icon(entry.alignment) : "–"}</td>` +
        `<td>${realm_remnant_amount(`+${format_number(entry.remnants)}`)}</td>` +
        `<td>${entry.duration_ms > 0 ? format_number(entry.remnants / (entry.duration_ms / 1000), 2) : "–"}</td>` +
        `<td>${entry.shards > 0 ? `+${format_number(entry.shards)} ${elemental_shard_icon(entry.alignment)}` : ""}</td></tr>`).join("");
    if (html !== last_cataclysm_history_html) {
        last_cataclysm_history_html = html;
        cataclysm_history_rows_element.innerHTML = html;
    }
}
