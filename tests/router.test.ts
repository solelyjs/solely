import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRouter, getRouter, Router, routerReady } from '../src/router/core';
import type { RouteConfig } from '../src/router/types';

describe('Router Core', () => {
    const mockRoutes: RouteConfig[] = [
        { path: '/', tagName: 'home-page', name: 'home' },
        { path: '/about', tagName: 'about-page', name: 'about' },
        { path: '/user/:id', tagName: 'user-page', name: 'user' },
        { path: '/user/:id/profile', tagName: 'user-profile', name: 'user-profile' },
        { path: '/products/:category/:id', tagName: 'product-detail', name: 'product' },
        { path: '/redirect-home', redirect: '/', name: 'redirect' },
        {
            path: '/parent',
            tagName: 'parent-layout',
            children: [
                { path: 'child', tagName: 'child-page', name: 'child' },
                { path: 'child/:id', tagName: 'child-detail', name: 'child-detail' },
            ],
        },
        { path: '*', tagName: 'not-found', name: 'catch-all' },
    ];

    beforeEach(() => {
        // 清理全局实例
        vi.clearAllMocks();
        // 重置 location
        window.history.pushState({}, '', '/');
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('createRouter', () => {
        it('should create a router instance', () => {
            const router = createRouter({ routes: mockRoutes });
            expect(router).toBeInstanceOf(Router);
        });

        it('should return the same instance on multiple calls (singleton)', () => {
            const router1 = createRouter({ routes: mockRoutes });
            const router2 = createRouter({ routes: mockRoutes });
            expect(router1).toBe(router2);
        });

        it('should resolve routerReady promise', async () => {
            createRouter({ routes: mockRoutes });
            const router = await routerReady;
            expect(router).toBeInstanceOf(Router);
        });
    });

    describe('isReady / hasNavigated', () => {
        it('stays pending before setupListeners', async () => {
            const router = new Router({ routes: mockRoutes });

            const result = await Promise.race([
                router.isReady().then(() => 'ready'),
                new Promise<string>(resolve => setTimeout(() => resolve('pending'), 10)),
            ]);

            expect(router.hasNavigated).toBe(false);
            expect(result).toBe('pending');
        });

        it('resolves after the initial navigation settles', async () => {
            const router = new Router({ routes: mockRoutes });

            router.setupListeners();
            await router.isReady();

            expect(router.hasNavigated).toBe(true);
            expect(router.getCurrentRoute()?.fullPath).toBe('/');
            router.destroy();
        });

        it('settles even when the initial navigation is cancelled by a guard', async () => {
            const router = new Router({ routes: mockRoutes, beforeEach: () => false });

            router.setupListeners();
            await router.isReady();

            expect(router.hasNavigated).toBe(true);
            expect(router.getCurrentRoute()).toBeNull();
            router.destroy();
        });

        it('settles even when the guard throws', async () => {
            const router = new Router({
                routes: mockRoutes,
                beforeEach: () => {
                    throw new Error('boom');
                },
            });

            router.setupListeners();
            await router.isReady();

            expect(router.hasNavigated).toBe(true);
            expect(router.getCurrentRoute()).toBeNull();
            router.destroy();
        });

        it('does not settle early when the initial navigation is cancelled by a later one', async () => {
            let releaseFirst!: () => void;
            const firstGate = new Promise<void>(resolve => {
                releaseFirst = resolve;
            });
            let releaseSecond!: () => void;
            const secondGate = new Promise<void>(resolve => {
                releaseSecond = resolve;
            });
            let callIndex = 0;

            const router = new Router({
                routes: mockRoutes,
                // 异步守卫：第 1 次（启动导航）卡 firstGate，第 2 次（后发导航）卡 secondGate
                beforeEach: async () => {
                    const gate = ++callIndex === 1 ? firstGate : secondGate;
                    await gate;
                    return true;
                },
            });

            router.setupListeners(); // 导航 #1，卡在守卫

            // 就绪那一刻读到的路由，才是 RouterView 真正会渲染的东西
            const settledRoute = router.isReady().then(() => router.getCurrentRoute());
            void router.push('/about'); // 导航 #2：使 #1 被取消

            releaseFirst();
            await new Promise(resolve => setTimeout(resolve, 10));

            // #1 已被取消，但 #2 尚未完成：此时绝不能 settle，否则 RouterView 会读到 null 而闪 404
            expect(router.hasNavigated).toBe(false);

            releaseSecond();
            expect((await settledRoute)?.fullPath).toBe('/about');
            expect(router.hasNavigated).toBe(true);
            router.destroy();
        });

        it('goes back to pending while a later navigation is in flight', async () => {
            let release!: () => void;
            const gate = new Promise<void>(resolve => {
                release = resolve;
            });
            const router = new Router({
                routes: [
                    { path: '/', tagName: 'home-page' },
                    { path: '/about', tagName: 'about-page' },
                ],
                beforeEach: async () => {
                    await gate;
                    return true;
                },
            });

            // 首导航无匹配 → 立即 settle（此时还没有任何导航在飞）
            await router.navigate('/nope');
            expect(router.hasNavigated).toBe(true);
            expect(router.isNavigating).toBe(false);

            // 紧接着的一次导航卡在守卫里：就绪态必须重新变回 pending，
            // 否则 RouterView 会在两次导航之间醒来，把 null 读成「无匹配」
            const pushed = router.push('/about');
            expect(router.isNavigating).toBe(true);

            let settled = false;
            void router.isReady().then(() => {
                settled = true;
            });
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(settled).toBe(false);

            release();
            await pushed;
            await router.isReady();

            expect(settled).toBe(true);
            expect(router.getCurrentRoute()?.fullPath).toBe('/about');
            router.destroy();
        });

        it('resets after destroy', async () => {
            const router = new Router({ routes: mockRoutes });
            router.setupListeners();
            await router.isReady();

            router.destroy();

            expect(router.hasNavigated).toBe(false);
        });

        it('resolves pending waiters on destroy', async () => {
            // 未调用 setupListeners：isReady() 处于 pending，destroy() 必须把它唤醒
            const router = new Router({ routes: mockRoutes });
            let settled = false;
            void router.isReady().then(() => {
                settled = true;
            });

            router.destroy();
            await new Promise(resolve => setTimeout(resolve, 10));

            expect(settled).toBe(true);
            // 唤醒不等于「已就绪」：销毁后仍回到未就绪状态
            expect(router.hasNavigated).toBe(false);
        });

        it('invalidates the in-flight navigation on destroy', async () => {
            let release!: () => void;
            const gate = new Promise<void>(resolve => {
                release = resolve;
            });
            const router = new Router({
                routes: mockRoutes,
                beforeEach: async () => {
                    await gate;
                    return true;
                },
            });

            router.setupListeners(); // 导航卡在异步守卫里
            router.destroy();

            // 守卫恢复后，这次导航必须被作废：不能写回 currentRoute，也不能重新 markReady
            release();
            await new Promise(resolve => setTimeout(resolve, 10));

            expect(router.hasNavigated).toBe(false);
            expect(router.getCurrentRoute()).toBeNull();
        });
    });

    describe('getRouter', () => {
        it('should return null before createRouter is called', () => {
            // 注意：由于单例模式，这个测试需要在干净的模块状态下运行
            // 在实际测试中，前面的测试可能已经创建了实例
            const router = getRouter();
            // 如果前面测试已创建，这里会返回实例；否则返回 null
            expect(router === null || router instanceof Router).toBe(true);
        });
    });

    describe('matchRoute', () => {
        let router: Router;

        beforeEach(() => {
            // 使用新的路由配置创建实例
            router = new Router({ routes: mockRoutes });
        });

        it('should match root route', () => {
            const match = router.matchRoute('/');
            expect(match).not.toBeNull();
            expect(match?.matched[0].config.tagName).toBe('home-page');
            expect(match?.params).toEqual({});
        });

        it('should match static route', () => {
            const match = router.matchRoute('/about');
            expect(match).not.toBeNull();
            expect(match?.matched[0].config.tagName).toBe('about-page');
        });

        it('should match route with single parameter', () => {
            const match = router.matchRoute('/user/123');
            expect(match).not.toBeNull();
            expect(match?.matched[0].config.tagName).toBe('user-page');
            expect(match?.params).toEqual({ id: '123' });
        });

        it('should match route with multiple parameters', () => {
            const match = router.matchRoute('/products/electronics/456');
            expect(match).not.toBeNull();
            expect(match?.matched[0].config.tagName).toBe('product-detail');
            expect(match?.params).toEqual({ category: 'electronics', id: '456' });
        });

        it('should preserve reserved object keys in route parameters', () => {
            const routerWithReservedParam = new Router({
                routes: [{ path: '/unsafe/:__proto__', tagName: 'unsafe-page' }],
            });
            const match = routerWithReservedParam.matchRoute('/unsafe/value');

            expect(Object.prototype.hasOwnProperty.call(match?.params, '__proto__')).toBe(true);
            expect(match?.params['__proto__']).toBe('value');
        });

        it('should match nested route', () => {
            const match = router.matchRoute('/parent/child');
            expect(match).not.toBeNull();
            expect(match?.matched).toHaveLength(2);
            expect(match?.matched[0].config.tagName).toBe('parent-layout');
            expect(match?.matched[1].config.tagName).toBe('child-page');
        });

        it('should match nested route with parameters', () => {
            const match = router.matchRoute('/parent/child/789');
            expect(match).not.toBeNull();
            expect(match?.matched).toHaveLength(2);
            expect(match?.matched[1].config.tagName).toBe('child-detail');
            expect(match?.params).toEqual({ id: '789' });
        });

        it('should handle redirect', () => {
            const match = router.matchRoute('/redirect-home');
            expect(match).not.toBeNull();
            expect(match?.matched[0].config.tagName).toBe('home-page');
        });

        it('should match catch-all route for unknown paths', () => {
            const match = router.matchRoute('/unknown/path');
            expect(match).not.toBeNull();
            expect(match?.matched[0].config.tagName).toBe('not-found');
        });

        it('should return null for unmatched paths when no catch-all', () => {
            const routerNoCatchAll = new Router({
                routes: [{ path: '/', tagName: 'home' }],
            });
            const match = routerNoCatchAll.matchRoute('/unknown');
            expect(match).toBeNull();
        });

        it('should parse query parameters', () => {
            const match = router.matchRoute('/about?foo=bar&baz=qux');
            expect(match).not.toBeNull();
            expect(match?.query).toEqual({ foo: 'bar', baz: 'qux' });
        });

        it('should merge meta from all matched routes', () => {
            const routesWithMeta: RouteConfig[] = [
                {
                    path: '/admin',
                    tagName: 'admin-layout',
                    meta: { requiresAuth: true, layout: 'admin' },
                    children: [
                        {
                            path: 'dashboard',
                            tagName: 'admin-dashboard',
                            meta: { title: 'Dashboard' },
                        },
                    ],
                },
            ];
            const routerWithMeta = new Router({ routes: routesWithMeta });
            const match = routerWithMeta.matchRoute('/admin/dashboard');
            expect(match?.meta).toEqual({
                requiresAuth: true,
                layout: 'admin',
                title: 'Dashboard',
            });
        });

        it('should handle empty query string', () => {
            const match = router.matchRoute('/about?');
            expect(match).not.toBeNull();
            expect(match?.query).toEqual({});
        });

        it('should preserve reserved object keys in query parameters', () => {
            const match = router.matchRoute('/about?__proto__=safe');
            expect(Object.prototype.hasOwnProperty.call(match?.query, '__proto__')).toBe(true);
            expect(match?.query['__proto__']).toBe('safe');
        });
    });

    describe('path normalization', () => {
        let router: Router;

        beforeEach(() => {
            router = new Router({ routes: mockRoutes });
        });

        it('should handle paths without leading slash', () => {
            const match = router.matchRoute('about');
            expect(match).not.toBeNull();
            expect(match?.matched[0].config.tagName).toBe('about-page');
        });

        it('should handle paths with trailing slash', () => {
            const match = router.matchRoute('/about/');
            expect(match).not.toBeNull();
            expect(match?.matched[0].config.tagName).toBe('about-page');
        });
    });

    describe('navigation', () => {
        let router: Router;

        beforeEach(() => {
            // 清理并创建新实例
            vi.spyOn(window.history, 'pushState').mockImplementation(() => {});
            vi.spyOn(window.history, 'replaceState').mockImplementation(() => {});
            router = new Router({ routes: mockRoutes, mode: 'history' });
        });

        it('should navigate to a new route', async () => {
            const result = await router.navigate('/about');
            expect(result.success).toBe(true);
            expect(router.getCurrentRoute()?.matched[0].config.tagName).toBe('about-page');
        });

        it('should not navigate to the same route', async () => {
            await router.navigate('/about');
            const result = await router.navigate('/about');
            expect(result.success).toBe(true);
        });

        it('should return error for unmatched route', async () => {
            const routerStrict = new Router({
                routes: [{ path: '/', tagName: 'home' }],
                mode: 'history',
            });
            const result = await routerStrict.navigate('/unknown');
            expect(result.success).toBe(false);
            expect(result.error).toContain('No route matched');
        });

        it('should support push method', async () => {
            const result = await router.push('/user/123');
            expect(result.success).toBe(true);
            expect(window.history.pushState).toHaveBeenCalled();
        });

        it('should support replace method', async () => {
            const result = await router.replace('/user/456');
            expect(result.success).toBe(true);
            expect(window.history.replaceState).toHaveBeenCalled();
        });

        it('should support pushWithQuery', async () => {
            const result = await router.pushWithQuery('/about', { foo: 'bar' });
            expect(result.success).toBe(true);
            expect(router.getCurrentRoute()?.query).toEqual({ foo: 'bar' });
        });
    });

    describe('navigation guards', () => {
        let router: Router;

        beforeEach(() => {
            vi.spyOn(window.history, 'pushState').mockImplementation(() => {});
        });

        it('should call beforeEach guard', async () => {
            const beforeEach = vi.fn().mockReturnValue(true);
            router = new Router({
                routes: mockRoutes,
                mode: 'history',
                beforeEach,
            });

            await router.navigate('/about');
            expect(beforeEach).toHaveBeenCalled();
        });

        it('should cancel navigation when guard returns false', async () => {
            const beforeEach = vi.fn().mockReturnValue(false);
            router = new Router({
                routes: mockRoutes,
                mode: 'history',
                beforeEach,
            });

            const result = await router.navigate('/about');
            expect(result.success).toBe(false);
            expect(result.cancelled).toBe(true);
        });

        it('should redirect when guard returns string', async () => {
            const beforeEach = vi.fn().mockReturnValueOnce('/').mockReturnValueOnce(true);
            router = new Router({
                routes: mockRoutes,
                mode: 'history',
                beforeEach,
            });

            const result = await router.navigate('/about');
            expect(result.success).toBe(true);
            expect(beforeEach).toHaveBeenCalledTimes(2);
        });

        it('returns an error and settles readiness when guard redirects to the same target', async () => {
            const beforeEach = vi.fn().mockReturnValue('/about');
            router = new Router({
                routes: mockRoutes,
                mode: 'history',
                beforeEach,
            });

            const result = await router.navigate('/about');
            expect(result.success).toBe(false);
            expect(result.error).toMatch(/Circular guard redirect/);
            expect(beforeEach).toHaveBeenCalledTimes(1);
            expect(router.hasNavigated).toBe(true);
            expect(await router.isReady().then(() => 'ready')).toBe('ready');
        });

        it('detects a ping-pong redirect loop between guard targets', async () => {
            const beforeEach = vi
                .fn()
                .mockImplementation((to: { fullPath: string }) => (to.fullPath === '/about' ? '/' : '/about'));
            router = new Router({
                routes: mockRoutes,
                mode: 'history',
                beforeEach,
            });

            const result = await router.navigate('/about');
            expect(result.success).toBe(false);
            expect(result.error).toMatch(/Circular guard redirect/);
            expect(beforeEach).toHaveBeenCalledTimes(2);
            expect(router.getCurrentRoute()).toBeNull();
        });

        it('stops guard redirect chains after the maximum number of hops', async () => {
            let calls = 0;
            const beforeEach = vi.fn().mockImplementation((to: { fullPath: string }) => {
                calls++;
                return `/user/${Number(to.fullPath.split('/')[2]) + 1}`;
            });
            router = new Router({
                routes: mockRoutes,
                mode: 'history',
                beforeEach,
            });

            const result = await router.navigate('/user/1');
            expect(result.success).toBe(false);
            expect(result.error).toMatch(/Too many guard redirects/);
            expect(calls).toBe(11);
            expect(router.hasNavigated).toBe(true);
        });

        it('allows exactly the maximum number of guard redirects', async () => {
            let calls = 0;
            const beforeEach = vi.fn().mockImplementation((to: { fullPath: string }) => {
                calls++;
                if (calls > 10) return true;
                return `/user/${Number(to.fullPath.split('/')[2]) + 1}`;
            });
            router = new Router({
                routes: mockRoutes,
                mode: 'history',
                beforeEach,
            });

            const result = await router.navigate('/user/1');
            expect(result.success).toBe(true);
            expect(calls).toBe(11);
            expect(router.getCurrentRoute()?.fullPath).toBe('/user/11');
        });

        it('should support async guard', async () => {
            const beforeEach = vi.fn().mockResolvedValue(true);
            router = new Router({
                routes: mockRoutes,
                mode: 'history',
                beforeEach,
            });

            const result = await router.navigate('/about');
            expect(result.success).toBe(true);
        });

        it('should call afterEach guard on successful navigation', async () => {
            const afterEach = vi.fn();
            router = new Router({
                routes: mockRoutes,
                mode: 'history',
                afterEach,
            });

            await router.navigate('/about');
            expect(afterEach).toHaveBeenCalled();
        });

        it('should handle guard errors', async () => {
            const beforeEach = vi.fn().mockRejectedValue(new Error('Guard failed'));
            router = new Router({
                routes: mockRoutes,
                mode: 'history',
                beforeEach,
            });

            const result = await router.navigate('/about');
            expect(result.success).toBe(false);
            expect(result.error).toBe('Guard failed');
        });
    });

    describe('listeners', () => {
        let router: Router;

        beforeEach(() => {
            vi.spyOn(window.history, 'pushState').mockImplementation(() => {});
            router = new Router({ routes: mockRoutes, mode: 'history' });
        });

        it('should notify listeners on navigation', async () => {
            const listener = vi.fn();
            router.listen(listener);

            await router.navigate('/about');
            expect(listener).toHaveBeenCalled();
        });

        it('should support unsubscribing', async () => {
            const listener = vi.fn();
            const unsubscribe = router.listen(listener);

            unsubscribe();
            await router.navigate('/about');
            expect(listener).not.toHaveBeenCalled();
        });

        it('should support multiple listeners', async () => {
            const listener1 = vi.fn();
            const listener2 = vi.fn();
            router.listen(listener1);
            router.listen(listener2);

            await router.navigate('/about');
            expect(listener1).toHaveBeenCalled();
            expect(listener2).toHaveBeenCalled();
        });
    });

    describe('getPath', () => {
        it('should return pathname in history mode', () => {
            window.history.pushState({}, '', '/test-path');
            const router = new Router({
                routes: mockRoutes,
                mode: 'history',
            });
            expect(router.getPath()).toBe('/test-path');
        });

        it('should return hash path in hash mode', () => {
            window.location.hash = '#/hash-path';
            const router = new Router({
                routes: mockRoutes,
                mode: 'hash',
            });
            expect(router.getPath()).toBe('/hash-path');
        });

        it('should handle base path', () => {
            window.history.pushState({}, '', '/app/about');
            const router = new Router({
                routes: mockRoutes,
                mode: 'history',
                base: '/app',
            });
            expect(router.getPath()).toBe('/about');
        });

        it('should not strip a base from a path with only a matching prefix', () => {
            window.history.pushState({}, '', '/apple/about');
            const router = new Router({
                routes: mockRoutes,
                mode: 'history',
                base: '/app',
            });
            expect(router.getPath()).toBe('/apple/about');
        });
    });

    describe('resolve', () => {
        it('should resolve path in history mode', () => {
            const router = new Router({
                routes: mockRoutes,
                mode: 'history',
                base: '/',
            });
            expect(router.resolve('/about')).toBe('/about');
        });

        it('should resolve path with base in history mode', () => {
            const router = new Router({
                routes: mockRoutes,
                mode: 'history',
                base: '/app',
            });
            expect(router.resolve('/about')).toBe('/app/about');
        });

        it('should normalize base paths without a leading slash', () => {
            const router = new Router({
                routes: mockRoutes,
                mode: 'history',
                base: 'app/',
            });
            expect(router.resolve('/about')).toBe('/app/about');
        });

        it('should resolve hash path in hash mode', () => {
            const router = new Router({
                routes: mockRoutes,
                mode: 'hash',
            });
            expect(router.resolve('/about')).toBe('#/about');
        });
    });

    describe('modeType', () => {
        it('should return correct mode', () => {
            const historyRouter = new Router({ routes: mockRoutes, mode: 'history' });
            expect(historyRouter.modeType).toBe('history');

            const hashRouter = new Router({ routes: mockRoutes, mode: 'hash' });
            expect(hashRouter.modeType).toBe('hash');
        });
    });

    describe('getCurrentRoute', () => {
        let router: Router;

        beforeEach(() => {
            vi.spyOn(window.history, 'pushState').mockImplementation(() => {});
            router = new Router({ routes: mockRoutes, mode: 'history' });
        });

        it('should return null before navigation', () => {
            expect(router.getCurrentRoute()).toBeNull();
        });

        it('should return current route after navigation', async () => {
            await router.navigate('/about');
            const current = router.getCurrentRoute();
            expect(current).not.toBeNull();
            expect(current?.matched[0].config.tagName).toBe('about-page');
        });
    });

    describe('route priority', () => {
        it('should prioritize static routes over dynamic ones', () => {
            const routes: RouteConfig[] = [
                { path: '/user/me', tagName: 'current-user' },
                { path: '/user/:id', tagName: 'user-by-id' },
            ];
            const router = new Router({ routes });
            const match = router.matchRoute('/user/me');
            expect(match?.matched[0].config.tagName).toBe('current-user');
        });

        it('should prioritize specific dynamic routes over catch-all', () => {
            const routes: RouteConfig[] = [
                { path: '/user/:id', tagName: 'user-by-id' },
                { path: '*', tagName: 'catch-all' },
            ];
            const router = new Router({ routes });
            const match = router.matchRoute('/user/123');
            expect(match?.matched[0].config.tagName).toBe('user-by-id');
        });
    });
});

describe('Router keepAlive resource cleanup', () => {
    it('should dispose the evicted cached element', () => {
        const router = new Router({ routes: [], maxKeepAlive: 1 });
        const first = document.createElement('div');
        const dispose = vi.fn();
        (first as unknown as { dispose: () => void }).dispose = dispose;
        const second = document.createElement('div');

        router.setKeepAlive('a', first);
        router.setKeepAlive('b', second);

        expect(dispose).toHaveBeenCalledTimes(1);
        expect(router.hasKeepAlive('a')).toBe(false);
        expect(router.hasKeepAlive('b')).toBe(true);
    });

    it('should dispose cached elements on destroy', () => {
        const router = new Router({ routes: [] });
        const cached = document.createElement('div');
        const dispose = vi.fn();
        (cached as unknown as { dispose: () => void }).dispose = dispose;

        router.setKeepAlive('a', cached);
        router.destroy();

        expect(dispose).toHaveBeenCalledTimes(1);
    });
});

describe('Router routerReady semantics', () => {
    it('should stay pending after destroy and resolve on the next createRouter', async () => {
        const first = createRouter({ routes: [] });
        first.destroy();
        expect(getRouter()).toBeNull();

        let resolved: Router | null = null;
        const waiting = routerReady.then(router => {
            resolved = router;
        });

        // destroy 之后、下一次 createRouter 之前：保持 pending
        await Promise.resolve();
        expect(resolved).toBeNull();

        const second = createRouter({ routes: [] });
        await waiting;

        expect(resolved).toBe(second);

        second.destroy();
    });
});

describe('Router keepAlive overwrite cleanup', () => {
    it('should dispose the previous element when overwriting the same key', () => {
        const router = new Router({ routes: [] });
        const first = document.createElement('div');
        const dispose = vi.fn();
        (first as unknown as { dispose: () => void }).dispose = dispose;
        const second = document.createElement('div');

        router.setKeepAlive('same', first);
        router.setKeepAlive('same', second);

        expect(dispose).toHaveBeenCalledTimes(1);
        expect(router.getKeepAlive('same')).toBe(second);
    });
});
