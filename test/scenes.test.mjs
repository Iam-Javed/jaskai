import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
test('every scene of a voice call has both loops and a still, and the call says that it is AI', () => { const l = JSON.parse(readFileSync('public/faces/scenes.json')); for (const who of ['male', 'female']) for (const s of l[who]) for (const k of ['talk', 'listen', 'still']) assert.ok(existsSync('public/faces/' + s[k]), `${who} ${k}`); assert.match(readFileSync('public/avatar.js', 'utf8'), /tag\.textContent = 'AI'/); });
