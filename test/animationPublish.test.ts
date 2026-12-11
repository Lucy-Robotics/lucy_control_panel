import './withoutMessageChannel.ts';
import { act, render, waitFor } from './react-harness.ts';
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { fakeRosBridge } from './fakeRosBridge.ts';
import { RobotControlPanel } from '../src/Pages/RobotControlPanel.tsx';
import { ActiveHardwareRosProvider } from '../src/contexts/ActiveHardwareRosContext.tsx';
import { PaginatedCategoriesProvider } from '../src/contexts/PaginatedCategoriesContext.tsx';
import { ControlModeHandler } from '../src/Services/ros/handlers/ControlMode.handler.ts';
import { JointStateHandler } from '../src/Services/ros/handlers/JointState.handler.ts';
import { storageService } from '../src/Services/storage.service.ts';

const PERIODIC_PUBLISH_MS = 300;
const NECK_RAD = 0.3;

const button = (name: string) => [...document.querySelectorAll('button')]
    .find((entry) => entry.textContent?.trim() === name || entry.getAttribute('aria-label') === name || entry.title === name);

test('an animation pose reaches the robot even when the page freezes before the periodic publish', async () => {
    const realSetInterval = globalThis.setInterval;
    mock.method(globalThis, 'setInterval', (run: () => void, ms: number) =>
        realSetInterval(ms === PERIODIC_PUBLISH_MS ? () => {} : run, ms));
    const ros = fakeRosBridge();
    await ros.setConnection('connected');
    const page = await render(React.createElement(PaginatedCategoriesProvider, null,
        React.createElement(ActiveHardwareRosProvider, null, React.createElement(RobotControlPanel))));
    try {
        await ros.receive('/lucy/stack_status', { robot: 'inmoov_urdf', status: 'running', ready: true, index: 8, total: 8, label: 'Running' });
        await ros.receive('/lucy/active_client', ControlModeHandler.getInstance().clientId);

        const published: number[] = [];
        mock.method(JointStateHandler.getInstance(), 'publishJointStates', (joints: { name: string; currentValue: number }[]) => {
            published.push(joints.find((joint) => joint.name === 'neck_joint')!.currentValue);
        });
        const neck = { name: 'neck_joint', currentValue: NECK_RAD, targetValue: NECK_RAD, minValue: 0, maxValue: 3, type: 'revolute' };
        const pose = await storageService.savePose('raised', [neck]);
        await storageService.saveAnimation({ name: 'nod', poseIds: [pose.id], loop: false });

        await act(async () => button('Manage poses & animations')!.click());
        await waitFor(() => !!button('PLAY'));
        await act(async () => button('PLAY')!.click());
        await waitFor(() => published.length > 0, 1000);

        assert.deepEqual(published, [NECK_RAD]);
    } finally {
        await page.unmount();
        await ros.setConnection('disconnected');
    }
});
