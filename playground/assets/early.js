// Runs in <head> before the page is drawn (a plain script, not a module), so the
// sky starts as the visitor last saw it instead of a default sunny day. world.js
// saves that state; the clock decides day or night when it is too old.
(function () {
  var html = document.documentElement;
  html.classList.add('pg-boot'); // no fades until the real sky is known (world.js removes it)
  var PHASES = ['dawn', 'day', 'dusk', 'night'];
  var WEATHER = ['clear', 'cloudy', 'fog', 'rain', 'snow', 'thunder'];
  var WX = ['clear', 'fair', 'partly', 'cloudy', 'fog', 'drizzle', 'rain', 'showers', 'sleet', 'snow', 'thunder'];
  var SEASONS = ['spring', 'summer', 'autumn', 'winter', 'grishmo', 'borsha', 'shorot', 'hemonto', 'sheet', 'boshonto'];
  var MIN = 60000;

  // Same as phaseFromClock in world-core.js (a test keeps them equal).
  function clockPhase(d) {
    var m = d.getHours() * 60 + d.getMinutes();
    if (m >= 330 && m < 390) return 'dawn';
    if (m >= 390 && m < 1050) return 'day';
    if (m >= 1050 && m < 1110) return 'dusk';
    return 'night';
  }

  var s = null;
  try { s = JSON.parse(localStorage.getItem('pg-state')); } catch (e) { s = null; }
  var now = Date.now();
  var age = s && typeof s.at === 'number' ? now - s.at : Infinity;
  if (age < 0) age = Infinity;

  html.dataset.phase = age < 30 * MIN && PHASES.indexOf(s.phase) >= 0 ? s.phase : clockPhase(new Date());
  if (age < 180 * MIN && WEATHER.indexOf(s.weather) >= 0) {
    html.dataset.weather = s.weather;
    if (WX.indexOf(s.wx) >= 0) html.dataset.wx = s.wx;
  }
  if (age < 7 * 24 * 60 * MIN && SEASONS.indexOf(s.season) >= 0) html.dataset.season = s.season;
}());
