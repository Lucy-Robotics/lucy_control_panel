/*
 * Copyright 2026 Lucy Robotics Team
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Alert, Typography } from 'antd';
import { missingPhysicalLimits } from '../model/physicalLimits.ts';

const { Text } = Typography;

export const UncalibratedActuatorsAlert = ({ doc }: { doc: Record<string, unknown> | null | undefined }) => {
    const uncalibrated = missingPhysicalLimits(doc);
    if (uncalibrated.length === 0) return null;
    return (
        <Alert
            type="warning"
            style={{ marginBottom: 12 }}
            message="CALIBRATION REQUISE"
            description={
                <>
                    No physical limits (offset, min, max, default) for <Text code>{uncalibrated.join(', ')}</Text>. On
                    hardware ros2_control stays off until every enabled actuator has them: run the calibration
                    wizard, or enter them below, then save and activate.
                </>
            }
            showIcon
        />
    );
};
