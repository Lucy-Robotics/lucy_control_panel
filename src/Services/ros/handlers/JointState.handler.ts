/*
 * Copyright 2025-2026 Lucy Robotics Team
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import ROSLIB from 'roslib';
import { ROS_CONFIG, type ControllerJointConfig } from '../../../Constants/rosConfig.ts';
import type { JointControlState } from '../../../Constants/robotTypes.ts';
import {
  jointConfigMetaFromControllers,
  type JointConfigMeta,
} from '../../../Utils/jointConfigLookup.ts';
import { servoRadToJointRad } from '../../../Utils/actuatorJointMapping.ts';
import { RosBridgeService } from '../ros.service.ts';
import { Diagnostics } from '../../diagnostics.service.ts';

export const COMMAND_DURATION_MS = 800;
export const STREAM_DURATION_MS = 150;

export class JointStateHandler {
  private static instance: JointStateHandler;
  private topicByTopicName: Map<string, ROSLIB.Topic> = new Map();
  private unsubscribeFromStatus: (() => void) | null = null;
  private controllerConfigs: ControllerJointConfig[];
  private jointMetaByName = new Map<string, JointConfigMeta>();

  private constructor(controllerConfigs: ControllerJointConfig[]) {
    this.controllerConfigs = controllerConfigs;
    this.jointMetaByName = jointConfigMetaFromControllers(controllerConfigs);
    this.unsubscribeFromStatus = RosBridgeService.getInstance().onStatusChange((status) => {
      if (status === 'connected') {
        this.initializeTopics();
      } else if (status === 'disconnected') {
        this.topicByTopicName.forEach((t) => t.unsubscribe());
        this.topicByTopicName.clear();
      }
    });
    this.initializeTopics();
  }

  private initializeTopics() {
    const ros = RosBridgeService.getInstance().rosConnection;
    if (!ros) return;
    this.topicByTopicName.forEach((t) => t.unsubscribe());
    this.topicByTopicName.clear();
    for (const c of this.controllerConfigs) {
      this.topicByTopicName.set(c.topic, new ROSLIB.Topic({
        ros,
        name: c.topic,
        messageType: ROS_CONFIG.jointStateTopic.messageType,
      }));
    }
  }

  /** Update controller config (e.g. after receiving from ROS). */
  setControllerConfigs(controllerConfigs: ControllerJointConfig[]) {
    this.controllerConfigs = controllerConfigs;
    this.jointMetaByName = jointConfigMetaFromControllers(controllerConfigs);
    this.initializeTopics();
  }

  getJointMeta(name: string): JointConfigMeta | undefined {
    return this.jointMetaByName.get(name);
  }

  /** Return current actuated joints as JointControlState[] (from controller config). Used by Configuration page. */
  getJoints(): JointControlState[] {
    const defaultMin = 0;
    const defaultMax = Math.PI;
    const joints: JointControlState[] = [];
    for (const c of this.controllerConfigs) {
      for (const name of c.joints) {
        joints.push({
          name,
          currentValue: 0,
          targetValue: 0,
          minValue: defaultMin,
          maxValue: defaultMax,
          type: 'revolute',
          category: c.defaultCategory,
        });
      }
    }
    return joints;
  }

  static getInstance(controllerConfigs?: ControllerJointConfig[]): JointStateHandler {
    if (!JointStateHandler.instance) {
      JointStateHandler.instance = new JointStateHandler(controllerConfigs ?? []);
    } else if (controllerConfigs) {
      JointStateHandler.instance.setControllerConfigs(controllerConfigs);
    }
    return JointStateHandler.instance;
  }

  static cleanup(): void {
    if (JointStateHandler.instance) {
      JointStateHandler.instance.topicByTopicName.forEach((t) => t.unsubscribe());
      JointStateHandler.instance.topicByTopicName.clear();
      if (JointStateHandler.instance.unsubscribeFromStatus) {
        JointStateHandler.instance.unsubscribeFromStatus();
      }
    }
  }

  /**
   * Subscribe to /joint_states (sensor_msgs/msg/JointState) to get actual motor positions.
   * Values are URDF radians (single source of truth for FK / 3D viewer / RViz).
   * Slider consumers convert to servo rad at the call site via
   * `jointRadToServoRad`. Returns a cleanup function.
   */
  subscribeToJointStates(
    callback: (positions: { name: string; value: number }[]) => void
  ): () => void {
    const ros = RosBridgeService.getInstance().rosConnection;
    if (!ros) return () => { };

    const sub = new ROSLIB.Topic({
      ros,
      name: '/joint_states',
      messageType: 'sensor_msgs/msg/JointState',
      // Raise once meshes no longer share the rosbridge websocket.
      throttle_rate: 33,
      queue_length: 1,
    });
    let lastJointCount = -1;
    sub.subscribe((msg: ROSLIB.Message) => {
      const js = msg as unknown as { name: string[]; position: number[] };
      if (!js.name?.length || !js.position?.length) return;
      const positions = js.name.map((name, i) => ({ name, value: js.position[i] }));
      if (positions.length !== lastJointCount) {
        lastJointCount = positions.length;
        Diagnostics.record('connection', 'jointstates', 'ok', `${positions.length} joints`);
        Diagnostics.record('command', 'echoed', 'ok', `${positions.length} joints reported`);
      } else {
        Diagnostics.touch('connection', 'jointstates');
        Diagnostics.touch('command', 'echoed');
      }
      callback(positions);
    });
    return () => sub.unsubscribe();
  }

  /**
   * Subscribe to incoming joint trajectory messages (published by another client).
   * Values are URDF radians (raw payload). Slider consumers convert at call site.
   * Returns a cleanup function that unsubscribes all listeners.
   */
  subscribeToPositions(
    callback: (updates: { name: string; value: number }[]) => void
  ): () => void {
    const ros = RosBridgeService.getInstance().rosConnection;
    if (!ros || this.controllerConfigs.length === 0) return () => { };

    const subs: ROSLIB.Topic[] = [];
    for (const cfg of this.controllerConfigs) {
      const sub = new ROSLIB.Topic({
        ros,
        name: cfg.topic,
        messageType: ROS_CONFIG.jointStateTopic.messageType,
      });
      sub.subscribe((msg: ROSLIB.Message) => {
        const traj = msg as unknown as {
          joint_names: string[];
          points: { positions: number[] }[];
        };
        if (!traj.points?.length || !traj.joint_names?.length) return;
        const updates = traj.joint_names
          .map((name, i) => ({ name, value: traj.points[0].positions[i] }))
          .filter((u) => u.value !== undefined);
        if (updates.length > 0) callback(updates);
      });
      subs.push(sub);
    }
    return () => subs.forEach((s) => s.unsubscribe());
  }

  /**
   * Publish current joint positions to ros2_control.
   * Groups joints by controller and publishes one JointTrajectory per controller.
   * Joint order and names follow controller config (required by JointTrajectoryController).
   * Positions are in radians.
   * Uses a small non-zero time_from_start (0.2s) so the controller accepts the goal (some drop points with t=0).
   */
  streamJointStates(joints: JointControlState[]) {
    this.publishJointStates(joints, undefined, STREAM_DURATION_MS);
  }

  publishJointStates(joints: JointControlState[], seedDurationMs?: number, durationMs = COMMAND_DURATION_MS) {
    const ros = RosBridgeService.getInstance().rosConnection;
    if (!ros) {
      console.warn('Cannot publish joint states: ROS connection not available');
      return;
    }
    this.initializeTopics();

    const jointByName = new Map<string, JointControlState>();
    for (const j of joints) {
      jointByName.set(j.name, j);
    }

    for (const cfg of this.controllerConfigs) {
      const names: string[] = [];
      const positions: number[] = [];
      for (const name of cfg.joints) {
        const j = jointByName.get(name);
        if (j == null) continue;
        names.push(name);
        const meta = this.jointMetaByName.get(name);
        const jointRad = meta
          ? servoRadToJointRad(j.currentValue, meta.mapping)
          : j.currentValue;
        positions.push(jointRad);
      }
      if (names.length === 0) continue;
      const topic = this.topicByTopicName.get(cfg.topic);
      if (!topic) continue;
      Diagnostics.record('command', 'slider', 'ok', `${names.length} joint(s) on ${cfg.defaultCategory}`);
      Diagnostics.record('command', 'converted', 'ok', 'servo rad -> URDF rad');
      const message = new ROSLIB.Message({
        header: { stamp: { sec: 0, nanosec: 0 }, frame_id: '' },
        joint_names: names,
        points: [{ positions, time_from_start: { sec: 0, nanosec: (seedDurationMs ?? durationMs) * 1e6 } }],
      });
      topic.publish(message);
      Diagnostics.record('command', 'published', 'ok', `${names.length} joint(s) -> ${cfg.topic}`);
    }
  }
}
