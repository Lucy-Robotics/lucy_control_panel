/*
 * Copyright 2025-2026 Lucy Robotics Team
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { createContext, useContext } from 'react';
import type { ControllerJointConfig } from '../Constants/rosConfig';
import type { MotorSpecs } from '../Utils/motorSpecs';

export type ActiveHardwareFetchOk = {
    ok: true;
    doc: Record<string, unknown>;
    configName: string;
};
export type ActiveHardwareFetchFail = { ok: false; message: string };
export type ActiveHardwareFetchResult = ActiveHardwareFetchOk | ActiveHardwareFetchFail;

export interface ActiveHardwareRosContextValue {
    /** ROS package wired on lucy_config_pipeline (echo of GetConfig.robot_package); empty until fetched. */
    serverRobotPackage: string;
    /** Parsed active.yaml / pipeline active preset, system truth after successful fetch; cleared when disconnected. */
    activeHardwareDoc: Record<string, unknown> | null;
    /** Specs of the motors the active config uses, keyed by motor ref (GetConfig.motors_yaml). */
    motorSpecs: MotorSpecs;
    activeHardwareConfigName: string;
    /** Last preset recorded after pipeline flash (GetConfig.flashed_config_name); cleared when disconnected. */
    serverFlashedConfigName: string;
    serverFlashedAt: string;
    /**
     * Derived joint/command routing when connected and fetch succeeded (possibly empty array).
     * Servo angles by default; URDF joint angles with an identity mapping in production mode.
     */
    controllerConfigsFromActive: ControllerJointConfig[] | null;
    /** controllerConfigsFromActive is in URDF joint angles (production) rather than servo angles. */
    productionMode: boolean;
    /** False on mock hardware (no robot, no simulator): there is no servo to drive, so URDF only. */
    servoControlAvailable: boolean;
    /** True without a robot or simulator, false when one runs, null until the URDF arrives. */
    mockHardware: boolean | null;
    activeHardwareLoading: boolean;
    activeHardwareError: string | null;
    /** Increments on each successful `config/get` active fetch, editors may gate hydration on this. */
    activeHardwareFetchEpoch: number;
    /** Calls `/config/get` with empty name; updates shared snapshot used by control + configuration pages. */
    refetchActiveHardware: () => Promise<ActiveHardwareFetchResult>;
    /** Non-empty robot_package strings from Config/get should be mirrored here (named loads too). */
    recordServerRobotPackage: (robotPackage: string) => void;
    /** `/config/get` also returns flashed preset meta, keep toolbar FLASHED in sync on named loads. */
    recordServerFlashedMeta: (flashedConfigName: string, flashedAtIso: string) => void;
}

export const ActiveHardwareRosContext = createContext<ActiveHardwareRosContextValue | null>(null);

export function useActiveHardwareRos(): ActiveHardwareRosContextValue {
    const ctx = useContext(ActiveHardwareRosContext);
    if (!ctx) {
        throw new Error('useActiveHardwareRos must be used within ActiveHardwareRosProvider');
    }
    return ctx;
}
