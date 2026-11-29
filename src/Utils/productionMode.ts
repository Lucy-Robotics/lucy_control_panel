/*
 * Copyright 2025-2026 Lucy Robotics Team
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { ControllerJointConfig, JointLimitRad } from '../Constants/rosConfig';
import type { UrdfJointLimitRad } from '../hooks/useUrdfJointLimits';
import { DEFAULT_ACTUATOR_MAPPING, servoRadToJointRad } from './actuatorJointMapping.ts';

/** Settings flag: on (default) = URDF joint angles (production), off = servo angles (bench). */
export const PRODUCTION_MODE_SETTING = 'productionModeEnabled';
export const PRODUCTION_MODE_EVENT = 'productionModeChanged';

export const isProductionModeEnabled = () =>
    localStorage.getItem(PRODUCTION_MODE_SETTING) !== 'false';

/**
 * True when no hardware or simulator is behind ros2_control: the generator emits
 * `publish_actuators=false` on LucySystemHardware only for `use_mock_hardware`.
 */
export function isMockHardware(urdfXml: string): boolean {
    return /<param\s+name="publish_actuators"\s*>\s*false\s*</.test(urdfXml);
}

const UNBOUNDED_JOINT_RANGE_RAD: UrdfJointLimitRad = { lowerRad: -Math.PI, upperRad: Math.PI };

function jointSpaceLimit(lim: JointLimitRad | undefined, urdf: UrdfJointLimitRad | undefined): JointLimitRad {
    let range = urdf ?? UNBOUNDED_JOINT_RANGE_RAD;
    if (!urdf && lim) {
        const a = servoRadToJointRad(lim.minRad, lim.mapping);
        const b = servoRadToJointRad(lim.maxRad, lim.mapping);
        range = { lowerRad: Math.min(a, b), upperRad: Math.max(a, b) };
    }
    const rest = lim ? servoRadToJointRad(lim.defaultRad, lim.mapping) : 0;
    return {
        minRad: range.lowerRad,
        maxRad: range.upperRad,
        defaultRad: Math.min(range.upperRad, Math.max(range.lowerRad, rest)),
        mapping: DEFAULT_ACTUATOR_MAPPING,
    };
}

export function toJointSpace(
    configs: ControllerJointConfig[],
    urdfLimits: Map<string, UrdfJointLimitRad>,
): ControllerJointConfig[] {
    return configs.map((c) => {
        const jointLimits = Object.fromEntries(
            c.joints.map((name) => [name, jointSpaceLimit(c.jointLimits?.[name], urdfLimits.get(name))]),
        );
        return { ...c, jointLimits };
    });
}
