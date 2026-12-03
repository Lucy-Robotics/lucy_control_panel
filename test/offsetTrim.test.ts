import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    clampCorrection,
    MAX_CORRECTION_RAD,
    pendingCorrections,
    previewAngles,
    trimJointOffsets,
    trimmableActuators,
} from '../src/features/hardwareConfiguration/offsets/offsetTrimModel.ts';

const near = (actual: number, expected: number) =>
    assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`);

type Act = { offset: number; direction: number; scale: number; default: number; limit_min: number; limit_max: number };

const jointRad = (servo: number, row: Act) => (servo - row.offset) * row.direction * row.scale;

const actuator = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    urdf_joint: `${id}_joint`,
    offset: Math.PI,
    default: Math.PI,
    limit_min: Math.PI - 1,
    limit_max: Math.PI + 1,
    direction: 1,
    scale: 1,
    ...extra,
});

const rows = (doc: Record<string, unknown>) => doc.actuators as Act[];

test('a trimmed offset makes the same servo position read as the corrected joint angle', () => {
    for (const [direction, scale] of [[1, 1], [-1, 1], [1, 2], [-1, 0.5]]) {
        const row = actuator('pan', { direction, scale });
        const servo = Math.PI + 0.3;
        const { doc } = trimJointOffsets({ actuators: [row] }, { pan_joint: 0.02 });
        near(jointRad(servo, rows(doc)[0]), jointRad(servo, row as Act) + 0.02);
    }
});

test('several joints are trimmed in one document and the others are left untouched', () => {
    const untouched = actuator('wrist');
    const input = { actuators: [actuator('pan'), actuator('lift', { direction: -1 }), untouched], boards: { b: {} } };
    const { doc, trimmed } = trimJointOffsets(input, { pan_joint: 0.01, lift_joint: -0.02, wrist_joint: 0 });
    assert.deepEqual(trimmed.map((t) => t.id), ['pan', 'lift']);
    near(rows(doc)[0].offset, Math.PI - 0.01);
    near(rows(doc)[1].offset, Math.PI - 0.02);
    assert.equal(rows(doc)[2], untouched);
    assert.equal(doc.boards, input.boards);
    assert.equal(input.actuators[0].offset, Math.PI);
});

test('the rest pose keeps its joint angle and the servo travel window stays put', () => {
    const { doc } = trimJointOffsets({ actuators: [actuator('pan', { direction: -1 })] }, { pan_joint: 0.05 });
    const row = rows(doc)[0];
    near(row.default - row.offset, 0);
    assert.equal(row.limit_min, Math.PI - 1);
    assert.equal(row.limit_max, Math.PI + 1);
});

test('the rest pose is clamped inside the servo travel window', () => {
    const { doc } = trimJointOffsets({ actuators: [actuator('pan', { default: Math.PI + 0.99 })] }, { pan_joint: -0.1 });
    assert.equal(rows(doc)[0].default, Math.PI + 1);
});

test('corrections are clamped to fifteen degrees', () => {
    assert.equal(clampCorrection(1), MAX_CORRECTION_RAD);
    assert.equal(clampCorrection(-1), -MAX_CORRECTION_RAD);
    const { trimmed } = trimJointOffsets({ actuators: [actuator('pan')] }, { pan_joint: 1 });
    near(trimmed[0].offsetBefore - trimmed[0].offsetAfter, MAX_CORRECTION_RAD);
});

test('a correction for a joint no calibrated actuator drives is refused', () => {
    assert.throws(
        () => trimJointOffsets({ actuators: [actuator('pan')] }, { ghost_joint: 0.1 }),
        /No calibrated actuator drives ghost_joint/,
    );
});

test('only enabled actuators with a joint and an offset are listed', () => {
    const doc = {
        actuators: [
            actuator('pan', { direction: -1, scale: 2 }),
            actuator('off', { enabled: false }),
            { id: 'fresh', urdf_joint: 'fresh_joint' },
            { id: 'unmapped', offset: 1 },
            'not a mapping',
        ],
    };
    assert.deepEqual(trimmableActuators(doc), [
        { id: 'pan', joint: 'pan_joint' },
    ]);
    assert.deepEqual(trimmableActuators(null), []);
});

test('zero corrections are not pending', () => {
    assert.deepEqual(pendingCorrections({ a: 0, b: 0.1 }), { b: 0.1 });
});

test('the preview shifts only the corrected joints', () => {
    const angles = new Map([['a', 0.1], ['b', 0.2], ['c', 0.3]]);
    const shown = previewAngles(angles, { a: 0.05, b: 0, missing: 1 });
    near(shown.get('a') as number, 0.15);
    assert.equal(shown.get('b'), 0.2);
    assert.equal(shown.has('missing'), false);
    assert.equal(angles.get('a'), 0.1);
    assert.equal(previewAngles(angles, { b: 0 }), angles);
});
