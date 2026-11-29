/*
 * Copyright 2025-2026 Lucy Robotics Team
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

globalThis.DOMParser = new JSDOM().window.DOMParser;
const { baseFirstOrder, urdfMeshDepths } = await import('../src/Utils/urdfMeshDepths.ts');

const URDF = `<robot name="r">
    <link name="hand"><visual><geometry><mesh filename="hand.glb"/></geometry></visual></link>
    <link name="base"><visual><geometry><mesh filename="base.glb"/></geometry></visual></link>
    <link name="arm"><visual><geometry><mesh filename="arm.glb"/></geometry></visual><visual><geometry><mesh filename="cover.glb"/></geometry></visual></link>
    <link name="frame"/>
    <joint name="a"><parent link="base"/><child link="arm"/></joint>
    <joint name="b"><parent link="arm"/><child link="hand"/></joint>
</robot>`;

test('each mesh gets the depth of its link in the URDF joint tree', () => {
    assert.deepEqual(Object.fromEntries(urdfMeshDepths(URDF)), { 'hand.glb': 2, 'base.glb': 0, 'arm.glb': 1, 'cover.glb': 1 });
});

test('meshes load base first, keeping URDF order within a depth and unknown paths last', () => {
    const paths = ['hand.glb', 'other.glb', 'arm.glb', 'base.glb', 'cover.glb'];
    const order = baseFirstOrder(paths, urdfMeshDepths(URDF)).map((i) => paths[i]);
    assert.deepEqual(order, ['base.glb', 'arm.glb', 'cover.glb', 'hand.glb', 'other.glb']);
});
