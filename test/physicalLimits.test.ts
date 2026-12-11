import { test } from 'node:test';
import assert from 'node:assert/strict';
import { missingPhysicalLimits } from '../src/features/hardwareConfiguration/model/physicalLimits.ts';

const limits = { offset: 0, limit_min: -1, limit_max: 1, default: 0 };

test('enabled actuators without their four limits are reported', () => {
    const doc = {
        actuators: [
            { id: 'calibrated', enabled: true, ...limits },
            { id: 'fresh', enabled: true },
            { id: 'partial', limit_min: -1 },
        ],
    };
    assert.deepEqual(missingPhysicalLimits(doc), ['fresh', 'partial']);
});

test('disabled actuators need no limits', () => {
    assert.deepEqual(missingPhysicalLimits({ actuators: [{ id: 'off', enabled: false }] }), []);
});

test('a document without actuators reports nothing', () => {
    assert.deepEqual(missingPhysicalLimits(null), []);
    assert.deepEqual(missingPhysicalLimits({}), []);
});

test('an actuator without a usable id is reported as unknown', () => {
    assert.deepEqual(missingPhysicalLimits({ actuators: [{ id: ' ' }, { id: 3 }, 'not a mapping'] }), [
        '<unknown>',
        '<unknown>',
    ]);
});
