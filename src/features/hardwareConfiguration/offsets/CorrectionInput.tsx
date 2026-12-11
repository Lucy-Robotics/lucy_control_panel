/*
 * Copyright 2026 Lucy Robotics Team
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import React from 'react';
import { Button, InputNumber, Space } from 'antd';
import { degreeToRadian, radianToDegree } from '../../../Utils/math.utils.ts';
import { MAX_CORRECTION_RAD } from './offsetTrimModel.ts';

const MAX_CORRECTION_DEG = Math.round(radianToDegree(MAX_CORRECTION_RAD));
const roundDeg = (rad: number) => Math.round(radianToDegree(rad) * 100) / 100;

interface CorrectionInputProps {
    joint: string;
    correctionRad: number;
    disabled: boolean;
    onChange: (rad: number) => void;
}

export const CorrectionInput: React.FC<CorrectionInputProps> = ({ joint, correctionRad, disabled, onChange }) => {
    const nudge = (deg: number) => () => onChange(correctionRad + degreeToRadian(deg));
    return (
        <Space size={6}>
            <Button size="small" disabled={disabled} onClick={nudge(-1)}>-1</Button>
            <Button size="small" disabled={disabled} onClick={nudge(-0.1)}>-0.1</Button>
            <InputNumber
                size="small"
                aria-label={`Correction of ${joint} in degrees`}
                value={roundDeg(correctionRad)}
                step={0.1}
                precision={2}
                min={-MAX_CORRECTION_DEG}
                max={MAX_CORRECTION_DEG}
                suffix="°"
                style={{ width: 96 }}
                disabled={disabled}
                onChange={(v) => onChange(degreeToRadian(Number(v ?? 0)))}
            />
            <Button size="small" disabled={disabled} onClick={nudge(0.1)}>+0.1</Button>
            <Button size="small" disabled={disabled} onClick={nudge(1)}>+1</Button>
        </Space>
    );
};
