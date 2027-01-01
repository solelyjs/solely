#!/usr/bin/env node
/**
 * Vitest 启动器：把命令行参数原样转发给 Vitest CLI。
 *
 * 背景（vitest#10692）：Windows 下若以小写盘符作为 cwd（Git Bash / cmd 常见，
 * 如 d:\...），Vitest 4 的 CLI 会按小写路径加载，而 Vite 会把模块 id 规范成
 * 大写盘符，导致测试文件 import 'vitest' 时加载到另一份运行时实例，报
 * "Vitest failed to find the current suite"。在启动 CLI 前把 cwd 的盘符规范为
 * 大写，保证 CLI 与 Vite 解析到同一路径；PowerShell 默认已是大写，不受影响。
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';

let cwd = process.cwd();
if (process.platform === 'win32' && /^[a-z]:/.test(cwd)) {
    cwd = cwd[0].toUpperCase() + cwd.slice(1);
}

const cli = path.resolve(cwd, 'node_modules/vitest/vitest.mjs');
const result = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], {
    cwd,
    stdio: 'inherit',
    env: process.env,
});

if (result.error) throw result.error;
process.exit(result.status ?? 1);
