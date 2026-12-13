import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../playground/reading/reading.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../playground/reading/index.html', import.meta.url), 'utf8');

// The night shade and the lamp light are drawn over the books; without this rule they
// swallow every tap and no book could be taken from the shelf.
test('overlays in the room picture let taps through to the books', () => {
  assert.match(css, /\.scene-svg > :not\(#spines\) \{ pointer-events: none; \}/);
  assert.ok(html.indexOf('id="spines"') < html.indexOf('class="shade"'), 'the shade is above the books, so the rule matters');
});
