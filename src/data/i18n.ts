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
  | 'title_replay_intro'
  | 'title_reset_save'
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
  | 'ember_charcoal_name'
  | 'ember_charcoal_chest_name'
  | 'rush_ignite_btn'
  | 'rush_stoke_btn'
  | 'rush_need_charcoal_hint'
  | 'rush_locked_hint'
  | 'rush_active_tooltip'
  | 'boss_intro_subtitle'
  | 'blessing_synergy_ready_badge';

const MESSAGES: Record<Locale, Record<TranslationKey, string>> = {
  zh: {
    app_subtitle: '地 牢 大 厨',
    title_tagline:
      '挥舞菜刀深入 {biomes} 大暗黑手绘地牢采集怪物食材，回地下厨房烹煮 {recipes} 道美味料理，点亮四向羊皮卷技能树！',
    title_continue: '继续大厨冒险',
    title_enter: '进入大厨厨房',
    title_replay_intro: '📖 重看序章漫画',
    title_reset_save: '清空存档重开',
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
    ember_charcoal_name: '炽焰炭晶',
    ember_charcoal_chest_name: '炽焰炭箱',
    rush_ignite_btn: '开启旺火',
    rush_stoke_btn: '添炭',
    rush_need_charcoal_hint: '地牢获取炽焰炭晶',
    rush_locked_hint: '在炉灶技能树解锁【烈焰旺火灶】',
    rush_active_tooltip: '旺火模式：大锅烹煮速度 ×2',
    boss_intro_subtitle: '头领现身',
    blessing_synergy_ready_badge: '连携觉醒',
  },
  en: {
    app_subtitle: 'DUNGEON CHEF',
    title_tagline:
      'Slash through {biomes} hand-painted dungeons for monster ingredients, cook {recipes} dishes, and light up the Stove Skill Tree!',
    title_continue: 'Continue Adventure',
    title_enter: 'Enter Kitchen',
    title_replay_intro: '📖 Replay Intro',
    title_reset_save: 'Reset Save',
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
    ember_charcoal_name: 'Ember Charcoal',
    ember_charcoal_chest_name: 'Ember Charcoal Chest',
    rush_ignite_btn: 'Ignite Rush',
    rush_stoke_btn: 'Stoke',
    rush_need_charcoal_hint: 'Collect Ember Charcoal in Dungeon',
    rush_locked_hint: 'Unlock Blazing Rush Hearth in Stove Skill Tree',
    rush_active_tooltip: 'Kitchen Rush: 2× Cauldron cooking speed',
    boss_intro_subtitle: 'BOSS APPROACHES',
    blessing_synergy_ready_badge: 'SYNERGY READY',
  },
};

export function t(locale: Locale, key: TranslationKey): string {
  return MESSAGES[locale]?.[key] ?? MESSAGES.zh[key];
}

export function pickLocaleText(locale: Locale, zh: string, en: string): string {
  return locale === 'en' ? en : zh;
}
