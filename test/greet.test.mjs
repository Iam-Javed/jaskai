import test from 'node:test';
import assert from 'node:assert/strict';
import { LINES, slot, withName, greeting } from '../public/greet.js';
test('each hour has its part of the day', () => { for (const [h, s] of [[0, 'midnight'], [4, 'midnight'], [5, 'dawn'], [6, 'morning'], [11, 'morning'], [12, 'afternoon'], [16, 'afternoon'], [17, 'evening'], [20, 'evening'], [21, 'night'], [23, 'night']]) { assert.equal(slot(h), s, h); assert.ok(LINES[s].includes(greeting('', h))); } assert.equal(greeting('', 23), greeting('', 22)); });
test('the name sits before the closing mark', () => { assert.equal(withName('Still up, legend?', 'Asha'), 'Still up, legend, Asha?'); assert.equal(withName('Hello, night owl 🦉', 'Asha'), 'Hello, night owl, Asha 🦉'); assert.equal(withName('Good evening', ''), 'Good evening'); for (const l of Object.values(LINES).flat()) console.log(withName(l, 'Asha')); });
