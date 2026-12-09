/*
 * Copyright 2026 Lucy Robotics Team
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import React, { useMemo, useState } from 'react';
import { Alert, Button, Empty, Table, Typography } from 'antd';
import { UndoOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { useRosConnection } from '../../../hooks/useRosConnection.hook.ts';
import { useRobotModel } from '../../../hooks/useRobotModel.ts';
import { useThrottledJointAngles } from '../../../hooks/useThrottledJointAngles.ts';
import { radianToDegree } from '../../../Utils/math.utils.ts';
import { CalibrationRobotPreview } from '../calibration/CalibrationRobotPreview.tsx';
import { CorrectionInput } from './CorrectionInput.tsx';
import { previewAngles, type TrimmableActuator } from './offsetTrimModel.ts';
import { useOffsetTrims } from './useOffsetTrims.ts';
import './offsetTrimTable.css';

const { Text } = Typography;

const deg = (rad: number | undefined) => (rad === undefined ? '-' : `${radianToDegree(rad).toFixed(2)}°`);

const LAYOUT: React.CSSProperties = {
    display: 'grid',
    gridTemplateColumns: 'minmax(min-content, 1fr) minmax(0, 2fr)',
    gap: 16,
    height: '100%',
    minHeight: 0,
};

export const OffsetTrimTab: React.FC = () => {
    const trims = useOffsetTrims();
    const { isConnected } = useRosConnection();
    const angles = useThrottledJointAngles(isConnected);
    const { robot, loading } = useRobotModel();
    const [focusJoint, setFocusJoint] = useState<string | null>(null);
    const pose = useMemo(() => previewAngles(angles, trims.corrections), [angles, trims.corrections]);

    const columns: ColumnsType<TrimmableActuator> = [
        { title: 'ACTUATOR', dataIndex: 'id', key: 'id' },
        {
            title: 'CORRECTION',
            key: 'correction',
            width: 1,
            render: (_, row) => (
                <CorrectionInput
                    joint={row.joint}
                    correctionRad={trims.corrections[row.joint] ?? 0}
                    disabled={trims.busy}
                    onChange={(rad) => trims.setCorrection(row.joint, rad)}
                />
            ),
        },
        {
            key: 'reset',
            align: 'right',
            render: (_, row) => (
                <Button
                    size="small"
                    icon={<UndoOutlined />}
                    aria-label={`Reset ${row.id}`}
                    disabled={trims.busy || !trims.corrections[row.joint]}
                    onClick={() => trims.setCorrection(row.joint, 0)}
                />
            ),
        },
    ];

    if (trims.actuators.length === 0) {
        return <Empty description="No calibrated actuator in the active preset." />;
    }

    return (
        <div style={LAYOUT} data-testid="offset-trim-tab">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0 }}>
                <Text type="secondary">
                    Correct each joint until the 3D view matches the robot.
                    Apply saves the active preset and reloads the controllers.
                </Text>
                <Table
                    className="lucy-offset-trim-table"
                    size="small"
                    rowKey="joint"
                    pagination={false}
                    columns={columns}
                    dataSource={trims.actuators}
                    onRow={(row) => ({
                        onMouseEnter: () => setFocusJoint(row.joint),
                        onMouseLeave: () => setFocusJoint(null),
                    })}
                />
                <OffsetTrimFooter trims={trims} />
            </div>
            <CalibrationRobotPreview robot={robot} loading={loading} pose={pose} focusJoint={focusJoint} />
        </div>
    );
};

const OffsetTrimFooter: React.FC<{ trims: ReturnType<typeof useOffsetTrims> }> = ({ trims }) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {trims.phase === 'applying' && <Alert type="info" showIcon message={trims.detail || 'Applying…'} />}
        {trims.phase === 'failed' && <Alert type="error" showIcon message={trims.detail} />}
        {trims.phase === 'applied' && trims.applied && (
            <Alert
                type="success"
                showIcon
                message={`${trims.applied.configName}: ${trims.applied.trimmed
                    .map((t) => `${t.id} ${deg(t.offsetBefore)} → ${deg(t.offsetAfter)}`)
                    .join(', ')}`}
            />
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button disabled={trims.busy || trims.pendingCount === 0} onClick={trims.resetAll}>
                RESET ALL
            </Button>
            <Button
                type="primary"
                loading={trims.busy}
                disabled={trims.pendingCount === 0}
                onClick={() => void trims.apply()}
            >
                APPLY {trims.pendingCount > 0 ? `(${trims.pendingCount})` : ''}
            </Button>
        </div>
    </div>
);
