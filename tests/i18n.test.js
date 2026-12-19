import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { seasonSign } from '../playground/assets/i18n.js';

const load = (lang) => JSON.parse(
  readFileSync(new URL(`../playground/assets/i18n/${lang}.json`, import.meta.url), 'utf8'));
const en = load('en');
const bn = load('bn');

const SEASONS = ['grishmo', 'borsha', 'shorot', 'hemonto', 'sheet', 'boshonto',
  'spring', 'summer', 'autumn', 'winter'];
const CONDITIONS = ['clear', 'cloudy', 'fog', 'rain', 'snow', 'thunder'];
const PHASES = ['dawn', 'day', 'dusk', 'night'];
const REQUIRED = [
  'arcade.hall_tab_you',
  'arcade.hall_tab',
  'arcade.hall_title',
  'arcade.hall_pitch',
  'arcade.hall_counts',
  'arcade.hall_nick',
  'arcade.hall_join',
  'arcade.hall_joining',
  'arcade.hall_leave',
  'arcade.hall_leave_confirm',
  'arcade.hall_you_rank',
  'arcade.hall_last_week',
  'arcade.hall_resting',
  'arcade.hall_offline_round',
  'arcade.hall_not_counted',
  'arcade.hall_capped',
  'arcade.cat_meow',
  'arcade.cat_stretch',
  'arcade.cat_walk',
  'arcade.cat_groom',
  'arcade.cat_blink',
  'arcade.cat_home',
  'arcade.cat_dance',
  'arcade.obj_cat_out',
  'arcade.hall_back_soon',
  'arcade.hall_need',
  'arcade.hall_tab_collectors',
  'arcade.hall_tab_tickets',
  'arcade.hall_err_length',
  'arcade.hall_err_chars',
  'arcade.hall_err_link',
  'arcade.hall_err_phone',
  'arcade.hall_err_rude',
  'arcade.hall_err_reserved',
  'arcade.hall_err_taken',
  'arcade.hall_err_banned',
  'arcade.hall_err_human',
  'arcade.hall_err_joins',
  'arcade.hall_err_setup',
  'arcade.hall_err_error',
  'arcade.hall_empty',
  'arcade.hall_joined_as',
  'arcade.hall_led',
  'reading.title',
  'reading.back',
  'reading.shelf_hint',
  'reading.lamp',
  'reading.lamp_warm',
  'reading.lamp_cool',
  'reading.menu_title',
  'reading.coffee',
  'reading.tea',
  'reading.juice',
  'reading.by',
  'reading.chapter',
  'reading.chapters',
  'reading.contents',
  'reading.close',
  'reading.prev_page',
  'reading.next_page',
  'reading.text_size',
  'reading.smaller',
  'reading.larger',
  'reading.theme',
  'reading.theme_light',
  'reading.theme_sepia',
  'reading.theme_dark',
  'reading.page_of',
  'reading.load_failed',
  'reading.retry',
  'reading.last_page',
  'reading.filter_label', 'reading.cat_all', 'reading.cat_islamic', 'reading.cat_self-help', 'reading.cat_stories',
  'reading.cat_recommended', 'reading.cat_programming', 'reading.cat_mobile', 'reading.cat_business',
  'reading.rec_note', 'reading.find_book', 'reading.new_tab',
  'reading.shelf_tap', 'reading.shelf_click', 'reading.read', 'reading.continue',
  ...['clear', 'fair', 'partly', 'cloudy', 'fog', 'drizzle', 'thunder', 'windy', 'live',
    ...['rain', 'showers', 'sleet', 'snow'].flatMap((d) => [d, `${d}_light`, `${d}_heavy`])].map((k) => `wx.${k}`),
  'title', 'tagline', 'back_to_site', 'lang_toggle_label',
  'room.prayer', 'room.coffee', 'room.reading', 'room.arcade', 'room.lobby',
  'room.prayer_sub', 'room.coffee_sub', 'room.reading_sub', 'room.arcade_sub',
  'opening_soon', 'privacy', 'credit_met',
  ...['title', 'back', 'pick', 'games', 'play', 'again', 'close', 'best', 'no_best', 'new_best',
    'score', 'time', 'moves', 'cleared', 'paused', 'time_up', 'full_game', 'full_game_note',
    'bug', 'bug_desc', 'bug_how', 'bug_result', 'bug_label',
    'memory', 'memory_desc', 'memory_how', 'memory_result', 'memory_card', 'memory_hidden',
    'hex', 'hex_desc', 'hex_how', 'hex_won', 'hex_full', 'hex_result', 'hex_tray', 'hex_cell', 'hex_empty', 'hex_stack',
    'icon_phone', 'icon_code', 'icon_bug', 'icon_cloud', 'icon_data', 'icon_branch', 'icon_rocket', 'icon_gear',
    'c_coral', 'c_mint', 'c_sky', 'c_sun', 'c_plum',
    ...['firewall', 'rickshaw', 'carrom', 'kite', 'dokhol'].flatMap((g) => [g, `${g}_desc`, `${g}_how`, `${g}_result`]),
    'level', 'lives', 'tap_launch', 'fw_multi', 'fw_wide', 'fw_slow', 'rickshaw_controls', 'tap_start', 'coins', 'close_call',
    'carrom_won', 'carrom_lost', 'carrom_controls', 'you', 'computer', 'queen', 'foul', 'your_turn', 'thinking', 'again_turn',
    'kite_controls', 'cuts', 'kites', 'saw', 'kite_cut', 'kite_lost', 'wave', 'wind',
    'dokhol_controls', 'dokhol_map', 'dokhol_taken', 'dokhol_lost', 'dokhol_rival', 'maps',
    'tickets', 'sound', 'sound_on', 'sound_off', 'music_on', 'music_off', 'pan_left', 'pan_right', 'earned', 'daily_bonus',
    'best_points', 'best_cuts', 'today', 'done', 'board_title', 'board_hint', 'bests',
    'prizes_title', 'prizes_hint', 'trade', 'owned', 'price', 'plushies', 'plush_none',
    'claw_win', 'claw_miss', 'claw_empty', 'claw_need', 'bonus_got', 'bonus_done', 'tip_a', 'tip_b', 'tip_back', 'purr',
    ...['prizes', 'claw', 'board', 'sign', 'poster', 'jukebox', 'tokens', 'light', 'cat'].map((o) => `obj_${o}`),
    ...['bug', 'memory', 'hex', 'firewall', 'rickshaw', 'carrom', 'kite', 'dokhol'].map((g) => `ch_${g}`),
    ...['tea', 'duck', 'cactus', 'phone', 'lava', 'hilsa', 'poster', 'rocket', 'rickshaw', 'robot', 'trophy', 'disco',
      'tiger', 'bear', 'frog', 'octopus'].map((p) => `prize_${p}`)].map((k) => `arcade.${k}`),
  ...SEASONS.map((s) => `season.${s}`),
  ...CONDITIONS.map((c) => `weather.${c}`),
  ...PHASES.map((p) => `phase.${p}`),
  ...['title', 'back', 'tab_quran', 'tab_times', 'tab_qibla', 'tab_tasbih', 'pick_surah', 'search',
    'ayahs_count', 'reciter', 'translation', 'play', 'pause', 'prev', 'next', 'repeat', 'loading',
    'load_failed', 'retry', 'audio_failed', 'credits', 'next_prayer', 'in', 'tomorrow', 'your_area',
    'use_precise', 'pick_city', 'method', 'asr_school', 'school_standard', 'school_hanafi',
    'place_unknown', 'times_failed', 'qibla_from_north', 'use_compass', 'compass_unavailable',
    'tasbih_tap', 'tasbih_reset', 'reset_confirm', 'tasbih_target', 'tasbih_total',
    'Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].map((k) => `prayer.${k}`),
];

test('en and bn have exactly the same keys', () => {
  assert.deepEqual(Object.keys(bn).sort(), Object.keys(en).sort());
});

test('every key the House uses exists with a non-empty string', () => {
  for (const dict of [en, bn]) {
    for (const key of REQUIRED) {
      assert.equal(typeof dict[key], 'string', key);
      assert.ok(dict[key].trim().length > 0, key);
    }
  }
});

test('Bangla season names', () => {
  const want = ['গ্রীষ্ম', 'বর্ষা', 'শরৎ', 'হেমন্ত', 'শীত', 'বসন্ত', 'বসন্ত', 'গ্রীষ্ম', 'শরৎ', 'শীত'];
  assert.deepEqual(SEASONS.map((s) => bn[`season.${s}`]), want);
});

test('MET credit is in English', () => {
  assert.equal(en.credit_met, 'Weather: MET Norway');
});

test('door sign: current language first, the other language second', () => {
  assert.deepEqual(seasonSign('sheet', bn, en), { main: 'শীত', other: en['season.sheet'] });
  assert.deepEqual(seasonSign('winter', en, bn), { main: 'Winter', other: 'শীত' });
});

test('door sign falls back to the id for an unknown season', () => {
  assert.deepEqual(seasonSign('monsoonish', en, bn), { main: 'monsoonish', other: '' });
});
