"use strict";

const current_goal_container = document.getElementById("current_goal");
const extra_tabs_buttons_container = document.getElementById("extra_tab_buttons");

class TabsManager {
    constructor(all_tabs_data, tab_container) {
        this.all_tabs = all_tabs_data;
        this.tabs_container = tab_container;
        this.current_tab = null;
        this.fill_tabs();
    }

    fill_tabs(){
        for (const [tab_button_id, tab_data] of Object.entries(this.all_tabs)) {
            const label = tab_data.icon === undefined ? tab_data.name :
                `<svg class="tab_icon" aria-hidden="true"><use href="#${tab_data.icon}"></use></svg><span class="tab_label">${tab_data.name}</span>`;
            this.tabs_container.innerHTML += `<button class="tab_links" id="${tab_button_id}" aria-label="${tab_data.name}">${label}</button>`
        }
    }

    switch_tab(to_tab) {
        this.current_tab = to_tab;
        for (const [tab_button_id, tab_data] of Object.entries(this.all_tabs)){
            const object = document.getElementById(tab_data.tab_id)
            object.style.display = tab_button_id == to_tab ? "block" : "none";
            document.getElementById(tab_button_id).classList.toggle("is_active", tab_button_id == to_tab);
        }
    }
}

class MainTabsManager extends TabsManager {
    switch_tab(to_tab) {
        super.switch_tab(to_tab)
        if (to_tab != "generator_button"){
            current_goal_container.style.display = "none";
        }
        else {
            current_goal_container.style.display = "";
        }
    }
}

function add_on_click_tab_listeners(tabs_manager) {
    for (const tab_button_id of Object.keys(tabs_manager.all_tabs)){
        document.getElementById(tab_button_id).addEventListener("click", function() {tabs_manager.switch_tab(tab_button_id)}, false);
    }
}

const main_tabs = {
    generator_button: {
        name: "Realm",
        tab_id: "generator_tab",
        icon: "tab_icon_realm"
    },
    goals_button: {
        name: "Goals",
        tab_id: "goals_tab",
        icon: "tab_icon_goals"
    },
    remnants_button: {
        name: "Remnants",
        tab_id: "remnants_tab",
        icon: "tab_icon_remnants"
    },
    feats_button: {
        name: "Feats",
        tab_id: "feats_tab",
        icon: "tab_icon_feats"
    },
    research_button: {
        name: "Knowledge",
        tab_id: "research_tab",
        icon: "tab_icon_knowledge"
    },
    lords_button: {
        name: "Lords",
        tab_id: "lords_tab",
        icon: "crown_icon"
    },
    statistics_button: {
        name: "Statistics",
        tab_id: "statistics_tab",
        icon: "tab_icon_statistics"
    },
    settings_button: {
        name: "Settings",
        tab_id: "settings_tab",
        icon: "tab_icon_settings"
    },
}
const main_tabs_container = document.getElementById("main_tabs");

const main_tabs_manager = new MainTabsManager(main_tabs, main_tabs_container);
add_on_click_tab_listeners(main_tabs_manager);
main_tabs_manager.switch_tab("generator_button");



const generator_sub_tabs = {
    upgrades_button: {
        name: "Upgrades",
        tab_id: "upgrades_container"
    },
    runes_button: {
        name: "Runes",
        tab_id: "runes_container"
    },
    realm_button: { // shown as "Elements"
        name: "Elements",
        tab_id: "realm_container"
    },
    minors_button: {
        name: "Minors",
        tab_id: "minors_container"
    },
}

const sub_tabs_manager = new TabsManager(generator_sub_tabs, extra_tabs_buttons_container)
add_on_click_tab_listeners(sub_tabs_manager);
sub_tabs_manager.switch_tab("upgrades_button");
