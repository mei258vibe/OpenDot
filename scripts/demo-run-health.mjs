// Exercise the same watchdog as GroupQueue without launching a provider or waiting on timers.
import assert from 'node:assert/strict';
import {
  assessRunningQueryHealth,
  DEFAULT_STOP_GRACE_MS,
} from '../src/run-health.ts';

const query = {
  queryInFlight: true,
  active: true,
  processExited: false,
  lastActivityAt: 0,
  progressTimeoutMs: 10_000,
};

function observe(label, now, expected, state = {}) {
  const health = assessRunningQueryHealth({ ...query, now, ...state });
  assert.equal(health.status, expected, label);
  console.log(
    [label, health.status, health.message].filter(Boolean).join(' · '),
  );
}

observe('第 9 秒，等待输出', 9_000, 'healthy');
observe('第 10 秒，仍无输出', 10_000, 'stalled');
observe('同一时刻，若第 8 秒收到过输出', 10_000, 'healthy', {
  lastActivityAt: 8_000,
});
observe('进程提前退出', 2_000, 'exited', { processExited: true });

const stop = { stopRequested: true, stopRequestedAt: 4_000 };
const deadline = stop.stopRequestedAt + DEFAULT_STOP_GRACE_MS;
observe('停止请求仍在宽限期内', deadline - 1, 'healthy', stop);
observe('宽限期结束，进程仍无响应', deadline, 'stalled', stop);
