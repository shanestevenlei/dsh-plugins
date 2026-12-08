import assert from 'node:assert/strict';
import test from 'node:test';
import { sidebarCss } from './src/sidebar.ts';

/**
 * Specificity of a simple selector: [ids, classes+attributes+pseudo-classes,
 * type selectors]. The shipped sidebar styles the panel list with a single
 * class (`.panelList` in ui-sidebar's SidebarRoot.module.css), so any rule at
 * 0,1,0 loses whenever that stylesheet happens to be inserted later.
 */
function specificity(selector) {
  const cleaned = selector.replace(/:where\([^)]*\)/g, '').replace(/:global\(([^)]*)\)/g, ' $1 ');
  const ids = (cleaned.match(/#[\w-]+/g) ?? []).length;
  const attrs = (cleaned.match(/\[[^\]]*\]/g) ?? []).length;
  const classes = (cleaned.match(/\.[\w-]+/g) ?? []).length;
  const pseudo = (cleaned.match(/:(?!not\b)[\w-]+/g) ?? []).length;
  const types = (cleaned
    .replace(/#[\w-]+/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\.[\w-]+/g, ' ')
    .replace(/::?[\w-]+(\([^)]*\))?/g, ' ')
    .match(/\b[a-zA-Z][\w-]*\b/g) ?? []).length;
  return [ids, classes + attrs + pseudo, types];
}

function beats(selector, [b0, b1, b2]) {
  const [s0, s1, s2] = specificity(selector);
  return s0 > b0 || (s0 === b0 && (s1 > b1 || (s1 === b1 && s2 > b2)));
}

/** Every rule in the injected stylesheet, with its declarations. */
function rules() {
  return [...sidebarCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map(([, selectorText, body]) => ({
      selectors: selectorText.split(',').map(selector => selector.trim()).filter(Boolean),
      declarations: body.split(';').map(line => line.trim()).filter(Boolean),
    }));
}

const hostRule = [0, 1, 0]; // `.panelList { display: flex }` in ui-sidebar.

test('the grid container rule outranks the host single-class layout rule', () => {
  const layout = rules().filter(rule => rule.declarations.some(line => /^display:\s*grid\b/.test(line)));
  assert.equal(layout.length, 1, 'exactly one rule turns the panel list into a grid');
  const [{ selectors }] = layout;
  for (const selector of selectors) {
    assert.ok(
      beats(selector, hostRule),
      `"${selector}" must outrank a single class, or cold starts fall back to the host flex column`,
    );
  }
});

test('every grid container property outranks the host flex column', () => {
  const container = rules().filter(rule => rule.selectors.some(selector => /data-dpg-grid/.test(selector))
    && rule.declarations.some(line => /^(display|gap|grid-template-columns|grid-auto-rows):/.test(line)));
  assert.ok(container.length > 0);
  for (const rule of container) {
    for (const selector of rule.selectors) {
      assert.ok(beats(selector, hostRule), `"${selector}" loses to the host on a cold start`);
    }
  }
});
