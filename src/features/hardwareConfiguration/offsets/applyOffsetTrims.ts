/*
 * Copyright 2026 Lucy Robotics Team
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { HardwareConfigHandler } from '../../../Services/ros/handlers/HardwareConfig.handler.ts';
import { startConfigurePipeline } from '../../../Services/ros/handlers/ConfigurePipeline.handler.ts';
import { parseHardwareConfigYaml, stringifyHardwareConfigYaml } from '../../../Utils/hardwareConfigYaml.ts';
import { readableError } from '../calibration/calibrationModel.ts';
import { trimJointOffsets, type Corrections, type TrimmedActuator } from './offsetTrimModel.ts';

export interface ApplyTrimsRequest {
    corrections: Corrections;
    robotPackage: string;
    onProgress: (detail: string) => void;
}

export interface AppliedTrims {
    configName: string;
    trimmed: TrimmedActuator[];
}

export async function applyOffsetTrims(request: ApplyTrimsRequest): Promise<AppliedTrims> {
    const { corrections, robotPackage, onProgress } = request;
    onProgress('Reading the active preset…');
    const active = await HardwareConfigHandler.getConfig('');
    if (!active.success) throw new Error(active.message || 'Could not read the active preset.');
    const configName = active.config_name.trim();
    if (!configName) throw new Error('No preset is active.');

    const { doc, trimmed } = trimJointOffsets(parseHardwareConfigYaml(active.config_yaml), corrections);

    onProgress(`Saving ${configName}…`);
    const saved = await HardwareConfigHandler.saveConfig(
        configName,
        stringifyHardwareConfigYaml(doc),
        true,
    );
    if (!saved.success) {
        throw new Error([saved.message, ...saved.validation_errors].filter(Boolean).join(' '));
    }

    onProgress('Regenerating and reloading the controllers…');
    const run = startConfigurePipeline(
        {
            robot_package: robotPackage || active.robot_package,
            mapping_file: '',
            boards_to_flash: [],
            dry_run: false,
            build_only: false,
        },
        { onFeedback: (f) => onProgress(f.detail || f.phase) },
    );
    const result = await run.promise;
    if (!result.success) {
        throw new Error(
            result.errors.map(readableError).join(' ') || result.message || 'The pipeline failed.',
        );
    }
    return { configName, trimmed };
}
