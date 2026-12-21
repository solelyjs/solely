/**
 * 元素组件修复回归测试
 *
 * 覆盖本次修复的可观察行为：
 * - progress.format 生效
 * - badge.offset 生效
 * - slider min===max 不再产生 NaN、键盘可操作
 * - icon.spin 字符串布尔解析
 * - fab.offsetX/offsetY 支持 0
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

import '../../src/components/elements/progress';
import '../../src/components/elements/badge';
import '../../src/components/elements/slider';
import '../../src/components/elements/icon';
import '../../src/components/elements/fab';
import {
    registerIcon,
    loadIconSprite,
    isSpriteLoading,
    waitForSpriteLoad,
    hasIcon,
    setIconSpritePath,
} from '../../src/components/elements/icon';

const tick = () => new Promise<void>(r => setTimeout(r, 20));

function mount(tag: string, attrs: Record<string, string> = {}): any {
    const el = document.createElement(tag) as any;
    for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, v);
    }
    document.body.appendChild(el);
    return el;
}

beforeEach(() => {
    document.body.innerHTML = '';
});

describe('progress.format', () => {
    it('字符串模板中的 {percent} 会被替换', async () => {
        const el = mount('solely-progress', { percent: '42', format: '已完成 {percent}%' });
        await tick();
        expect(el.shadowRoot.querySelector('.progress__text').textContent).toBe('已完成 42%');
    });

    it('通过属性传入函数时使用自定义格式化', async () => {
        const el = mount('solely-progress', { percent: '42' });
        await tick();
        el.format = (percent: number) => `${percent}/100`;
        await tick();
        expect(el.shadowRoot.querySelector('.progress__text').textContent).toBe('42/100');
    });

    it('未设置 format 时保持默认百分比', async () => {
        const el = mount('solely-progress', { percent: '42' });
        await tick();
        expect(el.shadowRoot.querySelector('.progress__text').textContent).toBe('42%');
    });
});

describe('icon sprite 加载状态机', () => {
    it('不同 sprite 路径均可加载，不会被首个加载任务早退忽略', async () => {
        const makeResponse = (svg: string) => ({
            ok: true,
            status: 200,
            statusText: 'OK',
            text: async () => svg,
        });
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(
                makeResponse('<svg><symbol id="audit-a" viewBox="0 0 24 24"><path d="M1 1"/></symbol></svg>'),
            )
            .mockResolvedValueOnce(
                makeResponse('<svg><symbol id="audit-b" viewBox="0 0 20 20"><path d="M2 2"/></symbol></svg>'),
            );
        vi.stubGlobal('fetch', fetchMock);

        try {
            await loadIconSprite('/audit-a.svg');
            expect(hasIcon('audit-a')).toBe(true);
            expect(isSpriteLoading()).toBe(false);

            await loadIconSprite('/audit-b.svg');
            expect(hasIcon('audit-b')).toBe(true);
            expect(isSpriteLoading()).toBe(false);
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('sprite 加载失败会 reject、复位加载态，组件派发 sprite-error', async () => {
        const fetchMock = vi.fn().mockResolvedValue({
            ok: false,
            status: 404,
            statusText: 'Not Found',
            text: async () => '',
        });
        vi.stubGlobal('fetch', fetchMock);

        try {
            const el = mount('solely-icon', { name: 'audit-missing', sprite: '/audit-bad.svg' });
            const onError = vi.fn();
            const onLoaded = vi.fn();
            el.addEventListener('sprite-error', onError);
            el.addEventListener('sprite-loaded', onLoaded);
            await tick();

            expect(onError).toHaveBeenCalledTimes(1);
            expect(onLoaded).not.toHaveBeenCalled();
            expect(isSpriteLoading()).toBe(false);

            await expect(loadIconSprite('/audit-bad.svg')).rejects.toThrow();
            expect(isSpriteLoading()).toBe(false);
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('多 sprite 并发时单个源失败不会误伤已从其它源加载的图标', async () => {
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        let rejectA: (error: Error) => void = () => undefined;
        let resolveB: (response: unknown) => void = () => undefined;
        const fetchMock = vi.fn((path: string) => {
            if (path === '/audit-multi-a.svg') {
                return new Promise((_, reject) => {
                    rejectA = reject;
                });
            }
            if (path === '/audit-multi-b.svg') {
                return new Promise(resolve => {
                    resolveB = resolve;
                });
            }
            return Promise.reject(new Error(`unexpected sprite path: ${path}`));
        });
        vi.stubGlobal('fetch', fetchMock);

        try {
            const loadA = loadIconSprite('/audit-multi-a.svg');
            const loadB = loadIconSprite('/audit-multi-b.svg');
            const outcomeA = loadA.then(
                () => undefined,
                (error: Error) => error,
            );
            const outcomeB = loadB.then(
                () => undefined,
                (error: Error) => error,
            );
            // fetch 异步启动：先让出微任务，等待两个 fetch 真正被调用
            await Promise.resolve();
            await Promise.resolve();
            expect(fetchMock).toHaveBeenCalledTimes(2);

            // 组件未指定 sprite 属性：等待全局在途任务
            const el = mount('solely-icon', { name: 'audit-multi-b' });
            const onLoaded = vi.fn();
            const onError = vi.fn();
            el.addEventListener('sprite-loaded', onLoaded);
            el.addEventListener('sprite-error', onError);

            resolveB({
                ok: true,
                status: 200,
                statusText: 'OK',
                text: async () => '<svg><symbol id="audit-multi-b" viewBox="0 0 16 16"><path d="M0 0"/></symbol></svg>',
            });
            rejectA(new Error('source a down'));
            await new Promise(r => setTimeout(r, 60));

            expect(await outcomeA).toBeInstanceOf(Error);
            expect(await outcomeB).toBeUndefined();
            expect(onError).not.toHaveBeenCalled();
            expect(onLoaded).toHaveBeenCalledTimes(1);
            expect(hasIcon('audit-multi-b')).toBe(true);
            expect(el.shadowRoot.querySelector('svg')?.children.length).toBeGreaterThan(0);
        } finally {
            warnSpy.mockRestore();
            vi.unstubAllGlobals();
        }
    });

    it('waitForSpriteLoad(path) 只等待指定路径，不被其它失败源影响', async () => {
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        let resolveB: (response: unknown) => void = () => undefined;
        const fetchMock = vi.fn((path: string) => {
            if (path === '/audit-wait-a.svg') return Promise.reject(new Error('a down'));
            if (path === '/audit-wait-b.svg') {
                return new Promise(resolve => {
                    resolveB = resolve;
                });
            }
            return Promise.reject(new Error(`unexpected sprite path: ${path}`));
        });
        vi.stubGlobal('fetch', fetchMock);

        try {
            const loadA = loadIconSprite('/audit-wait-a.svg').catch(() => undefined);
            const loadB = loadIconSprite('/audit-wait-b.svg');
            await Promise.resolve();
            await Promise.resolve();
            const waitB = waitForSpriteLoad('/audit-wait-b.svg');

            resolveB({
                ok: true,
                status: 200,
                statusText: 'OK',
                text: async () => '<svg><symbol id="audit-wait-b" viewBox="0 0 16 16"><path d="M3 3"/></symbol></svg>',
            });
            await expect(waitB).resolves.toBeUndefined();
            await loadB;
            expect(hasIcon('audit-wait-b')).toBe(true);

            // 已完成路径再次等待立即 resolve
            await expect(waitForSpriteLoad('/audit-wait-b.svg')).resolves.toBeUndefined();
            await loadA;
        } finally {
            warnSpy.mockRestore();
            vi.unstubAllGlobals();
        }
    });

    it('fetch 同步抛错不会把已 rejected 的 promise 留在加载表中', async () => {
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const fetchMock = vi.fn(() => {
            throw new Error('sync boom');
        });
        vi.stubGlobal('fetch', fetchMock);

        try {
            await expect(loadIconSprite('/audit-sync-throw.svg')).rejects.toThrow('sync boom');
            expect(isSpriteLoading()).toBe(false);
            expect(hasIcon('audit-sync-unknown')).toBe(false);

            // 可正常重试，不会复用毒化的 rejected promise
            await expect(loadIconSprite('/audit-sync-throw.svg')).rejects.toThrow('sync boom');
            expect(fetchMock).toHaveBeenCalledTimes(2);
            expect(isSpriteLoading()).toBe(false);
        } finally {
            warnSpy.mockRestore();
            vi.unstubAllGlobals();
        }
    });

    it('sprite 中没有任何 symbol 时 reject 并清理加载态', async () => {
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({
                ok: true,
                status: 200,
                statusText: 'OK',
                text: async () => '<svg><defs></defs></svg>',
            }),
        );

        try {
            await expect(loadIconSprite('/audit-empty.svg')).rejects.toThrow('No icon symbols found in sprite');
            expect(isSpriteLoading()).toBe(false);
        } finally {
            warnSpy.mockRestore();
            vi.unstubAllGlobals();
        }
    });

    it('setIconSpritePath 加载失败时吞掉 rejection 且不残留加载态', async () => {
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));

        try {
            setIconSpritePath('/audit-command-fail.svg');
            await tick();
            expect(isSpriteLoading()).toBe(false);
        } finally {
            warnSpy.mockRestore();
            vi.unstubAllGlobals();
        }
    });

    it('waitForSpriteLoad 无任务立即完成，全部成功后完成，任一失败则 reject', async () => {
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        await expect(waitForSpriteLoad()).resolves.toBeUndefined();

        const makeResponse = (svg: string) => ({
            ok: true,
            status: 200,
            statusText: 'OK',
            text: async () => svg,
        });

        try {
            vi.stubGlobal(
                'fetch',
                vi
                    .fn()
                    .mockResolvedValue(
                        makeResponse(
                            '<svg><symbol id="audit-wait-ok" viewBox="0 0 16 16"><path d="M1 1"/></symbol></svg>',
                        ),
                    ),
            );
            const loadOk = loadIconSprite('/audit-wait-ok.svg');
            await waitForSpriteLoad();
            await loadOk;
            expect(hasIcon('audit-wait-ok')).toBe(true);

            vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('wait fail')));
            const loadFail = loadIconSprite('/audit-wait-fail.svg').catch((error: Error) => error);
            await expect(waitForSpriteLoad()).rejects.toThrow('wait fail');
            await loadFail;
            expect(isSpriteLoading()).toBe(false);
        } finally {
            warnSpy.mockRestore();
            vi.unstubAllGlobals();
        }
    });

    it('声明式 sprite 加载成功后派发 sprite-loaded 并渲染 SVG', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({
                ok: true,
                status: 200,
                statusText: 'OK',
                text: async () =>
                    '<svg><symbol id="audit-direct-ok" viewBox="0 0 16 16"><path d="M2 2"/></symbol></svg>',
            }),
        );

        try {
            const el = mount('solely-icon', { name: 'audit-direct-ok', sprite: '/audit-direct.svg' });
            const onLoaded = vi.fn();
            el.addEventListener('sprite-loaded', onLoaded);
            await tick();
            await tick();

            expect(onLoaded).toHaveBeenCalledTimes(1);
            expect(el.shadowRoot.querySelector('svg')).not.toBeNull();
        } finally {
            vi.unstubAllGlobals();
        }
    });
});

describe('badge.offset', () => {
    it('offset 会叠加到默认定位 transform 上', async () => {
        const el = mount('solely-badge', { count: '5', offset: '10 20' });
        await tick();
        const style = el.getIndicatorStyle();
        expect(style.transform).toContain('calc(50% + 10px)');
        expect(style.transform).toContain('calc(-50% + 20px)');
        const count = el.shadowRoot.querySelector('.badge__count');
        expect(count.getAttribute('style') || '').toContain('translate');
    });

    it('未设置 offset 时不产生 transform', async () => {
        const el = mount('solely-badge', { count: '5' });
        await tick();
        expect(el.getIndicatorStyle().transform).toBeUndefined();
    });
});

describe('slider', () => {
    it('min === max 时百分比为 0，不产生 NaN', async () => {
        const el = mount('solely-slider', { min: '5', max: '5', value: '5' });
        await tick();
        expect(el.getPercent()).toBe(0);
        expect(el.getTrackStyle()).not.toContain('NaN');
        expect(el.getHandleStyle()).not.toContain('NaN');
        expect(el.getMarkStyle(5)).not.toContain('NaN');
    });

    it('方向键按 step 步进，Home/End 跳到两端', async () => {
        const el = mount('solely-slider', { min: '0', max: '100', value: '10', step: '5' });
        await tick();
        const rail = el.shadowRoot.querySelector('.slider__rail') as HTMLElement;
        const inputSpy = vi.fn();
        el.addEventListener('input', inputSpy);

        rail.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
        expect(el.value).toBe(15);

        rail.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
        expect(el.value).toBe(10);

        rail.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
        expect(el.value).toBe(100);

        rail.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
        expect(el.value).toBe(0);

        expect(inputSpy).toHaveBeenCalled();
    });

    it('禁用状态下方向键不改变值', async () => {
        const el = mount('solely-slider', { min: '0', max: '100', value: '10', disabled: '' });
        await tick();
        const rail = el.shadowRoot.querySelector('.slider__rail') as HTMLElement;
        rail.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
        expect(el.value).toBe(10);
    });
});

describe('icon.spin 布尔解析', () => {
    it('spin="false" 不旋转，裸 spin 属性旋转', async () => {
        registerIcon('spin-test', '<path d="M0 0h16v16H0z"/>');

        const off = mount('solely-icon', { name: 'spin-test', spin: 'false' });
        await tick();
        expect(off.shadowRoot.querySelector('svg').getAttribute('class') || '').not.toContain('is-spinning');
        expect(off.style.getPropertyValue('--spin-duration')).toBe('');

        const on = mount('solely-icon', { name: 'spin-test', spin: '' });
        await tick();
        expect(on.shadowRoot.querySelector('svg').getAttribute('class') || '').toContain('is-spinning');
        expect(on.style.getPropertyValue('--spin-duration')).toBe('1s');
    });

    it('spin="counterclockwise" 使用反向旋转', async () => {
        registerIcon('spin-test-2', '<path d="M0 0h16v16H0z"/>');
        const el = mount('solely-icon', { name: 'spin-test-2', spin: 'counterclockwise' });
        await tick();
        expect(el.style.getPropertyValue('--spin-direction')).toBe('reverse');
    });
});

describe('icon.color 默认值', () => {
    it('未设置时读回 currentColor，显式设置后可读回，remove 后回退', async () => {
        registerIcon('color-test', '<path d="M0 0h16v16H0z"/>');

        const el = mount('solely-icon', { name: 'color-test' });
        await tick();
        expect(el.color).toBe('currentColor');
        expect(el.hasAttribute('color')).toBe(false);

        el.color = 'red';
        expect(el.color).toBe('red');

        el.setAttribute('color', 'blue');
        expect(el.color).toBe('blue');

        el.removeAttribute('color');
        expect(el.color).toBe('currentColor');
    });
});

describe('icon 未注册告警', () => {
    it('未注册且未配置 sprite 时开发期告警一次，且不渲染空白 svg', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        const el = mount('solely-icon', { name: 'missing-icon-for-warning' });
        await tick();

        expect(el.shadowRoot.querySelector('svg')).toBeNull();
        const calls = warn.mock.calls.filter(args => String(args[0]).includes('missing-icon-for-warning'));
        expect(calls).toHaveLength(1);

        // 同名重复渲染不再刷屏
        el.setAttribute('color', 'red');
        await tick();
        const repeated = warn.mock.calls.filter(args => String(args[0]).includes('missing-icon-for-warning'));
        expect(repeated).toHaveLength(1);

        warn.mockRestore();
    });
});

describe('fab offset', () => {
    it('offsetX/offsetY 为 0 时不再回退到 24px', async () => {
        const el = mount('solely-fab', { 'offset-x': '0', 'offset-y': '0' });
        await tick();
        const styles = el.getFabStyles();
        expect(styles['--fab-offset-x']).toBe('0px');
        expect(styles['--fab-offset-y']).toBe('0px');
    });

    it('未设置或非法值时保持默认 24px', async () => {
        const el = mount('solely-fab');
        await tick();
        const styles = el.getFabStyles();
        expect(styles['--fab-offset-x']).toBe('24px');
        expect(styles['--fab-offset-y']).toBe('24px');
    });
});
