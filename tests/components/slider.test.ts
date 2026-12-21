import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, beforeEach, vi } from 'vitest';

import '../../src/components/elements/slider';

const tick = () => new Promise<void>(r => setTimeout(r, 20));

function createSlider(attrs: Record<string, string> = {}) {
    const el = document.createElement('solely-slider') as any;
    for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, v);
    }
    document.body.appendChild(el);
    return el as any;
}

const rail = (el: any): HTMLElement => el.shadowRoot.querySelector('.slider__rail');
const handles = (el: any): HTMLElement[] => Array.from(el.shadowRoot.querySelectorAll('.slider__handle'));

function mockRailRect(el: any, width = 200, height = 20) {
    rail(el).getBoundingClientRect = () =>
        ({ left: 0, top: 0, right: width, bottom: height, width, height, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
}

const keydown = (target: Element, key: string) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }));

describe('solely-slider P1 补齐', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    it('should render two handles and a spanning track in range mode', async () => {
        const el = createSlider({ range: '' });
        await tick();
        expect(handles(el).length).toBe(2);
        expect(el.value).toEqual([0, 0]);

        el.value = [20, 80];
        await tick();

        expect(el.value).toEqual([20, 80]);
        const track = el.shadowRoot.querySelector('.slider__track') as HTMLElement;
        expect(track.style.left).toBe('20%');
        expect(track.style.width).toBe('60%');
        // 轨道在 range 模式下作为 group，不再是单个 slider
        expect(rail(el).getAttribute('role')).toBe('group');
        expect(handles(el)[0].getAttribute('role')).toBe('slider');
    });

    it('should normalize out-of-order and out-of-bounds range values', async () => {
        const el = createSlider({ range: '', min: '10', max: '50' });
        await tick();
        el.value = [70, 5];
        await tick();
        expect(el.value).toEqual([10, 50]);
    });

    it('should move each handle with keyboard and respect ordering', async () => {
        const el = createSlider({ range: '' });
        await tick();
        el.value = [30, 70];
        await tick();

        keydown(handles(el)[0], 'ArrowRight');
        await tick();
        expect(el.value).toEqual([31, 70]);

        keydown(handles(el)[1], 'ArrowLeft');
        await tick();
        expect(el.value).toEqual([31, 69]);

        // 起始滑块不能越过结束滑块
        handles(el)[0].focus();
        el.value = [69, 69];
        await tick();
        keydown(el.shadowRoot.querySelector('.slider__handle[data-index="0"]'), 'End');
        await tick();
        expect(el.value).toEqual([69, 69]);
    });

    it('step 网格从 min 起算，而不是从 0 起算', async () => {
        const el = createSlider({ min: '10', max: '40', step: '3', value: '10' });
        await tick();

        keydown(rail(el), 'ArrowRight');
        await tick();
        expect(el.value).toBe(13);

        keydown(rail(el), 'ArrowRight');
        await tick();
        expect(el.value).toBe(16);

        keydown(rail(el), 'ArrowLeft');
        await tick();
        expect(el.value).toBe(13);
    });

    it('should drag the nearest handle when clicking the rail', async () => {
        const el = createSlider({ range: '' });
        await tick();
        el.value = [20, 80];
        await tick();
        mockRailRect(el, 200);

        // 40px 处在 20% 附近，应命中起始滑块
        rail(el).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true, clientX: 40 }));
        await tick();
        expect(el.value[0]).toBeGreaterThanOrEqual(18);
        expect(el.value[0]).toBeLessThanOrEqual(22);
        expect(el.value[1]).toBe(80);

        // 拖到 90%：起始滑块被钳制在结束值，不会交叉
        document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 180 }));
        await tick();
        expect(el.value[0]).toBe(80);
        expect(el.value[1]).toBe(80);

        document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });

    it('should format tooltip and aria-valuetext with tooltipFormatter', async () => {
        const el = createSlider({ range: '' });
        await tick();
        el.value = [20, 80];
        el.tooltipFormatter = (value: number) => `${value}%`;
        await tick();

        const tooltips = [...el.shadowRoot.querySelectorAll('.slider__tooltip')].map((t: any) => t.textContent);
        expect(tooltips).toEqual(['20%', '80%']);
        // range 模式：轨道是分组容器，不承载数值语义
        expect(rail(el).getAttribute('aria-valuetext')).toBeNull();
        expect(rail(el).getAttribute('aria-label')).toBe('范围选择');
        expect(handles(el)[0].getAttribute('aria-valuetext')).toBe('20%');
        expect(handles(el)[1].getAttribute('aria-valuenow')).toBe('80');
        expect(handles(el)[0].getAttribute('aria-valuenow')).toBe('20');
    });

    it('should support object marks with custom label and style', async () => {
        const el = createSlider({
            marks: '',
            'marks-data': JSON.stringify({
                '0': { label: '0°', style: 'color: red;' },
                '50': '50',
            }),
        });
        await tick();

        const labels = [...el.shadowRoot.querySelectorAll('.slider__mark-label')] as HTMLElement[];
        expect(labels.map(label => label.textContent)).toEqual(['0°', '50']);
        expect(labels[0].style.color).toBe('red');
    });

    it('should keep single-value slider behavior and aria-valuenow on rail', async () => {
        const el = createSlider({ value: '40' });
        await tick();
        expect(el.value).toBe(40);
        expect(handles(el).length).toBe(1);
        expect(rail(el).getAttribute('role')).toBe('slider');
        expect(rail(el).getAttribute('aria-valuenow')).toBe('40');
        expect(rail(el).getAttribute('aria-label')).toBe('滑动输入条');
        // 单滑块模式：手柄只是视觉元素，不重复 slider 语义，也不进 Tab 序列
        expect(handles(el)[0].getAttribute('role')).toBe('presentation');
        expect(handles(el)[0].getAttribute('aria-valuenow')).toBeNull();
        expect(handles(el)[0].getAttribute('tabindex')).toBe('-1');
        expect(el.shadowRoot.querySelector('.slider__track')!.getAttribute('style')).toContain('width: 40%');
    });

    it('should accept marksData as an object property', async () => {
        const el = createSlider({ marks: '' });
        await tick();
        el.marksData = {
            25: '25%',
            75: {
                label: '75%',
                style: 'color: blue;',
                dotStyle: 'border-color: rgb(255, 0, 0);',
                tooltip: '75% 提示',
            },
        };
        el.refresh();
        await tick();

        const labels = [...el.shadowRoot.querySelectorAll('.slider__mark-label')] as HTMLElement[];
        expect(labels.map(label => label.textContent)).toEqual(['25%', '75%']);
        expect(labels[1].style.color).toBe('blue');

        const dots = [...el.shadowRoot.querySelectorAll('.slider__mark-dot')] as HTMLElement[];
        expect(dots[0].getAttribute('style')).toBeFalsy();
        expect(dots[1].style.borderColor).toBe('rgb(255, 0, 0)');

        const tips = [...el.shadowRoot.querySelectorAll('.slider__mark-tooltip')] as HTMLElement[];
        expect(tips.map(tip => tip.textContent)).toEqual(['75% 提示']);
    });

    it('should remove disabled sliders from tab order', async () => {
        const single = createSlider({ value: '40', disabled: '' });
        await tick();
        expect(rail(single).getAttribute('tabindex')).toBe('-1');
        expect(handles(single)[0].getAttribute('tabindex')).toBe('-1');

        document.body.innerHTML = '';
        const range = createSlider({ range: '', disabled: '' });
        await tick();
        expect(rail(range).getAttribute('tabindex')).toBe('-1');
        expect(handles(range).map(handle => handle.getAttribute('tabindex'))).toEqual(['-1', '-1']);
    });

    it('should keep the initial value when disabled comes before value', async () => {
        // 属性顺序：disabled 先同步会把自定义 value setter 拦住，必须区分框架同步与用户赋值
        const el = createSlider({ disabled: '', value: '50' });
        await tick();
        expect(el.value).toBe(50);
        expect(rail(el).getAttribute('aria-valuenow')).toBe('50');
        expect(handles(el)[0].style.left).toBe('50%');
    });

    it('should dispatch change once only when drag actually changes the value', async () => {
        const el = createSlider({ value: '40' });
        await tick();
        mockRailRect(el, 200);
        const onChange = vi.fn();
        el.addEventListener('change', onChange);

        // 按下即松开：落在当前值上，不应派发空 change
        rail(el).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true, clientX: 80 }));
        document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        await tick();
        expect(el.value).toBe(40);
        expect(onChange).not.toHaveBeenCalled();

        // 真正拖动后松手：只派发一次
        rail(el).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true, clientX: 80 }));
        document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 120 }));
        document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        await tick();
        expect(el.value).toBe(60);
        expect(onChange).toHaveBeenCalledTimes(1);
    });
});

describe('solely-slider 默认值', () => {
    it('未设置时 property 读回文档默认值', async () => {
        const el = createSlider();
        await tick();

        expect(el.min).toBe(0);
        expect(el.max).toBe(100);
        expect(el.step).toBe(1);
        expect(el.value).toBe(0);
        expect(el.hasAttribute('min')).toBe(false);
        expect(el.hasAttribute('value')).toBe(false);
    });

    it('range 模式下 value 默认为 [min, min]', async () => {
        const el = createSlider({ range: '', min: '10' });
        await tick();

        expect(el.min).toBe(10);
        expect(el.value).toEqual([10, 10]);
    });

    it('显式设置后 property 读回设置值', async () => {
        const el = createSlider({ min: '5', max: '50', step: '5', value: '20' });
        await tick();

        expect(el.min).toBe(5);
        expect(el.max).toBe(50);
        expect(el.step).toBe(5);
        expect(el.value).toBe(20);
    });

    it('removeAttribute 后回退到默认值', async () => {
        const el = createSlider({ min: '5', max: '50', step: '5', value: '20' });
        await tick();

        el.removeAttribute('min');
        el.removeAttribute('max');
        el.removeAttribute('step');
        el.removeAttribute('value');
        await tick();

        expect(el.min).toBe(0);
        expect(el.max).toBe(100);
        expect(el.step).toBe(1);
        expect(el.value).toBe(0);
    });

    it('range 双柄同值时点击轨道可拖动结束滑块并派发 input', async () => {
        const el = createSlider({ range: '' });
        await tick();
        expect(el.value).toEqual([0, 0]);
        mockRailRect(el, 200);

        const onInput = vi.fn();
        el.addEventListener('input', onInput);

        rail(el).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true, clientX: 100 }));
        await tick();

        expect(onInput).toHaveBeenCalledTimes(1);
        expect(el.value).toEqual([0, 50]);
        document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        await tick();
        expect(el.value).toEqual([0, 50]);
    });
});

const sliderCss = () =>
    readFileSync(resolve(process.cwd(), 'src/components/elements/slider/style.css'), 'utf-8').replace(/\s+/g, ' ');

describe('slider 三段轨道与双柄配色定制', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    it('range 渲染三段轨道并暴露 track-before / track / track-after 与双柄 part', async () => {
        const el = createSlider({ range: '' });
        await tick();
        el.value = [20, 80];
        await tick();

        const before = el.shadowRoot.querySelector('.slider__track-before') as HTMLElement;
        const track = el.shadowRoot.querySelector('.slider__track') as HTMLElement;
        const after = el.shadowRoot.querySelector('.slider__track-after') as HTMLElement;

        expect(before.getAttribute('part')).toBe('track-before');
        expect(track.getAttribute('part')).toBe('track');
        expect(after.getAttribute('part')).toBe('track-after');

        expect(before.getAttribute('style')).toContain('width: 20%');
        expect(track.getAttribute('style')).toContain('left: 20%');
        expect(track.getAttribute('style')).toContain('width: 60%');
        expect(after.getAttribute('style')).toContain('left: 80%');
        expect(after.getAttribute('style')).toContain('width: 20%');

        expect(handles(el)[0].getAttribute('part')).toBe('handle handle-start');
        expect(handles(el)[1].getAttribute('part')).toBe('handle handle-end');
        expect(handles(el)[0].classList.contains('slider__handle--start')).toBe(true);
        expect(handles(el)[1].classList.contains('slider__handle--end')).toBe(true);
    });

    it('单滑块只保留 rail + track，不渲染 range 两段', async () => {
        const el = createSlider({ value: '40' });
        await tick();
        expect(el.shadowRoot.querySelector('.slider__track-before')).toBeNull();
        expect(el.shadowRoot.querySelector('.slider__track-after')).toBeNull();
        expect((el.shadowRoot.querySelector('.slider__track') as HTMLElement).getAttribute('style')).toContain(
            'width: 40%',
        );
        expect(handles(el)[0].getAttribute('part')).toBe('handle');
    });

    it('样式暴露三段轨道、双柄独立配色、几何尺寸与焦点 tooltip 变量/规则', () => {
        const css = sliderCss();
        expect(css).toContain('--slider-rail-bg');
        expect(css).toContain('--slider-track-bg');
        expect(css).toContain('--slider-track-before-bg');
        expect(css).toContain('--slider-track-after-bg');
        expect(css).toContain('--slider-handle-start-bg');
        expect(css).toContain('--slider-handle-end-border');
        expect(css).toContain('--slider-tooltip-bg');
        expect(css).toContain('--slider-tooltip-color');
        expect(css).toContain('--slider-focus-ring-color');
        expect(css).toContain('--slider-mark-active-color');
        expect(css).toContain('--slider-mark-tooltip-bg');
        expect(css).toContain('--slider-mark-tooltip-color');
        expect(css).toContain('.slider--reverse:not(.slider--vertical) .slider__mark--min .slider__mark-tooltip');
        expect(css).toContain('--slider-rail-size');
        expect(css).toContain('--slider-handle-size');
        expect(css).toContain('--slider-vertical-height');
        expect(css).toContain('.slider__handle:focus-visible .slider__tooltip');
        expect(css).toContain(
            '.slider--vertical .slider__handle { left: calc((var(--slider-handle-size) + var(--slider-rail-size)) / 2);',
        );
    });
});

describe('slider 反向与 RTL', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    it('reverse 镜像轨道/手柄位置并反转左右方向键语义', async () => {
        const el = createSlider({ value: '30', reverse: '' });
        await tick();

        expect((el.shadowRoot.querySelector('.slider') as HTMLElement).classList.contains('slider--reverse')).toBe(
            true,
        );
        expect(handles(el)[0].style.left).toBe('70%');
        expect((el.shadowRoot.querySelector('.slider__track') as HTMLElement).getAttribute('style')).toContain(
            'width: 30%',
        );

        keydown(rail(el), 'ArrowRight');
        await tick();
        expect(el.value).toBe(29);

        keydown(rail(el), 'ArrowLeft');
        await tick();
        expect(el.value).toBe(30);
    });

    it('dir="rtl" 自动反转 range 三段布局与拖拽取值', async () => {
        const wrapper = document.createElement('div');
        wrapper.setAttribute('dir', 'rtl');
        document.body.appendChild(wrapper);
        const el = document.createElement('solely-slider') as any;
        el.setAttribute('range', '');
        wrapper.appendChild(el);
        await tick();

        el.value = [20, 80];
        await tick();

        const before = el.shadowRoot.querySelector('.slider__track-before') as HTMLElement;
        const after = el.shadowRoot.querySelector('.slider__track-after') as HTMLElement;
        expect(before.getAttribute('style')).toContain('left: 80%');
        expect(before.getAttribute('style')).toContain('width: 20%');
        expect(after.getAttribute('style')).toContain('left: 0');
        expect(after.getAttribute('style')).toContain('width: 20%');

        mockRailRect(el, 200);
        // 视觉 25% → 数值空间 75%，更接近结束手柄（80）
        rail(el).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true, clientX: 50 }));
        await tick();
        expect(el.value).toEqual([20, 75]);
        document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
});

describe('slider 键盘增强与 range 整体平移', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    it('PageUp / PageDown 按 10 倍步长调整', async () => {
        const el = createSlider({ value: '40', step: '5' });
        await tick();
        keydown(rail(el), 'PageUp');
        await tick();
        expect(el.value).toBe(90);

        keydown(rail(el), 'PageDown');
        await tick();
        expect(el.value).toBe(40);
    });

    it('range 拖动中间已选轨道整体平移并保持间距，松手派发一次 change', async () => {
        const el = createSlider({ range: '' });
        await tick();
        el.value = [20, 60];
        await tick();
        mockRailRect(el, 200);

        const inputSpy = vi.fn();
        const changeSpy = vi.fn();
        el.addEventListener('input', inputSpy);
        el.addEventListener('change', changeSpy);

        const track = el.shadowRoot.querySelector('.slider__track') as HTMLElement;
        track.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true, clientX: 60 }));
        document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 100 }));
        await tick();

        expect(el.value).toEqual([40, 80]);
        expect(inputSpy).toHaveBeenCalled();
        document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        await tick();
        expect(el.value).toEqual([40, 80]);
        expect(changeSpy).toHaveBeenCalledTimes(1);
    });
});

describe('slider 刻度增强', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    it('marksData 非空时无需 marks 也渲染刻度', async () => {
        const el = createSlider({ 'marks-data': JSON.stringify({ 25: '25', 75: '75' }) });
        await tick();
        const labels = [...el.shadowRoot.querySelectorAll('.slider__mark-label')] as HTMLElement[];
        expect(labels.map(label => label.textContent)).toEqual(['25', '75']);
    });

    it('点击刻度跳转到对应值并派发 input / change（range 移动最近手柄）', async () => {
        const el = createSlider({
            value: '10',
            marks: '',
            'marks-data': JSON.stringify({ 0: '0', 50: '50', 100: '100' }),
        });
        await tick();
        const inputSpy = vi.fn();
        const changeSpy = vi.fn();
        el.addEventListener('input', inputSpy);
        el.addEventListener('change', changeSpy);

        const marks = [...el.shadowRoot.querySelectorAll('.slider__mark')] as HTMLElement[];
        marks[1].dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
        await tick();
        expect(el.value).toBe(50);
        expect(inputSpy).toHaveBeenCalledTimes(1);
        expect(changeSpy).toHaveBeenCalledTimes(1);

        // range 模式：点 80 更接近结束手柄（50），移动结束手柄
        const rangeEl = createSlider({
            range: '',
            marks: '',
            'marks-data': JSON.stringify({ 0: '0', 50: '50', 80: '80', 100: '100' }),
        });
        await tick();
        rangeEl.value = [20, 50];
        await tick();
        const rangeMarks = [...rangeEl.shadowRoot.querySelectorAll('.slider__mark')] as HTMLElement[];
        rangeMarks[2].dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
        await tick();
        expect(rangeEl.value).toEqual([20, 80]);
    });

    it('step="marks" 吸附到最近刻度', async () => {
        const el = createSlider({
            value: '20',
            step: 'marks',
            'marks-data': JSON.stringify({ 0: '0', 30: '30', 70: '70', 100: '100' }),
        });
        await tick();
        expect(el.step).toBe('marks');

        mockRailRect(el, 200);
        rail(el).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true, clientX: 120 }));
        await tick();
        // 60% 最近刻度为 70
        expect(el.value).toBe(70);
        document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });

    it('step="marks" 单滑块键盘按相邻刻度跳转（含 PageUp/PageDown、Home/End）', async () => {
        const el = createSlider({
            value: '30',
            step: 'marks',
            'marks-data': JSON.stringify({ 0: '0', 30: '30', 70: '70', 100: '100' }),
        });
        await tick();

        keydown(rail(el), 'ArrowRight');
        await tick();
        expect(el.value).toBe(70);

        keydown(rail(el), 'ArrowRight');
        await tick();
        expect(el.value).toBe(100);

        // 已在末尾刻度：继续向右无变化
        keydown(rail(el), 'ArrowRight');
        await tick();
        expect(el.value).toBe(100);

        keydown(rail(el), 'ArrowLeft');
        await tick();
        expect(el.value).toBe(70);

        keydown(rail(el), 'PageDown');
        await tick();
        expect(el.value).toBe(0);

        keydown(rail(el), 'End');
        await tick();
        expect(el.value).toBe(100);

        keydown(rail(el), 'Home');
        await tick();
        expect(el.value).toBe(0);
    });

    it('step="marks" range 手柄键盘按相邻刻度跳转且不越过另一手柄', async () => {
        const el = createSlider({
            range: '',
            step: 'marks',
            'marks-data': JSON.stringify({ 0: '0', 30: '30', 50: '50', 70: '70', 100: '100' }),
        });
        await tick();
        el.value = [30, 70];
        await tick();

        keydown(handles(el)[0], 'ArrowRight');
        await tick();
        expect(el.value).toEqual([50, 70]);

        // 结束手柄向左到起始手柄位置，不越过 50
        keydown(handles(el)[1], 'ArrowLeft');
        await tick();
        expect(el.value).toEqual([50, 50]);

        // 起始手柄继续向左仍可独立移动
        keydown(handles(el)[0], 'ArrowLeft');
        await tick();
        expect(el.value).toEqual([30, 50]);

        // 起始手柄向右不会越过结束手柄 50
        keydown(handles(el)[0], 'ArrowRight');
        await tick();
        expect(el.value).toEqual([50, 50]);
    });

    it('step="marks" 在反向模式下 ArrowRight 跳到更小刻度', async () => {
        const el = createSlider({
            value: '70',
            step: 'marks',
            reverse: '',
            'marks-data': JSON.stringify({ 0: '0', 30: '30', 70: '70', 100: '100' }),
        });
        await tick();

        keydown(rail(el), 'ArrowRight');
        await tick();
        expect(el.value).toBe(30);

        keydown(rail(el), 'ArrowLeft');
        await tick();
        expect(el.value).toBe(70);
    });

    it('step="marks" 当前值不在刻度上时，该方向无刻度保持不动', async () => {
        const el = createSlider({
            value: '20',
            step: 'marks',
            'marks-data': JSON.stringify({ 30: '30', 70: '70', 100: '100' }),
        });
        await tick();
        const onChange = vi.fn();
        el.addEventListener('change', onChange);

        // 20 左侧没有刻度：ArrowLeft 不应反向跳到 30
        keydown(rail(el), 'ArrowLeft');
        await tick();
        expect(el.value).toBe(20);
        expect(onChange).not.toHaveBeenCalled();

        // 向右最早的刻度是 30
        keydown(rail(el), 'ArrowRight');
        await tick();
        expect(el.value).toBe(30);
    });

    it('首尾刻度获得 min / max 对齐类', async () => {
        const el = createSlider({ marks: '', 'marks-data': JSON.stringify({ 0: '0', 50: '50', 100: '100' }) });
        await tick();
        const marks = [...el.shadowRoot.querySelectorAll('.slider__mark')] as HTMLElement[];
        expect(marks[0].classList.contains('slider__mark--min')).toBe(true);
        expect(marks[1].classList.contains('slider__mark--min')).toBe(false);
        expect(marks[2].classList.contains('slider__mark--max')).toBe(true);
    });
});

describe('slider 无障碍与 Tooltip 增强', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    it('range 双柄提供默认与自定义 aria-label', async () => {
        const el = createSlider({ range: '' });
        await tick();
        el.value = [20, 80];
        await tick();
        expect(handles(el)[0].getAttribute('aria-label')).toBe('起始值');
        expect(handles(el)[1].getAttribute('aria-label')).toBe('结束值');

        el.startAriaLabel = '最低温度';
        el.endAriaLabel = '最高温度';
        await tick();
        expect(handles(el)[0].getAttribute('aria-label')).toBe('最低温度');
        expect(handles(el)[1].getAttribute('aria-label')).toBe('最高温度');
    });

    it('tooltipFormatter 支持返回 DOM 节点', async () => {
        const el = createSlider({ value: '40' });
        await tick();
        el.tooltipFormatter = (value: number) => {
            const strong = document.createElement('strong');
            strong.textContent = `值:${value}`;
            return strong;
        };
        el.refresh();
        await tick();

        const tooltip = el.shadowRoot.querySelector('.slider__tooltip') as HTMLElement;
        expect(tooltip.querySelector('strong')?.textContent).toBe('值:40');
        expect(rail(el).getAttribute('aria-valuetext')).toBe('值:40');
    });
});

describe('slider 表单关联', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    it('formAssociated 标记与校验 API 可用', async () => {
        const ctor = customElements.get('solely-slider') as any;
        expect(ctor.formAssociated).toBe(true);
        const el = createSlider();
        await tick();
        expect(el.willValidate).toBe(true);
        expect(el.checkValidity()).toBe(true);
        expect(typeof el.setCustomValidity).toBe('function');
        expect(el.validity.valid).toBe(true);
    });

    it('formResetCallback 回到 default-value 并派发 source=reset', async () => {
        const form = document.createElement('form');
        const el = document.createElement('solely-slider') as any;
        el.setAttribute('name', 'volume');
        el.setAttribute('value', '20');
        el.setAttribute('default-value', '50');
        form.appendChild(el);
        document.body.appendChild(form);
        await tick();

        const onChange = vi.fn();
        el.addEventListener('change', onChange);
        el.setValue(80);
        await tick();
        onChange.mockClear();

        el.formResetCallback();
        await tick();

        expect(el.value).toBe(50);
        expect(onChange).toHaveBeenCalledTimes(1);
        expect((onChange.mock.calls[0][0] as CustomEvent).detail).toMatchObject({
            name: 'volume',
            value: 50,
            previousValue: 80,
            source: 'reset',
        });
    });

    it('range 模式 defaultValue 支持数组并重置回区间', async () => {
        const el = document.createElement('solely-slider') as any;
        el.setAttribute('range', '');
        el.setAttribute('name', 'price');
        el.setAttribute('default-value', '[10,90]');
        document.body.appendChild(el);
        await tick();

        el.value = [20, 60];
        await tick();
        const onChange = vi.fn();
        el.addEventListener('change', onChange);

        el.formResetCallback();
        await tick();

        expect(el.value).toEqual([10, 90]);
        expect((onChange.mock.calls[0][0] as CustomEvent).detail).toMatchObject({
            name: 'price',
            value: ['10', '90'],
            previousValue: ['20', '60'],
            source: 'reset',
        });
    });

    it('property 写入 defaultValue 更新重置目标', async () => {
        const el = createSlider({ value: '20' });
        await tick();
        el.defaultValue = '70';
        el.setValue(30);
        await tick();
        el.formResetCallback();
        await tick();
        expect(el.value).toBe(70);
    });

    it('formDisabledCallback 阻止交互并移除 Tab 停点，解除后恢复', async () => {
        const el = createSlider({ value: '30' });
        await tick();
        mockRailRect(el, 200);
        expect(rail(el).getAttribute('tabindex')).toBe('0');

        el.formDisabledCallback(true);
        await tick();
        expect(rail(el).getAttribute('tabindex')).toBe('-1');
        expect((el.shadowRoot.querySelector('.slider') as HTMLElement).classList.contains('is-disabled')).toBe(true);

        rail(el).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true, clientX: 160 }));
        await tick();
        expect(el.value).toBe(30);

        el.formDisabledCallback(false);
        await tick();
        expect(rail(el).getAttribute('tabindex')).toBe('0');
        expect((el.shadowRoot.querySelector('.slider') as HTMLElement).classList.contains('is-disabled')).toBe(false);
    });

    it('range defaultValue 支持逗号分隔字符串', async () => {
        const form = document.createElement('form');
        const el = document.createElement('solely-slider') as any;
        el.setAttribute('range', '');
        el.setAttribute('name', 'price');
        el.setAttribute('default-value', '30,70');
        form.appendChild(el);
        document.body.appendChild(form);
        await tick();

        el.value = [10, 20];
        await tick();
        el.formResetCallback();
        await tick();

        expect(el.value).toEqual([30, 70]);
    });

    it('表单关联回调、validationMessage 与 reportValidity 代理可调用', async () => {
        const form = document.createElement('form');
        const el = document.createElement('solely-slider') as any;
        el.setAttribute('value', '30');
        form.appendChild(el);
        document.body.appendChild(form);
        await tick();

        expect(() => el.formAssociatedCallback()).not.toThrow();
        expect(typeof el.validationMessage).toBe('string');
        expect(el.reportValidity()).toBe(true);
        expect(() => el.setCustomValidity('自定义错误')).not.toThrow();
        expect(() => el.setCustomValidity('')).not.toThrow();
    });
});

describe('slider 覆盖率补齐：垂直 / 触摸 / 键盘分支', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    const touchEvent = (type: 'touchstart' | 'touchmove' | 'touchend', x: number, y = 0) => {
        const event = new Event(type, { bubbles: true, composed: true, cancelable: true });
        Object.defineProperty(event, 'touches', {
            value: type === 'touchend' ? [] : [{ clientX: x, clientY: y }],
        });
        return event;
    };

    it('垂直 range 三段轨道按 bottom / height 计算样式', async () => {
        const el = createSlider({ range: '', vertical: '' });
        await tick();
        el.value = [20, 80];
        await tick();

        expect((el.shadowRoot.querySelector('.slider__track') as HTMLElement).getAttribute('style')).toContain(
            'bottom: 20%; height: 60%',
        );
        expect((el.shadowRoot.querySelector('.slider__track-before') as HTMLElement).getAttribute('style')).toContain(
            'bottom: 0px; height: 20%',
        );
        expect((el.shadowRoot.querySelector('.slider__track-after') as HTMLElement).getAttribute('style')).toContain(
            'bottom: 80%; height: 20%',
        );
    });

    it('刻度 mousedown 阻止冒泡且不触发轨道拖动', async () => {
        const el = createSlider({
            value: '10',
            marks: '',
            'marks-data': JSON.stringify({ 50: '50' }),
        });
        await tick();
        mockRailRect(el, 200);
        const mark = el.shadowRoot.querySelector('.slider__mark') as HTMLElement;
        const event = new MouseEvent('mousedown', {
            bubbles: true,
            composed: true,
            cancelable: true,
            clientX: 100,
        });
        const stopSpy = vi.spyOn(event, 'stopPropagation');
        mark.dispatchEvent(event);
        await tick();

        expect(stopSpy).toHaveBeenCalled();
        expect(el.value).toBe(10);
    });

    it('step="marks" 单值支持 ArrowUp / ArrowDown / PageUp 与未知按键', async () => {
        const el = createSlider({
            value: '30',
            step: 'marks',
            'marks-data': JSON.stringify({ 0: '0', 30: '30', 70: '70', 100: '100' }),
        });
        await tick();

        keydown(rail(el), 'ArrowUp');
        await tick();
        expect(el.value).toBe(70);

        keydown(rail(el), 'ArrowDown');
        await tick();
        expect(el.value).toBe(30);

        keydown(rail(el), 'PageUp');
        await tick();
        expect(el.value).toBe(100);

        keydown(rail(el), 'Enter');
        await tick();
        expect(el.value).toBe(100);
    });

    it('step="marks" range 支持上下键、翻页、首尾与未知按键', async () => {
        const el = createSlider({
            range: '',
            step: 'marks',
            'marks-data': JSON.stringify({ 0: '0', 30: '30', 50: '50', 70: '70', 100: '100' }),
        });
        await tick();

        el.value = [50, 70];
        await tick();
        keydown(handles(el)[0], 'ArrowUp');
        await tick();
        expect(el.value).toEqual([70, 70]);

        el.value = [30, 70];
        await tick();
        keydown(handles(el)[0], 'ArrowDown');
        await tick();
        expect(el.value).toEqual([0, 70]);

        el.value = [30, 70];
        await tick();
        keydown(handles(el)[0], 'PageUp');
        await tick();
        expect(el.value).toEqual([70, 70]);

        el.value = [50, 70];
        await tick();
        keydown(handles(el)[1], 'PageDown');
        await tick();
        expect(el.value).toEqual([50, 50]);

        el.value = [30, 70];
        await tick();
        keydown(handles(el)[1], 'Home');
        await tick();
        expect(el.value).toEqual([30, 30]);

        el.value = [30, 70];
        await tick();
        keydown(handles(el)[1], 'End');
        await tick();
        expect(el.value).toEqual([30, 100]);

        keydown(handles(el)[1], 'Enter');
        await tick();
        expect(el.value).toEqual([30, 100]);
    });

    it('range 普通模式键盘支持上下键、PageUp / PageDown 与未知按键', async () => {
        const el = createSlider({ range: '', step: '5' });
        await tick();
        el.value = [20, 80];
        await tick();

        keydown(handles(el)[0], 'ArrowUp');
        await tick();
        expect(el.value).toEqual([25, 80]);

        keydown(handles(el)[0], 'ArrowDown');
        await tick();
        expect(el.value).toEqual([20, 80]);

        keydown(handles(el)[1], 'PageUp');
        await tick();
        expect(el.value).toEqual([20, 100]);

        keydown(handles(el)[1], 'PageDown');
        await tick();
        expect(el.value).toEqual([20, 50]);

        keydown(handles(el)[0], 'Enter');
        await tick();
        expect(el.value).toEqual([20, 50]);
    });

    it('触摸拖动轨道更新单滑块值并派发一次 change', async () => {
        const el = createSlider({ value: '20' });
        await tick();
        mockRailRect(el, 200);
        const changeSpy = vi.fn();
        el.addEventListener('change', changeSpy);

        rail(el).dispatchEvent(touchEvent('touchstart', 100));
        await tick();
        expect(el.value).toBe(50);

        document.dispatchEvent(touchEvent('touchmove', 150));
        await tick();
        expect(el.value).toBe(75);

        document.dispatchEvent(touchEvent('touchend', 0));
        await tick();
        expect(changeSpy).toHaveBeenCalledTimes(1);
    });

    it('触摸拖动 range 中间轨道整体平移', async () => {
        const el = createSlider({ range: '' });
        await tick();
        el.value = [20, 60];
        await tick();
        mockRailRect(el, 200);

        const track = el.shadowRoot.querySelector('.slider__track') as HTMLElement;
        track.dispatchEvent(touchEvent('touchstart', 60));
        await tick();
        document.dispatchEvent(touchEvent('touchmove', 100));
        await tick();
        expect(el.value).toEqual([40, 80]);

        document.dispatchEvent(touchEvent('touchend', 0));
        await tick();
        expect(el.value).toEqual([40, 80]);
    });
});
