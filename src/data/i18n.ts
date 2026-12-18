/**
 * Lightweight bilingual (zh / en) localization dictionary for Chef Knight.
 * Pure data module with zero React dependencies.
 */

export type Locale = 'zh' | 'en';

export type TranslationKey =
  | 'app_subtitle'
  | 'title_tagline'
  | 'title_continue'
  | 'title_enter'
  | 'title_settings'
  | 'title_controls_hint'
  | 'hud_dungeon_btn'
  | 'hud_kitchen_btn'
  | 'hud_skill_tree'
  | 'hud_recipes'
  | 'hud_quests'
  | 'hud_achievements'
  | 'hud_settings'
  | 'hud_auto_attack'
  | 'hud_manual_attack'
  | 'hud_retreat'
  | 'hud_tasks'
  | 'hud_all_claimed'
  | 'hud_claim_ready'
  | 'hud_portal_open'
  | 'hud_big_chest_open'
  | 'hud_paused_title'
  | 'hud_paused_desc'
  | 'hud_resume'
  | 'settings_title'
  | 'settings_audio'
  | 'settings_master_vol'
  | 'settings_sfx_vol'
  | 'settings_bgm_vol'
  | 'settings_soft_combat_sfx'
  | 'settings_soft_combat_sfx_desc'
  | 'settings_mute'
  | 'settings_bgm'
  | 'settings_comfort'
  | 'settings_graphics_quality'
  | 'settings_quality_high'
  | 'settings_quality_medium'
  | 'settings_quality_low'
  | 'settings_graphics_quality_desc'
  | 'settings_screen_shake'
  | 'settings_hit_flash'
  | 'settings_high_contrast'
  | 'settings_reduced_player_vfx'
  | 'settings_reduced_player_vfx_desc'
  | 'settings_compact_damage_numbers'
  | 'settings_compact_damage_numbers_desc'
  | 'settings_compact_cone'
  | 'settings_compact_cone_desc'
  | 'settings_controls'
  | 'settings_control_mode'
  | 'settings_auto_attack'
  | 'settings_auto_aim'
  | 'settings_auto_aim_desc'
  | 'settings_keybindings'
  | 'settings_reset_keys'
  | 'settings_press_key'
  | 'settings_language'
  | 'settings_save'
  | 'settings_export'
  | 'settings_import'
  | 'settings_import_confirm'
  | 'settings_import_placeholder'
  | 'settings_copy_ok'
  | 'settings_import_ok'
  | 'settings_import_fail'
  | 'settings_backup_hint'
  | 'settings_clear_save'
  | 'settings_clear_confirm'
  | 'close'
  | 'skill_tree_title'
  | 'skill_tree_stove_view'
  | 'skill_tree_list_view'
  | 'skill_tree_upgrade'
  | 'skill_tree_max'
  | 'skill_tree_locked'
  | 'skill_tree_gamepad_hint'
  | 'quests_title'
  | 'quests_subtitle'
  | 'quests_claim'
  | 'quests_in_progress'
  | 'result_cleared'
  | 'result_timeout'
  | 'result_ko'
  | 'result_manual'
  | 'result_return_kitchen'
  | 'result_retry_dungeon'
  | 'save_corrupt_notice'
  | 'save_migrated_notice'
  | 'save_future_version_notice'
  | 'save_future_version_title'
  | 'save_future_version_desc'
  | 'save_future_version_refresh'
  | 'save_cross_tab_conflict_notice'
  | 'save_write_failed_title'
  | 'save_write_failed_exhausted'
  | 'save_write_retry_btn'
  | 'save_write_dismiss_btn'
  | 'settings_future_readonly_hint'
  | 'mobile_rotate_title'
  | 'mobile_rotate_desc'
  | 'mobile_rotate_continue'
  | 'hud_fullscreen'
  | 'hud_exit_fullscreen'
  | 'hud_pause'
  | 'touch_interact_hint'
  | 'touch_joystick_hint'
  | 'update_banner_title'
  | 'update_banner_btn'
  | 'update_banner_later'
  | 'settings_version_title'
  | 'settings_check_update'
  | 'settings_checking'
  | 'settings_up_to_date'
  | 'settings_update_ready'
  | 'settings_touch_title'
  | 'settings_haptics'
  | 'settings_left_handed'
  | 'settings_idle_guide'
  | 'settings_joystick_scale'
  | 'settings_show_kb'
  | 'settings_hide_kb'
  | 'a2hs_banner_title'
  | 'a2hs_banner_desc'
  | 'a2hs_install_now'
  | 'a2hs_how_to'
  | 'a2hs_modal_title'
  | 'a2hs_modal_subtitle'
  | 'weapon_mastery_title'
  | 'weapon_mastery_damage'
  | 'weapon_mastery_move_speed'
  | 'weapon_mastery_kills'
  | 'weapon_mastery_max'
  | 'weapon_active_mastery_label'
  | 'weapon_featured_today'
  | 'weapon_refined_badge'
  | 'weapon_refine_btn'
  | 'result_damage_title'
  | 'result_damage_basic'
  | 'result_damage_signature'
  | 'result_damage_blessing'
  | 'result_damage_other'
  | 'result_damage_mvp'
  | 'difficulty_relaxed_label'
  | 'difficulty_spicy_label'
  | 'difficulty_spicy_badge'
  | 'difficulty_relaxed_badge'
  | 'difficulty_relaxed_tooltip'
  | 'difficulty_spicy_tooltip'
  | 'difficulty_spicy_cleared_title'
  | 'difficulty_relaxed_cleared_label'
  | 'difficulty_relaxed_cleared_title'
  | 'settings_difficulty'
  | 'settings_difficulty_next_run_hint'
  | 'result_defeated_casual_hint'
  | 'result_defeated_switch_casual_btn'
  | 'result_defeated_switched_casual'
  | 'result_defeated_undo_standard_btn'
  | 'boss_enraged_badge'
  | 'shield_block_floating'
  | 'skill_iron_apron_name'
  | 'skill_iron_apron_desc'
  | 'skill_rush_hearth_unlock_name'
  | 'skill_rush_hearth_unlock_desc'
  | 'skill_ember_efficiency_name'
  | 'skill_ember_efficiency_desc'
  | 'skill_ember_prospecting_name'
  | 'skill_ember_prospecting_desc'
  | 'skill_goblin_server_name'
  | 'skill_goblin_server_desc'
  | 'skill_swift_serving_name'
  | 'skill_swift_serving_desc'
  | 'ember_charcoal_name'
  | 'ember_charcoal_chest_name'
  | 'rush_ignite_btn'
  | 'rush_stoke_btn'
  | 'rush_need_charcoal_hint'
  | 'rush_locked_hint'
  | 'rush_active_tooltip'
  | 'boss_intro_subtitle'
  | 'blessing_synergy_ready_badge'
  // Common UI & A11y
  | 'modal_loading'
  | 'close_esc_title'
  // ErrorBoundary / Crash overlay
  | 'crash_source_react'
  | 'crash_source_engine_loop'
  | 'crash_source_window_error'
  | 'crash_source_unhandled_rejection'
  | 'crash_source_manual'
  | 'crash_source_default'
  | 'crash_title'
  | 'crash_subtitle'
  | 'crash_report_id'
  | 'crash_build_version'
  | 'crash_note_label'
  | 'crash_note_placeholder'
  | 'crash_include_save'
  | 'crash_include_roguelite_save'
  | 'crash_details_summary'
  | 'crash_sending'
  | 'crash_sent_btn'
  | 'crash_send_btn'
  | 'crash_send_ok'
  | 'crash_send_unconfigured'
  | 'crash_send_failed'
  | 'crash_network_error'
  | 'crash_github_issue_btn'
  | 'crash_copy_json_btn'
  | 'crash_download_json_btn'
  | 'crash_log_copied'
  | 'crash_log_copy_failed'
  | 'crash_retry_btn'
  | 'crash_copy_save_btn'
  | 'crash_save_copied'
  | 'crash_save_empty'
  | 'crash_save_copy_failed'
  // CookingModal (Cookbook)
  | 'cookbook_title'
  | 'cookbook_stove_bonus'
  | 'cookbook_critic_bonus'
  | 'cookbook_batch_size'
  | 'cookbook_seasoning_mult'
  | 'cookbook_close_aria'
  | 'cookbook_tab_featured_title'
  | 'cookbook_tab_cookable_title'
  | 'cookbook_boiling_banner'
  | 'cookbook_chapter_heading'
  | 'cookbook_chapter_collected'
  | 'cookbook_prev_page'
  | 'cookbook_next_page'
  | 'cookbook_footer_chapter'
  | 'cookbook_mastery_title'
  | 'cookbook_mastery_progress'
  | 'cookbook_mastery_max'
  | 'cookbook_locked_short'
  | 'cookbook_selected_short'
  | 'cookbook_switch_cookable_short'
  | 'cookbook_switch_short'
  | 'cookbook_ingredient_source_title'
  | 'cookbook_locked_layer_scroll'
  | 'cookbook_locked_scroll'
  | 'cookbook_selected_full'
  | 'cookbook_switch_cookable_full'
  | 'cookbook_switch_full'
  // TrophyCabinetModal & Weapons
  | 'cabinet_tab_trophies'
  | 'cabinet_tab_weapons'
  | 'cabinet_hint_trophies'
  | 'cabinet_hint_weapons'
  | 'cabinet_close_aria'
  | 'cabinet_refined_progress'
  | 'cabinet_width_px'
  | 'cabinet_bonus_damage'
  | 'cabinet_bonus_range'
  | 'cabinet_bonus_arc'
  | 'cabinet_featured_claimed_title'
  | 'cabinet_featured_unclaimed_title'
  | 'cabinet_equipped_badge'
  | 'cabinet_stat_damage'
  | 'cabinet_stat_speed'
  | 'cabinet_stat_range'
  | 'cabinet_stat_area'
  | 'cabinet_per_star'
  | 'cabinet_refined_awake_prefix'
  | 'cabinet_material_owned_prefix'
  | 'cabinet_unlock_to_refine'
  | 'cabinet_material_label'
  | 'cabinet_material_drop_hint'
  | 'cabinet_default_boss'
  | 'cabinet_awake_effect'
  | 'cabinet_currently_equipped'
  | 'cabinet_equip_weapon'
  | 'cabinet_unlock_biome_hint'
  | 'cabinet_default_biome'
  | 'cabinet_trophy_damage_bonus'
  | 'cabinet_trophy_price_bonus'
  | 'cabinet_trophy_duration_bonus'
  | 'cabinet_trophy_kitchen_bonus'
  | 'cabinet_active_sets'
  | 'cabinet_set_active_badge'
  | 'cabinet_trophy_uncollected_title'
  | 'cabinet_trophy_uncollected_alt'
  | 'cabinet_trophy_boss_owned'
  | 'cabinet_trophy_elite_owned'
  | 'cabinet_trophy_boss_drop'
  | 'cabinet_trophy_elite_drop'
  | 'cabinet_detail_uncollected'
  | 'cabinet_detail_owned_count'
  | 'cabinet_detail_source'
  | 'cabinet_detail_drop_pity'
  | 'cabinet_detail_set_done'
  | 'cabinet_detail_set_pending'
  | 'cabinet_detail_empty_hint'
  // KitchenHUD
  | 'kitchen_rush_badge'
  | 'kitchen_business_day_title'
  | 'kitchen_business_day_label'
  | 'kitchen_gold_title'
  | 'kitchen_green_gems_title'
  | 'kitchen_red_gems_title'
  | 'kitchen_seasoning_title'
  | 'kitchen_pressure_lid_title'
  | 'kitchen_pressure_lid_badge'
  | 'kitchen_gamepad_connected'
  | 'kitchen_affordable_skills_title'
  | 'kitchen_dungeon_default'
  | 'kitchen_dungeon_short'
  | 'kitchen_recipes_alt_ready'
  | 'kitchen_recipes_short'
  | 'kitchen_cabinet_title'
  | 'kitchen_cabinet_short'
  | 'kitchen_feast_ready_title'
  | 'kitchen_feast_missing_title'
  | 'kitchen_feast_short'
  | 'kitchen_feast_host_btn'
  | 'kitchen_feast_progress_btn'
  | 'kitchen_quests_board_title'
  | 'kitchen_quests_short'
  | 'kitchen_quests_click_hint'
  | 'kitchen_featured_dish_title'
  | 'kitchen_featured_dish_badge'
  | 'kitchen_reputation_badge'
  | 'kitchen_reputation_remaining'
  | 'kitchen_critic_perm_title'
  | 'kitchen_critic_perm_badge'
  | 'kitchen_critic_compact_label'
  | 'kitchen_critic_compact_days'
  | 'biome_short_fungal_foyer'
  | 'biome_short_seafood_sewers'
  | 'biome_short_juicy_jungle'
  | 'biome_short_candy_caverns'
  | 'biome_short_sizzling_volcano'
  | 'biome_short_frostbite_freezer'
  | 'biome_short_amber_honey_cellar'
  | 'biome_short_starlight_royal_kitchen'
  // DungeonHUD
  | 'dungeon_sig_chain_lightning'
  | 'dungeon_sig_rolling_pin'
  | 'dungeon_sig_schnitzel_hammer'
  | 'dungeon_sig_spinning_spatulas'
  | 'dungeon_hp_aria'
  | 'dungeon_victory_settling'
  | 'dungeon_enemies_left'
  | 'dungeon_chest_broken_enemies_left'
  | 'dungeon_big_chest_short'
  | 'dungeon_big_chest_full'
  | 'dungeon_boss_short'
  | 'dungeon_boss_full'
  | 'dungeon_portal_short'
  | 'dungeon_auto_attack_title'
  | 'dungeon_auto_short'
  | 'dungeon_auto_state'
  | 'dungeon_on'
  | 'dungeon_off'
  | 'dungeon_kitchen_short'
  | 'dungeon_kitchen_medium'
  | 'dungeon_featured_weapon_title'
  | 'dungeon_featured_weapon_short'
  | 'dungeon_featured_weapon_full'
  | 'dungeon_fever_active_title'
  | 'dungeon_fever_short'
  | 'dungeon_fever_full'
  | 'dungeon_combo_title'
  | 'dungeon_combo_short'
  | 'dungeon_combo_full'
  | 'dungeon_synergy_title'
  | 'dungeon_room_hub'
  | 'dungeon_room_treasure'
  | 'dungeon_room_event'
  | 'dungeon_room_rest'
  | 'dungeon_room_combat'
  // GourmetCriticCard
  | 'critic_title'
  | 'critic_last_day'
  | 'critic_days_left'
  | 'critic_dismiss_title'
  | 'critic_dismiss_btn'
  | 'critic_collapse_aria'
  | 'critic_done'
  | 'critic_go_cook'
  | 'critic_go_forage'
  | 'critic_reward_label'
  | 'critic_green_gem_alt'
  | 'critic_reputation_reward'
  | 'critic_perm_reward'
  // AchievementToast
  | 'toast_achievement_unlocked'
  | 'toast_refinement_material'
  | 'toast_trophy_set_complete'
  | 'toast_trophy_new'
  | 'toast_trophy_duplicate'
  | 'toast_refinement_hint'
  | 'toast_trophy_set_bonus'
  | 'toast_trophy_source'
  | 'toast_synergy_triggered'
  // UtilityControls
  | 'utility_ctrl_kb_mouse_label'
  | 'utility_ctrl_kb_mouse_title'
  | 'utility_ctrl_mouse_only_label'
  | 'utility_ctrl_mouse_only_title'
  | 'utility_ctrl_kb_only_label'
  | 'utility_ctrl_kb_only_title'
  | 'utility_bgm_title'
  | 'utility_bgm_label'
  | 'utility_debug_title'
  // AchievementsModal
  | 'awards_title'
  | 'awards_feast_done'
  | 'awards_feast_progress'
  | 'awards_tab_achievements'
  | 'awards_tab_bestiary'
  | 'awards_tab_intro'
  | 'awards_tab_feast'
  | 'awards_intro_title'
  | 'awards_intro_heading'
  | 'awards_intro_desc'
  | 'awards_intro_replay_btn'
  | 'awards_close_aria'
  | 'awards_unlocked'
  | 'awards_locked'
  | 'awards_bosses_heading'
  | 'awards_enemies_heading'
  | 'awards_defeated_count'
  | 'awards_boss_unbeaten'
  | 'awards_enemy_unseen'
  | 'awards_feast_heading_done'
  | 'awards_feast_heading_prep'
  | 'awards_feast_desc_done'
  | 'awards_feast_desc_prep'
  | 'awards_feast_replay_btn'
  | 'awards_feast_host_btn'
  | 'awards_feast_missing_btn'
  | 'awards_feast_served'
  // BiomeSelectModal
  | 'biome_select_title'
  | 'biome_select_weapon_locked'
  | 'biome_select_close_aria'
  | 'biome_select_cleared'
  | 'biome_select_trap_label'
  | 'biome_select_best_time'
  | 'biome_select_best_kills'
  | 'biome_select_enter_btn'
  | 'biome_select_unlock_hint'
  | 'biome_select_featured_title'
  | 'biome_select_featured_close_aria'
  | 'biome_select_current_weapon'
  | 'biome_select_featured_desc_pre'
  | 'biome_select_featured_desc_mid'
  | 'biome_select_featured_desc_post'
  | 'biome_select_featured_confirm'
  | 'biome_select_featured_dont_ask'
  | 'biome_select_featured_equip_btn'
  | 'biome_select_featured_keep_btn'
  // BlessingModal
  | 'blessing_title'
  | 'blessing_subtitle'
  | 'blessing_layer_badge'
  | 'blessing_partner_label'
  | 'blessing_accept_synergy'
  | 'blessing_accept'
  | 'blessing_owned_label'
  | 'blessing_synergy_tooltip'
  | 'blessing_synergy_label'
  // EndingModal
  | 'ending_panel_1'
  | 'ending_panel_2'
  | 'ending_panel_3'
  | 'ending_panel_4'
  | 'ending_badge'
  | 'ending_title'
  | 'ending_continue_btn'
  // IntroComicModal
  | 'intro_panel_1'
  | 'intro_panel_2'
  | 'intro_panel_3'
  | 'intro_panel_4'
  | 'intro_badge'
  | 'intro_title'
  | 'intro_start_btn'
  // WeaponUnlockModal
  | 'weapon_unlock_stat_power'
  | 'weapon_unlock_stat_speed'
  | 'weapon_unlock_stat_range'
  | 'weapon_unlock_stat_area'
  | 'weapon_unlock_title'
  | 'weapon_unlock_passive_prefix'
  | 'weapon_unlock_keep_btn'
  | 'weapon_unlock_equip_btn'
  // QuestPanel
  | 'quests_close_aria'
  | 'quests_fallback_title'
  // ResultScreen
  | 'result_badge_cleared'
  | 'result_title_cleared'
  | 'result_badge_timeout'
  | 'result_title_timeout'
  | 'result_badge_ko'
  | 'result_title_ko'
  | 'result_badge_manual'
  | 'result_title_manual'
  | 'result_new_record'
  | 'result_biome_unlocked'
  | 'result_stat_progress'
  | 'result_stat_kills'
  | 'result_stat_green_gems'
  | 'result_ingredients_title'
  | 'result_ingredients_total'
  | 'result_spice_bags'
  | 'result_no_ingredients'
  | 'result_new_scrolls'
  | 'result_return_kitchen_short'
  // SkillTreeModal & SkillDetailPanel & skillTreeLayout
  | 'skill_tree_prereq_missing'
  | 'skill_tree_title_short'
  | 'skill_tree_title_full'
  | 'skill_tree_close_aria'
  | 'skill_tree_fit_all_title'
  | 'skill_tree_fit_all_btn'
  | 'skill_tree_branch_north'
  | 'skill_tree_branch_south'
  | 'skill_tree_branch_west'
  | 'skill_tree_branch_east'
  | 'skill_tree_tap_hint'
  | 'skill_tree_nodes_unit'
  | 'skill_tree_tier_unlock'
  | 'skill_tree_tier_mastery'
  | 'skill_tree_tier_advanced'
  | 'skill_tree_tier_core'
  | 'skill_tree_level_display'
  | 'skill_tree_maxed_suffix'
  | 'skill_tree_next_cost'
  | 'skill_tree_prereq_need'
  | 'skill_tree_node_maxed'
  | 'skill_tree_prereq_locked'
  | 'skill_tree_upgrade_node'
  | 'skill_tree_insufficient_currency'
  | 'skill_tree_stats_heading'
  | 'skill_tree_stat_damage'
  | 'skill_tree_stat_crit'
  | 'skill_tree_stat_boss_armor'
  | 'skill_tree_stat_sig_damage'
  | 'skill_tree_stat_arc'
  | 'skill_tree_stat_duration'
  | 'skill_tree_stat_portal_refund'
  | 'skill_tree_stat_portal_quota'
  | 'skill_tree_stat_dish_price'
  | 'skill_tree_stat_critic_perm'
  | 'skill_tree_stat_critic_perm_title'
  | 'skill_tree_stat_seasoning'
  | 'skill_tree_stat_unlocked_mult'
  | 'skill_tree_stat_cook_speed'
  | 'skill_tree_stat_rush_duration'
  | 'skill_tree_stat_charcoal_drop'
  | 'skill_tree_stat_goblins'
  | 'skill_tree_stat_goblins_val'
  | 'skill_tree_stat_waiter_speed'
  | 'skill_tree_dir_north_title'
  | 'skill_tree_dir_north_short'
  | 'skill_tree_dir_north_sub'
  | 'skill_tree_dir_east_title'
  | 'skill_tree_dir_east_short'
  | 'skill_tree_dir_east_sub'
  | 'skill_tree_dir_west_title'
  | 'skill_tree_dir_west_short'
  | 'skill_tree_dir_west_sub'
  | 'skill_tree_dir_south_title'
  | 'skill_tree_dir_south_short'
  | 'skill_tree_dir_south_sub'
  // InventoryBar
  | 'inventory_summary'
  | 'inventory_toggle_title'
  // TouchActionIcons
  | 'touch_action_dungeon'
  | 'touch_action_stoke'
  | 'touch_action_rush'
  | 'touch_action_serve'
  | 'touch_action_recipes'
  | 'touch_action_skills'
  | 'touch_action_weapons'
  | 'touch_action_trophies'
  | 'touch_action_season'
  | 'touch_action_kitchen'
  | 'touch_action_quests'
  | 'touch_action_interact'
  // AddToHomeScreenModal
  | 'a2hs_native_ready_title'
  | 'a2hs_native_ready_desc'
  | 'a2hs_ios_step1_title'
  | 'a2hs_ios_step1_desc'
  | 'a2hs_ios_step2_title'
  | 'a2hs_ios_share_label'
  | 'a2hs_ios_step2_desc'
  | 'a2hs_ios_step3_title'
  | 'a2hs_ios_step3_desc'
  | 'a2hs_android_step1_title'
  | 'a2hs_android_step1_desc'
  | 'a2hs_android_step2_title'
  | 'a2hs_android_step2_desc'
  | 'a2hs_android_step3_title'
  | 'a2hs_android_step3_desc'
  // Roguelite Mode (Hearth Trial / 灶火试炼)
  | 'roguelite_mode_name'
  | 'roguelite_mode_desc'
  | 'roguelite_archetype_default_name'
  | 'roguelite_archetype_default_desc'
  | 'roguelite_rarity_common'
  | 'roguelite_rarity_uncommon'
  | 'roguelite_rarity_rare'
  | 'roguelite_rarity_epic'
  | 'rl_rarity_mythic'
  | 'rl_wave_normal_label'
  | 'rl_wave_boss_label'
  | 'rl_mod_chain_lightning_stove_name'
  | 'rl_mod_chain_lightning_stove_desc'
  | 'rl_mod_bouncing_rolling_pin_name'
  | 'rl_mod_bouncing_rolling_pin_desc'
  | 'rl_mod_schnitzel_hammer_name'
  | 'rl_mod_schnitzel_hammer_desc'
  | 'rl_mod_orbiting_spatulas_name'
  | 'rl_mod_orbiting_spatulas_desc'
  | 'rl_mod_frost_shaved_ice_name'
  | 'rl_mod_frost_shaved_ice_desc'
  | 'rl_mod_skewer_crossbow_name'
  | 'rl_mod_skewer_crossbow_desc'
  | 'rl_mod_chili_turret_goblin_name'
  | 'rl_mod_chili_turret_goblin_desc'
  | 'rl_mod_soup_patrol_goblin_name'
  | 'rl_mod_soup_patrol_goblin_desc'
  | 'rl_mod_pepper_mortar_goblin_name'
  | 'rl_mod_pepper_mortar_goblin_desc'
  | 'rl_item_cast_iron_skillet_name'
  | 'rl_item_cast_iron_skillet_desc'
  | 'rl_item_pepper_grinder_name'
  | 'rl_item_pepper_grinder_desc'
  | 'rl_item_cleaver_whetstone_name'
  | 'rl_item_cleaver_whetstone_desc'
  | 'rl_item_blazing_chili_oil_name'
  | 'rl_item_blazing_chili_oil_desc'
  | 'rl_item_sous_chef_whistle_name'
  | 'rl_item_sous_chef_whistle_desc'
  | 'rl_item_double_edge_cleaver_name'
  | 'rl_item_double_edge_cleaver_desc'
  | 'rl_item_fermented_soy_glaze_name'
  | 'rl_item_fermented_soy_glaze_desc'
  | 'rl_item_bamboo_blowpipe_name'
  | 'rl_item_bamboo_blowpipe_desc'
  | 'rl_item_telescopic_monocle_name'
  | 'rl_item_telescopic_monocle_desc'
  | 'rl_item_thick_chef_apron_name'
  | 'rl_item_thick_chef_apron_desc'
  | 'rl_item_simmering_bone_broth_name'
  | 'rl_item_simmering_bone_broth_desc'
  | 'rl_item_greased_kitchen_clogs_name'
  | 'rl_item_greased_kitchen_clogs_desc'
  | 'rl_item_vampiric_truffle_sauce_name'
  | 'rl_item_vampiric_truffle_sauce_desc'
  | 'rl_item_emergency_souffle_name'
  | 'rl_item_emergency_souffle_desc'
  | 'rl_item_ginger_tea_thermos_name'
  | 'rl_item_ginger_tea_thermos_desc'
  | 'rl_item_bamboo_steamer_shield_name'
  | 'rl_item_bamboo_steamer_shield_desc'
  | 'rl_item_heavy_cleaver_grip_name'
  | 'rl_item_heavy_cleaver_grip_desc'
  | 'rl_item_golden_tip_jar_name'
  | 'rl_item_golden_tip_jar_desc'
  | 'rl_item_wholesale_voucher_name'
  | 'rl_item_wholesale_voucher_desc'
  | 'rl_item_magnet_soup_ladle_name'
  | 'rl_item_magnet_soup_ladle_desc'
  | 'rl_item_leftover_bounty_box_name'
  | 'rl_item_leftover_bounty_box_desc'
  | 'rl_item_vip_tasting_pass_name'
  | 'rl_item_vip_tasting_pass_desc'
  | 'rl_item_spice_abacus_name'
  | 'rl_item_spice_abacus_desc'
  | 'rl_item_michelin_fork_name'
  | 'rl_item_michelin_fork_desc'
  | 'rl_item_honey_slow_glaze_name'
  | 'rl_item_honey_slow_glaze_desc'
  | 'rl_item_asbestos_oven_mitts_name'
  | 'rl_item_asbestos_oven_mitts_desc'
  | 'rl_item_parry_wok_lid_name'
  | 'rl_item_parry_wok_lid_desc'
  | 'rl_item_pressure_relief_valve_name'
  | 'rl_item_pressure_relief_valve_desc'
  | 'rl_item_starlight_seasoning_rack_name'
  | 'rl_item_starlight_seasoning_rack_desc'
  | 'rl_item_oil_skimmer_net_name'
  | 'rl_item_oil_skimmer_net_desc'
  | 'rl_item_turbo_bellows_name'
  | 'rl_item_turbo_bellows_desc'
  | 'rl_item_starfire_crown_wok_name'
  | 'rl_item_starfire_crown_wok_desc'
  | 'rl_item_phoenix_broth_cauldron_name'
  | 'rl_item_phoenix_broth_cauldron_desc'
  | 'rl_item_grand_brigade_bell_name'
  | 'rl_item_grand_brigade_bell_desc'
  | 'rl_item_chronos_spice_hourglass_name'
  | 'rl_item_chronos_spice_hourglass_desc'
  | 'rl_wmod_spatula_heavy_parry_name'
  | 'rl_wmod_spatula_heavy_parry_desc'
  | 'rl_wmod_spatula_flame_stirfry_name'
  | 'rl_wmod_spatula_flame_stirfry_desc'
  | 'rl_wmod_spatula_ricochet_pancake_name'
  | 'rl_wmod_spatula_ricochet_pancake_desc'
  | 'rl_wmod_ranged_multishot_name'
  | 'rl_wmod_ranged_multishot_desc'
  | 'rl_wmod_ranged_pierce_burn_name'
  | 'rl_wmod_ranged_pierce_burn_desc'
  | 'rl_wmod_ranged_ricochet_name'
  | 'rl_wmod_ranged_ricochet_desc'
  // Roguelite v1-C UI keys
  | 'rl_entry_btn'
  | 'rl_entry_resume_btn'
  | 'rl_entry_new_btn'
  | 'rl_biome_card_title'
  | 'rl_biome_card_subtitle'
  | 'rl_biome_card_isolation_note'
  | 'rl_biome_card_enter_btn'
  | 'rl_biome_card_best_record'
  | 'rl_start_title'
  | 'rl_start_subtitle'
  | 'rl_start_weapon_locked_badge'
  | 'rl_start_spatula_mods_badge'
  | 'rl_start_ranged_mods_badge'
  | 'rl_start_group_melee_title'
  | 'rl_start_group_melee_hint'
  | 'rl_start_group_ranged_title'
  | 'rl_start_group_ranged_hint'
  | 'rl_start_filter_all'
  | 'rl_start_filter_melee'
  | 'rl_start_filter_ranged'
  | 'rl_weapon_style_badge_melee'
  | 'rl_weapon_style_badge_ranged'
  | 'rl_weapon_iron_spatula_tagline'
  | 'rl_weapon_iron_spatula_desc'
  | 'rl_weapon_butcher_cleaver_tagline'
  | 'rl_weapon_butcher_cleaver_desc'
  | 'rl_weapon_twin_whisks_tagline'
  | 'rl_weapon_twin_whisks_desc'
  | 'rl_weapon_skewer_lance_tagline'
  | 'rl_weapon_skewer_lance_desc'
  | 'rl_weapon_cast_iron_wok_tagline'
  | 'rl_weapon_cast_iron_wok_desc'
  | 'rl_weapon_starlight_ladle_name'
  | 'rl_weapon_starlight_ladle_tagline'
  | 'rl_weapon_pepper_mill_blaster_name'
  | 'rl_weapon_pepper_mill_blaster_tagline'
  | 'rl_weapon_frost_spit_carbine_name'
  | 'rl_weapon_frost_spit_carbine_tagline'
  | 'rl_ranged_trait_starlight_ladle'
  | 'rl_ranged_trait_pepper_mill_blaster'
  | 'rl_ranged_trait_frost_spit_carbine'
  | 'rl_start_best_wave'
  | 'rl_start_best_score'
  | 'rl_start_total_clears'
  | 'rl_start_launch_btn'
  | 'rl_start_resume_btn'
  | 'rl_start_close_aria'
  | 'rl_start_stat_damage'
  | 'rl_start_stat_speed'
  | 'rl_start_stat_range'
  | 'rl_hud_stage_wave'
  | 'rl_hud_stage_wave_boss'
  | 'rl_hud_bounty_pool'
  | 'rl_hud_bounty_pool_title'
  | 'rl_hud_level_short'
  | 'rl_hud_weapon_locked'
  | 'rl_hud_module_empty'
  | 'rl_hud_exit_btn'
  | 'rl_hud_kills_short'
  | 'rl_hud_wave_clear'
  | 'rl_hud_boss_slain'
  | 'rl_hud_boss_loot_badge'
  | 'rl_hud_boss_loot_wmod_badge'
  | 'rl_hud_boss_loot_fallback_gold'
  | 'rl_hud_boss_loot_fallback_desc'
  | 'rl_hud_boss_loot_continue_hint'
  | 'rl_hud_boss_loot_gamepad_continue_hint'
  | 'rl_levelup_title'
  | 'rl_levelup_subtitle'
  | 'rl_levelup_remaining'
  | 'rl_levelup_select_btn'
  | 'rl_levelup_reroll_btn'
  | 'rl_levelup_reroll_title'
  | 'rl_wmod_title'
  | 'rl_wmod_subtitle'
  | 'rl_wmod_subtitle_ranged'
  | 'rl_wmod_wave_badge'
  | 'rl_wmod_select_btn'
  | 'rl_blessing_wave_badge'
  | 'rl_shop_title'
  | 'rl_shop_wave_cleared'
  | 'rl_shop_reroll_btn'
  | 'rl_shop_reroll_free'
  | 'rl_shop_buy_btn'
  | 'rl_shop_sold_badge'
  | 'rl_shop_lock_btn'
  | 'rl_shop_unlock_btn'
  | 'rl_shop_locked_badge'
  | 'rl_shop_type_item'
  | 'rl_shop_type_module'
  | 'rl_shop_stacks'
  | 'rl_shop_max_stacks'
  | 'rl_shop_slots_full'
  | 'rl_shop_auto_merge_hint'
  | 'rl_shop_modules_title'
  | 'rl_shop_module_empty'
  | 'rl_shop_module_tier'
  | 'rl_shop_module_merge_btn'
  | 'rl_shop_module_sell_btn'
  | 'rl_shop_module_sell_detail_btn'
  | 'rl_shop_module_stats'
  | 'rl_shop_module_stats_compact'
  | 'rl_shop_module_detail_power'
  | 'rl_shop_module_detail_cooldown'
  | 'rl_shop_module_detail_count'
  | 'rl_shop_module_detail_range'
  | 'rl_shop_module_detail_passive'
  | 'rl_shop_module_inspect_hint'
  | 'rl_shop_stats_title'
  | 'rl_shop_next_wave_btn'
  | 'rl_shop_finish_run_btn'
  | 'rl_shop_owned_items_label'
  | 'rl_shop_owned_items_title'
  | 'rl_shop_owned_items_empty'
  | 'rl_shop_item_detail_per_stack'
  | 'rl_shop_item_detail_total'
  | 'rl_shop_detail_gamepad_back'
  | 'rl_shop_wmod_badge'
  | 'rl_stat_max_hp'
  | 'rl_stat_hp_regen'
  | 'rl_stat_armor'
  | 'rl_stat_dodge'
  | 'rl_stat_flat_damage'
  | 'rl_stat_damage'
  | 'rl_stat_attack_speed'
  | 'rl_stat_crit_chance'
  | 'rl_stat_crit_damage'
  | 'rl_stat_lifesteal'
  | 'rl_stat_move_speed'
  | 'rl_stat_attack_range'
  | 'rl_stat_pickup_radius'
  | 'rl_stat_luck'
  | 'rl_stat_skill_cd'
  | 'rl_stat_summon_power'
  | 'rl_stat_shop_discount'
  | 'rl_stat_enemy_bullet_speed'
  | 'rl_result_victory_title'
  | 'rl_result_victory_badge'
  | 'rl_result_defeat_title'
  | 'rl_result_defeat_badge'
  | 'rl_result_score_label'
  | 'rl_result_wave_label'
  | 'rl_result_kills_label'
  | 'rl_result_bosses_label'
  | 'rl_result_new_best_score'
  | 'rl_result_build_summary'
  | 'rl_result_weapon_label'
  | 'rl_result_mods_label'
  | 'rl_result_blessings_label'
  | 'rl_result_modules_label'
  | 'rl_result_items_count'
  | 'rl_result_retry_btn'
  | 'rl_result_return_title_btn'
  | 'rl_result_return_kitchen_btn'
  | 'rl_boss_speed_kill_float'
  | 'rl_hud_boss_speed_bonus'
  | 'rl_result_level_duration_label'
  | 'rl_result_kills_breakdown'
  | 'rl_result_defeat_banner'
  | 'rl_defeat_cause_enemy'
  | 'rl_defeat_cause_projectile'
  | 'rl_defeat_cause_trap'
  | 'rl_defeat_cause_boss'
  | 'rl_result_combat_stats_title'
  | 'rl_result_damage_weapon'
  | 'rl_result_damage_module'
  | 'rl_result_damage_total'
  | 'rl_result_hits_dodges_label'
  | 'rl_result_healing_label'
  | 'rl_result_gold_flow_label'
  | 'rl_result_fastest_boss_label'
  | 'rl_result_speed_bonus_gold_label'
  | 'rl_result_final_stats_title'
  | 'rl_result_stats_expand'
  | 'rl_result_stats_collapse'
  | 'rl_result_build_inspect_hint'
  | 'rl_result_items_wall_label'
  | 'rl_phoenix_aegis_float'
  | 'rl_parry_reflect_float'
  | 'rl_bounty_float_tag'
  | 'rl_banner_boss_slain_chest'
  | 'rl_banner_wave_cleared'
  | 'rl_banner_boss_wave_survived'
  | 'rl_banner_boss_wave_start'
  | 'rl_banner_wave_start'
  | 'rl_save_write_failed_notice'
  | 'rl_result_items_empty'
  | 'rl_result_items_inspect_hint'
  | 'rl_result_saved_history_badge'
  | 'rl_start_tab_weapons'
  | 'rl_start_tab_history'
  | 'rl_history_empty_title'
  | 'rl_history_empty_desc'
  | 'rl_history_back_to_list'
  | 'rl_history_detail_title'
  | 'rl_history_count_hint'
  | 'rl_history_outcome_victory'
  | 'rl_history_outcome_defeat'
  | 'onboarding_step_1_touch'
  | 'onboarding_step_1_desktop'
  | 'onboarding_step_2_touch'
  | 'onboarding_step_2_desktop'
  | 'onboarding_step_3'
  | 'onboarding_step_4'
  | 'cauldron_rush_no_charcoal_prompt'
  | 'cauldron_rush_stoke_prompt'
  | 'cauldron_rush_ignite_prompt'
  | 'rl_shop_preview_label'
  | 'rl_shop_stat_capped'
  | 'rl_shop_offer_preview_aria'
  | 'rl_shop_merge_upgrade_badge'
  | 'rl_shop_merge_preview_hint'
  | 'dungeon_blessings_summary_label'
  | 'dungeon_blessings_synergies_summary_label'
  | 'dungeon_blessings_popover_title'
  | 'dungeon_blessings_inspect_aria'
  | 'pause_audio_settings_aria'
  | 'pause_bgm_on'
  | 'pause_bgm_off'
  | 'pause_sound_on'
  | 'pause_sound_muted'
  | 'pause_open_settings'
  | 'weapon_inspect_mastery_label'
  | 'weapon_inspect_featured_bonus';

const MESSAGES: Record<Locale, Record<TranslationKey, string>> = {
  zh: {
    app_subtitle: '地 牢 大 厨',
    title_tagline:
      '挥舞菜刀深入 {biomes} 大暗黑手绘地牢采集怪物食材，回地下厨房烹煮 {recipes} 道美味料理，点亮四向羊皮卷技能树！',
    title_continue: '继续大厨冒险',
    title_enter: '进入大厨厨房',
    title_settings: '⚙️ 设置',
    title_controls_hint: 'WASD / 手柄移动 · 鼠标/自动瞄准 · E 交互',
    hud_dungeon_btn: '出征',
    hud_kitchen_btn: '返回厨房',
    hud_skill_tree: '技能树',
    hud_recipes: '菜谱书',
    hud_quests: '委托任务',
    hud_achievements: '成就',
    hud_settings: '设置',
    hud_auto_attack: '自动挥砍',
    hud_manual_attack: '手动挥砍',
    hud_retreat: '撤离',
    hud_tasks: '委托任务',
    hud_all_claimed: '全部完成',
    hud_claim_ready: '可领红宝石！',
    hud_portal_open: '传送门已开！',
    hud_big_chest_open: '打破大宝箱！',
    hud_paused_title: '游戏已暂停',
    hud_paused_desc: '暂停期间地牢倒计时已冻结',
    hud_resume: '继续冒险',
    settings_title: '设置',
    settings_audio: '音频与音量',
    settings_master_vol: '主音量',
    settings_sfx_vol: '音效音量',
    settings_bgm_vol: '音乐音量',
    settings_soft_combat_sfx: '高频战斗音柔和',
    settings_soft_combat_sfx_desc: '柔和连续挥砍与技能高频音，保留受击与危险提示清晰度',
    settings_mute: '静音',
    settings_bgm: '开启 BGM',
    settings_comfort: '画面与视觉辅助',
    settings_graphics_quality: '画质预设',
    settings_quality_high: '高',
    settings_quality_medium: '中',
    settings_quality_low: '低',
    settings_graphics_quality_desc: '调节画面清晰度、光影与粒子效果',
    settings_screen_shake: '屏幕震动',
    settings_hit_flash: '受击闪白与顿帧',
    settings_high_contrast: '高对比度主角与瞄准轮廓',
    settings_reduced_player_vfx: '精简己方特效',
    settings_reduced_player_vfx_desc: '降低挥砍与招牌技特效浓度，让敌方弹幕更清晰',
    settings_compact_damage_numbers: '精简伤害数字',
    settings_compact_damage_numbers_desc: '缩小并精简普通打怪飘字，保留暴击与自身受击提示',
    settings_compact_cone: '精准扇形上限（210°）',
    settings_compact_cone_desc: '超出 210° 的攻击角度将转化为额外伤害与射程',
    settings_controls: '操控与辅助',
    settings_control_mode: '操作模式',
    settings_auto_attack: '自动连续挥砍',
    settings_auto_aim: '智能自动瞄准最近怪物',
    settings_auto_aim_desc: '自动面向最近的敌人或大宝箱挥砍',
    settings_keybindings: '自定义按键（点击后按下新键）',
    settings_reset_keys: '恢复默认键位',
    settings_press_key: '请按键...',
    settings_language: '界面语言',
    settings_save: '存档管理',
    settings_export: '生成并复制存档码',
    settings_import: '导入存档码',
    settings_import_confirm: '确认覆盖导入？',
    settings_import_placeholder: '粘贴存档码...',
    settings_copy_ok: '已复制存档码到剪贴板！',
    settings_import_ok: '存档导入成功！',
    settings_import_fail: '存档码无效或已损坏，请检查后重试。',
    settings_backup_hint: '每次保存都会自动轮换保留上一份备份槽，导入前请先导出备份。',
    settings_clear_save: '清空存档重开',
    settings_clear_confirm: '确认清空？',
    close: '关闭',
    skill_tree_title: '炉灶四向技能树',
    skill_tree_stove_view: '炉灶蓝图',
    skill_tree_list_view: '列表视图',
    skill_tree_upgrade: '升级',
    skill_tree_max: 'MAX',
    skill_tree_locked: '未解锁',
    skill_tree_gamepad_hint: '方向键/手柄摇杆选节点 · Enter/A 升级 · Esc/B 关闭',
    quests_title: '哥布林委托板',
    quests_subtitle: '完成委托即可领取红宝石奖励',
    quests_claim: '领取红宝石',
    quests_in_progress: '进行中',
    result_cleared: '区域通关！大宝箱击破',
    result_timeout: '倒计时归零 · 满载而归',
    result_ko: '体力耗尽 · 紧急撤回厨房',
    result_manual: '提前撤离地牢',
    result_return_kitchen: '回厨房烹煮料理',
    result_retry_dungeon: '再次下地牢',
    save_corrupt_notice: '检测到旧存档损坏，已自动备份原数据并启用新存档。',
    save_migrated_notice: '旧版存档已自动升级至最新格式，进度完整保留！',
    save_future_version_notice:
      '检测到更新版本的存档，已进入只读保护模式（原存档未改动），请刷新或升级客户端后再游玩。',
    save_future_version_title: '存档来自更新版本 · 只读保护已开启',
    save_future_version_desc:
      '本地存档版本高于当前客户端，已阻止所有写入以保护原始数据，建议刷新或升级客户端。',
    save_future_version_refresh: '立即刷新',
    save_cross_tab_conflict_notice:
      '检测到其他标签页已更新存档，本页已进入只读保护以防覆盖，请刷新页面重载最新进度。',
    save_write_failed_title: '存档保存失败（存储空间可能已满），将自动重试',
    save_write_failed_exhausted: '多次自动保存失败（存储空间不足），请清理空间或导出存档码备份',
    save_write_retry_btn: '重试保存',
    save_write_dismiss_btn: '知道了',
    settings_future_readonly_hint:
      '当前处于高版本存档只读保护模式，导入与清空写入已锁定，以防覆盖本地原存档。',
    mobile_rotate_title: '建议横屏游玩',
    mobile_rotate_desc:
      '《地牢大厨》采用 16:9 横版厨房与地牢视野，将手机横置可获得更舒适的摇杆操作与完整技能树体验。',
    mobile_rotate_continue: '仍然竖屏继续',
    hud_fullscreen: '全屏',
    hud_exit_fullscreen: '退出全屏',
    hud_pause: '暂停',
    touch_interact_hint: '点击右侧交互键或直接点站点',
    touch_joystick_hint: '左半屏拖动移动',
    update_banner_title: '发现新版本，进度已自动保存',
    update_banner_btn: '立即更新',
    update_banner_later: '稍后',
    settings_version_title: '版本与自动更新',
    settings_check_update: '检查更新',
    settings_checking: '检查中...',
    settings_up_to_date: '已是最新版本',
    settings_update_ready: '发现新版本，点击立即刷新升级！',
    settings_touch_title: '触屏操控与震动反馈',
    settings_haptics: '战斗与升级震动反馈（支持的设备）',
    settings_left_handed: '左手模式（摇杆移至右侧，交互/瞄准移至左侧）',
    settings_idle_guide: '静置时显示半透明摇杆位置提示圈',
    settings_joystick_scale: '虚拟摇杆大小',
    settings_show_kb: '展开外接键盘 / 鼠标设置 ▾',
    settings_hide_kb: '收起外接键盘 / 鼠标设置 ▴',
    a2hs_banner_title: '📱 添加到主屏幕 · 全屏畅玩体验更好',
    a2hs_banner_desc: '隐藏浏览器地址栏、更大游戏视野，还支持离线打开！',
    a2hs_install_now: '一键添加',
    a2hs_how_to: '添加教程',
    a2hs_modal_title: '如何添加到主屏幕？',
    a2hs_modal_subtitle: '3 步变成全屏原生 App 体验，隐藏顶部地址栏且支持离线启动',
    weapon_mastery_title: '兵器精通共鸣',
    weapon_mastery_damage: '普攻伤害',
    weapon_mastery_move_speed: '移动速度',
    weapon_mastery_kills: '击杀进度',
    weapon_mastery_max: '已满星宗师',
    weapon_active_mastery_label: '装备专属精通',
    weapon_featured_today: '今日趁手',
    weapon_refined_badge: '✦ 已精炼',
    weapon_refine_btn: '精炼觉醒',
    result_damage_title: '输出占比',
    result_damage_basic: '普攻',
    result_damage_signature: '绝技',
    result_damage_blessing: '祝福',
    result_damage_other: '其他',
    result_damage_mvp: 'MVP',
    difficulty_relaxed_label: '🌿 休闲',
    difficulty_spicy_label: '标准',
    difficulty_spicy_badge: '标准',
    difficulty_relaxed_badge: '🌿 休闲',
    difficulty_relaxed_tooltip:
      '休闲模式：缓和机关与 Boss 节奏、精英不反击、受击无敌更长，轻松采材（全收益 100%）',
    difficulty_spicy_tooltip:
      '标准模式：完整机关、黄金精英反击与 Boss 狂暴二阶段体验（全收益 100%）',
    difficulty_spicy_cleared_title: '已在标准模式通关',
    difficulty_relaxed_cleared_label: '🌿 休闲通关',
    difficulty_relaxed_cleared_title: '已在休闲模式通关（在标准模式击败头领可升级为 👑 已通关）',
    settings_difficulty: '地牢难度',
    settings_difficulty_next_run_hint: '当前地牢进行中，切换难度将在下次进入地牢时生效。',
    result_defeated_casual_hint:
      '觉得战斗偏紧张？可切至 🌿 休闲模式（全收益 100%，随时可在设置切回）',
    result_defeated_switch_casual_btn: '切换至 🌿 休闲',
    result_defeated_switched_casual: '✓ 已切换至 🌿 休闲模式，下次进入地牢生效',
    result_defeated_undo_standard_btn: '切回标准',
    boss_enraged_badge: '🔥 狂暴',
    shield_block_floating: '🛡️ 格挡',
    skill_iron_apron_name: '铁板围裙',
    skill_iron_apron_desc: '每级提升最大生命值 +10（+0.5 顶厨师帽），最高 8 级',
    skill_rush_hearth_unlock_name: '烈焰旺火灶',
    skill_rush_hearth_unlock_desc:
      '解锁厨房「旺火模式」：在大锅处交互（靠近按 E/手柄确认键，或直接点击大锅 / 按 R）消耗「炽焰炭晶」开启并添炭续火，期间厨房烹饪速度 ×2',
    skill_ember_efficiency_name: '精燃炭艺',
    skill_ember_efficiency_desc:
      '每级使单块「炽焰炭晶」提供的旺火持续时间 +25%，满级单块可持续 3 秒',
    skill_ember_prospecting_name: '炭晶寻踪',
    skill_ember_prospecting_desc: '每级使精英、第 4 层头领与每层大厅额外产出「炽焰炭晶」的概率 +8%',
    skill_goblin_server_name: '哥布林端菜员',
    skill_goblin_server_desc:
      'Lv1/Lv3 各雇佣 1 名哥布林端菜员自动端菜（共 2 名），Lv2 解锁自动撒料，Lv4 解锁 VIP 优先传菜',
    skill_swift_serving_name: '疾风传菜',
    skill_swift_serving_desc: '每级提升哥布林端菜员移动与传菜速度 +10%',
    ember_charcoal_name: '炽焰炭晶',
    ember_charcoal_chest_name: '炽焰炭箱',
    rush_ignite_btn: '开启旺火',
    rush_stoke_btn: '添炭',
    rush_need_charcoal_hint: '地牢获取炽焰炭晶',
    rush_locked_hint: '在炉灶技能树解锁【烈焰旺火灶】',
    rush_active_tooltip: '旺火模式：大锅烹煮速度 ×2',
    boss_intro_subtitle: '头领现身',
    blessing_synergy_ready_badge: '连携觉醒',
    // Common UI & A11y
    modal_loading: '正在加载界面...',
    close_esc_title: '关闭 (Esc)',
    // ErrorBoundary / Crash overlay
    crash_source_react: '界面渲染异常',
    crash_source_engine_loop: '引擎主循环异常',
    crash_source_window_error: '运行时脚本异常',
    crash_source_unhandled_rejection: '未捕获异步异常',
    crash_source_manual: '手动诊断报告',
    crash_source_default: '运行时异常',
    crash_title: '厨房灶火意外熄灭了',
    crash_subtitle: '游戏遇到异常并已保护本地存档，你可以将诊断日志发给开发者排查。',
    crash_report_id: '报告编号：{id}',
    crash_build_version: '构建版本：{version}',
    crash_note_label: '崩溃前你在做什么？（选填，有助于快速复现）',
    crash_note_placeholder: '例如：刚打完第2层 Boss，点开烹饪弹窗时卡住',
    crash_include_save: '附带当前 Base64 存档（便于复现问题，默认不勾选）',
    crash_include_roguelite_save: '附带当前肉鸽试炼 Base64 存档（便于复现问题，默认不勾选）',
    crash_details_summary: '查看诊断日志详情（状态快照 + 最近 {count} 条操作轨迹）',
    crash_sending: '⏳ 发送中...',
    crash_sent_btn: '✓ 已发送',
    crash_send_btn: '📤 发送崩溃日志',
    crash_send_ok: '✓ 崩溃日志已发送（编号 {id}），感谢协助排查！',
    crash_send_unconfigured:
      '当前环境未配置 Webhook 地址（VITE_CRASH_WEBHOOK_URL），请使用下方「提交 GitHub Issue」或「下载 .json」发送给开发者。',
    crash_send_failed: '发送失败（{error}），可使用下方「复制日志」或「下载 .json」兜底。',
    crash_network_error: '网络异常',
    crash_github_issue_btn: '🐛 提交 GitHub Issue',
    crash_copy_json_btn: '📄 复制日志 JSON',
    crash_download_json_btn: '💾 下载 .json',
    crash_log_copied: '✓ 已复制完整崩溃诊断 JSON，可直接粘贴发送给开发者。',
    crash_log_copy_failed: '剪贴板受限，请点击「💾 下载 .json」保存日志文件。',
    crash_retry_btn: '🔄 重试',
    crash_copy_save_btn: '📋 复制当前 Base64 存档',
    crash_save_copied: '✓ 已复制当前 localStorage Base64 存档，可在设置中随时导入恢复。',
    crash_save_empty: '当前浏览器尚未写入本地存档（localStorage 为空）。',
    crash_save_copy_failed: '剪贴板权限受限，请手动全选下方 Base64 存档文本复制：',
    // CookingModal (Cookbook)
    cookbook_title: '📖 大厨菜谱书（{unlocked}/{total}）',
    cookbook_stove_bonus: '含 {pct}% 炉灶溢价',
    cookbook_critic_bonus: ' · 🏅 评鉴 +{pct}%',
    cookbook_batch_size: ' · 每锅 {count} 碗',
    cookbook_seasoning_mult: ' · ✨ 撒料 ×{mult}',
    cookbook_close_aria: '关闭菜谱书',
    cookbook_tab_featured_title: '本页含今日热门料理 ×1.5 售价',
    cookbook_tab_cookable_title: '本页有可立即烹煮的料理',
    cookbook_boiling_banner: '大锅正在烹煮「{dish}」（{pct}%），切换配方将在本锅完成后生效。',
    cookbook_chapter_heading: '第 {order} 章 · {biome}',
    cookbook_chapter_collected: '本章已收录 {unlocked}/{total}',
    cookbook_prev_page: '◀ 上一页',
    cookbook_next_page: '下一页 ▶',
    cookbook_footer_chapter: '第 {page} / {total} 章 · {biome}',
    cookbook_mastery_title: '已烹煮 {count} 碗 · 熟练度加成 +{pct}%',
    cookbook_mastery_progress: '{count}/{next}碗',
    cookbook_mastery_max: '{count}碗 满星',
    cookbook_locked_short: '🔒 卷轴',
    cookbook_selected_short: '✓ 选用中',
    cookbook_switch_cookable_short: '切换可煮',
    cookbook_switch_short: '切换',
    cookbook_ingredient_source_title: '产出区域：{biome}',
    cookbook_locked_layer_scroll: '第{layer}层卷轴',
    cookbook_locked_scroll: '卷轴解锁',
    cookbook_selected_full: '✓ 当前选用',
    cookbook_switch_cookable_full: '切换并可煮',
    cookbook_switch_full: '切换此菜',
    // TrophyCabinetModal & Weapons
    cabinet_tab_trophies: '🏆 奇珍 ({collected}/{total})',
    cabinet_tab_weapons: '⚔️ 兵器架 ({unlocked}/{total})',
    cabinet_hint_trophies: '集齐单区全部 4 件奇珍可点亮金框并激活区域套装加成',
    cabinet_hint_weapons: '自由切换 6 把特色厨具兵器 · 提升专属精通并精炼觉醒普攻样式',
    cabinet_close_aria: '关闭奇珍展示柜',
    cabinet_refined_progress: '✦ 精炼 {count}/{total}',
    cabinet_width_px: '宽 {width}px',
    cabinet_bonus_damage: '伤害 +{pct}%',
    cabinet_bonus_range: '射程 +{px}px',
    cabinet_bonus_arc: '扇角 +{deg}°',
    cabinet_featured_claimed_title: '今日趁手神兵：本局精通获取 +35%（今日首战香料袋已领）',
    cabinet_featured_unclaimed_title:
      '今日趁手神兵：携此兵器出征精通获取 +35%，首战满10杀或通关额外 +1 香料袋！',
    cabinet_equipped_badge: '✓ 已装备',
    cabinet_stat_damage: '伤害',
    cabinet_stat_speed: '攻速',
    cabinet_stat_range: '射程',
    cabinet_stat_area: '范围',
    cabinet_per_star: '每星：{desc}',
    cabinet_refined_awake_prefix: '✦ 精炼觉醒【{title}】：',
    cabinet_material_owned_prefix: '✨ 已持秘材「{material}」：',
    cabinet_unlock_to_refine: '解锁该兵器后即可精炼觉醒',
    cabinet_material_label: '⚒️ 精炼秘材「{material}」',
    cabinet_material_drop_hint: '（击败「{biome} · {boss}」极低概率掉落）',
    cabinet_default_boss: '指定头领',
    cabinet_awake_effect: '觉醒效果：{desc}',
    cabinet_currently_equipped: '✓ 当前正在使用',
    cabinet_equip_weapon: '⚔️ 装备 {name}',
    cabinet_unlock_biome_hint: '🔒 通关「{biome}」第 4 层解锁',
    cabinet_default_biome: '指定区域',
    cabinet_trophy_damage_bonus: '⚔️ 普攻伤害 +{pct}%',
    cabinet_trophy_price_bonus: '🪙 全菜售价 +{pct}%',
    cabinet_trophy_duration_bonus: '⏱ 探险时长 +{sec}s',
    cabinet_trophy_kitchen_bonus: '🔥 烹煮 +{cookPct}% · 上菜 +{servePct}%',
    cabinet_active_sets: '已激活套装 {completed}/{total} 区',
    cabinet_set_active_badge: '✨ 套装已激活',
    cabinet_trophy_uncollected_title: '未收集 · 源自 {source}（当前掉率 {pct}%）',
    cabinet_trophy_uncollected_alt: '未收集藏品',
    cabinet_trophy_boss_owned: '首领珍藏',
    cabinet_trophy_elite_owned: '精英珍藏',
    cabinet_trophy_boss_drop: '首领掉落',
    cabinet_trophy_elite_drop: '精英掉落',
    cabinet_detail_uncollected: '未收集奇珍',
    cabinet_detail_owned_count: '已收藏 ×{count}',
    cabinet_detail_source: '源自：{source}',
    cabinet_detail_drop_pity: '当前掉率 {pct}%（保底进度 {miss}/{cap}）',
    cabinet_detail_set_done: '✨ 所属生态 4/4 套装已激活',
    cabinet_detail_set_pending: '集齐所属生态 4/4 可激活区域套装加成',
    cabinet_detail_empty_hint: '点击任意奇珍槽位查看掉率、保底进度与套装加成',
    // KitchenHUD
    kitchen_rush_badge: '🔥 旺火 {sec}s',
    kitchen_business_day_title: '每进入一次地牢探险，营业天数 +1',
    kitchen_business_day_label: '营业第 {day} 天',
    kitchen_gold_title: '金币：{amount}',
    kitchen_green_gems_title: '绿宝石：{amount}',
    kitchen_red_gems_title: '红宝石：{amount}',
    kitchen_seasoning_title: '紫色香料袋：{amount}（在秘制调味台撒料使料理售价 ×2）',
    kitchen_pressure_lid_title: '高压焖煮盖蓄热生效中：库存充裕（≥5份）时额外加速大锅烹煮',
    kitchen_pressure_lid_badge: '💨 高压蓄热',
    kitchen_gamepad_connected: '🎮 {badge} 手柄已连接',
    kitchen_affordable_skills_title: '当前有 {count} 项技能可升级',
    kitchen_dungeon_default: '下地牢',
    kitchen_dungeon_short: '地牢',
    kitchen_recipes_alt_ready: '可切菜谱',
    kitchen_recipes_short: '菜谱',
    kitchen_cabinet_title: '奇珍展示柜（已收集 {collected}/{total}）',
    kitchen_cabinet_short: '展示柜',
    kitchen_feast_ready_title: '全区奇珍食材齐备！点击消耗各区奇珍食材各 1 份，烹制终极团圆宴',
    kitchen_feast_missing_title: '集齐各区奇珍食材各 1 份即可烹制终极团圆宴（还缺：{missing}）',
    kitchen_feast_short: '团圆',
    kitchen_feast_host_btn: '烹制终极团圆宴',
    kitchen_feast_progress_btn: '团圆宴 {ready}/{total}',
    kitchen_quests_board_title: '点击查看并领取全部委托任务',
    kitchen_quests_short: '委托',
    kitchen_quests_click_hint: '点击打开委托板',
    kitchen_featured_dish_title: '今日热门料理：售卖「{dish}」立享 ×1.5 金币',
    kitchen_featured_dish_badge: '👑 今日热门 ×1.5',
    kitchen_reputation_badge: '⭐ 三星口碑 +30%',
    kitchen_reputation_remaining: '余 {count} 碗',
    kitchen_critic_perm_title:
      '美食评论家永久加成：已完成 {count} 次满星评鉴，全菜售价永久 +{pct}%（上限 +{cap}%）',
    kitchen_critic_perm_badge: '🏅 评鉴永久售价',
    kitchen_critic_compact_label: '特单',
    kitchen_critic_compact_days: '{delivered}/{required}·{days}天',
    biome_short_fungal_foyer: '菌菇',
    biome_short_seafood_sewers: '下水道',
    biome_short_juicy_jungle: '丛林',
    biome_short_candy_caverns: '糖果',
    biome_short_sizzling_volcano: '熔炉',
    biome_short_frostbite_freezer: '冰窖',
    biome_short_amber_honey_cellar: '酒窖',
    biome_short_starlight_royal_kitchen: '星殿',
    // DungeonHUD
    dungeon_sig_chain_lightning: '连锁闪电',
    dungeon_sig_rolling_pin: '擀面杖',
    dungeon_sig_schnitzel_hammer: '重锤',
    dungeon_sig_spinning_spatulas: '旋铲',
    dungeon_hp_aria: '生命值 {hp}/{maxHp}',
    dungeon_victory_settling: '凯旋结算中…',
    dungeon_enemies_left: '余 {count} 怪',
    dungeon_chest_broken_enemies_left: '宝箱已破 · 余 {count} 怪',
    dungeon_big_chest_short: '大宝箱',
    dungeon_big_chest_full: '一刀开箱',
    dungeon_boss_short: '头领战',
    dungeon_boss_full: '生态头领',
    dungeon_portal_short: '传送门',
    dungeon_auto_attack_title: '开启后将按攻速自动挥砍',
    dungeon_auto_short: '自动',
    dungeon_auto_state: '自动: {state}',
    dungeon_on: '开',
    dungeon_off: '关',
    dungeon_kitchen_short: '回厨',
    dungeon_kitchen_medium: '厨房',
    dungeon_featured_weapon_title: '今日趁手「{weapon}」加持：本局兵器精通获取 +{pct}%',
    dungeon_featured_weapon_short: '趁手 +{pct}%',
    dungeon_featured_weapon_full: '今日趁手 · 精通+{pct}%',
    dungeon_fever_active_title: '猛火狂热生效中：挥砍攻速 +10%，移动速度 +6%',
    dungeon_fever_short: '狂热 {sec}s',
    dungeon_fever_full: '猛火狂热 {sec}s · 攻速+10% 移速+6%',
    dungeon_combo_title: '连续击杀积攒猛火狂热，点燃后 5 秒内挥砍攻速 +10%、移动速度 +6%',
    dungeon_combo_short: '连击×{count}',
    dungeon_combo_full: '连击 ×{count}（蓄力狂热：攻速+10% 移速+6%）',
    dungeon_synergy_title: '羁绊共鸣·{name}：{desc}',
    dungeon_room_hub: '主厅',
    dungeon_room_treasure: '宝藏房',
    dungeon_room_event: '奇遇房',
    dungeon_room_rest: '暖汤驿站',
    dungeon_room_combat: '怪物巢穴',
    // GourmetCriticCard
    critic_title: '🎩 美食评论家',
    critic_last_day: '今日最后 1 天',
    critic_days_left: '候场剩余 {days} 天',
    critic_dismiss_title: '礼貌暂辞（无惩罚，{days} 个营业日后再来）',
    critic_dismiss_btn: '暂辞',
    critic_collapse_aria: '收起特单',
    critic_done: '✓ 完成',
    critic_go_cook: '去烹饪',
    critic_go_forage: '去寻材',
    critic_reward_label: '满星赏',
    critic_green_gem_alt: '绿宝石',
    critic_reputation_reward: '⭐ {count}碗 +',
    critic_perm_reward: '🏅 永久+{pct}%/{cap}%',
    // AchievementToast
    toast_achievement_unlocked: '✨ 成就解锁',
    toast_refinement_material: '✨ 稀世精炼秘材入手！',
    toast_trophy_set_complete: '👑 「{biome}」4/4 全藏金框点亮！',
    toast_trophy_new: '✨ 稀世奇珍入柜！',
    toast_trophy_duplicate: '✨ 再获稀世奇珍！',
    toast_refinement_hint: '源自 {source} · 返回厨房兵器架即可精炼觉醒',
    toast_trophy_set_bonus: '套装祝福激活：全局伤害 +5% · 菜价 +2% · 时长 +1s · +5% 烹煮',
    toast_trophy_source: '源自 {source} · 已陈列至厨房奇珍展示柜',
    toast_synergy_triggered: '连携触发',
    // UtilityControls
    utility_ctrl_kb_mouse_label: '键鼠',
    utility_ctrl_kb_mouse_title: '当前：WASD 移动 + 鼠标瞄准（点击切换纯鼠标）',
    utility_ctrl_mouse_only_label: '纯鼠',
    utility_ctrl_mouse_only_title: '当前：纯鼠标跟随移动（点击切换纯键盘）',
    utility_ctrl_kb_only_label: '纯键',
    utility_ctrl_kb_only_title: '当前：纯键盘移动与自动转向 + Space/J 攻击（点击切换键鼠）',
    utility_bgm_title: '背景音乐',
    utility_bgm_label: '音乐',
    utility_debug_title: '调试面板 (` / F2)',
    // AchievementsModal
    awards_title: '大厨荣誉册',
    awards_feast_done: '🍽️ 终极团圆结局 · 已达成',
    awards_feast_progress: '🍽️ 终极团圆宴 · {ready}/{total}',
    awards_tab_achievements: '🏆 成就',
    awards_tab_bestiary: '📖 图鉴',
    awards_tab_intro: '📜 序章',
    awards_tab_feast: '🍽️ 团圆结局',
    awards_intro_title: '📜 序章漫画 · 冒险启程',
    awards_intro_heading: '序章漫画 · 厨房骑士的启程',
    awards_intro_desc:
      '重温四格手绘序章漫画，回味厨师骑士挥舞菜刀、深入暗黑地牢寻回美味与家人的初心。',
    awards_intro_replay_btn: '📖 全屏重看序章漫画',
    awards_close_aria: '关闭荣誉册',
    awards_unlocked: '已解锁',
    awards_locked: '未达成',
    awards_bosses_heading: '👑 生态头领（{discovered}/{total}）',
    awards_enemies_heading: '🍖 生态食材怪（{discovered}/{total}）',
    awards_defeated_count: '击败 ×{kills}',
    awards_boss_unbeaten: '未击败',
    awards_enemy_unseen: '未遭遇',
    awards_feast_heading_done: '全家团圆宴 · 已圆满开席',
    awards_feast_heading_prep: '终极团圆宴 · 奇珍食材筹备',
    awards_feast_desc_done:
      '你已集齐各地牢稀世奇珍，亲手烹制出温暖全家的终极团圆宴！随时可在此免费重温团圆结局漫画。',
    awards_feast_desc_prep:
      '集齐各个生态区的珍稀食材各 1 份，即可在厨房烹制终极团圆宴并解锁团圆结局漫画。',
    awards_feast_replay_btn: '📖 重温团圆结局漫画',
    awards_feast_host_btn: '🍽️ 立即烹制终极团圆宴',
    awards_feast_missing_btn: '尚缺 {count} 种奇珍食材',
    awards_feast_served: '✓ 已献宴',
    // BiomeSelectModal
    biome_select_title: '生态洞窟出征图',
    biome_select_weapon_locked: '{weapon}（通关对应生态解锁）',
    biome_select_close_aria: '关闭出征选择',
    biome_select_cleared: '已通关',
    biome_select_trap_label: '机关：{trap}',
    biome_select_best_time: '最佳余时 {sec}s',
    biome_select_best_kills: '最高 {kills} 杀',
    biome_select_enter_btn: '进入 {biome} 探险',
    biome_select_unlock_hint: '通关上一区域第 4 层大宝箱解锁',
    biome_select_featured_title: '今日趁手神兵提醒',
    biome_select_featured_close_aria: '关闭提醒',
    biome_select_current_weapon: '当前装备',
    biome_select_featured_desc_pre: '携「{weapon}」出征：本局精通获取 ',
    biome_select_featured_desc_mid: '，首战满 10 杀或通关额外 +1 ',
    biome_select_featured_desc_post: '香料袋！',
    biome_select_featured_confirm: '是否替换为今日趁手神兵？',
    biome_select_featured_dont_ask: '不再提醒',
    biome_select_featured_equip_btn: '立即替换',
    biome_select_featured_keep_btn: '保持当前出征',
    // BlessingModal
    blessing_title: '灶火赐福',
    blessing_subtitle: '倒计时已暂停 · 择一灶火之力助战深层地牢',
    blessing_layer_badge: '第 {layer}/4 层',
    blessing_partner_label: '搭档',
    blessing_accept_synergy: '觉醒连携',
    blessing_accept: '接受赐福',
    blessing_owned_label: '本局已获赐福：',
    blessing_synergy_tooltip: '连携效果·{name}：{desc}',
    blessing_synergy_label: '连携：',
    // EndingModal
    ending_panel_1: '1. 满载地牢奇珍食材',
    ending_panel_2: '2. 八境奇珍齐聚一锅',
    ending_panel_3: '3. 星辉团圆盛宴上桌',
    ending_panel_4: '4. 全家烛光欢聚一堂',
    ending_badge: '👑 团圆结局',
    ending_title: '地牢大厨的丰盛团圆宴！',
    ending_continue_btn: '🎉 继续无限游玩',
    // IntroComicModal
    intro_panel_1: '1. 家中开饭缺食材',
    intro_panel_2: '2. 背上锅铲闯地牢',
    intro_panel_3: '3. 哥布林小馆卖料理',
    intro_panel_4: '4. 目标：八境团圆宴',
    intro_badge: '📖 冒险序章',
    intro_title: '为了家人的丰盛晚餐！',
    intro_start_btn: '🍳 拿起锅铲，开始营业！',
    // WeaponUnlockModal
    weapon_unlock_stat_power: '威力',
    weapon_unlock_stat_speed: '攻速',
    weapon_unlock_stat_range: '射程',
    weapon_unlock_stat_area: '范围',
    weapon_unlock_title: '锻造解锁新兵器！',
    weapon_unlock_passive_prefix: '★ 专属被动 · {name}',
    weapon_unlock_keep_btn: '稍后在兵器架切换',
    weapon_unlock_equip_btn: '⚔️ 立即装备',
    // QuestPanel
    quests_close_aria: '关闭委托',
    quests_fallback_title: '完成目标 {target}',
    // ResultScreen
    result_badge_cleared: '👑 区域通关',
    result_title_cleared: '满载而归！成功开启第 4 层大宝箱',
    result_badge_timeout: '⏱ 时间耗尽',
    result_title_timeout: '探险倒计时结束，战利品已全额带回',
    result_badge_ko: '❤️ 体力耗尽',
    result_title_ko: '紧急撤回厨房，本轮战利品全额保留',
    result_badge_manual: '🚪 主动撤离',
    result_title_manual: '提前返回厨房准备烹饪',
    result_new_record: '🏅 新纪录',
    result_biome_unlocked: '🎉 已解锁新生态区域：{order}. {biome}（{trap}）',
    result_stat_progress: '到达进度',
    result_stat_kills: '击败怪物',
    result_stat_green_gems: '获得绿宝石',
    result_ingredients_title: '🧺 本轮收集食材',
    result_ingredients_total: '(共 {count} 份)',
    result_spice_bags: '+{count} 香料袋',
    result_no_ingredients: '本轮未拾取到食材',
    result_new_scrolls: '新解锁菜谱卷轴',
    result_return_kitchen_short: '返回厨房煮菜',
    // SkillTreeModal & SkillDetailPanel & skillTreeLayout
    skill_tree_prereq_missing: '🔒 需先点亮：{names}',
    skill_tree_title_short: '炉灶技能树',
    skill_tree_title_full: '四向铸铁炉灶技能树',
    skill_tree_close_aria: '关闭技能树',
    skill_tree_fit_all_title: '缩放以完整查看全部 {count} 个技能节点',
    skill_tree_fit_all_btn: '全览',
    skill_tree_branch_north: '⬆️ 战斗 · 招牌技与精通',
    skill_tree_branch_south: '⬇️ 猛火连煮与哥布林帮手',
    skill_tree_branch_west: '⬅️ 调味 · 溢价',
    skill_tree_branch_east: '➡️ 时长 · 怪潮',
    skill_tree_tap_hint: '👆 点击节点查看详情 · 点击升级',
    skill_tree_nodes_unit: '节点',
    skill_tree_tier_unlock: '解锁 · 1级',
    skill_tree_tier_mastery: '专精 · 4级',
    skill_tree_tier_advanced: '进阶 · 8级',
    skill_tree_tier_core: '核心 · 16级',
    skill_tree_level_display: '等级 {level} / {cap}',
    skill_tree_maxed_suffix: ' · 已满级',
    skill_tree_next_cost: '下一级消耗',
    skill_tree_prereq_need: '🔒 需先点亮前置节点：{names}',
    skill_tree_node_maxed: '✨ 该炉灶节点已满级',
    skill_tree_prereq_locked: '🔒 前置未解锁',
    skill_tree_upgrade_node: '🔥 升级「{name}」',
    skill_tree_insufficient_currency: '货币不足',
    skill_tree_stats_heading: '大厨当前综合属性',
    skill_tree_stat_damage: '⚔️ 普攻伤害',
    skill_tree_stat_crit: '💥 普攻暴击',
    skill_tree_stat_boss_armor: '🗡️ 头领破甲',
    skill_tree_stat_sig_damage: '⚡ 招牌技基伤',
    skill_tree_stat_arc: '🌀 攻击扇形',
    skill_tree_stat_duration: '⏱️ 探险时长',
    skill_tree_stat_portal_refund: ' (+{sec}s/层)',
    skill_tree_stat_portal_quota: '🌀 开门配额',
    skill_tree_stat_dish_price: '🪙 料理溢价',
    skill_tree_stat_critic_perm: '🏅 评鉴永久售价',
    skill_tree_stat_critic_perm_title: '已完成 {count} 次美食评论家满星评鉴',
    skill_tree_stat_seasoning: '🌶️ 秘制调味台',
    skill_tree_stat_unlocked_mult: '已解锁 (×{mult})',
    skill_tree_stat_cook_speed: '🍲 烹煮速率',
    skill_tree_stat_rush_duration: '🔥 旺火时长',
    skill_tree_stat_charcoal_drop: '🔥 炭晶爆率',
    skill_tree_stat_goblins: '👺 哥布林帮手',
    skill_tree_stat_goblins_val: '厨{cook} / 端{serve}',
    skill_tree_stat_waiter_speed: '💨 端菜速度',
    skill_tree_dir_north_title: '⬆️ 上方 · 战斗、4 大招牌技与倍率',
    skill_tree_dir_north_short: '⬆️ 战斗 · 招牌技',
    skill_tree_dir_north_sub: '挥砍伤害、加长射程、爆发倍率、广角、攻速与 4 大招牌技',
    skill_tree_dir_east_title: '➡️ 右方 · 时长、怪潮与疾速开门',
    skill_tree_dir_east_short: '➡️ 时长 · 怪潮',
    skill_tree_dir_east_sub: '延长单次出征总时长、提高刷怪密度、缩减开门配额与增刷宝箱',
    skill_tree_dir_west_title: '⬅️ 左方 · 调味台 (×2) 与美食帝国',
    skill_tree_dir_west_short: '⬅️ 调味 · 帝国',
    skill_tree_dir_west_sub: '解锁秘制调味台 (2×)、丰收掉率、星级与美食帝国高额溢价',
    skill_tree_dir_south_title: '⬇️ 下方 · 猛火连煮、极速餐车与帮手',
    skill_tree_dir_south_short: '⬇️ 烹饪 · 帮手',
    skill_tree_dir_south_sub: '猛火加速、极速餐车、巨型连煮锅与哥布林帮手全自动经营',
    // InventoryBar
    inventory_summary: '{types} 种 · 共 {total} 个',
    inventory_toggle_title: '点击展开或收起食材篮',
    // TouchActionIcons
    touch_action_dungeon: '出征',
    touch_action_stoke: '添炭',
    touch_action_rush: '旺火',
    touch_action_serve: '上菜',
    touch_action_recipes: '菜谱',
    touch_action_skills: '技能',
    touch_action_weapons: '兵器',
    touch_action_trophies: '奇珍',
    touch_action_season: '调味',
    touch_action_kitchen: '回厨',
    touch_action_quests: '委托',
    touch_action_interact: '交互',
    // AddToHomeScreenModal
    a2hs_native_ready_title: '⚡ 当前浏览器支持一键添加到主屏幕！',
    a2hs_native_ready_desc: '点击右侧按钮即可直接安装为全屏桌面图标，无需手动步骤。',
    a2hs_ios_step1_title: '使用 Safari 浏览器打开本页面',
    a2hs_ios_step1_desc:
      '若在微信等 App 内置浏览器打开，请先点击右上角「…」，选择「在默认浏览器 / Safari 中打开」。',
    a2hs_ios_step2_title: '点击浏览器工具栏的「分享」图标',
    a2hs_ios_share_label: '分享',
    a2hs_ios_step2_desc: 'iPhone 在屏幕正下方工具栏中间，iPad 在右上角地址栏旁边。',
    a2hs_ios_step3_title: '向上滑动菜单，点击「添加到主屏幕」→「添加」',
    a2hs_ios_step3_desc:
      '之后直接从手机/iPad 桌面图标启动《地牢大厨》，即可隐藏地址栏、满屏横版畅玩并支持离线打开！',
    a2hs_android_step1_title: '在 Chrome / Edge 浏览器中点击右上角「⋮」菜单',
    a2hs_android_step1_desc:
      '如果地址栏已出现安装图标或上方出现“一键添加”按钮，也可以直接点击安装。',
    a2hs_android_step2_title: '选择「添加到主屏幕」或「安装应用」',
    a2hs_android_step2_desc: '在弹出的确认框中点击「安装 / 添加」。',
    a2hs_android_step3_title: '从桌面图标启动，自动全屏 + 离线可玩！',
    a2hs_android_step3_desc: '存档保留在本地，有新版本发布时依然会自动检测并提示一键升级。',
    roguelite_mode_name: '灶火试炼',
    roguelite_mode_desc: '与主线经营完全独立的 24 波肉鸽生存与头领斩杀试炼。',
    roguelite_archetype_default_name: '见习灶火大厨',
    roguelite_archetype_default_desc: '攻守均衡的标准厨师，手持精铁大厨铲迎战灶火试炼。',
    roguelite_rarity_common: '普通',
    roguelite_rarity_uncommon: '精良',
    roguelite_rarity_rare: '稀有',
    roguelite_rarity_epic: '史诗',
    rl_rarity_mythic: '神话',
    rl_wave_normal_label: '第 {stage}-{floor} 波 · 生存倒计时',
    rl_wave_boss_label: '第 {stage}-{floor} 波 · 头领斩杀',
    rl_mod_chain_lightning_stove_name: '连锁闪电灶',
    rl_mod_chain_lightning_stove_desc: '自动朝最近敌人释放跳跃电弧，升阶增加跳跃目标与电弧威力。',
    rl_mod_bouncing_rolling_pin_name: '弹墙擀面杖',
    rl_mod_bouncing_rolling_pin_desc:
      '自动发射可在墙体间高速反弹的重型擀面杖，升阶增加数量与伤害。',
    rl_mod_schnitzel_hammer_name: '炸肉排重锤',
    rl_mod_schnitzel_hammer_desc: '周期性砸落大范围震荡重锤击飞周围敌人，升阶扩大冲击半径。',
    rl_mod_orbiting_spatulas_name: '环绕旋转锅铲',
    rl_mod_orbiting_spatulas_desc: '召唤多柄旋转铁铲环绕护体切割来犯之敌，升阶增加铲数与转速。',
    rl_mod_frost_shaved_ice_name: '刨冰霜冻机',
    rl_mod_frost_shaved_ice_desc:
      '周期性朝最近敌人喷射扇形穿透冰碴弹幕，升阶增加冰碴数与射程；4 阶满级冰碴命中 2 目标或飞至终点时炸开寒霜冲击波。',
    rl_mod_chili_turret_goblin_name: '辣椒炮台哥布林',
    rl_mod_chili_turret_goblin_desc:
      '每波在地图随机安全位置部署固定式哥布林炮台，持续喷射追踪辣椒火球。',
    rl_mod_soup_patrol_goblin_name: '熬汤哥布林',
    rl_mod_soup_patrol_goblin_desc:
      '每波在地图随机安全位置部署固定式熬汤哥布林，泼洒滚烫浓汤并展开强力治疗光环持续回复光环内主厨生命（受召唤威力加成）。',
    rl_mod_pepper_mortar_goblin_name: '花椒迫击炮哥布林',
    rl_mod_pepper_mortar_goblin_desc:
      '每波在地图随机安全位置部署迫击炮哥布林，无视障碍抛射高空麻椒爆弹轰击密集敌群；4 阶落地溅射 3 枚微型麻椒二次爆裂。',
    rl_mod_skewer_crossbow_name: '炙烤铁签连弩',
    rl_mod_skewer_crossbow_desc:
      '超远射程高频连射冰青穿刺铁签（可穿透 1 名敌人），低单发伤持续点杀；4 阶暴击或穿透第 2 个目标时触发青光穿刺爆裂。',
    rl_item_cast_iron_skillet_name: '铸铁猛火煎锅',
    rl_item_cast_iron_skillet_desc: '大幅提升攻击伤害，但沉重锅身会略微降低移速。',
    rl_item_pepper_grinder_name: '黑椒疾风磨',
    rl_item_pepper_grinder_desc: '提升挥砍攻速与暴击率，代价是少量生命上限。',
    rl_item_cleaver_whetstone_name: '秘银磨刀石',
    rl_item_cleaver_whetstone_desc: '稳步打磨刃口，同时提升暴击率与暴击伤害。',
    rl_item_blazing_chili_oil_name: '爆辣红油罐',
    rl_item_blazing_chili_oil_desc:
      '提升伤害与技能冷却缩减，暴击附带灼烧并缩短模块冷却（可叠层强化灼烧伤害、持续时间与冷却缩减），但略微降低护甲。',
    rl_item_sous_chef_whistle_name: '副厨指挥哨',
    rl_item_sous_chef_whistle_desc: '强化所有副手模块与哥布林召唤物威力，略微降低主武器直伤。',
    rl_item_double_edge_cleaver_name: '双刃快斩菜刀',
    rl_item_double_edge_cleaver_desc: '大幅提升基础伤害与挥砍攻速，但薄刃会略微降低护甲。',
    rl_item_fermented_soy_glaze_name: '秘制老抽酱釉',
    rl_item_fermented_soy_glaze_desc:
      '浓稠酱釉大幅强化基础伤害、全伤害、射程与暴击率，仅略微拖慢移速。',
    rl_item_bamboo_blowpipe_name: '竹筒调味吹箭',
    rl_item_bamboo_blowpipe_desc: '轻巧吹筒大幅拉长射程并加快攻速，代价是少量生命上限。',
    rl_item_telescopic_monocle_name: '主厨准星单片镜',
    rl_item_telescopic_monocle_desc: '精校瞄准镜片显著提升射程、暴击率与暴击伤害。',
    rl_item_thick_chef_apron_name: '加厚铁布围裙',
    rl_item_thick_chef_apron_desc: '提供可观生命上限与护甲减伤，但略微拖慢移速。',
    rl_item_simmering_bone_broth_name: '慢炖大骨浓汤',
    rl_item_simmering_bone_broth_desc: '持续每秒回复生命并小幅增加生命上限。',
    rl_item_greased_kitchen_clogs_name: '抹油防滑厨鞋',
    rl_item_greased_kitchen_clogs_desc: '身法灵动，提升移速与闪避率，但护甲略有下降。',
    rl_item_vampiric_truffle_sauce_name: '吸血黑松露酱',
    rl_item_vampiric_truffle_sauce_desc: '赋予攻击吸血并将溢出血量转为临时护盾，但降低自然回血。',
    rl_item_emergency_souffle_name: '救急舒芙蕾',
    rl_item_emergency_souffle_desc: '提升生存属性，并在每波首次承受致命伤时化险为夷。',
    rl_item_ginger_tea_thermos_name: '热姜茶保温杯',
    rl_item_ginger_tea_thermos_desc: '提供丰厚稳定的每秒回血与生命上限，无任何负面代价。',
    rl_item_bamboo_steamer_shield_name: '九层竹蒸笼盾',
    rl_item_bamboo_steamer_shield_desc: '大幅提升生命上限、护甲与闪避率，但略微降低攻速。',
    rl_item_heavy_cleaver_grip_name: '重铸护手握柄',
    rl_item_heavy_cleaver_grip_desc:
      '厚实锻铁护手提供高额基础伤害、生命与护甲，代价是缩减攻击射程。',
    rl_item_golden_tip_jar_name: '鎏金小费罐',
    rl_item_golden_tip_jar_desc: '提升幸运与拾取半径，波次结算时按当前金币发放额外利息。',
    rl_item_wholesale_voucher_name: '批发市场抵扣券',
    rl_item_wholesale_voucher_desc: '降低商店所有商品价格并小幅提升幸运值。',
    rl_item_magnet_soup_ladle_name: '磁力长柄汤勺',
    rl_item_magnet_soup_ladle_desc: '大幅扩大食材鲜味币拾取半径，并顺手延长普攻射程。',
    rl_item_leftover_bounty_box_name: '残羹打包盒',
    rl_item_leftover_bounty_box_desc: '提升幸运并放大残羹赏金池收益，代价是少量生命上限。',
    rl_item_vip_tasting_pass_name: '贵宾试吃通行证',
    rl_item_vip_tasting_pass_desc: '每次进入商店首次刷新免费，并附带商店折扣与移速加成。',
    rl_item_spice_abacus_name: '香料金算盘',
    rl_item_spice_abacus_desc: '精打细算提升幸运值与商店折扣，代价是少量生命上限。',
    rl_item_michelin_fork_name: '星级品鉴银叉',
    rl_item_michelin_fork_desc:
      '零负面全能史诗餐具，全面提升幸运、暴击率、暴击伤害、攻速与商店折扣。',
    rl_item_honey_slow_glaze_name: '琥珀缓流蜜釉',
    rl_item_honey_slow_glaze_desc:
      '显著减缓敌方弹幕速度并在周身 190px 形成 25% 额外缓流力场，同时提供护甲。',
    rl_item_asbestos_oven_mitts_name: '隔热石棉烤手套',
    rl_item_asbestos_oven_mitts_desc: '强化护甲与闪避并令场景机关伤害减半，但略微降低攻速。',
    rl_item_parry_wok_lid_name: '弹反铁锅盖',
    rl_item_parry_wok_lid_desc:
      '提升护甲、生命上限与攻击射程，近身挥砍可弹反至多 1 颗非头领敌方飞行物（内置冷却 3.0 秒）。',
    rl_item_pressure_relief_valve_name: '高压锅泄压阀',
    rl_item_pressure_relief_valve_desc:
      '缩短技能冷却并减缓敌方弹幕，受击或闪避时释放击退气浪并清除至多 4 颗非头领敌弹（内置冷却 4.5 秒）。',
    rl_item_starlight_seasoning_rack_name: '星辉调味架',
    rl_item_starlight_seasoning_rack_desc: '全面增幅输出与召唤威力并赋予低血斩杀，但降低闪避率。',
    rl_item_oil_skimmer_net_name: '密网滤油勺',
    rl_item_oil_skimmer_net_desc: '减缓敌方弹幕速度并扩大拾取半径，略微降低攻击伤害。',
    rl_item_turbo_bellows_name: '鼓风增压风箱',
    rl_item_turbo_bellows_desc: '显著缩短副手模块冷却并提升召唤威力，代价是少量生命上限。',
    rl_item_starfire_crown_wok_name: '太初星火御锅',
    rl_item_starfire_crown_wok_desc:
      '神话御锅大幅强化基础伤害与会心爆发，暴击时在目标处绽放冷星蓝星辉爆裂（内置冷却 0.65 秒），代价是少量生命上限。',
    rl_item_phoenix_broth_cauldron_name: '不朽凤髓玉鼎',
    rl_item_phoenix_broth_cauldron_desc:
      '大幅提升生命上限、护甲与回复，每波首次将受致命伤时锁血回复至 40% 生命、清除周围非头领敌弹并赋予 2.5 秒庇护（与救急舒芙蕾各自独立生效）。',
    rl_item_grand_brigade_bell_name: '万厨统帅金铃',
    rl_item_grand_brigade_bell_desc:
      '神话统帅金铃令所有副手模块与哥布林召唤物冷却额外缩减且伤害倍率再乘 1.15×，并大幅提升召唤威力与幸运。',
    rl_item_chronos_spice_hourglass_name: '宙斯时空沙漏',
    rl_item_chronos_spice_hourglass_desc:
      '大幅减缓敌弹并提升闪避、移速与冷却缩减，每 4.8 秒释放冰蓝时空波清除半径 185px 内至多 5 颗非头领敌弹，并赋予自身 8% 最大生命的时空护盾（头领战同样生效）。',
    rl_wmod_spatula_heavy_parry_name: '重拍清弹',
    rl_wmod_spatula_heavy_parry_desc:
      '近战武器挥砍至多拍碎 2 颗非头领敌弹（内置冷却 3.4 秒，每波赏金上限 6 币），并提升射程与护甲。',
    rl_wmod_spatula_flame_stirfry_name: '烈焰翻炒',
    rl_wmod_spatula_flame_stirfry_desc: '挥砍附带高温炙烤火焰，持续灼烧命中目标并提升伤害与攻速。',
    rl_wmod_spatula_ricochet_pancake_name: '弹射煎饼',
    rl_wmod_spatula_ricochet_pancake_desc:
      '每第 3 次挥砍甩出高速弹射的焦香煎饼，并提升暴击率与射程。',
    rl_wmod_ranged_multishot_name: '散射齐飞',
    rl_wmod_ranged_multishot_desc:
      '每次远程普攻额外追加 2 枚小角度斜向冰青副弹（55% 伤害），并提升攻速。',
    rl_wmod_ranged_pierce_burn_name: '贯日炙烤',
    rl_wmod_ranged_pierce_burn_desc:
      '远程主弹额外穿透 +2 名敌人并附带持续灼烧，同时提升伤害与射程。',
    rl_wmod_ranged_ricochet_name: '回旋弹射',
    rl_wmod_ranged_ricochet_desc:
      '远程主弹撞墙或命终时反弹 1 次并重置穿透命中表，同时提升暴击率与暴击伤害。',
    rl_entry_btn: '灶火试炼（肉鸽模式）',
    rl_entry_resume_btn: '继续试炼',
    rl_entry_new_btn: '开始新试炼',
    rl_biome_card_title: '灶火试炼 · 独立肉鸽模式',
    rl_biome_card_subtitle: '24 波极速生存与头领斩杀，局内购置副手自动模块与道具。',
    rl_biome_card_isolation_note: '独立数值，不继承技能树，不影响主线存档',
    rl_biome_card_enter_btn: '开启试炼',
    rl_biome_card_best_record: '最高波次 {wave} · 最高分 {score}',
    rl_start_title: '灶火试炼 · 选择本局主厨具',
    rl_start_subtitle: '选择 1 把主厨具作为本局锁定武器，挑战 8 关共 24 波灶火试炼。',
    rl_start_weapon_locked_badge: '本局锁定',
    rl_start_spatula_mods_badge: '含 3 项近战流武器改造',
    rl_start_ranged_mods_badge: '含 3 项远程流武器改造',
    rl_start_group_melee_title: '⚔️ 近战兵器（{count}）',
    rl_start_group_melee_hint: '高伤近身挥砍 · 强击退压制',
    rl_start_group_ranged_title: '✨ 远程兵器（{count}）',
    rl_start_group_ranged_hint: '远距冰蓝弹道 · 灵活拉扯风筝',
    rl_start_filter_all: '全部 ({count})',
    rl_start_filter_melee: '近战 ({count})',
    rl_start_filter_ranged: '远程 ({count})',
    rl_weapon_style_badge_melee: '近战',
    rl_weapon_style_badge_ranged: '远程',
    rl_weapon_iron_spatula_tagline: '攻守均衡的经典厨师战铲',
    rl_weapon_iron_spatula_desc: '手感均衡无短板，灶火连斩保持窗口额外延长 +0.4 秒。',
    rl_weapon_butcher_cleaver_tagline: '厚重宽刃，劈斩强敌势大力沉',
    rl_weapon_butcher_cleaver_desc: '击退力度 +45%，对精英怪与生态头领额外造成 +14% 伤害。',
    rl_weapon_twin_whisks_tagline: '高速双持连打，卷起旋风残影',
    rl_weapon_twin_whisks_desc:
      '极高攻速轻松叠满连斩，每第 4 下挥击在身周爆出一圈疾风气旋（0.45× 伤害）。',
    rl_weapon_skewer_lance_tagline: '超远矩形穿刺廊道，单点爆破与远程风筝利器',
    rl_weapon_skewer_lance_desc:
      '超长矩形直线穿刺（广角挥砍转为加宽廊道），命中远端甜点区（>62% 射程）伤害额外 +15%。',
    rl_weapon_cast_iron_wok_tagline: '360° 全周旋砸，无死角爆炒清场',
    rl_weapon_cast_iron_wok_desc:
      '挥击恒为 360° 全方位震荡波，点燃「猛火狂热」所需连斩门槛降低 3 杀。',
    rl_weapon_starlight_ladle_name: '星辉御膳天勺',
    rl_weapon_starlight_ladle_tagline: '星辉追踪法杖勺 · 灵动风筝',
    rl_weapon_pepper_mill_blaster_name: '黑椒双管研磨铳',
    rl_weapon_pepper_mill_blaster_tagline: '双管连射研磨铳 · 高频叠暴',
    rl_weapon_frost_spit_carbine_name: '霜钢穿刺烤签铳',
    rl_weapon_frost_spit_carbine_tagline: '超远穿刺冰钢铳 · 直线狙杀',
    rl_ranged_trait_starlight_ladle:
      '法系追踪弹：温和制导星辉能量弹（穿透 1 敌），稳定风筝高机动头领。',
    rl_ranged_trait_pepper_mill_blaster:
      '高频连射：每次并射 2 发并行星蓝胡椒弹（每发 0.55×），高频触发暴击与星爆。',
    rl_ranged_trait_frost_spit_carbine:
      '超远狙击：+25% 射程极速冰蓝穿刺签（穿透 3 敌），强力直线清群与压制头领。',
    rl_start_best_wave: '最高波次',
    rl_start_best_score: '最高分',
    rl_start_total_clears: '通关次数',
    rl_start_launch_btn: '锁定厨具并开战',
    rl_start_resume_btn: '继续上次试炼',
    rl_start_close_aria: '关闭灶火试炼选武弹窗',
    rl_start_stat_damage: '伤害',
    rl_start_stat_speed: '攻速',
    rl_start_stat_range: '射程',
    rl_hud_stage_wave: '第 {stage} 关 · {stage}-{floor}',
    rl_hud_stage_wave_boss: '第 {stage} 关 · {stage}-{floor} BOSS',
    rl_hud_bounty_pool: '赏金池 +{pool}',
    rl_hud_bounty_pool_title: '残羹赏金池：下波拾取鲜味币时按比例返还额外奖励',
    rl_hud_level_short: 'Lv.{level}',
    rl_hud_weapon_locked: '主厨具',
    rl_hud_module_empty: '空槽',
    rl_hud_exit_btn: '退出试炼',
    rl_hud_kills_short: '击杀 {count}',
    rl_hud_wave_clear: '波次通过！',
    rl_hud_boss_slain: '头领击破',
    rl_hud_boss_loot_badge: 'Boss 战利品 · 免费获得！',
    rl_hud_boss_loot_wmod_badge: 'Boss 神话改造 · 免费解锁！',
    rl_hud_boss_loot_fallback_gold: '+{gold} 鲜味币',
    rl_hud_boss_loot_fallback_desc: '全部道具已满层，转化为额外鲜味币袋',
    rl_hud_boss_loot_continue_hint: '点击 / 空格继续',
    rl_hud_boss_loot_gamepad_continue_hint: '[{button}] 继续',
    rl_levelup_title: '试炼升级 · 属性三选一',
    rl_levelup_subtitle: '选择一项永久强化本局肉鸽属性（已自动暂停倒计时）',
    rl_levelup_remaining: '待选升级 ×{count}',
    rl_levelup_select_btn: '确认强化',
    rl_levelup_reroll_btn: '刷新选项',
    rl_levelup_reroll_title: '消耗鲜味币刷新 3 张升级选项（快捷键 R）',
    rl_wmod_title: '灶火锻造 · 主武器专属改造',
    rl_wmod_subtitle: '近战流神话武器改造，三选一解锁全新战斗机制',
    rl_wmod_subtitle_ranged: '远程流神话武器改造，三选一解锁全新弹道机制',
    rl_wmod_wave_badge: '第 {stage}-{floor} 波奖励',
    rl_wmod_select_btn: '铭刻改造',
    rl_blessing_wave_badge: '试炼 {stage}-{floor}',
    rl_shop_title: '灶火特别商店',
    rl_shop_wave_cleared: '第 {stage}-{floor} 波已通关',
    rl_shop_reroll_btn: '刷新货架',
    rl_shop_reroll_free: '免费刷新',
    rl_shop_buy_btn: '购买',
    rl_shop_sold_badge: '已售罄',
    rl_shop_lock_btn: '锁定',
    rl_shop_unlock_btn: '解锁',
    rl_shop_locked_badge: '已锁定',
    rl_shop_type_item: '道具',
    rl_shop_type_module: '副手模块',
    rl_shop_stacks: '持有 {owned}/{max}',
    rl_shop_max_stacks: '已满层',
    rl_shop_slots_full: '槽位已满',
    rl_shop_auto_merge_hint: '购买后自动 2 合 1 升阶',
    rl_shop_modules_title: '副手自动模块栏（{count}/{max}）',
    rl_shop_module_empty: '空副手槽',
    rl_shop_module_tier: 'T{tier}',
    rl_shop_module_merge_btn: '2 合 1 升阶',
    rl_shop_module_sell_btn: '出售 +{gold}',
    rl_shop_module_sell_detail_btn: '出售 (+{gold} 鲜味币)',
    rl_shop_module_stats: '倍率 ×{dmg} · 冷却 {cd}s',
    rl_shop_module_stats_compact: '×{dmg} · {cd}s',
    rl_shop_module_detail_power: '伤害倍率',
    rl_shop_module_detail_cooldown: '触发冷却',
    rl_shop_module_detail_count: '投射 / 单位数',
    rl_shop_module_detail_range: '作用射程',
    rl_shop_module_detail_passive: '当前阶数被动加成',
    rl_shop_module_inspect_hint: '点击查看详情 / 管理',
    rl_shop_stats_title: '当前属性总览',
    rl_shop_next_wave_btn: '进入下一波（{stage}-{floor}）',
    rl_shop_finish_run_btn: '完成灶火试炼结算',
    rl_shop_owned_items_label: '已购道具',
    rl_shop_owned_items_title: '已购道具（{count}）',
    rl_shop_owned_items_empty: '暂未购买道具',
    rl_shop_item_detail_per_stack: '单件属性',
    rl_shop_item_detail_total: '当前总计（×{stacks}）',
    rl_shop_detail_gamepad_back: '[{button}] 返回',
    rl_shop_wmod_badge: '改造 {count}',
    rl_stat_max_hp: '最大生命',
    rl_stat_hp_regen: '生命回复',
    rl_stat_armor: '护甲',
    rl_stat_dodge: '闪避率',
    rl_stat_flat_damage: '基础伤害',
    rl_stat_damage: '全伤害',
    rl_stat_attack_speed: '攻击速度',
    rl_stat_crit_chance: '暴击率',
    rl_stat_crit_damage: '暴击伤害',
    rl_stat_lifesteal: '攻击吸血',
    rl_stat_move_speed: '移动速度',
    rl_stat_attack_range: '攻击范围',
    rl_stat_pickup_radius: '拾取半径',
    rl_stat_luck: '幸运',
    rl_stat_skill_cd: '冷却缩减',
    rl_stat_summon_power: '副手威力',
    rl_stat_shop_discount: '商店折扣',
    rl_stat_enemy_bullet_speed: '敌弹速度',
    rl_result_victory_title: '灶火试炼完全制霸！',
    rl_result_victory_badge: '试炼通关',
    rl_result_defeat_title: '灶火熄灭，试炼止步',
    rl_result_defeat_badge: '生命耗尽',
    rl_result_score_label: '最终得分',
    rl_result_wave_label: '到达波次',
    rl_result_kills_label: '总击杀',
    rl_result_bosses_label: '头领斩杀',
    rl_result_new_best_score: '新最高分',
    rl_result_build_summary: '当局构筑摘要',
    rl_result_weapon_label: '锁定主厨具',
    rl_result_mods_label: '武器改造',
    rl_result_blessings_label: '灶火祝福',
    rl_result_modules_label: '副手模块',
    rl_result_items_count: '已购道具 ×{count}',
    rl_result_retry_btn: '再来一局',
    rl_result_return_title_btn: '返回主界面',
    rl_result_return_kitchen_btn: '返回厨房',
    rl_boss_speed_kill_float: '⚡ 速杀赏金 +{gold} 币 · +{xp} XP',
    rl_hud_boss_speed_bonus: '速杀赏金（剩 {sec}s）：+{gold} 币 · +{xp} XP',
    rl_result_level_duration_label: '终局等级 / 时长',
    rl_result_kills_breakdown: '精英 {elites} · 头领 {bosses}',
    rl_result_defeat_banner: '止步于第 {stage}-{floor} 波 · 最后一击：{cause}',
    rl_defeat_cause_enemy: '敌袭攻击',
    rl_defeat_cause_projectile: '敌方弹幕',
    rl_defeat_cause_trap: '场地机关',
    rl_defeat_cause_boss: '生态头领',
    rl_result_combat_stats_title: '战斗数据与输出占比',
    rl_result_damage_weapon: '主武器',
    rl_result_damage_module: '副手模块',
    rl_result_damage_total: '总输出 {total}',
    rl_result_hits_dodges_label: '受击 / 闪避',
    rl_result_healing_label: '总治疗量',
    rl_result_gold_flow_label: '鲜味币 收 / 支',
    rl_result_fastest_boss_label: '最快头领击杀',
    rl_result_speed_bonus_gold_label: '速杀赏金累计',
    rl_result_final_stats_title: '终局核心属性',
    rl_result_stats_expand: '展开全部 {count} 项',
    rl_result_stats_collapse: '收起次要属性',
    rl_result_build_inspect_hint: '点击改造 / 模块 / 道具查看详情',
    rl_result_items_wall_label: '已购道具墙',
    rl_phoenix_aegis_float: '⚱️ 不朽凤髓！锁血庇护',
    rl_parry_reflect_float: '🛡️ 弹反',
    rl_bounty_float_tag: '残羹×2',
    rl_banner_boss_slain_chest: '👑 头领击破 · 战利品宝箱掉落！',
    rl_banner_wave_cleared: '✨ 第 {stage}-{floor} 波通过！',
    rl_banner_boss_wave_survived: '🛡️ 生存成功！第 {stage}-{floor} 波通过！',
    rl_banner_boss_wave_start: '🔥 {stage}-{floor} 限时斩杀 · {boss}',
    rl_banner_wave_start: '🔥 第 {stage}-{floor} 波 · 生存倒计时',
    rl_save_write_failed_notice: '⚠️ 炉火试炼战绩未能写入本地存档（存储空间不足或受限）',
    rl_result_items_empty: '本局未购买道具',
    rl_result_items_inspect_hint: '点击道具图标查看名称与属性',
    rl_result_saved_history_badge: '已归档至历史战绩（{count}/{max}）',
    rl_start_tab_weapons: '选择兵器',
    rl_start_tab_history: '历史战绩（{count}）',
    rl_history_empty_title: '暂无灶火试炼历史战绩',
    rl_history_empty_desc:
      '完成任意一局试炼（通关或阵亡）后，将自动保存最近 {max} 局的完整战斗统计与构筑详情。',
    rl_history_back_to_list: '返回列表',
    rl_history_detail_title: '对局详细复盘',
    rl_history_count_hint: '自动保存最近 {max} 局战绩，点击任意对局查看完整构筑复盘',
    rl_history_outcome_victory: '通关',
    rl_history_outcome_defeat: '止步',
    onboarding_step_1_touch:
      '🧭 新手引导 1/4：直接点击右侧【地牢石门】进入「菌菇前厅」狩猎首批食材',
    onboarding_step_1_desktop:
      '🧭 新手引导 1/4：走向右侧【地牢石门】按 E 或点击进入「菌菇前厅」狩猎首批食材',
    onboarding_step_2_touch:
      '🧭 新手引导 2/4：前期小怪很温和！拖动左侧摇杆聚怪自动挥砍，击杀达标即可开启传送门（1~4 层共享倒计时）',
    onboarding_step_2_desktop:
      '🧭 新手引导 2/4：前期小怪很温和！用 WASD 走位聚怪横扫，击杀达标即可开启传送门（1~4 层共享倒计时）',
    onboarding_step_3:
      '🧭 新手引导 3/4：靠近中央【烹饪大锅】煮出料理，再端到左侧【哥布林售卖餐车】赚取金币',
    onboarding_step_4:
      '🧭 新手引导 4/4：赚够启动资金啦！点击右侧【技能树工作台】或顶部按钮展开羊皮卷购买首个升级',
    cauldron_rush_no_charcoal_prompt:
      '炽焰炭晶不足：前往地牢击败精英或开启炭晶宝箱获取炭晶，即可开启旺火',
    cauldron_rush_stoke_prompt: '旺火燃烧中！按 E 或点击大锅添炭续时（+{sec}s，无冷却）',
    cauldron_rush_ignite_prompt: '按 E 或点击大锅消耗 1 块炽焰炭晶开启旺火（+{sec}s，烹煮速度 ×2）',
    rl_shop_preview_label: '预览：{name}',
    rl_shop_stat_capped: '上限',
    rl_shop_offer_preview_aria: '预览 {name} 属性变化',
    rl_shop_merge_upgrade_badge: 'T{from}→T{to}',
    rl_shop_merge_preview_hint: '可升阶至 T{to}',
    dungeon_blessings_summary_label: '{count} 祝福',
    dungeon_blessings_synergies_summary_label: '{blessings} 祝福 · {synergies} 羁绊',
    dungeon_blessings_popover_title: '当前赐福与羁绊',
    dungeon_blessings_inspect_aria: '查看已激活的赐福与羁绊',
    pause_audio_settings_aria: '暂停菜单音频与设置',
    pause_bgm_on: '音乐：开',
    pause_bgm_off: '音乐：关',
    pause_sound_on: '声音：开',
    pause_sound_muted: '已静音',
    pause_open_settings: '设置',
    weapon_inspect_mastery_label: '熟练度：{tier}（{kills} 击杀）',
    weapon_inspect_featured_bonus: '今日招牌武器：熟练度 +{pct}%',
  },
  en: {
    app_subtitle: 'DUNGEON CHEF',
    title_tagline:
      'Slash through {biomes} hand-painted dungeons for monster ingredients, cook {recipes} dishes, and light up the Stove Skill Tree!',
    title_continue: 'Continue Adventure',
    title_enter: 'Enter Kitchen',
    title_settings: '⚙️ Settings',
    title_controls_hint: 'WASD / Gamepad Move · Mouse/Auto-Aim · E Interact',
    hud_dungeon_btn: 'Dive',
    hud_kitchen_btn: 'Kitchen',
    hud_skill_tree: 'Skills',
    hud_recipes: 'Recipes',
    hud_quests: 'Tasks',
    hud_achievements: 'Awards',
    hud_settings: 'Settings',
    hud_auto_attack: 'Auto-Slash',
    hud_manual_attack: 'Manual',
    hud_retreat: 'Retreat',
    hud_tasks: 'TASKS',
    hud_all_claimed: 'All Done',
    hud_claim_ready: 'Claim Red Gems!',
    hud_portal_open: 'Portal Open!',
    hud_big_chest_open: 'Break Big Chest!',
    hud_paused_title: 'Game Paused',
    hud_paused_desc: 'Dungeon timer is paused',
    hud_resume: 'Resume',
    settings_title: 'Settings',
    settings_audio: 'Audio & Volume',
    settings_master_vol: 'Master Volume',
    settings_sfx_vol: 'SFX Volume',
    settings_bgm_vol: 'BGM Volume',
    settings_soft_combat_sfx: 'Soft Combat SFX',
    settings_soft_combat_sfx_desc:
      'Soften rapid attack and skill highs while keeping hurt and danger alerts crisp',
    settings_mute: 'Mute All',
    settings_bgm: 'Enable BGM',
    settings_comfort: 'Visuals & Accessibility',
    settings_graphics_quality: 'Graphics Quality',
    settings_quality_high: 'High',
    settings_quality_medium: 'Medium',
    settings_quality_low: 'Low',
    settings_graphics_quality_desc: 'Adjusts visual clarity, lighting, and particle effects',
    settings_screen_shake: 'Screen Shake',
    settings_hit_flash: 'Hit Flash & Hit-Stop',
    settings_high_contrast: 'High-Contrast Chef & Aim Cone',
    settings_reduced_player_vfx: 'Reduced Player VFX',
    settings_reduced_player_vfx_desc:
      'Dim slash & signature skill VFX so enemy projectiles stand out',
    settings_compact_damage_numbers: 'Compact Damage Numbers',
    settings_compact_damage_numbers_desc:
      'Shrink & cap regular hit numbers while keeping crits and player hits',
    settings_compact_cone: 'Compact Cone Cap (210°)',
    settings_compact_cone_desc: 'Converts arc degrees above 210° into bonus damage & reach',
    settings_controls: 'Controls & Assist',
    settings_control_mode: 'Control Mode',
    settings_auto_attack: 'Auto-Slash',
    settings_auto_aim: 'Auto-Aim Nearest Monster',
    settings_auto_aim_desc: 'Automatically aims toward the nearest enemy or Big Chest',
    settings_keybindings: 'Key Bindings (click then press a key)',
    settings_reset_keys: 'Reset Defaults',
    settings_press_key: 'Press key...',
    settings_language: 'Language',
    settings_save: 'Save Data',
    settings_export: 'Export & Copy Save Code',
    settings_import: 'Import Save Code',
    settings_import_confirm: 'Confirm Overwrite?',
    settings_import_placeholder: 'Paste save code...',
    settings_copy_ok: 'Save code copied to clipboard!',
    settings_import_ok: 'Save imported successfully!',
    settings_import_fail: 'Invalid or corrupted save code.',
    settings_backup_hint: 'Auto-rotates a rolling backup slot on every save.',
    settings_clear_save: 'Reset Save Data',
    settings_clear_confirm: 'Confirm Reset?',
    close: 'Close',
    skill_tree_title: 'Stove Burner Skill Tree',
    skill_tree_stove_view: 'Stove Map',
    skill_tree_list_view: 'List View',
    skill_tree_upgrade: 'Upgrade',
    skill_tree_max: 'MAX',
    skill_tree_locked: 'Locked',
    skill_tree_gamepad_hint: 'Arrows/Stick Navigate · Enter/A Buy · Esc/B Close',
    quests_title: 'Goblin Quest Board',
    quests_subtitle: 'Incomplete quests refresh each run; claim for Red Gems',
    quests_claim: 'Claim Gems',
    quests_in_progress: 'In Progress',
    result_cleared: 'Biome Cleared! Big Chest Smashed',
    result_timeout: 'Time Up · Safe Return',
    result_ko: 'Knocked Out · Back to Kitchen',
    result_manual: 'Retreated Early',
    result_return_kitchen: 'Return to Kitchen',
    result_retry_dungeon: 'Dive Again',
    save_corrupt_notice: 'Corrupted save backed up automatically; started a clean save.',
    save_migrated_notice:
      'Save automatically migrated to the latest format with all progress preserved!',
    save_future_version_notice:
      'Save data is from a newer client version. Read-only protection is active (original save untouched) — please refresh or update.',
    save_future_version_title: 'Newer-Version Save · Read-Only Protection',
    save_future_version_desc:
      'Local save version is newer than this client. All writes are blocked to keep your data safe — please refresh or update.',
    save_future_version_refresh: 'Refresh Now',
    save_cross_tab_conflict_notice:
      'Newer save detected from another tab. Read-only protection is active to prevent overwriting — please reload this tab.',
    save_write_failed_title:
      'Failed to save progress (storage may be full) — retrying automatically',
    save_write_failed_exhausted:
      'Auto-save failed repeatedly (storage full). Free up space or export your save code as a backup.',
    save_write_retry_btn: 'Retry Save',
    save_write_dismiss_btn: 'Dismiss',
    settings_future_readonly_hint:
      'Read-only protection is active for a newer-version save. Import and reset writes are locked to protect local data.',
    mobile_rotate_title: 'Rotate to Landscape',
    mobile_rotate_desc:
      'Chef Knight plays best in 16:9 landscape for comfortable thumb controls and full stove skill tree view.',
    mobile_rotate_continue: 'Continue in Portrait Anyway',
    hud_fullscreen: 'Fullscreen',
    hud_exit_fullscreen: 'Exit Fullscreen',
    hud_pause: 'Pause',
    touch_interact_hint: 'Tap Interact or tap station directly',
    touch_joystick_hint: 'Drag left side to move',
    update_banner_title: 'New version ready (progress auto-saved)',
    update_banner_btn: 'Update Now',
    update_banner_later: 'Later',
    settings_version_title: 'Version & Auto-Update',
    settings_check_update: 'Check for Updates',
    settings_checking: 'Checking...',
    settings_up_to_date: 'Already up to date',
    settings_update_ready: 'New version available — tap to reload!',
    settings_touch_title: 'Touch Controls & Haptics',
    settings_haptics: 'Combat & Upgrade Haptics (supported devices)',
    settings_left_handed: 'Left-Handed Layout (Joystick on Right)',
    settings_idle_guide: 'Show translucent joystick guide when idle',
    settings_joystick_scale: 'Joystick Size',
    settings_show_kb: 'Show External Keyboard / Mouse Settings ▾',
    settings_hide_kb: 'Hide External Keyboard / Mouse Settings ▴',
    a2hs_banner_title: '📱 Add to Home Screen for the Best Experience',
    a2hs_banner_desc: 'Play fullscreen without browser bars — works offline too!',
    a2hs_install_now: 'Install',
    a2hs_how_to: 'How to Add',
    a2hs_modal_title: 'Add Chef Knight to Home Screen',
    a2hs_modal_subtitle: '3 quick steps for fullscreen app-like play & offline launch',
    weapon_mastery_title: 'Weapon Mastery',
    weapon_mastery_damage: 'Basic DMG',
    weapon_mastery_move_speed: 'Move Speed',
    weapon_mastery_kills: 'Kills',
    weapon_mastery_max: 'MAX Mastery',
    weapon_active_mastery_label: 'Equipped Bonus',
    weapon_featured_today: "Today's Pick",
    weapon_refined_badge: '✦ Refined',
    weapon_refine_btn: 'Refine',
    result_damage_title: 'Damage Breakdown',
    result_damage_basic: 'Basic',
    result_damage_signature: 'Skills',
    result_damage_blessing: 'Blessings',
    result_damage_other: 'Other',
    result_damage_mvp: 'MVP',
    difficulty_relaxed_label: '🌿 Casual',
    difficulty_spicy_label: 'Standard',
    difficulty_spicy_badge: 'Standard',
    difficulty_relaxed_badge: '🌿 Casual',
    difficulty_relaxed_tooltip:
      'Casual Mode: gentler traps & Boss pace, passive elites, longer i-frames for relaxed foraging (100% rewards)',
    difficulty_spicy_tooltip:
      'Standard Mode: full trap cadence, Golden Elite counterattacks & Boss Enraged Phase 2 (100% rewards)',
    difficulty_spicy_cleared_title: 'Cleared on Standard Mode',
    difficulty_relaxed_cleared_label: '🌿 Casual Clear',
    difficulty_relaxed_cleared_title:
      'Cleared on Casual Mode (defeat Boss on Standard Mode to earn 👑 Cleared)',
    settings_difficulty: 'Dungeon Difficulty',
    settings_difficulty_next_run_hint:
      'Run in progress — difficulty change takes effect on your next dungeon run.',
    result_defeated_casual_hint:
      'Combat feeling intense? Switch to 🌿 Casual Mode (100% rewards, reversible anytime in Settings).',
    result_defeated_switch_casual_btn: 'Switch to 🌿 Casual',
    result_defeated_switched_casual: '✓ Switched to 🌿 Casual Mode — active on your next run',
    result_defeated_undo_standard_btn: 'Undo',
    boss_enraged_badge: '🔥 Enraged',
    shield_block_floating: '🛡️ BLOCK',
    skill_iron_apron_name: 'Iron Apron',
    skill_iron_apron_desc: '+10 Max HP (+0.5 Chef Hat) per level, up to Lv 8',
    skill_rush_hearth_unlock_name: 'Blazing Rush Hearth',
    skill_rush_hearth_unlock_desc:
      'Unlock Kitchen Rush mode: interact at the Cauldron (E / Gamepad Confirm / Click, or press R) to spend Ember Charcoal to ignite & stoke a 2× cooking speed burst',
    skill_ember_efficiency_name: 'Ember Efficiency',
    skill_ember_efficiency_desc:
      '+25% Ember Charcoal rush duration per level, up to 3s per charcoal at max level',
    skill_ember_prospecting_name: 'Ember Prospecting',
    skill_ember_prospecting_desc:
      '+8% bonus Ember Charcoal drop chance per level from Elites, Layer 4 Bosses, and Layer Hubs',
    skill_goblin_server_name: 'Goblin Waiter',
    skill_goblin_server_desc:
      'Lv1/Lv3 each hire 1 Goblin Waiter to auto-serve dishes (up to 2); Lv2 unlocks auto-seasoning; Lv4 prioritizes VIP customers',
    skill_swift_serving_name: 'Swift Serving',
    skill_swift_serving_desc: '+10% Goblin Waiter movement and serving speed per level',
    ember_charcoal_name: 'Ember Charcoal',
    ember_charcoal_chest_name: 'Ember Charcoal Chest',
    rush_ignite_btn: 'Ignite Rush',
    rush_stoke_btn: 'Stoke',
    rush_need_charcoal_hint: 'Collect Ember Charcoal in Dungeon',
    rush_locked_hint: 'Unlock Blazing Rush Hearth in Stove Skill Tree',
    rush_active_tooltip: 'Kitchen Rush: 2× Cauldron cooking speed',
    boss_intro_subtitle: 'BOSS APPROACHES',
    blessing_synergy_ready_badge: 'SYNERGY READY',
    // Common UI & A11y
    modal_loading: 'Loading...',
    close_esc_title: 'Close (Esc)',
    // ErrorBoundary / Crash overlay
    crash_source_react: 'UI Render Error',
    crash_source_engine_loop: 'Engine Loop Error',
    crash_source_window_error: 'Runtime Script Error',
    crash_source_unhandled_rejection: 'Unhandled Async Error',
    crash_source_manual: 'Manual Diagnostic Report',
    crash_source_default: 'Runtime Error',
    crash_title: 'The Kitchen Hearth Went Out',
    crash_subtitle:
      'An unexpected error occurred and your local save is safe. You can send the diagnostic log to the developer.',
    crash_report_id: 'Report ID: {id}',
    crash_build_version: 'Build: {version}',
    crash_note_label: 'What were you doing before the crash? (optional, helps reproduce)',
    crash_note_placeholder: 'e.g. Just beat Layer 2 Boss, froze when opening Cookbook',
    crash_include_save: 'Attach current Base64 save (helps reproduce, unchecked by default)',
    crash_include_roguelite_save:
      'Attach current Hearth Trial Base64 save (helps reproduce, unchecked by default)',
    crash_details_summary:
      'View diagnostic log details (state snapshot + last {count} breadcrumbs)',
    crash_sending: '⏳ Sending...',
    crash_sent_btn: '✓ Sent',
    crash_send_btn: '📤 Send Crash Log',
    crash_send_ok: '✓ Crash log sent (ID {id}). Thank you for helping debug!',
    crash_send_unconfigured:
      'No webhook URL configured (VITE_CRASH_WEBHOOK_URL). Please use "Submit GitHub Issue" or "Download .json" below.',
    crash_send_failed:
      'Failed to send ({error}). You can use "Copy Log JSON" or "Download .json" below instead.',
    crash_network_error: 'Network error',
    crash_github_issue_btn: '🐛 Submit GitHub Issue',
    crash_copy_json_btn: '📄 Copy Log JSON',
    crash_download_json_btn: '💾 Download .json',
    crash_log_copied: '✓ Full crash diagnostic JSON copied. Paste it to share with the developer.',
    crash_log_copy_failed: 'Clipboard blocked. Please click "💾 Download .json" to save the log.',
    crash_retry_btn: '🔄 Retry',
    crash_copy_save_btn: '📋 Copy Current Base64 Save',
    crash_save_copied:
      '✓ Current localStorage Base64 save copied. You can import it anytime in Settings.',
    crash_save_empty: 'No local save data found in this browser (localStorage is empty).',
    crash_save_copy_failed:
      'Clipboard access blocked. Please select and copy the Base64 save below:',
    // CookingModal (Cookbook)
    cookbook_title: '📖 Chef Cookbook ({unlocked}/{total})',
    cookbook_stove_bonus: 'Includes {pct}% stove price mult',
    cookbook_critic_bonus: ' · 🏅 Critic +{pct}%',
    cookbook_batch_size: ' · {count} bowls/pot',
    cookbook_seasoning_mult: ' · ✨ Spice ×{mult}',
    cookbook_close_aria: 'Close Cookbook',
    cookbook_tab_featured_title: "Includes today's featured dish ×1.5 price",
    cookbook_tab_cookable_title: 'Has dishes ready to cook now',
    cookbook_boiling_banner:
      'Cauldron is cooking "{dish}" ({pct}%). Switching takes effect after this pot finishes.',
    cookbook_chapter_heading: 'Chapter {order} · {biome}',
    cookbook_chapter_collected: 'Chapter unlocked {unlocked}/{total}',
    cookbook_prev_page: '◀ Prev',
    cookbook_next_page: 'Next ▶',
    cookbook_footer_chapter: 'Ch. {page} / {total} · {biome}',
    cookbook_mastery_title: 'Cooked {count} bowls · Mastery bonus +{pct}%',
    cookbook_mastery_progress: '{count}/{next}',
    cookbook_mastery_max: '{count} MAX',
    cookbook_locked_short: '🔒 Scroll',
    cookbook_selected_short: '✓ Active',
    cookbook_switch_cookable_short: 'Cook',
    cookbook_switch_short: 'Select',
    cookbook_ingredient_source_title: 'Source biome: {biome}',
    cookbook_locked_layer_scroll: 'Layer {layer} Scroll',
    cookbook_locked_scroll: 'Scroll Unlock',
    cookbook_selected_full: '✓ Selected',
    cookbook_switch_cookable_full: 'Select & Cook',
    cookbook_switch_full: 'Select Dish',
    // TrophyCabinetModal & Weapons
    cabinet_tab_trophies: '🏆 Trophies ({collected}/{total})',
    cabinet_tab_weapons: '⚔️ Weapons ({unlocked}/{total})',
    cabinet_hint_trophies:
      'Collect all 4 trophies in a biome to light up its gold frame and activate the set bonus',
    cabinet_hint_weapons:
      'Switch between 6 culinary weapons · level mastery and refine awakened attack styles',
    cabinet_close_aria: 'Close Trophy Cabinet',
    cabinet_refined_progress: '✦ Refined {count}/{total}',
    cabinet_width_px: 'Width {width}px',
    cabinet_bonus_damage: 'DMG +{pct}%',
    cabinet_bonus_range: 'Range +{px}px',
    cabinet_bonus_arc: 'Arc +{deg}°',
    cabinet_featured_claimed_title:
      "Today's Featured Weapon: +35% mastery gain this run (first-run Spice Bag already claimed)",
    cabinet_featured_unclaimed_title:
      "Today's Featured Weapon: +35% mastery gain; reach 10 kills or clear for +1 bonus Spice Bag!",
    cabinet_equipped_badge: '✓ Equipped',
    cabinet_stat_damage: 'DMG',
    cabinet_stat_speed: 'SPD',
    cabinet_stat_range: 'RNG',
    cabinet_stat_area: 'AOE',
    cabinet_per_star: 'Per star: {desc}',
    cabinet_refined_awake_prefix: '✦ Awakened [{title}]: ',
    cabinet_material_owned_prefix: '✨ Material Owned [{material}]: ',
    cabinet_unlock_to_refine: 'Unlock this weapon to refine & awaken it',
    cabinet_material_label: '⚒️ Refinement Material "{material}"',
    cabinet_material_drop_hint: ' (rare drop from "{biome} · {boss}")',
    cabinet_default_boss: 'Biome Boss',
    cabinet_awake_effect: 'Awakening: {desc}',
    cabinet_currently_equipped: '✓ Currently Equipped',
    cabinet_equip_weapon: '⚔️ Equip {name}',
    cabinet_unlock_biome_hint: '🔒 Clear "{biome}" Layer 4 to unlock',
    cabinet_default_biome: 'Target Biome',
    cabinet_trophy_damage_bonus: '⚔️ Basic DMG +{pct}%',
    cabinet_trophy_price_bonus: '🪙 Dish Price +{pct}%',
    cabinet_trophy_duration_bonus: '⏱ Run Time +{sec}s',
    cabinet_trophy_kitchen_bonus: '🔥 Cook +{cookPct}% · Serve +{servePct}%',
    cabinet_active_sets: 'Active Sets {completed}/{total}',
    cabinet_set_active_badge: '✨ Set Active',
    cabinet_trophy_uncollected_title: 'Uncollected · From {source} (drop chance {pct}%)',
    cabinet_trophy_uncollected_alt: 'Uncollected trophy',
    cabinet_trophy_boss_owned: 'Boss Trophy',
    cabinet_trophy_elite_owned: 'Elite Trophy',
    cabinet_trophy_boss_drop: 'Boss Drop',
    cabinet_trophy_elite_drop: 'Elite Drop',
    cabinet_detail_uncollected: 'Uncollected Trophy',
    cabinet_detail_owned_count: 'Collected ×{count}',
    cabinet_detail_source: 'Source: {source}',
    cabinet_detail_drop_pity: 'Drop chance {pct}% (pity {miss}/{cap})',
    cabinet_detail_set_done: '✨ Biome 4/4 Set Bonus Active',
    cabinet_detail_set_pending: 'Collect all 4 trophies in this biome to activate the set bonus',
    cabinet_detail_empty_hint: 'Select any trophy slot to inspect drop rate, pity, and set bonus',
    // KitchenHUD
    kitchen_rush_badge: '🔥 Rush {sec}s',
    kitchen_business_day_title: 'Business Day +1 each time you enter a dungeon',
    kitchen_business_day_label: 'Day {day}',
    kitchen_gold_title: 'Gold: {amount}',
    kitchen_green_gems_title: 'Green Gems: {amount}',
    kitchen_red_gems_title: 'Red Gems: {amount}',
    kitchen_seasoning_title:
      'Spice Bags: {amount} (season dishes at the Spice Station for ×2 price)',
    kitchen_pressure_lid_title:
      'Pressure Lid heat active: extra cauldron speed when ingredients are plentiful (≥5)',
    kitchen_pressure_lid_badge: '💨 Pressure',
    kitchen_gamepad_connected: '🎮 {badge} Connected',
    kitchen_affordable_skills_title: '{count} skills ready to upgrade',
    kitchen_dungeon_default: 'Dungeon',
    kitchen_dungeon_short: 'Dive',
    kitchen_recipes_alt_ready: 'Cookable!',
    kitchen_recipes_short: 'Recipes',
    kitchen_cabinet_title: 'Trophy Cabinet ({collected}/{total} collected)',
    kitchen_cabinet_short: 'Cabinet',
    kitchen_feast_ready_title:
      'All rare biome ingredients ready! Click to spend 1 of each and host the Reunion Feast',
    kitchen_feast_missing_title:
      'Collect 1 rare ingredient from each biome to host the Reunion Feast (missing: {missing})',
    kitchen_feast_short: 'Feast',
    kitchen_feast_host_btn: 'Host Reunion Feast',
    kitchen_feast_progress_btn: 'Feast {ready}/{total}',
    kitchen_quests_board_title: 'Click to view and claim all quests',
    kitchen_quests_short: 'Tasks',
    kitchen_quests_click_hint: 'Click to open Quest Board',
    kitchen_featured_dish_title: 'Today\'s Featured Dish: sell "{dish}" for ×1.5 Gold',
    kitchen_featured_dish_badge: '👑 Featured ×1.5',
    kitchen_reputation_badge: '⭐ 3-Star Rep +30%',
    kitchen_reputation_remaining: '{count} left',
    kitchen_critic_perm_title:
      'Gourmet Critic Permanent Bonus: {count} 3-star reviews completed, permanent dish price +{pct}% (cap +{cap}%)',
    kitchen_critic_perm_badge: '🏅 Critic Perm Price',
    kitchen_critic_compact_label: 'Critic',
    kitchen_critic_compact_days: '{delivered}/{required}·{days}d',
    biome_short_fungal_foyer: 'Fungal',
    biome_short_seafood_sewers: 'Sewers',
    biome_short_juicy_jungle: 'Jungle',
    biome_short_candy_caverns: 'Candy',
    biome_short_sizzling_volcano: 'Volcano',
    biome_short_frostbite_freezer: 'Freezer',
    biome_short_amber_honey_cellar: 'Cellar',
    biome_short_starlight_royal_kitchen: 'Royal',
    // DungeonHUD
    dungeon_sig_chain_lightning: 'Lightning',
    dungeon_sig_rolling_pin: 'Rolling Pin',
    dungeon_sig_schnitzel_hammer: 'Hammer',
    dungeon_sig_spinning_spatulas: 'Spatulas',
    dungeon_hp_aria: 'HP {hp}/{maxHp}',
    dungeon_victory_settling: 'Victory...',
    dungeon_enemies_left: '{count} left',
    dungeon_chest_broken_enemies_left: 'Chest broken · {count} left',
    dungeon_big_chest_short: 'Chest',
    dungeon_big_chest_full: 'Smash Chest',
    dungeon_boss_short: 'Boss',
    dungeon_boss_full: 'Biome Boss',
    dungeon_portal_short: 'Portal',
    dungeon_auto_attack_title: 'Automatically slash at your attack speed',
    dungeon_auto_short: 'Auto',
    dungeon_auto_state: 'Auto: {state}',
    dungeon_on: 'ON',
    dungeon_off: 'OFF',
    dungeon_kitchen_short: 'Home',
    dungeon_kitchen_medium: 'Kitchen',
    dungeon_featured_weapon_title:
      'Today\'s Featured "{weapon}": +{pct}% weapon mastery gain this run',
    dungeon_featured_weapon_short: 'Pick +{pct}%',
    dungeon_featured_weapon_full: 'Featured · Mastery +{pct}%',
    dungeon_fever_active_title: 'Kitchen Fever active: Attack Speed +10%, Move Speed +6%',
    dungeon_fever_short: 'Fever {sec}s',
    dungeon_fever_full: 'Kitchen Fever {sec}s · SPD+10% MOV+6%',
    dungeon_combo_title:
      'Chain kills to ignite Kitchen Fever (+10% Attack Speed & +6% Move Speed for 5s)',
    dungeon_combo_short: 'Combo×{count}',
    dungeon_combo_full: 'Combo ×{count} (Fever charge: SPD+10% MOV+6%)',
    dungeon_synergy_title: 'Synergy · {name}: {desc}',
    dungeon_room_hub: 'Main Hall',
    dungeon_room_treasure: 'Treasure',
    dungeon_room_event: 'Event',
    dungeon_room_rest: 'Soup Rest',
    dungeon_room_combat: 'Monster Lair',
    // GourmetCriticCard
    critic_title: '🎩 Gourmet Critic',
    critic_last_day: 'Last day today',
    critic_days_left: '{days} days left',
    critic_dismiss_title: 'Politely decline (no penalty, returns in {days} business days)',
    critic_dismiss_btn: 'Decline',
    critic_collapse_aria: 'Collapse Critic Order',
    critic_done: '✓ Done',
    critic_go_cook: 'Cook',
    critic_go_forage: 'Forage',
    critic_reward_label: '3★ Reward',
    critic_green_gem_alt: 'Green Gems',
    critic_reputation_reward: '⭐ {count} dishes +',
    critic_perm_reward: '🏅 Perm +{pct}%/{cap}%',
    // AchievementToast
    toast_achievement_unlocked: '✨ Achievement Unlocked',
    toast_refinement_material: '✨ Rare Refinement Material!',
    toast_trophy_set_complete: '👑 "{biome}" 4/4 Gold Set Complete!',
    toast_trophy_new: '✨ New Trophy Collected!',
    toast_trophy_duplicate: '✨ Duplicate Trophy Found!',
    toast_refinement_hint: 'From {source} · Visit the Weapon Rack in Kitchen to refine',
    toast_trophy_set_bonus: 'Set Bonus Active: +5% DMG · +2% Price · +1s Time · +5% Cook',
    toast_trophy_source: 'From {source} · Displayed in Kitchen Trophy Cabinet',
    toast_synergy_triggered: 'Synergy Triggered',
    // UtilityControls
    utility_ctrl_kb_mouse_label: 'KB+M',
    utility_ctrl_kb_mouse_title: 'Current: WASD + Mouse Aim (click for Mouse Only)',
    utility_ctrl_mouse_only_label: 'Mouse',
    utility_ctrl_mouse_only_title: 'Current: Mouse Follow Move (click for Keyboard Only)',
    utility_ctrl_kb_only_label: 'Keys',
    utility_ctrl_kb_only_title: 'Current: Keyboard Move + Space/J Attack (click for KB + Mouse)',
    utility_bgm_title: 'Background Music',
    utility_bgm_label: 'BGM',
    utility_debug_title: 'Debug Panel (` / F2)',
    // AchievementsModal
    awards_title: "Chef's Hall of Honor",
    awards_feast_done: '🍽️ Reunion Ending · Completed',
    awards_feast_progress: '🍽️ Reunion Feast · {ready}/{total}',
    awards_tab_achievements: '🏆 Awards',
    awards_tab_bestiary: '📖 Bestiary',
    awards_tab_intro: '📜 Intro',
    awards_tab_feast: '🍽️ Reunion',
    awards_intro_title: '📜 Opening Comic · Prologue',
    awards_intro_heading: "Opening Comic · The Chef's Journey",
    awards_intro_desc:
      'Revisit the 4-panel hand-drawn opening comic and relive how the Chef Knight picked up the cleaver to dive into the dungeons.',
    awards_intro_replay_btn: '📖 Replay Intro Comic',
    awards_close_aria: 'Close Hall of Honor',
    awards_unlocked: 'Unlocked',
    awards_locked: 'Locked',
    awards_bosses_heading: '👑 Biome Bosses ({discovered}/{total})',
    awards_enemies_heading: '🍖 Ingredient Monsters ({discovered}/{total})',
    awards_defeated_count: 'Defeated ×{kills}',
    awards_boss_unbeaten: 'Undefeated',
    awards_enemy_unseen: 'Not Encountered',
    awards_feast_heading_done: 'Family Reunion Feast · Hosted!',
    awards_feast_heading_prep: 'Ultimate Reunion Feast · Prep',
    awards_feast_desc_done:
      'You gathered rare delicacies from every dungeon and cooked the ultimate Reunion Feast! Replay the ending comic anytime.',
    awards_feast_desc_prep:
      'Gather 1 rare ingredient from each biome to cook the Ultimate Reunion Feast and unlock the ending comic.',
    awards_feast_replay_btn: '📖 Replay Reunion Ending Comic',
    awards_feast_host_btn: '🍽️ Host Ultimate Reunion Feast',
    awards_feast_missing_btn: 'Missing {count} rare ingredients',
    awards_feast_served: '✓ Served',
    // BiomeSelectModal
    biome_select_title: 'Dungeon Expedition Map',
    biome_select_weapon_locked: '{weapon} (Clear its biome to unlock)',
    biome_select_close_aria: 'Close Expedition Map',
    biome_select_cleared: 'Cleared',
    biome_select_trap_label: 'Trap: {trap}',
    biome_select_best_time: 'Best time left {sec}s',
    biome_select_best_kills: 'Best {kills} kills',
    biome_select_enter_btn: 'Enter {biome}',
    biome_select_unlock_hint: 'Clear previous biome Layer 4 Big Chest to unlock',
    biome_select_featured_title: "Today's Featured Weapon",
    biome_select_featured_close_aria: 'Close prompt',
    biome_select_current_weapon: 'Equipped',
    biome_select_featured_desc_pre: 'Bring "{weapon}" to gain ',
    biome_select_featured_desc_mid: ' mastery this run, plus +1 ',
    biome_select_featured_desc_post: 'Spice Bag on 10 kills or clear!',
    biome_select_featured_confirm: "Switch to today's featured weapon?",
    biome_select_featured_dont_ask: "Don't ask again",
    biome_select_featured_equip_btn: 'Equip & Dive',
    biome_select_featured_keep_btn: 'Keep Current',
    // BlessingModal
    blessing_title: 'Hearth Blessings',
    blessing_subtitle: 'Timer paused · Pick one hearth power for deeper layers',
    blessing_layer_badge: 'Layer {layer}/4',
    blessing_partner_label: 'Partner',
    blessing_accept_synergy: 'Awaken Synergy',
    blessing_accept: 'Accept Blessing',
    blessing_owned_label: 'Active Blessings:',
    blessing_synergy_tooltip: 'Synergy · {name}: {desc}',
    blessing_synergy_label: 'Synergy:',
    // EndingModal
    ending_panel_1: '1. Rare Dungeon Delicacies',
    ending_panel_2: '2. Eight Biomes in One Pot',
    ending_panel_3: '3. Starlight Reunion Feast',
    ending_panel_4: '4. Candlelit Family Dinner',
    ending_badge: '👑 Reunion Ending',
    ending_title: "The Dungeon Chef's Grand Reunion Feast!",
    ending_continue_btn: '🎉 Continue Endless Play',
    // IntroComicModal
    intro_panel_1: '1. Empty Pantry at Home',
    intro_panel_2: '2. Grab Spatula, Dive In',
    intro_panel_3: '3. Cook at Goblin Tavern',
    intro_panel_4: '4. Goal: Reunion Feast',
    intro_badge: '📖 Prologue',
    intro_title: 'For a Grand Family Dinner!',
    intro_start_btn: '🍳 Grab Spatula & Open Kitchen!',
    // WeaponUnlockModal
    weapon_unlock_stat_power: 'Power',
    weapon_unlock_stat_speed: 'Speed',
    weapon_unlock_stat_range: 'Range',
    weapon_unlock_stat_area: 'Area',
    weapon_unlock_title: 'New Weapon Forged!',
    weapon_unlock_passive_prefix: '★ Passive · {name}',
    weapon_unlock_keep_btn: 'Equip Later at Rack',
    weapon_unlock_equip_btn: '⚔️ Equip Now',
    // QuestPanel
    quests_close_aria: 'Close Quests',
    quests_fallback_title: 'Complete target {target}',
    // ResultScreen
    result_badge_cleared: '👑 Biome Cleared',
    result_title_cleared: 'Bountiful Return! Layer 4 Big Chest Smashed',
    result_badge_timeout: '⏱ Time Up',
    result_title_timeout: 'Expedition timer ended — all loot kept',
    result_badge_ko: '❤️ Knocked Out',
    result_title_ko: 'Emergency return to kitchen — all loot kept',
    result_badge_manual: '🚪 Retreated',
    result_title_manual: 'Returned to kitchen early to cook',
    result_new_record: '🏅 New Record',
    result_biome_unlocked: '🎉 New Biome Unlocked: {order}. {biome} ({trap})',
    result_stat_progress: 'Progress',
    result_stat_kills: 'Defeated',
    result_stat_green_gems: 'Green Gems',
    result_ingredients_title: '🧺 Ingredients Gathered',
    result_ingredients_total: '({count} total)',
    result_spice_bags: '+{count} Spice Bags',
    result_no_ingredients: 'No ingredients collected this run',
    result_new_scrolls: 'New Recipe Scrolls Unlocked',
    result_return_kitchen_short: 'Back to Kitchen',
    // SkillTreeModal & SkillDetailPanel & skillTreeLayout
    skill_tree_prereq_missing: '🔒 Requires: {names}',
    skill_tree_title_short: 'Skill Tree',
    skill_tree_title_full: 'Four-Way Cast-Iron Stove Skill Tree',
    skill_tree_close_aria: 'Close Skill Tree',
    skill_tree_fit_all_title: 'Zoom to fit all {count} skill nodes',
    skill_tree_fit_all_btn: 'Fit All',
    skill_tree_branch_north: '⬆️ Combat · Signatures & Mastery',
    skill_tree_branch_south: '⬇️ Fast Cook & Goblin Helpers',
    skill_tree_branch_west: '⬅️ Spice · Profit',
    skill_tree_branch_east: '➡️ Time · Hordes',
    skill_tree_tap_hint: '👆 Tap node for details · Tap to upgrade',
    skill_tree_nodes_unit: 'nodes',
    skill_tree_tier_unlock: 'Unlock · Lv 1',
    skill_tree_tier_mastery: 'Mastery · Lv 4',
    skill_tree_tier_advanced: 'Advanced · Lv 8',
    skill_tree_tier_core: 'Core · Lv 16',
    skill_tree_level_display: 'Lv {level} / {cap}',
    skill_tree_maxed_suffix: ' · MAX',
    skill_tree_next_cost: 'Next Level Cost',
    skill_tree_prereq_need: '🔒 Requires prerequisite: {names}',
    skill_tree_node_maxed: '✨ Stove node maxed out',
    skill_tree_prereq_locked: '🔒 Prerequisite Locked',
    skill_tree_upgrade_node: '🔥 Upgrade "{name}"',
    skill_tree_insufficient_currency: 'Not Enough Currency',
    skill_tree_stats_heading: 'Current Chef Stats',
    skill_tree_stat_damage: '⚔️ Basic DMG',
    skill_tree_stat_crit: '💥 Basic Crit',
    skill_tree_stat_boss_armor: '🗡️ Boss Shred',
    skill_tree_stat_sig_damage: '⚡ Skill Base DMG',
    skill_tree_stat_arc: '🌀 Slash Arc',
    skill_tree_stat_duration: '⏱️ Run Duration',
    skill_tree_stat_portal_refund: ' (+{sec}s/floor)',
    skill_tree_stat_portal_quota: '🌀 Portal Quota',
    skill_tree_stat_dish_price: '🪙 Dish Price',
    skill_tree_stat_critic_perm: '🏅 Critic Perm Price',
    skill_tree_stat_critic_perm_title: '{count} 3-star Gourmet Critic reviews completed',
    skill_tree_stat_seasoning: '🌶️ Spice Station',
    skill_tree_stat_unlocked_mult: 'Unlocked (×{mult})',
    skill_tree_stat_cook_speed: '🍲 Cook Speed',
    skill_tree_stat_rush_duration: '🔥 Rush Duration',
    skill_tree_stat_charcoal_drop: '🔥 Charcoal Drop',
    skill_tree_stat_goblins: '👺 Goblin Helpers',
    skill_tree_stat_goblins_val: 'Cook {cook} / Serve {serve}',
    skill_tree_stat_waiter_speed: '💨 Waiter Speed',
    skill_tree_dir_north_title: '⬆️ North · Combat, 4 Signature Skills & Scaling',
    skill_tree_dir_north_short: '⬆️ Combat · Skills',
    skill_tree_dir_north_sub:
      'Slash damage, reach, burst crit, wider arc, attack speed & 4 signature skills',
    skill_tree_dir_east_title: '➡️ East · Run Time, Monster Hordes & Fast Portals',
    skill_tree_dir_east_short: '➡️ Time · Hordes',
    skill_tree_dir_east_sub:
      'Longer runs, denser monster waves, lower portal quotas & bonus chests',
    skill_tree_dir_west_title: '⬅️ West · Spice Station (×2) & Culinary Empire',
    skill_tree_dir_west_short: '⬅️ Spice · Empire',
    skill_tree_dir_west_sub:
      'Unlock Spice Station (2×), bountiful drops, stars & culinary empire premiums',
    skill_tree_dir_south_title: '⬇️ South · Fast Cook, Turbo Cart & Goblin Helpers',
    skill_tree_dir_south_short: '⬇️ Cook · Helpers',
    skill_tree_dir_south_sub:
      'Faster cooking, turbo serving, batch pots & automated goblin kitchen helpers',
    // InventoryBar
    inventory_summary: '{types} types · {total} total',
    inventory_toggle_title: 'Click to expand or collapse ingredient basket',
    // TouchActionIcons
    touch_action_dungeon: 'Dive',
    touch_action_stoke: 'Stoke',
    touch_action_rush: 'Rush',
    touch_action_serve: 'Serve',
    touch_action_recipes: 'Recipes',
    touch_action_skills: 'Skills',
    touch_action_weapons: 'Weapons',
    touch_action_trophies: 'Cabinet',
    touch_action_season: 'Spice',
    touch_action_kitchen: 'Kitchen',
    touch_action_quests: 'Tasks',
    touch_action_interact: 'Use',
    // AddToHomeScreenModal
    a2hs_native_ready_title: '⚡ One-Tap Install Ready!',
    a2hs_native_ready_desc:
      'Tap the button on the right to install as a fullscreen home screen icon — no manual steps needed.',
    a2hs_ios_step1_title: 'Open in Safari Browser',
    a2hs_ios_step1_desc:
      'If opened inside an in-app browser, tap "…" at the top right and choose "Open in Safari".',
    a2hs_ios_step2_title: 'Tap the Share button',
    a2hs_ios_share_label: 'Share',
    a2hs_ios_step2_desc:
      'On iPhone it is at the bottom toolbar center; on iPad it is next to the top-right address bar.',
    a2hs_ios_step3_title: 'Scroll down and tap "Add to Home Screen" → "Add"',
    a2hs_ios_step3_desc:
      'Launch Chef Knight from your Home Screen icon for fullscreen landscape play and offline support!',
    a2hs_android_step1_title: 'Tap the "⋮" menu at the top right in Chrome / Edge',
    a2hs_android_step1_desc:
      'If an install icon appears in the address bar or the Install button is shown above, tap it directly.',
    a2hs_android_step2_title: 'Select "Add to Home screen" or "Install app"',
    a2hs_android_step2_desc: 'Confirm by tapping "Install / Add" in the popup.',
    a2hs_android_step3_title: 'Launch from Home Screen — fullscreen & offline ready!',
    a2hs_android_step3_desc:
      'Your save stays local and future updates will still be detected automatically.',
    roguelite_mode_name: 'Hearth Trial',
    roguelite_mode_desc:
      'A standalone 24-wave roguelite survival & boss execution trial isolated from tavern management.',
    roguelite_archetype_default_name: 'Apprentice Hearth Chef',
    roguelite_archetype_default_desc:
      'A balanced chef wielding the Forged Iron Spatula into the Hearth Trial.',
    roguelite_rarity_common: 'Common',
    roguelite_rarity_uncommon: 'Uncommon',
    roguelite_rarity_rare: 'Rare',
    roguelite_rarity_epic: 'Epic',
    rl_rarity_mythic: 'Mythic',
    rl_wave_normal_label: 'Wave {stage}-{floor} · Survival Countdown',
    rl_wave_boss_label: 'Wave {stage}-{floor} · Boss Execution',
    rl_mod_chain_lightning_stove_name: 'Chain Lightning Stove',
    rl_mod_chain_lightning_stove_desc:
      'Automatically fires arcing lightning at nearby foes; higher tiers increase bounces and power.',
    rl_mod_bouncing_rolling_pin_name: 'Bouncing Rolling Pin',
    rl_mod_bouncing_rolling_pin_desc:
      'Auto-launches heavy rolling pins that ricochet off arena walls; higher tiers add pins and damage.',
    rl_mod_schnitzel_hammer_name: 'Schnitzel Smash Hammer',
    rl_mod_schnitzel_hammer_desc:
      'Periodically slams an area-of-effect shockwave hammer; higher tiers expand impact radius.',
    rl_mod_orbiting_spatulas_name: 'Orbiting Spatulas',
    rl_mod_orbiting_spatulas_desc:
      'Summons spinning iron spatulas orbiting the chef; higher tiers add blades and orbit speed.',
    rl_mod_frost_shaved_ice_name: 'Frost Shaved-Ice Dispenser',
    rl_mod_frost_shaved_ice_desc:
      'Periodically launches a piercing fan of cool ice shards toward the nearest foe; Tier 4 shards burst into a frost wave after 2 hits or at max range.',
    rl_mod_chili_turret_goblin_name: 'Chili Turret Goblin',
    rl_mod_chili_turret_goblin_desc:
      'Deploys a stationary goblin helper turret at a random safe spot each wave that fires homing chili fireballs.',
    rl_mod_soup_patrol_goblin_name: 'Soup Pot Goblin',
    rl_mod_soup_patrol_goblin_desc:
      'Deploys a stationary soup goblin at a random safe spot each wave, splashing scalding broth and projecting a strong healing aura inside its ring (scales with Summon Power).',
    rl_mod_pepper_mortar_goblin_name: 'Pepper Mortar Goblin',
    rl_mod_pepper_mortar_goblin_desc:
      'Deploys a stationary mortar goblin each wave that lobs high-arc pepper bombs over obstacles onto enemy clusters; Tier 4 scatters 3 secondary micro bomblets.',
    rl_mod_skewer_crossbow_name: 'Skewer Auto-Crossbow',
    rl_mod_skewer_crossbow_desc:
      'Ultra-long-range rapid-fire ice-cyan piercing bolts (pierces 1 enemy) for steady sniping; Tier 4 triggers a cyan piercing burst on crit or 2nd target hit.',
    rl_item_cast_iron_skillet_name: 'Cast-Iron Searing Skillet',
    rl_item_cast_iron_skillet_desc:
      'Greatly boosts attack damage, but the heavy iron slightly reduces movement speed.',
    rl_item_pepper_grinder_name: 'Black Pepper Speed Grinder',
    rl_item_pepper_grinder_desc:
      'Increases attack speed and critical chance at the cost of a small amount of max HP.',
    rl_item_cleaver_whetstone_name: 'Mithril Whetstone',
    rl_item_cleaver_whetstone_desc:
      'Hones your blade edge to boost both critical chance and critical damage.',
    rl_item_blazing_chili_oil_name: 'Blazing Chili Oil Jar',
    rl_item_blazing_chili_oil_desc:
      'Boosts damage and CDR; crits inflict burn and shave module cooldowns (stacks amplify burn DPS, duration, and crit CDR), at a minor armor cost.',
    rl_item_sous_chef_whistle_name: 'Sous-Chef Whistle',
    rl_item_sous_chef_whistle_desc:
      'Empowers all auto modules and goblin summons while slightly lowering direct weapon damage.',
    rl_item_double_edge_cleaver_name: 'Double-Edged Cleaver',
    rl_item_double_edge_cleaver_desc:
      'Greatly boosts flat damage and attack speed, with a slight armor reduction.',
    rl_item_fermented_soy_glaze_name: 'Aged Soy Glaze',
    rl_item_fermented_soy_glaze_desc:
      'Rich glaze heavily strengthens flat damage, damage%, attack range, and crit chance while barely slowing movement.',
    rl_item_bamboo_blowpipe_name: 'Bamboo Spice Blowpipe',
    rl_item_bamboo_blowpipe_desc:
      'Lightweight spice blowpipe greatly extends attack range and attack speed at a slight max HP cost.',
    rl_item_telescopic_monocle_name: 'Precision Monocle',
    rl_item_telescopic_monocle_desc:
      'Calibrated chef monocle sharpens attack range, crit chance, and crit damage.',
    rl_item_thick_chef_apron_name: 'Reinforced Iron Apron',
    rl_item_thick_chef_apron_desc:
      'Grants hefty max HP and armor reduction, with a minor movement speed penalty.',
    rl_item_simmering_bone_broth_name: 'Simmering Bone Broth',
    rl_item_simmering_bone_broth_desc:
      'Provides steady health regeneration per second and a modest max HP boost.',
    rl_item_greased_kitchen_clogs_name: 'Greased Kitchen Clogs',
    rl_item_greased_kitchen_clogs_desc:
      'Enhances agility with extra movement speed and dodge chance, slightly reducing armor.',
    rl_item_vampiric_truffle_sauce_name: 'Vampiric Truffle Sauce',
    rl_item_vampiric_truffle_sauce_desc:
      'Grants lifesteal and converts overhealing into a temporary shield, reducing passive regen.',
    rl_item_emergency_souffle_name: 'Emergency Souffle',
    rl_item_emergency_souffle_desc:
      'Improves survivability and prevents the first fatal blow once per wave.',
    rl_item_ginger_tea_thermos_name: 'Ginger Tea Thermos',
    rl_item_ginger_tea_thermos_desc:
      'Delivers generous HP regeneration and max HP with zero downside.',
    rl_item_bamboo_steamer_shield_name: 'Bamboo Steamer Shield',
    rl_item_bamboo_steamer_shield_desc:
      'Heavily reinforces max HP, armor, and dodge chance while slightly slowing attack speed.',
    rl_item_heavy_cleaver_grip_name: 'Heavy Cleaver Grip',
    rl_item_heavy_cleaver_grip_desc:
      'Reinforced iron hilt grants hefty flat damage, max HP, and armor at the cost of shorter attack range.',
    rl_item_golden_tip_jar_name: 'Golden Tip Jar',
    rl_item_golden_tip_jar_desc:
      'Boosts luck and pickup radius, paying bonus interest gold after clearing a wave.',
    rl_item_wholesale_voucher_name: 'Wholesale Market Voucher',
    rl_item_wholesale_voucher_desc:
      'Discounts all roguelite shop prices and grants a small luck bonus.',
    rl_item_magnet_soup_ladle_name: 'Magnetic Soup Ladle',
    rl_item_magnet_soup_ladle_desc:
      'Greatly expands pickup radius for Umami Gold ingredients while extending basic attack reach.',
    rl_item_leftover_bounty_box_name: 'Leftover Bounty Box',
    rl_item_leftover_bounty_box_desc:
      'Increases luck and amplifies the leftover bounty pool payout at the cost of max HP.',
    rl_item_vip_tasting_pass_name: 'VIP Tasting Pass',
    rl_item_vip_tasting_pass_desc:
      'Makes the first shop reroll free each wave and adds shop discount plus move speed.',
    rl_item_spice_abacus_name: 'Spice Merchant Abacus',
    rl_item_spice_abacus_desc:
      'Sharpens trade sense for extra luck and shop discount at the cost of a little max HP.',
    rl_item_michelin_fork_name: 'Starlight Tasting Fork',
    rl_item_michelin_fork_desc:
      'Zero-downside all-rounder epic silverware elevating luck, crit chance, crit damage, attack speed, and shop discount.',
    rl_item_honey_slow_glaze_name: 'Amber Slow Glaze',
    rl_item_honey_slow_glaze_desc:
      'Significantly slows incoming enemy projectiles with a 190px close-range 25% slow aura and bonus armor.',
    rl_item_asbestos_oven_mitts_name: 'Insulated Oven Mitts',
    rl_item_asbestos_oven_mitts_desc:
      'Strengthens armor and dodge chance while halving arena trap damage, slightly lowering attack speed.',
    rl_item_parry_wok_lid_name: 'Deflecting Wok Lid',
    rl_item_parry_wok_lid_desc:
      'Boosts armor, max HP, and attack reach; close-range slashes reflect up to 1 non-Boss enemy projectile (3.0s CD).',
    rl_item_pressure_relief_valve_name: 'Pressure Relief Valve',
    rl_item_pressure_relief_valve_desc:
      'Reduces skill cooldowns, slows enemy bullets, and releases a knockback wave on hit or dodge clearing up to 4 non-Boss enemy projectiles (4.5s CD).',
    rl_item_starlight_seasoning_rack_name: 'Starlight Seasoning Rack',
    rl_item_starlight_seasoning_rack_desc:
      'Amplifies damage, crits, and summons with low-HP boss execution, but lowers dodge chance.',
    rl_item_oil_skimmer_net_name: 'Fine Mesh Skimmer',
    rl_item_oil_skimmer_net_desc:
      'Slows incoming enemy bullets and widens pickup reach at a tiny attack damage cost.',
    rl_item_turbo_bellows_name: 'Turbo Hearth Bellows',
    rl_item_turbo_bellows_desc:
      'Accelerates off-hand module cooldowns and empowers summons at the cost of max HP.',
    rl_item_starfire_crown_wok_name: 'Starfire Crown Wok',
    rl_item_starfire_crown_wok_desc:
      'Mythic wok surging flat damage and crit burst; crits trigger a cool star-blue starburst AoE (0.65s CD) at a slight max HP cost.',
    rl_item_phoenix_broth_cauldron_name: 'Phoenix Broth Cauldron',
    rl_item_phoenix_broth_cauldron_desc:
      'Heavily boosts max HP, armor, and regen; once per wave prevents fatal damage, restores 40% max HP, purges nearby non-Boss bullets, and grants 2.5s aegis (independent of Emergency Souffle).',
    rl_item_grand_brigade_bell_name: 'Grand Brigade Bell',
    rl_item_grand_brigade_bell_desc:
      'Mythic bell empowering all off-hand modules and goblin summons with extra cooldown reduction and a 1.15x damage multiplier, plus high Summon Power and Luck.',
    rl_item_chronos_spice_hourglass_name: 'Chronos Spice Hourglass',
    rl_item_chronos_spice_hourglass_desc:
      'Heavily slows enemy bullets and boosts dodge, move speed, and CDR; every 4.8s unleashes an ice-blue chrono pulse clearing up to 5 non-Boss bullets within 185px and granting an 8% max HP temporal shield (active in Boss fights too).',
    rl_wmod_spatula_heavy_parry_name: 'Heavy Bullet-Clear Slam',
    rl_wmod_spatula_heavy_parry_desc:
      'Melee close-range slashes shatter up to 2 non-Boss enemy bullets (3.4s CD, max 6 bonus coins/wave) and grant range plus armor.',
    rl_wmod_spatula_flame_stirfry_name: 'Blazing Stir-Fry',
    rl_wmod_spatula_flame_stirfry_desc:
      'Slashes ignite struck enemies with scorching DoT while boosting damage and attack speed.',
    rl_wmod_spatula_ricochet_pancake_name: 'Ricochet Pancake',
    rl_wmod_spatula_ricochet_pancake_desc:
      'Every 3rd slash launches a bouncing crispy pancake projectile and boosts crit chance and range.',
    rl_wmod_ranged_multishot_name: 'Twin Volley',
    rl_wmod_ranged_multishot_desc:
      'Every ranged primary shot fires 2 extra angled side bolts (55% damage) and boosts attack speed.',
    rl_wmod_ranged_pierce_burn_name: 'Piercing Sear',
    rl_wmod_ranged_pierce_burn_desc:
      'Ranged primary shots pierce +2 extra enemies and inflict scorching burn while boosting damage and range.',
    rl_wmod_ranged_ricochet_name: 'Ricochet Blade',
    rl_wmod_ranged_ricochet_desc:
      'Ranged primary shots bounce once on wall hit or final pierce, resetting hit targets while boosting crit chance and crit damage.',
    rl_entry_btn: 'Hearth Trial (Roguelite)',
    rl_entry_resume_btn: 'Resume Trial',
    rl_entry_new_btn: 'New Trial',
    rl_biome_card_title: 'Hearth Trial · Standalone Roguelite',
    rl_biome_card_subtitle:
      '24-wave survival & boss execution trial with auto-modules and roguelite shop items.',
    rl_biome_card_isolation_note:
      'Standalone stats, ignores skill tree, never alters mainline save',
    rl_biome_card_enter_btn: 'Enter Trial',
    rl_biome_card_best_record: 'Best Wave {wave} · Best Score {score}',
    rl_start_title: 'Hearth Trial · Choose Main Weapon',
    rl_start_subtitle:
      'Pick 1 main kitchen weapon locked for this run and conquer all 8 stages (24 waves).',
    rl_start_weapon_locked_badge: 'Locked for Run',
    rl_start_spatula_mods_badge: 'Includes 3 Melee Weapon Mods',
    rl_start_ranged_mods_badge: 'Includes 3 Ranged Weapon Mods',
    rl_start_group_melee_title: '⚔️ Melee Weapons ({count})',
    rl_start_group_melee_hint: 'High-damage melee cleave · Strong knockback',
    rl_start_group_ranged_title: '✨ Ranged Weapons ({count})',
    rl_start_group_ranged_hint: 'Long-range cold-hue projectiles · Agile kiting',
    rl_start_filter_all: 'All ({count})',
    rl_start_filter_melee: 'Melee ({count})',
    rl_start_filter_ranged: 'Ranged ({count})',
    rl_weapon_style_badge_melee: 'Melee',
    rl_weapon_style_badge_ranged: 'Ranged',
    rl_weapon_iron_spatula_tagline: 'Balanced classic chef battle spatula',
    rl_weapon_iron_spatula_desc:
      'Well-rounded handling with +0.4s extended combo retention window.',
    rl_weapon_butcher_cleaver_tagline: 'Heavy wide blade · Devastating cleaves',
    rl_weapon_butcher_cleaver_desc:
      '+45% knockback force and +14% bonus damage against Elites & Bosses.',
    rl_weapon_twin_whisks_tagline: 'High-speed dual flurries · Cyclone finisher',
    rl_weapon_twin_whisks_desc:
      'Blistering attack speed; every 4th swing unleashes a surrounding gale cyclone (0.45× DMG).',
    rl_weapon_skewer_lance_tagline: 'Long piercing corridor · Sweet-spot sniping',
    rl_weapon_skewer_lance_desc:
      'Extended straight piercing lane; sweet-spot hits beyond 62% range deal +15% bonus DMG.',
    rl_weapon_cast_iron_wok_tagline: '360° shockwave smash · All-around crowd clear',
    rl_weapon_cast_iron_wok_desc:
      'Always attacks in a full 360° shockwave and lowers Wok Fever threshold by 3 kills.',
    rl_weapon_starlight_ladle_name: 'Starlight Imperial Ladle',
    rl_weapon_starlight_ladle_tagline: 'Homing starlight staff-ladle · Agile kiting',
    rl_weapon_pepper_mill_blaster_name: 'Twin Pepper Blaster',
    rl_weapon_pepper_mill_blaster_tagline: 'Twin-barrel pepper mill · Rapid crit proc',
    rl_weapon_frost_spit_carbine_name: 'Frost-Steel Skewer Carbine',
    rl_weapon_frost_spit_carbine_tagline: 'Long-range frost needle rifle · Line pierce',
    rl_ranged_trait_starlight_ladle:
      'Homing orb: Gentle tracking starlight bolt (1 pierce), ideal for kiting agile bosses.',
    rl_ranged_trait_pepper_mill_blaster:
      'Rapid twin shot: Fires 2 parallel star-blue bolts (0.55× each) to trigger crits & starbursts.',
    rl_ranged_trait_frost_spit_carbine:
      'Sniper needle: +25% range high-velocity ice-cyan bolt (3 pierce) for line clearing & boss pressure.',
    rl_start_best_wave: 'Best Wave',
    rl_start_best_score: 'Best Score',
    rl_start_total_clears: 'Clears',
    rl_start_launch_btn: 'Lock Weapon & Start',
    rl_start_resume_btn: 'Resume Saved Trial',
    rl_start_close_aria: 'Close Hearth Trial weapon selector',
    rl_start_stat_damage: 'DMG',
    rl_start_stat_speed: 'SPD',
    rl_start_stat_range: 'RNG',
    rl_hud_stage_wave: 'Stage {stage} · {stage}-{floor}',
    rl_hud_stage_wave_boss: 'Stage {stage} · {stage}-{floor} BOSS',
    rl_hud_bounty_pool: 'Bounty +{pool}',
    rl_hud_bounty_pool_title:
      'Leftover Bounty Pool: uncollected coins pay out as bonus gold when picking up coins next wave',
    rl_hud_level_short: 'Lv.{level}',
    rl_hud_weapon_locked: 'Main',
    rl_hud_module_empty: 'Empty',
    rl_hud_exit_btn: 'Exit Trial',
    rl_hud_kills_short: 'Kills {count}',
    rl_hud_wave_clear: 'Wave Clear!',
    rl_hud_boss_slain: 'Boss Slain',
    rl_hud_boss_loot_badge: 'Boss Loot · Free Reward!',
    rl_hud_boss_loot_wmod_badge: 'Boss Mythic Mod · Unlocked!',
    rl_hud_boss_loot_fallback_gold: '+{gold} Umami Gold',
    rl_hud_boss_loot_fallback_desc: 'All items maxed — converted into a bonus Umami Gold pouch',
    rl_hud_boss_loot_continue_hint: 'Click / Space to continue',
    rl_hud_boss_loot_gamepad_continue_hint: '[{button}] Continue',
    rl_levelup_title: 'Level Up · Pick 1 of 3 Stats',
    rl_levelup_subtitle: 'Choose a permanent stat upgrade for this trial (timer paused)',
    rl_levelup_remaining: 'Pending ×{count}',
    rl_levelup_select_btn: 'Confirm Upgrade',
    rl_levelup_reroll_btn: 'Reroll',
    rl_levelup_reroll_title: 'Spend Umami Gold to reroll all 3 level-up choices (Key R)',
    rl_wmod_title: 'Hearth Forge · Exclusive Weapon Mod',
    rl_wmod_subtitle: 'Melee Mythic Weapon Mod — pick 1 of 3 combat evolutions',
    rl_wmod_subtitle_ranged: 'Ranged Mythic Weapon Mod — pick 1 of 3 projectile evolutions',
    rl_wmod_wave_badge: 'Wave {stage}-{floor} Reward',
    rl_wmod_select_btn: 'Engrave Mod',
    rl_blessing_wave_badge: 'Trial {stage}-{floor}',
    rl_shop_title: 'Hearth Special Shop',
    rl_shop_wave_cleared: 'Wave {stage}-{floor} Cleared',
    rl_shop_reroll_btn: 'Reroll',
    rl_shop_reroll_free: 'Free Reroll',
    rl_shop_buy_btn: 'Buy',
    rl_shop_sold_badge: 'Sold',
    rl_shop_lock_btn: 'Lock',
    rl_shop_unlock_btn: 'Unlock',
    rl_shop_locked_badge: 'Locked',
    rl_shop_type_item: 'Item',
    rl_shop_type_module: 'Auto Module',
    rl_shop_stacks: 'Owned {owned}/{max}',
    rl_shop_max_stacks: 'Maxed',
    rl_shop_slots_full: 'Slots Full',
    rl_shop_auto_merge_hint: 'Auto-merges 2-into-1 on purchase',
    rl_shop_modules_title: 'Off-Hand Auto Modules ({count}/{max})',
    rl_shop_module_empty: 'Empty Slot',
    rl_shop_module_tier: 'T{tier}',
    rl_shop_module_merge_btn: 'Merge 2→1',
    rl_shop_module_sell_btn: 'Sell +{gold}',
    rl_shop_module_sell_detail_btn: 'Sell (+{gold} Umami)',
    rl_shop_module_stats: 'Power ×{dmg} · CD {cd}s',
    rl_shop_module_stats_compact: '×{dmg} · {cd}s',
    rl_shop_module_detail_power: 'Power',
    rl_shop_module_detail_cooldown: 'Cooldown',
    rl_shop_module_detail_count: 'Units / Shots',
    rl_shop_module_detail_range: 'Range',
    rl_shop_module_detail_passive: 'Tier Passive Bonus',
    rl_shop_module_inspect_hint: 'Click to inspect / manage',
    rl_shop_stats_title: 'Current Build Stats',
    rl_shop_next_wave_btn: 'Start Next Wave ({stage}-{floor})',
    rl_shop_finish_run_btn: 'Finish Hearth Trial',
    rl_shop_owned_items_label: 'Owned Items',
    rl_shop_owned_items_title: 'Owned Items ({count})',
    rl_shop_owned_items_empty: 'No items yet',
    rl_shop_item_detail_per_stack: 'Per Stack',
    rl_shop_item_detail_total: 'Total Bonus (×{stacks})',
    rl_shop_detail_gamepad_back: '[{button}] Back',
    rl_shop_wmod_badge: 'Mods {count}',
    rl_stat_max_hp: 'Max HP',
    rl_stat_hp_regen: 'HP Regen',
    rl_stat_armor: 'Armor',
    rl_stat_dodge: 'Dodge',
    rl_stat_flat_damage: 'Flat DMG',
    rl_stat_damage: 'Damage',
    rl_stat_attack_speed: 'Attack Spd',
    rl_stat_crit_chance: 'Crit Rate',
    rl_stat_crit_damage: 'Crit DMG',
    rl_stat_lifesteal: 'Lifesteal',
    rl_stat_move_speed: 'Move Spd',
    rl_stat_attack_range: 'Range',
    rl_stat_pickup_radius: 'Pickup',
    rl_stat_luck: 'Luck',
    rl_stat_skill_cd: 'Module CDR',
    rl_stat_summon_power: 'Module Pwr',
    rl_stat_shop_discount: 'Discount',
    rl_stat_enemy_bullet_speed: 'Foe Bullets',
    rl_result_victory_title: 'Hearth Trial Conquered!',
    rl_result_victory_badge: 'Victory',
    rl_result_defeat_title: 'Hearth Flame Extinguished',
    rl_result_defeat_badge: 'Defeated',
    rl_result_score_label: 'Final Score',
    rl_result_wave_label: 'Wave Reached',
    rl_result_kills_label: 'Total Kills',
    rl_result_bosses_label: 'Bosses Slain',
    rl_result_new_best_score: 'New Best',
    rl_result_build_summary: 'Run Build Summary',
    rl_result_weapon_label: 'Locked Weapon',
    rl_result_mods_label: 'Weapon Mods',
    rl_result_blessings_label: 'Hearth Blessings',
    rl_result_modules_label: 'Auto Modules',
    rl_result_items_count: 'Shop Items ×{count}',
    rl_result_retry_btn: 'Play Again',
    rl_result_return_title_btn: 'Return to Title',
    rl_result_return_kitchen_btn: 'Return to Kitchen',
    rl_boss_speed_kill_float: '⚡ Speed-Kill +{gold}G · +{xp} XP',
    rl_hud_boss_speed_bonus: 'Speed-Kill ({sec}s left): +{gold}G · +{xp} XP',
    rl_result_level_duration_label: 'Level / Time',
    rl_result_kills_breakdown: '{elites} Elites · {bosses} Bosses',
    rl_result_defeat_banner: 'Fallen on Wave {stage}-{floor} · Final Blow: {cause}',
    rl_defeat_cause_enemy: 'Enemy Attack',
    rl_defeat_cause_projectile: 'Enemy Projectile',
    rl_defeat_cause_trap: 'Arena Trap',
    rl_defeat_cause_boss: 'Stage Boss',
    rl_result_combat_stats_title: 'Combat Telemetry & Damage Split',
    rl_result_damage_weapon: 'Main Weapon',
    rl_result_damage_module: 'Auto Modules',
    rl_result_damage_total: 'Total DMG {total}',
    rl_result_hits_dodges_label: 'Hits / Dodges',
    rl_result_healing_label: 'Total Healing',
    rl_result_gold_flow_label: 'Gold In / Out',
    rl_result_fastest_boss_label: 'Fastest Boss',
    rl_result_speed_bonus_gold_label: 'Speed-Kill Gold',
    rl_result_final_stats_title: 'Final Build Stats',
    rl_result_stats_expand: 'Show All {count}',
    rl_result_stats_collapse: 'Show Core 12',
    rl_result_build_inspect_hint: 'Click any mod, module, or item to inspect',
    rl_result_items_wall_label: 'Owned Items',
    rl_phoenix_aegis_float: '⚱️ Phoenix Aegis! Death Defied',
    rl_parry_reflect_float: '🛡️ Parry',
    rl_bounty_float_tag: 'Bounty×2',
    rl_banner_boss_slain_chest: '👑 Boss Slain · Loot Chest Dropped!',
    rl_banner_wave_cleared: '✨ Wave {stage}-{floor} Clear!',
    rl_banner_boss_wave_survived: '🛡️ Survived! Wave {stage}-{floor} Clear!',
    rl_banner_boss_wave_start: '🔥 {stage}-{floor} Boss Hunt · {boss}',
    rl_banner_wave_start: '🔥 Wave {stage}-{floor} · Survival Countdown',
    rl_save_write_failed_notice:
      '⚠️ Failed to save Hearth Trial record locally (storage full or restricted)',
    rl_result_items_empty: 'No shop items purchased',
    rl_result_items_inspect_hint: 'Click any item icon to inspect stats',
    rl_result_saved_history_badge: 'Archived in Match History ({count}/{max})',
    rl_start_tab_weapons: 'Weapons',
    rl_start_tab_history: 'History ({count})',
    rl_history_empty_title: 'No Hearth Trial History Yet',
    rl_history_empty_desc:
      'Finish any trial (victory or defeat) to automatically archive up to {max} runs with full combat stats and builds.',
    rl_history_back_to_list: 'Back to List',
    rl_history_detail_title: 'Match Replay Summary',
    rl_history_count_hint: 'Archives up to {max} recent runs — click any card for full replay',
    rl_history_outcome_victory: 'WIN',
    rl_history_outcome_defeat: 'LOSS',
    onboarding_step_1_touch:
      '🧭 Guide 1/4: Tap the [Dungeon Gate] on the right to enter Fungal Foyer and hunt your first ingredients',
    onboarding_step_1_desktop:
      '🧭 Guide 1/4: Walk to the [Dungeon Gate] on the right and press E or click to enter Fungal Foyer',
    onboarding_step_2_touch:
      '🧭 Guide 2/4: Early foes are gentle! Drag the left joystick to kite and auto-slash until the Portal opens (shared timer across L1–4)',
    onboarding_step_2_desktop:
      '🧭 Guide 2/4: Early foes are gentle! Use WASD to herd and slash foes until the Portal opens (shared timer across L1–4)',
    onboarding_step_3:
      '🧭 Guide 3/4: Stand by the [Cauldron] in the center to cook dishes, then serve them at the [Goblin Cart] on the left for Gold',
    onboarding_step_4:
      '🧭 Guide 4/4: Enough Gold for your first upgrade! Click the [Skill Tree Bench] or top button to open the scroll',
    cauldron_rush_no_charcoal_prompt:
      'Out of Ember Charcoal: defeat Elites or open Charcoal Chests in the Dungeon to ignite Kitchen Rush',
    cauldron_rush_stoke_prompt:
      'Kitchen Rush blazing! Press E or click the Cauldron to stoke (+{sec}s, no cooldown)',
    cauldron_rush_ignite_prompt:
      'Press E or click the Cauldron to spend 1 Ember Charcoal and ignite Rush (+{sec}s, 2× Cook Speed)',
    rl_shop_preview_label: 'Preview: {name}',
    rl_shop_stat_capped: 'CAP',
    rl_shop_offer_preview_aria: 'Preview stat changes for {name}',
    rl_shop_merge_upgrade_badge: 'T{from}→T{to}',
    rl_shop_merge_preview_hint: 'Upgrades to T{to}',
    dungeon_blessings_summary_label: '{count} Blessings',
    dungeon_blessings_synergies_summary_label: '{blessings} Blessings · {synergies} Synergies',
    dungeon_blessings_popover_title: 'Active Blessings & Synergies',
    dungeon_blessings_inspect_aria: 'Inspect active blessings and synergies',
    pause_audio_settings_aria: 'Pause menu audio and settings',
    pause_bgm_on: 'BGM: On',
    pause_bgm_off: 'BGM: Off',
    pause_sound_on: 'Sound: On',
    pause_sound_muted: 'Muted',
    pause_open_settings: 'Settings',
    weapon_inspect_mastery_label: 'Mastery: {tier} ({kills} kills)',
    weapon_inspect_featured_bonus: 'Featured Today: +{pct}% Mastery',
  },
};

export const I18N_MESSAGES: Readonly<Record<Locale, Readonly<Record<TranslationKey, string>>>> =
  MESSAGES;

export function t(
  locale: Locale,
  key: TranslationKey,
  params?: Readonly<Record<string, string | number>>,
): string {
  const template = MESSAGES[locale]?.[key] ?? MESSAGES.zh[key];
  if (!params) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, token: string) =>
    token in params ? String(params[token]) : match,
  );
}

export function pickLocaleText(locale: Locale, zh: string, en: string): string {
  return locale === 'en' ? en : zh;
}
