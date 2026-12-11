import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GENERATED_FILE_DEFAULTS, resolveGeneratedFiles } from '../src/Utils/generatedFiles.ts';

test('generated file names come from the generated_files section', () => {
    const doc = { generated_files: { ros2_control_xacro: ' so101.xacro ', controllers_yaml: 'ctl.yaml' } };
    assert.deepEqual(resolveGeneratedFiles(doc), { ros2ControlXacro: 'so101.xacro', controllersYaml: 'ctl.yaml' });
});

test('names that are paths, blank or not strings fall back to the defaults', () => {
    const doc = { generated_files: { ros2_control_xacro: '../x.xacro', controllers_yaml: 7 } };
    assert.deepEqual(resolveGeneratedFiles(doc), GENERATED_FILE_DEFAULTS);
    assert.deepEqual(resolveGeneratedFiles({ generated_files: { controllers_yaml: 'a\\b.yaml' } }), GENERATED_FILE_DEFAULTS);
});

test('a document without generated_files uses the defaults', () => {
    assert.deepEqual(resolveGeneratedFiles(null), GENERATED_FILE_DEFAULTS);
    assert.deepEqual(resolveGeneratedFiles({ generated_files: 'x' }), GENERATED_FILE_DEFAULTS);
});
