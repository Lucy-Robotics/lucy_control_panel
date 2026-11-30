import { render } from './react-harness.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { UncalibratedActuatorsAlert } from '../src/features/hardwareConfiguration/components/UncalibratedActuatorsAlert.tsx';

const mount = (doc: Record<string, unknown> | null) => render(React.createElement(UncalibratedActuatorsAlert, { doc }));

test('the calibration warning names every actuator missing its limits', async () => {
    const view = await mount({ actuators: [{ id: 'jaw' }, { id: 'neck' }] });
    assert.match(view.container.textContent!, /CALIBRATION REQUISE/);
    assert.equal(view.container.querySelector('code')!.textContent, 'jaw, neck');
    await view.unmount();
});

test('a calibrated robot shows no calibration warning', async () => {
    const view = await mount({ actuators: [{ id: 'jaw', offset: 0, limit_min: -1, limit_max: 1, default: 0 }] });
    assert.equal(view.container.textContent, '');
    await view.unmount();
});
