import test from 'node:test';
import assert from 'node:assert/strict';
import { getStartupProgressPresentation } from './startupExperience.js';

test('startup progress is clamped to a valid percentage', () => {
  assert.equal(getStartupProgressPresentation({ status: 'running', progress: 140 }).progress, 100);
  assert.equal(getStartupProgressPresentation({ status: 'running', progress: -12 }).progress, 0);
  assert.equal(getStartupProgressPresentation({ status: 'running', progress: 'invalid' }).progress, 0);
});

test('startup stages show the real stage label and counter', () => {
  const presentation = getStartupProgressPresentation({
    status: 'running',
    currentStage: 'device-capabilities',
    progress: 25
  });

  assert.equal(presentation.progress, 25);
  assert.equal(presentation.stageLabel, 'Diagnóstico do dispositivo');
  assert.equal(presentation.stageCounter, '02 / 03');
});

test('ready and failed states are explicit without fabricating progress', () => {
  const ready = getStartupProgressPresentation({ status: 'ready', progress: 100 });
  const failed = getStartupProgressPresentation({ status: 'failed', progress: 25 });

  assert.equal(ready.stageLabel, 'Sistemas prontos');
  assert.equal(ready.progress, 100);
  assert.equal(failed.state, 'failed');
  assert.equal(failed.progress, 25);
  assert.equal(failed.stageCounter, '-- / 03');
});
