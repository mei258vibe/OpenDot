# 任务没有输出时，什么时候提示超时？

对话静默时，用户最关心的是任务还在执行、已经退出，还是需要重试。OpenDot 按最近一次活动判断静默时长。任务启动十分钟后刚刚返回一段输出，和启动后十分钟没有任何输出，应当给出不同结果。

## 本地复现

在仓库根目录运行 `npm run demo:watchdog`。示例将普通队列的超时时间设为 10 秒，使用模拟时间调用 [assessRunningQueryHealth](../../src/run-health.ts)，不会真的等待或启动 Agent。

| 输入 | 返回状态 | 判断依据 |
| --- | --- | --- |
| 静默 9 秒 | `healthy` | 距离超时还差 1 秒 |
| 静默 10 秒 | `stalled` | 已到达阈值 |
| 运行 10 秒，第 8 秒收到输出 | `healthy` | 距离上次活动仅 2 秒 |
| 进程在第 2 秒退出 | `exited` | 已知退出，无需等到超时 |
| 请求停止后，仍在宽限期内 | `healthy` | 暂缓判定，让进程自行收尾 |
| 宽限期结束，进程仍没有进度 | `stalled` | 恢复检查，避免一直显示运行中 |

这里的 `healthy` 表示本轮检查不报告异常。要确认最终是否交付，仍需查看任务结果。

## 两条执行路径

- [普通队列](../../src/group-queue.ts)在 `getUnhealthyQueryGroups` 中检查活动状态、进程退出和停止请求。阈值由调用方传入。
- [本地 Durable 运行时](../../src/personal-agent/product-runtime.ts)在 `checkDurableRunStall` 中检查仍处于 `submitted` 的输入。它通过[独立的超时配置](../../src/personal-agent/durable-run-health.ts)读取 `MINICLAW_DURABLE_PROGRESS_TIMEOUT_MS`。云端运行使用自己的恢复机制。

两条路径共享时间格式。此前短超时会显示为约 1 分钟，90 秒也会被四舍五入为 2 分钟。现在 10 秒显示为 10 秒，90 秒显示为 1 分 30 秒。判断阈值和重试策略保持不变。

## 验证边界

安装根目录依赖后执行以下用例。

```bash
npm test -- --run tests/run-health.test.ts tests/durable-work-ux.test.ts
```

[普通队列测试](../../tests/run-health.test.ts)覆盖跨分钟显示、进程退出和停止宽限期。[Durable 测试](../../tests/durable-work-ux.test.ts)还检查超时前一毫秒与刚到阈值时的差异。

## 人工审批与超时

本地持久化任务等待产品或 MCP 审批时暂停无进展计时。重叠的等待区间只扣除一次，只计算最后一次进展之后的部分。审批决定或到期后恢复计时，即使过期记录尚未清理。缺少有效到期时间的历史产品审批最多暂停 24 小时。

例如，超时阈值为 5 分钟，任务沉默 1 分钟后等待审批 10 分钟。审批结束后再无输出 4 分钟才触发检查。正常输出期间无需逐次查询审批记录。
