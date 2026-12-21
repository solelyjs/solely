/**
 * Solely Slider 组件
 * 滑动输入条组件，用于在范围内选择数值
 */

import { BaseElement, CustomElement } from '../../../runtime/component';
import { parseBooleanAttribute } from '../../../shared/boolean';
import {
    checkFormValidity,
    effectiveDisabled,
    formValidity,
    formValidationMessage,
    handleFormAssociatedCallback,
    handleFormDisabledCallback,
    handleFormResetCallback,
    initFormAssociation,
    reportFormValidity,
    setCustomValidity as setControlCustomValidity,
    setFormDefault,
    syncAria,
    syncFormValue,
    syncValidity,
    type ChangeSource,
    type FormAdapter,
} from '../../../shared/form-associated';
import type { SliderProps, SliderStep, SliderTooltipFormatter, SliderValue } from './types';
import styles from './style.css?inline';
import template from './index.html?solely';

/** manifest default 工厂的宿主能力（value 默认值依赖 range / min） */
interface SliderDefaultHost {
    $data: { min?: number; range?: boolean };
    getAttribute(name: string): string | null;
    hasAttribute(name: string): boolean;
}

/**
 * value 默认值：单值模式为 min，range 模式为 [min, min]。
 * 工厂直接读取 attribute，避免受 manifest 中 prop 的遍历顺序影响。
 */
function resolveValueDefault(host: SliderDefaultHost): number | [number, number] {
    const attrMin = host.getAttribute('min');
    const dataMin = host.$data.min;
    let min = 0;
    if (typeof dataMin === 'number' && Number.isFinite(dataMin)) {
        min = dataMin;
    } else if (attrMin !== null && Number.isFinite(Number(attrMin))) {
        min = Number(attrMin);
    }
    const range = host.$data.range ?? parseBooleanAttribute(host.getAttribute('range'));
    return range ? [min, min] : min;
}

@CustomElement({
    tagName: 'solely-slider',
    template,
    styles: styles,
    shadowDOM: { use: true, mode: 'open' },
    props: [
        { name: 'value', type: 'number', default: (host: SliderDefaultHost) => resolveValueDefault(host) },
        { name: 'min', type: 'number', default: 0 },
        { name: 'max', type: 'number', default: 100 },
        { name: 'step', type: 'string', default: '1' },
        { name: 'disabled', type: 'boolean', default: false },
        { name: 'tooltipVisible', type: 'boolean', default: true },
        { name: 'range', type: 'boolean', default: false },
        { name: 'marks', type: 'boolean', default: false },
        { name: 'marksData', type: 'object', default: {} },
        { name: 'vertical', type: 'boolean', default: false },
        { name: 'block', type: 'boolean', default: false },
        { name: 'reverse', type: 'boolean', default: false },
        { name: 'ariaLabel', type: 'string', default: '滑动输入条' },
        { name: 'startAriaLabel', type: 'string', default: '起始值' },
        { name: 'endAriaLabel', type: 'string', default: '结束值' },
        { name: 'name', type: 'string', default: '' },
        { name: 'defaultValue', type: 'string', default: '' },
    ],
})
class SolelySlider extends BaseElement<
    SliderProps & {
        isDragging: boolean;
        parsedMarks: Array<{ value: number; label: string; style: string }>;
    }
> {
    /** 表单关联自定义元素（C-FORM-01） */
    static readonly formAssociated = true;

    /** Tooltip 内容格式化函数（属性赋值方式使用，如 `el.tooltipFormatter = v => v + '%'`） */
    tooltipFormatter?: SliderTooltipFormatter;

    railElement?: HTMLElement;
    /** range 模式下当前拖拽的滑块索引（0 起始 / 1 结束） */
    private dragIndex = 0;
    /** 拖拽模式：拖单个手柄 / 拖动已选区间整体平移 */
    private dragMode: 'handle' | 'track' = 'handle';
    /** 中间轨道整体拖动时的起始状态 */
    private trackDragOrigin?: { pointerRaw: number; start: number; end: number; span: number };
    /** 本次拖拽开始时的值，用于判断 mouseup / touchend 是否需要派发 change */
    private dragStartValue?: number | [number, number];
    private dragMoveHandler?: (e: MouseEvent) => void;
    private dragUpHandler?: () => void;
    private touchMoveHandler?: (e: TouchEvent) => void;
    private touchEndHandler?: () => void;

    /**
     * 步长：数字或 'marks'。manifest 以 string 接收 attribute/默认值，
     * 自定义访问器负责归一化为 number 或 'marks'。
     */
    get step(): SliderStep {
        return this.$data.step ?? 1;
    }

    set step(value: SliderStep) {
        if (value === 'marks') {
            this.$data.step = 'marks';
            return;
        }
        const num = Number(value);
        this.$data.step = Number.isFinite(num) && num > 0 ? num : 1;
    }

    get defaultValue(): string | number | number[] {
        return this.$data.defaultValue ?? '';
    }

    set defaultValue(value: string | number | number[]) {
        this.$data.defaultValue = value as string;
        if (!this.isSyncingProps) {
            const parsed = this.parseDefaultValue(value);
            if (parsed !== undefined) setFormDefault(this, parsed);
        }
    }

    /**
     * 接入表单关联基座（C-FORM-02 / C-FORM-09）
     */
    created(): void {
        const adapter: FormAdapter<SliderValue> = {
            family: 'scalar',
            read: () => this.getValue() as SliderValue,
            write: (value, _silent) => {
                this.setValue(value as number | number[]);
            },
            // 单值提交一个条目；range 模式按同名多值提交两个条目
            encode: value => (Array.isArray(value) ? value.map(String) : [String(value)]),
            name: () => this.formFieldName(),
            disabled: () => !!this.$data.disabled,
            ariaTarget: () => this.getRailElement(),
            tabTargets: () => this.getFormTabTargets(),
            anchors: () => {
                const rail = this.getRailElement();
                return rail ? [rail] : null;
            },
            readDefault: () => this.readExplicitDefaultValue(),
            changeDetail: (value, previousValue, source: ChangeSource) => {
                if (Array.isArray(value)) {
                    return {
                        name: this.formFieldName(),
                        value: value.map(String),
                        previousValue: Array.isArray(previousValue) ? previousValue.map(String) : [],
                        source,
                    };
                }
                return {
                    name: this.formFieldName(),
                    value,
                    previousValue: Array.isArray(previousValue) ? undefined : previousValue,
                    source,
                };
            },
        };

        // range 可在运行时切换：用 getter 保证每次同步读取最新值族
        Object.defineProperty(adapter, 'family', {
            configurable: true,
            enumerable: true,
            get: () => (this.isRange() ? 'multiple' : 'scalar'),
        });

        initFormAssociation(this, adapter);
    }

    formAssociatedCallback(): void {
        handleFormAssociatedCallback(this);
    }

    formResetCallback(): void {
        handleFormResetCallback(this);
    }

    formDisabledCallback(disabled: boolean): void {
        handleFormDisabledCallback(this, disabled);
    }

    /** 公开有效性代理（C-FORM-16） */
    get validity(): ValidityState {
        return formValidity(this);
    }

    get validationMessage(): string {
        return formValidationMessage(this);
    }

    get willValidate(): boolean {
        return !this.isEffectivelyDisabled();
    }

    checkValidity(): boolean {
        return checkFormValidity(this);
    }

    reportValidity(): boolean {
        return reportFormValidity(this);
    }

    setCustomValidity(message: string): void {
        setControlCustomValidity(this, message);
    }

    /** 同步提交值 / 有效性 / ARIA（C-FORM-04） */
    private syncFormState(): void {
        syncFormValue(this);
        syncValidity(this);
        syncAria(this);
    }

    /** 字段名：property 优先，其次 attribute */
    private formFieldName(): string {
        return this.$data.name || this.getAttribute('name') || '';
    }

    private getRailElement(): HTMLElement | null {
        return (this.shadowRoot?.querySelector('.slider__rail') as HTMLElement | null) ?? this.railElement ?? null;
    }

    private getFormTabTargets(): HTMLElement[] {
        const rail = this.getRailElement();
        if (!rail) return [];
        if (!this.isRange()) return [rail];
        const handles = Array.from(this.shadowRoot?.querySelectorAll('.slider__handle') || []) as HTMLElement[];
        return [rail, ...handles];
    }

    /** 解析 defaultValue（数字 / 逗号分隔 / JSON 数组） */
    private parseDefaultValue(raw: unknown): SliderValue | undefined {
        if (raw === undefined || raw === null || raw === '') return undefined;
        const range = !!this.$data.range || parseBooleanAttribute(this.getAttribute('range'));
        const toNumber = (item: unknown): number | undefined => {
            const num = typeof item === 'number' ? item : Number(String(item).trim());
            return Number.isFinite(num) ? num : undefined;
        };

        let parsed: unknown = raw;
        if (typeof raw === 'string') {
            const text = raw.trim();
            if (!text) return undefined;
            if (text.startsWith('[')) {
                try {
                    parsed = JSON.parse(text);
                } catch {
                    return undefined;
                }
            } else if (range && text.includes(',')) {
                parsed = text
                    .split(',')
                    .map(item => item.trim())
                    .filter(Boolean);
            }
        }

        if (Array.isArray(parsed)) {
            if (parsed.length === 0) return undefined;
            const first = toNumber(parsed[0]);
            if (first === undefined) return undefined;
            if (!range) return first;
            const second = parsed.length > 1 ? toNumber(parsed[1]) : first;
            if (second === undefined) return undefined;
            return [first, second];
        }

        const single = toNumber(parsed);
        if (single === undefined) return undefined;
        return range ? [single, single] : single;
    }

    private readExplicitDefaultValue(): SliderValue | undefined {
        const attr = this.getAttribute('default-value');
        return this.parseDefaultValue(attr !== null ? attr : this.$data.defaultValue);
    }

    attributeChanged(name: string): void {
        if (name === 'default-value') {
            const parsed = this.readExplicitDefaultValue();
            if (parsed !== undefined) setFormDefault(this, parsed);
        }
    }

    /**
     * 获取 slider class 对象
     */
    getSliderClasses(): Record<string, boolean> {
        return {
            'slider--vertical': !!this.$data.vertical,
            'is-disabled': this.isEffectivelyDisabled(),
            'slider--reverse': this.isReversed(),
        };
    }

    /** 是否有效禁用（作者 disabled 或祖先 fieldset 级联禁用） */
    isEffectivelyDisabled(): boolean {
        return effectiveDisabled(this);
    }

    /** 是否反转横向方向：显式 reverse 或继承 dir="rtl" */
    isReversed(): boolean {
        if (this.$data.reverse) return true;
        const host = this.closest?.('[dir]') as HTMLElement | null;
        const dir = host?.getAttribute('dir')?.trim().toLowerCase();
        if (dir === 'rtl') return true;
        if (dir === 'ltr') return false;
        return typeof getComputedStyle === 'function' && getComputedStyle(this).direction === 'rtl';
    }

    private isArrowReversed(): boolean {
        return !this.$data.vertical && this.isReversed();
    }

    /** 数值空间百分比 → 视觉百分比（横向反转时左右镜像） */
    private toVisualPercent(percent: number): number {
        if (this.$data.vertical || !this.isReversed()) return percent;
        return 100 - percent;
    }

    private toPercent(value: number): number {
        const min = this.$data.min ?? 0;
        const max = this.$data.max ?? 100;
        if (max === min) return 0;
        return ((Math.max(min, Math.min(max, value)) - min) / (max - min)) * 100;
    }

    private isStepMarks(): boolean {
        return this.$data.step === 'marks';
    }

    /** 当前生效的数字步长；'marks' 模式回退 1（实际吸附点由刻度决定） */
    private getStepValue(): number {
        const raw = this.$data.step;
        if (raw === 'marks') return 1;
        const num = Number(raw);
        return Number.isFinite(num) && num > 0 ? num : 1;
    }

    /** 排序去重后的刻度值列表（可限定在 [low, high] 内） */
    private getSortedMarkValues(low?: number, high?: number): number[] {
        const min = low ?? this.$data.min ?? 0;
        const max = high ?? this.$data.max ?? 100;
        return Array.from(
            new Set(
                this.getParsedMarks()
                    .map(mark => mark.value)
                    .filter(value => Number.isFinite(value) && value >= min && value <= max),
            ),
        ).sort((a, b) => a - b);
    }

    /**
     * marks 模式下按刻度跳转：direction 为 +1 取更大的相邻刻度，-1 取更小的相邻刻度。
     * steps 用于 PageUp/PageDown（跨多个刻度）；该方向没有刻度时返回 undefined（保持不动）。
     */
    private stepByMarks(
        current: number,
        direction: 1 | -1,
        steps = 1,
        low?: number,
        high?: number,
    ): number | undefined {
        const points = this.getSortedMarkValues(low, high);
        if (points.length === 0) return undefined;
        const epsilon = 1e-9;

        if (direction > 0) {
            let nextIndex = points.findIndex(point => point > current + epsilon);
            if (nextIndex === -1) return undefined;
            nextIndex = Math.min(points.length - 1, nextIndex + steps - 1);
            return points[nextIndex];
        }

        let prevIndex = -1;
        for (let i = points.length - 1; i >= 0; i--) {
            if (points[i] < current - epsilon) {
                prevIndex = i;
                break;
            }
        }
        if (prevIndex === -1) return undefined;
        prevIndex = Math.max(0, prevIndex - (steps - 1));
        return points[prevIndex];
    }

    /**
     * 暴露 value 属性，使外部可通过 event.target.value 访问
     * range 模式下返回 [起始值, 结束值]
     */
    get value(): number | [number, number] {
        return this.getValue();
    }

    set value(newValue: number | number[]) {
        // 框架初始化 / attribute → state 同步属于内部写入，不能被 disabled 拦截：
        // 否则 <solely-slider disabled value="50"> 会因属性顺序（disabled 先于 value）丢掉初始值。
        // 交互层的拦截由 handleMouseDown / handleTouchStart / 键盘处理各自负责。
        if (!this.isSyncingProps && this.$data.disabled) return;
        this.setValue(newValue);
    }

    /**
     * 是否为双滑块范围模式
     */
    isRange(): boolean {
        return !!this.$data.range;
    }

    /**
     * 归一化 range 值：裁剪到 [min, max] 并保证升序
     */
    getRangeValues(): [number, number] {
        const min = this.$data.min ?? 0;
        const max = this.$data.max ?? 100;
        const raw = this.$data.value;
        const source = Array.isArray(raw) ? raw : [min, raw ?? min];
        const clamp = (n: number) => Math.max(min, Math.min(max, Number(n)));
        const first = clamp(source[0] ?? min);
        const second = clamp(source[1] ?? max);
        return first <= second ? [first, second] : [second, first];
    }

    /**
     * 归一化单个值
     */
    private normalizeValue(value: number): number {
        const min = this.$data.min ?? 0;
        const max = this.$data.max ?? 100;
        if (!Number.isFinite(value)) return min;
        return Math.max(min, Math.min(max, value));
    }

    /**
     * Tooltip 文本（支持 tooltipFormatter 自定义格式化）
     * 返回 DOM 节点时取其 textContent 供 aria-valuetext 使用。
     */
    getTooltipText(value: number): string {
        if (!this.tooltipFormatter) return String(value);
        const result = this.tooltipFormatter(value);
        if (typeof result === 'string') return result;
        if (typeof result === 'number') return String(result);
        if (result instanceof HTMLElement) return result.textContent?.trim() || '';
        return '';
    }

    /** 渲染 Tooltip 内容（支持 tooltipFormatter 返回 DOM 节点） */
    private renderTooltips(): void {
        const tooltips = Array.from(this.shadowRoot?.querySelectorAll('.slider__tooltip') || []) as HTMLElement[];
        if (tooltips.length === 0) return;
        const values = this.isRange() ? this.getRangeValues() : [this.getValue() as number];
        tooltips.forEach((tooltipEl, index) => {
            const value = values[index];
            if (value === undefined) return;
            const formatted = this.tooltipFormatter ? this.tooltipFormatter(value) : String(value);
            if (formatted instanceof Node) {
                tooltipEl.replaceChildren(formatted);
            } else {
                tooltipEl.textContent = String(formatted ?? '');
            }
        });
    }

    /**
     * range 模式下的滑块索引列表
     */
    getHandleIndexes(): number[] {
        return this.isRange() ? [0, 1] : [0];
    }

    /**
     * 指定滑块的数值（range 模式下按索引，单值模式恒为当前值）
     */
    getHandleValue(index: number): number {
        return this.isRange() ? this.getRangeValues()[index] : (this.getValue() as number);
    }

    /**
     * 滑块上的 mousedown：阻止冒泡到轨道，避免重复解析拖拽目标
     */
    handleHandleMouseDown(event: MouseEvent, index: number): void {
        event.stopPropagation();
        this.handleMouseDown(event, index);
    }

    /**
     * 滑块上的 touchstart：阻止冒泡到轨道
     */
    handleHandleTouchStart(event: TouchEvent, index: number): void {
        event.stopPropagation();
        this.handleTouchStart(event, index);
    }

    /**
     * 获取 handle class 对象
     */
    getHandleClasses(index?: number): Record<string, boolean> {
        return {
            'slider__handle--dragging': !!this.$data.isDragging,
            'slider__handle--start': this.isRange() && index === 0,
            'slider__handle--end': this.isRange() && index === 1,
        };
    }

    /** 手柄 part 名称：range 模式追加 handle-start / handle-end */
    getHandlePart(index: number): string {
        if (!this.isRange()) return 'handle';
        return index === 0 ? 'handle handle-start' : 'handle handle-end';
    }

    /** range 手柄无障碍名称 */
    getHandleAriaLabel(index: number): string {
        if (index === 0) return this.$data.startAriaLabel || '起始值';
        return this.$data.endAriaLabel || '结束值';
    }

    mounted(): void {
        this.$data.isDragging = false;

        // range 模式下 value 必须是数组；单值传入时补成 [min, min]
        if (this.$data.range && !Array.isArray(this.$data.value)) {
            const min = this.$data.min ?? 0;
            this.$data.value = [min, min];
        }

        this.refresh();
        this.railElement = this.shadowRoot?.querySelector('.slider__rail') as HTMLElement;
    }

    unmounted(): void {
        this.cleanupDragListeners();
        this.dragMode = 'handle';
        this.trackDragOrigin = undefined;
    }

    /** 记录拖拽起始值（深拷贝数组，避免后续原地修改影响比较） */
    private rememberDragStart(): void {
        const current = this.getValue();
        this.dragStartValue = Array.isArray(current) ? [current[0], current[1]] : current;
    }

    /**
     * 结束拖拽：仅当值相对起始值发生变化时派发一次 change，
     * 单击轨道但未移动（松手回到原值）不再派发空 change。
     */
    private finishDrag(): void {
        const start = this.dragStartValue;
        this.dragStartValue = undefined;
        if (start === undefined) return;

        const current = this.getValue();
        const changed = Array.isArray(start)
            ? !Array.isArray(current) || start[0] !== current[0] || start[1] !== current[1]
            : Array.isArray(current) || start !== current;
        if (!changed) return;

        this.dispatchEvent(
            new Event('change', {
                bubbles: true,
                composed: true,
            }),
        );
    }

    private cleanupDragListeners(): void {
        if (this.dragMoveHandler) {
            document.removeEventListener('mousemove', this.dragMoveHandler);
            this.dragMoveHandler = undefined;
        }
        if (this.dragUpHandler) {
            document.removeEventListener('mouseup', this.dragUpHandler);
            this.dragUpHandler = undefined;
        }
        if (this.touchMoveHandler) {
            document.removeEventListener('touchmove', this.touchMoveHandler);
            this.touchMoveHandler = undefined;
        }
        if (this.touchEndHandler) {
            document.removeEventListener('touchend', this.touchEndHandler);
            this.touchEndHandler = undefined;
        }
    }

    updated(): void {
        this.updateAriaAttributes();
        this.renderTooltips();
        this.syncFormState();
    }

    private updateAriaAttributes(): void {
        const range = this.isRange();
        const railEl = this.shadowRoot?.querySelector('.slider__rail') as HTMLElement | null;
        if (railEl) {
            railEl.setAttribute('aria-disabled', this.isEffectivelyDisabled() ? 'true' : 'false');
            if (range) {
                // range 模式下轨道只是分组容器，数值语义由各滑块承担
                railEl.removeAttribute('aria-valuenow');
                railEl.removeAttribute('aria-valuemin');
                railEl.removeAttribute('aria-valuemax');
                railEl.removeAttribute('aria-valuetext');
            }
        }

        const handles = Array.from(this.shadowRoot?.querySelectorAll('.slider__handle') || []) as HTMLElement[];
        const min = this.$data.min ?? 0;
        const max = this.$data.max ?? 100;
        handles.forEach((handleEl, index) => {
            if (!range) {
                // 单滑块模式下滑块只是视觉手柄，避免与轨道形成重复的 slider 语义
                handleEl.setAttribute('part', 'handle');
                handleEl.removeAttribute('aria-label');
                handleEl.removeAttribute('aria-valuenow');
                handleEl.removeAttribute('aria-valuemin');
                handleEl.removeAttribute('aria-valuemax');
                handleEl.removeAttribute('aria-valuetext');
                handleEl.removeAttribute('aria-disabled');
                handleEl.removeAttribute('aria-orientation');
                return;
            }
            const value = this.getRangeValues()[index];
            handleEl.setAttribute('part', this.getHandlePart(index));
            handleEl.setAttribute('aria-label', this.getHandleAriaLabel(index));
            handleEl.setAttribute('aria-valuenow', String(value));
            handleEl.setAttribute('aria-valuemin', String(min));
            handleEl.setAttribute('aria-valuemax', String(max));
            handleEl.setAttribute('aria-valuetext', this.getTooltipText(value));
            handleEl.setAttribute('aria-disabled', this.isEffectivelyDisabled() ? 'true' : 'false');
        });
    }

    /**
     * 轨道的 tabindex：range 模式（分组容器）与禁用态都不进入 Tab 序列
     */
    getRailTabindex(): string {
        return this.isEffectivelyDisabled() || this.isRange() ? '-1' : '0';
    }

    /**
     * 单滑块模式下的无障碍名称
     */
    getAriaLabel(): string {
        return (this.$data.ariaLabel as string) || '滑动输入条';
    }

    /**
     * 轨道节点的 aria-valuenow（range 模式下由各滑块自行描述，轨道不再是 slider）
     */
    getAriaValueNow(): number | undefined {
        return this.isRange() ? undefined : (this.getValue() as number);
    }

    /**
     * 轨道节点的 aria-valuetext
     */
    getAriaValueText(): string {
        if (this.isRange()) {
            const [start, end] = this.getRangeValues();
            return `${this.getTooltipText(start)} - ${this.getTooltipText(end)}`;
        }
        return this.getTooltipText(this.getValue() as number);
    }

    /**
     * 获取解析后的刻度标记
     * marksData 的值可以是字符串 / 数字，也可以是 { label, style, dotStyle, tooltip } 对象
     */
    getParsedMarks(): Array<{ value: number; label: string; style: string; dotStyle: string; tooltip: string }> {
        try {
            const marks = this.$data.marksData;
            // 属性路径的历史数据可能是 JSON 字符串，非对象时直接视为无刻度
            if (!marks || typeof marks !== 'object') {
                return [];
            }
            return Object.entries(marks)
                .map(([value, item]) => {
                    const markValue = parseFloat(value);
                    if (Number.isNaN(markValue)) return null;
                    if (item && typeof item === 'object') {
                        const detail = item as {
                            label?: unknown;
                            style?: unknown;
                            dotStyle?: unknown;
                            tooltip?: unknown;
                        };
                        return {
                            value: markValue,
                            label: String(detail.label ?? value),
                            style: String(detail.style ?? ''),
                            dotStyle: String(detail.dotStyle ?? ''),
                            tooltip: String(detail.tooltip ?? ''),
                        };
                    }
                    return { value: markValue, label: String(item), style: '', dotStyle: '', tooltip: '' };
                })
                .filter(
                    (
                        item,
                    ): item is {
                        value: number;
                        label: string;
                        style: string;
                        dotStyle: string;
                        tooltip: string;
                    } => item !== null,
                );
        } catch {
            return [];
        }
    }

    /**
     * 刻度标签附加样式（来自 marksData 的 { style }）
     */
    getMarkLabelStyle(mark: { style: string }): string {
        return mark.style || '';
    }

    /**
     * 刻度圆点附加样式（来自 marksData 的 { dotStyle }）
     */
    getMarkDotStyle(mark: { dotStyle: string }): string {
        return mark.dotStyle || '';
    }

    /**
     * 刻度悬停提示（来自 marksData 的 { tooltip }）
     */
    getMarkTooltip(mark: { tooltip: string }): string {
        return mark.tooltip || '';
    }

    /** 是否渲染刻度区域：显式 marks 或 marksData 非空 */
    shouldRenderMarks(): boolean {
        return !!this.$data.marks || this.getParsedMarks().length > 0;
    }

    getMarkClasses(mark: { value: number }): Record<string, boolean> {
        const min = this.$data.min ?? 0;
        const max = this.$data.max ?? 100;
        return {
            'slider__mark--min': mark.value <= min,
            'slider__mark--max': mark.value >= max,
            'slider__mark--clickable': !this.isEffectivelyDisabled(),
        };
    }

    /** 刻度按下时阻止冒泡，避免触发轨道拖拽 */
    handleMarkPointerDown(event: Event): void {
        event.stopPropagation();
    }

    /** 点击刻度跳转到对应值（range 模式移动距离更近的手柄） */
    handleMarkClick(mark: { value: number }, event: Event): void {
        event.stopPropagation();
        if (this.isEffectivelyDisabled()) return;
        const target = this.normalizeValue(mark.value);
        if (this.isRange()) {
            const [start, end] = this.getRangeValues();
            const moveStart = Math.abs(target - start) <= Math.abs(target - end);
            const next: [number, number] = moveStart ? [Math.min(target, end), end] : [start, Math.max(target, start)];
            this.commitValue(next);
            return;
        }
        this.commitValue(target);
    }

    /** 写入值并派发 input + change（用于键盘 / 刻度点击等离散操作） */
    private commitValue(next: number | [number, number]): boolean {
        const current = this.getValue();
        const changed = Array.isArray(next)
            ? !Array.isArray(current) || current[0] !== next[0] || current[1] !== next[1]
            : Array.isArray(current) || current !== next;
        if (!changed) return false;
        this.$data.value = next;
        this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
        return true;
    }

    /**
     * 刻度是否处于激活区间（range 模式下为两滑块之间）
     */
    isMarkActive(value: number): boolean {
        if (this.isRange()) {
            const [start, end] = this.getRangeValues();
            return value >= start && value <= end;
        }
        const single = Array.isArray(this.$data.value)
            ? (this.$data.value[0] ?? this.$data.min ?? 0)
            : (this.$data.value ?? this.$data.min ?? 0);
        return value <= single;
    }

    /**
     * 获取轨道样式（range 模式下是两滑块之间的区间）
     */
    getTrackStyle(): string {
        if (this.isRange()) {
            const [start, end] = this.getRangeValues();
            const startPercent = this.toPercent(start);
            const endPercent = this.toPercent(end);
            if (this.$data.vertical) {
                return `bottom: ${startPercent}%; height: ${endPercent - startPercent}%;`;
            }
            const startVisual = this.toVisualPercent(startPercent);
            const endVisual = this.toVisualPercent(endPercent);
            return `left: ${Math.min(startVisual, endVisual)}%; width: ${Math.abs(endVisual - startVisual)}%;`;
        }
        const percent = this.getPercent();
        if (this.$data.vertical) {
            return `height: ${percent}%;`;
        }
        if (this.isReversed()) {
            return `right: 0; width: ${percent}%;`;
        }
        return `width: ${percent}%;`;
    }

    /** range 左侧未选中段（min → 起始手柄）样式 */
    getTrackBeforeStyle(): string {
        if (!this.isRange()) return '';
        const [start] = this.getRangeValues();
        const startPercent = this.toPercent(start);
        if (this.$data.vertical) {
            return `bottom: 0; height: ${startPercent}%;`;
        }
        if (this.isReversed()) {
            return `left: ${100 - startPercent}%; width: ${startPercent}%;`;
        }
        return `left: 0; width: ${startPercent}%;`;
    }

    /** range 右侧未选中段（结束手柄 → max）样式 */
    getTrackAfterStyle(): string {
        if (!this.isRange()) return '';
        const [, end] = this.getRangeValues();
        const endPercent = this.toPercent(end);
        if (this.$data.vertical) {
            return `bottom: ${endPercent}%; height: ${100 - endPercent}%;`;
        }
        if (this.isReversed()) {
            return `left: 0; width: ${100 - endPercent}%;`;
        }
        return `left: ${endPercent}%; width: ${100 - endPercent}%;`;
    }

    /**
     * 获取滑块样式（range 模式下按索引取对应滑块）
     */
    getHandleStyle(index?: number): string {
        if (this.isRange()) {
            const [start, end] = this.getRangeValues();
            const value = index === 1 ? end : start;
            const percent = this.toPercent(value);
            return this.$data.vertical ? `bottom: ${percent}%;` : `left: ${this.toVisualPercent(percent)}%;`;
        }
        const percent = this.getPercent();
        if (this.$data.vertical) {
            return `bottom: ${percent}%;`;
        }
        return `left: ${this.toVisualPercent(percent)}%;`;
    }

    /**
     * 获取刻度标记样式
     */
    getMarkStyle(value: number): string {
        const percent = this.toPercent(value);
        if (this.$data.vertical) {
            return `bottom: ${percent}%;`;
        }
        return `left: ${this.toVisualPercent(percent)}%;`;
    }

    /**
     * 获取百分比
     */
    getPercent(): number {
        const min = this.$data.min ?? 0;
        const max = this.$data.max ?? 100;
        const raw = Array.isArray(this.$data.value) ? this.$data.value[0] : this.$data.value;
        const value = Math.max(min, Math.min(max, raw ?? min));
        if (max === min) return 0;
        return ((value - min) / (max - min)) * 100;
    }

    private railRect?: DOMRect;

    /**
     * 指针位置 → 数值空间百分比（0 = min，1 = max；兼容垂直与 RTL/反向）
     */
    private calculatePointerPercent(clientX: number, clientY: number, rect: DOMRect): number {
        const width = rect.width || 1;
        const height = rect.height || 1;
        let percent = this.$data.vertical ? 1 - (clientY - rect.top) / height : (clientX - rect.left) / width;
        if (!this.$data.vertical && this.isReversed()) percent = 1 - percent;
        return Math.max(0, Math.min(1, percent));
    }

    /**
     * 判断拖拽应作用于哪个滑块（range 模式下取距离指针更近的滑块）
     */
    private resolveDragIndex(event: MouseEvent | Touch, index?: number): number {
        if (!this.isRange()) return 0;
        if (typeof index === 'number') return index;

        const rect = this.railElement?.getBoundingClientRect();
        if (!rect) return 0;

        const clamped = this.calculatePointerPercent(event.clientX, event.clientY, rect) * 100;
        const [start, end] = this.getRangeValues();
        const startPercent = this.toPercent(start);
        const endPercent = this.toPercent(end);

        // 两柄重合时等距：默认 [min, min] 下点在轨道右侧必须命中结束滑块，
        // 否则会固定拖起始滑块并被 Math.min(bounded, end) 钳回原值，点击毫无反应。
        if (startPercent === endPercent) {
            return clamped >= endPercent ? 1 : 0;
        }

        return Math.abs(clamped - startPercent) <= Math.abs(clamped - endPercent) ? 0 : 1;
    }

    /** 结束拖拽：清理状态、监听并派发 change */
    private endDrag(): void {
        this.$data.isDragging = false;
        this.railRect = undefined;
        this.dragMode = 'handle';
        this.trackDragOrigin = undefined;
        this.cleanupDragListeners();
        this.finishDrag();
    }

    /**
     * 鼠标按下
     */
    handleMouseDown(event: MouseEvent, index?: number): void {
        if (this.isEffectivelyDisabled()) return;

        event.preventDefault();
        this.$data.isDragging = true;
        this.dragMode = 'handle';
        this.trackDragOrigin = undefined;
        this.dragIndex = this.resolveDragIndex(event, index);
        this.rememberDragStart();

        if (this.railElement) {
            this.railRect = this.railElement.getBoundingClientRect();
        }

        this.updateValueFromRect(event);

        this.cleanupDragListeners();

        this.dragMoveHandler = (e: MouseEvent) => {
            if (this.$data.isDragging) {
                this.updateValueFromRect(e);
            }
        };

        this.dragUpHandler = () => this.endDrag();

        document.addEventListener('mousemove', this.dragMoveHandler);
        document.addEventListener('mouseup', this.dragUpHandler);
    }

    /**
     * 触摸开始
     */
    handleTouchStart(event: TouchEvent, index?: number): void {
        if (this.isEffectivelyDisabled()) return;
        if (event.touches.length === 0) return;

        event.preventDefault();
        this.$data.isDragging = true;
        this.dragMode = 'handle';
        this.trackDragOrigin = undefined;
        this.dragIndex = this.resolveDragIndex(event.touches[0], index);
        this.rememberDragStart();

        if (this.railElement) {
            this.railRect = this.railElement.getBoundingClientRect();
        }

        this.updateValueFromRect(event.touches[0]);

        this.cleanupDragListeners();

        this.touchMoveHandler = (e: TouchEvent) => {
            if (this.$data.isDragging && e.touches.length > 0) {
                this.updateValueFromRect(e.touches[0]);
            }
        };

        this.touchEndHandler = () => this.endDrag();

        document.addEventListener('touchmove', this.touchMoveHandler);
        document.addEventListener('touchend', this.touchEndHandler);
    }

    /** 初始化中间轨道整体平移拖拽状态（保持两柄间距） */
    private beginTrackDrag(clientX: number, clientY: number): boolean {
        if (!this.railElement) {
            this.railElement = this.shadowRoot?.querySelector('.slider__rail') as HTMLElement;
        }
        const rect = this.railElement?.getBoundingClientRect();
        if (!rect) return false;

        const [start, end] = this.getRangeValues();
        const min = this.$data.min ?? 0;
        const max = this.$data.max ?? 100;
        const percent = this.calculatePointerPercent(clientX, clientY, rect);

        this.$data.isDragging = true;
        this.dragMode = 'track';
        this.railRect = rect;
        this.rememberDragStart();
        this.trackDragOrigin = {
            pointerRaw: min + percent * (max - min),
            start,
            end,
            span: end - start,
        };
        return true;
    }

    /** range 中间已选轨道 mousedown：整体平移两个手柄 */
    handleTrackMouseDown(event: MouseEvent): void {
        if (!this.isRange() || this.isEffectivelyDisabled()) return;
        event.stopPropagation();
        event.preventDefault();
        if (!this.beginTrackDrag(event.clientX, event.clientY)) return;

        this.cleanupDragListeners();
        this.dragMoveHandler = (e: MouseEvent) => {
            if (this.$data.isDragging) {
                this.updateValueFromRect(e);
            }
        };
        this.dragUpHandler = () => this.endDrag();
        document.addEventListener('mousemove', this.dragMoveHandler);
        document.addEventListener('mouseup', this.dragUpHandler);
    }

    /** range 中间已选轨道 touchstart：整体平移两个手柄 */
    handleTrackTouchStart(event: TouchEvent): void {
        if (!this.isRange() || this.isEffectivelyDisabled()) return;
        if (event.touches.length === 0) return;
        event.stopPropagation();
        event.preventDefault();
        if (!this.beginTrackDrag(event.touches[0].clientX, event.touches[0].clientY)) return;

        this.cleanupDragListeners();
        this.touchMoveHandler = (e: TouchEvent) => {
            if (this.$data.isDragging && e.touches.length > 0) {
                this.updateValueFromRect(e.touches[0]);
            }
        };
        this.touchEndHandler = () => this.endDrag();
        document.addEventListener('touchmove', this.touchMoveHandler);
        document.addEventListener('touchend', this.touchEndHandler);
    }

    /**
     * 键盘操作
     *
     * - ArrowRight / ArrowUp：增加一个 step（RTL/反向时 ArrowRight 改为减少）
     * - ArrowLeft / ArrowDown：减少一个 step（RTL/反向时 ArrowLeft 改为增加）
     * - PageUp / PageDown：±10 个 step
     * - Home：跳到最小值
     * - End：跳到最大值
     */
    handleKeyDown(event: KeyboardEvent): void {
        if (this.isEffectivelyDisabled()) return;
        // range 模式下键盘事件由各滑块自己处理，避免冒泡到轨道后重复响应
        if (event.target !== event.currentTarget) return;
        if (this.isRange()) return;

        const min = this.$data.min ?? 0;
        const max = this.$data.max ?? 100;
        if (max === min) return;

        const step = this.getStepValue();
        const reversed = this.isArrowReversed();
        const current = this.getValue() as number;

        // marks 模式：方向键跳到相邻刻度，PageUp/PageDown 跨 10 个刻度，Home/End 到首尾刻度
        if (this.isStepMarks()) {
            const markPoints = this.getSortedMarkValues();
            if (markPoints.length > 0) {
                let markNext: number | undefined;
                switch (event.key) {
                    case 'ArrowRight':
                        markNext = this.stepByMarks(current, reversed ? -1 : 1);
                        break;
                    case 'ArrowLeft':
                        markNext = this.stepByMarks(current, reversed ? 1 : -1);
                        break;
                    case 'ArrowUp':
                        markNext = this.stepByMarks(current, 1);
                        break;
                    case 'ArrowDown':
                        markNext = this.stepByMarks(current, -1);
                        break;
                    case 'PageUp':
                        markNext = this.stepByMarks(current, 1, 10);
                        break;
                    case 'PageDown':
                        markNext = this.stepByMarks(current, -1, 10);
                        break;
                    case 'Home':
                        markNext = markPoints[0];
                        break;
                    case 'End':
                        markNext = markPoints[markPoints.length - 1];
                        break;
                    default:
                        return;
                }
                event.preventDefault();
                if (markNext === undefined) return;
                this.commitValue(markNext);
                return;
            }
        }

        let next: number;

        switch (event.key) {
            case 'ArrowRight':
                next = reversed ? current - step : current + step;
                break;
            case 'ArrowLeft':
                next = reversed ? current + step : current - step;
                break;
            case 'ArrowUp':
                next = current + step;
                break;
            case 'ArrowDown':
                next = current - step;
                break;
            case 'PageUp':
                next = current + step * 10;
                break;
            case 'PageDown':
                next = current - step * 10;
                break;
            case 'Home':
                next = min;
                break;
            case 'End':
                next = max;
                break;
            default:
                return;
        }

        event.preventDefault();

        const clamped = this.snapToStep(next, step, min, max);
        this.commitValue(clamped);
    }

    /**
     * 获取 step 的小数位数，用于消除浮点误差
     */
    private getStepDecimals(step: number): number {
        const text = String(step);
        const exponentIndex = text.indexOf('e-');
        if (exponentIndex !== -1) {
            const fraction = text.slice(0, exponentIndex).split('.')[1]?.length ?? 0;
            return fraction + Number(text.slice(exponentIndex + 2));
        }
        return text.split('.')[1]?.length ?? 0;
    }

    /**
     * 按 step 网格对齐并限制在 [min, max] 内（与拖拽路径一致，并消除浮点误差）
     */
    private snapToStep(rawValue: number, step: number, min: number, max: number): number {
        const bounded = Math.max(min, Math.min(max, rawValue));

        if (this.isStepMarks()) {
            const points = this.getSortedMarkValues(min, max);
            if (points.length > 0) {
                let nearest = points[0];
                let best = Math.abs(bounded - nearest);
                for (const point of points) {
                    const distance = Math.abs(bounded - point);
                    if (distance < best) {
                        best = distance;
                        nearest = point;
                    }
                }
                return nearest;
            }
        }

        // step 网格从 min 起算：min=10/step=3 时合法值是 10、13、16…
        const snapped = Math.round((bounded - min) / step) * step + min;
        const decimals = Math.min(this.getStepDecimals(step), 20);
        const normalized = Number(snapped.toFixed(decimals));
        return Math.max(min, Math.min(max, normalized));
    }

    /**
     * 从缓存的 rect 更新值（性能优化版本）
     */
    updateValueFromRect(event: MouseEvent | Touch): void {
        if (!this.railRect) {
            // 如果没有缓存的 rect，使用原始方法
            this.updateValue(event);
            return;
        }

        const percent = this.calculatePointerPercent(event.clientX, event.clientY, this.railRect);
        this.applyPointerPercent(percent);
    }

    /**
     * 更新值（原始方法，用于点击等单次操作）
     */
    updateValue(event: MouseEvent | Touch): void {
        // 确保 railElement 存在
        if (!this.railElement) {
            this.railElement = this.shadowRoot?.querySelector('.slider__rail') as HTMLElement;
        }
        if (!this.railElement) return;

        const rect = this.railElement.getBoundingClientRect();
        const percent = this.calculatePointerPercent(event.clientX, event.clientY, rect);
        this.applyPointerPercent(percent);
    }

    private applyPointerPercent(percent: number): void {
        if (this.dragMode === 'track') {
            this.applyTrackMove(percent);
            return;
        }
        this.applyPercent(percent);
    }

    /** range 中间轨道整体平移：保持两柄间距，限制在 [min, max] 内 */
    private applyTrackMove(percent: number): void {
        const origin = this.trackDragOrigin;
        if (!origin) return;

        const min = this.$data.min ?? 0;
        const max = this.$data.max ?? 100;
        const step = this.getStepValue();
        const pointerRaw = min + Math.max(0, Math.min(1, percent)) * (max - min);
        const delta = pointerRaw - origin.pointerRaw;
        const maxStart = max - origin.span;
        const rawStart = Math.max(min, Math.min(maxStart, origin.start + delta));
        const start = this.snapToStep(rawStart, step, min, maxStart);
        const end = Math.min(max, start + origin.span);

        const [currentStart, currentEnd] = this.getRangeValues();
        if (currentStart === start && currentEnd === end) return;

        this.$data.value = [start, end];
        this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    }

    /**
     * 按指针位置百分比应用数值（单值 / 双滑块共用）
     */
    private applyPercent(percent: number): void {
        const min = this.$data.min ?? 0;
        const max = this.$data.max ?? 100;
        const step = this.getStepValue();
        const clampedPercent = Math.max(0, Math.min(1, percent));
        const rawValue = min + clampedPercent * (max - min);
        const newValue = this.snapToStep(rawValue, step, min, max);

        if (this.isRange()) {
            const [start, end] = this.getRangeValues();
            let bounded = newValue;
            // 起始滑块不得越过结束滑块，反之亦然
            if (this.dragIndex === 0) {
                bounded = Math.min(bounded, end);
            } else {
                bounded = Math.max(bounded, start);
            }
            const next: [number, number] = this.dragIndex === 0 ? [bounded, end] : [start, bounded];
            const [currentStart, currentEnd] = this.getRangeValues();
            if (currentStart !== next[0] || currentEnd !== next[1]) {
                this.$data.value = next;
                this.dispatchEvent(
                    new Event('input', {
                        bubbles: true,
                        composed: true,
                    }),
                );
            }
            return;
        }

        const current = this.getValue() as number;
        // 只有当值真正改变时才更新和派发事件
        if (current !== newValue) {
            this.$data.value = newValue;

            // 同时派发 input 事件用于实时更新
            this.dispatchEvent(
                new Event('input', {
                    bubbles: true,
                    composed: true,
                }),
            );
        }
    }

    /**
     * range 模式下单个滑块的键盘操作
     */
    handleRangeKeyDown(event: KeyboardEvent, index: number): void {
        if (this.isEffectivelyDisabled()) return;

        const min = this.$data.min ?? 0;
        const max = this.$data.max ?? 100;
        const step = this.getStepValue();
        const reversed = this.isArrowReversed();
        const [start, end] = this.getRangeValues();
        const current = index === 0 ? start : end;
        // 起始滑块上限是结束值，结束滑块下限是起始值
        const lower = index === 0 ? min : start;
        const upper = index === 0 ? end : max;

        // marks 模式：在 [lower, upper] 内按相邻刻度跳转
        if (this.isStepMarks()) {
            const markPoints = this.getSortedMarkValues(lower, upper);
            if (markPoints.length > 0) {
                let markNext: number | undefined;
                switch (event.key) {
                    case 'ArrowRight':
                        markNext = this.stepByMarks(current, reversed ? -1 : 1, 1, lower, upper);
                        break;
                    case 'ArrowLeft':
                        markNext = this.stepByMarks(current, reversed ? 1 : -1, 1, lower, upper);
                        break;
                    case 'ArrowUp':
                        markNext = this.stepByMarks(current, 1, 1, lower, upper);
                        break;
                    case 'ArrowDown':
                        markNext = this.stepByMarks(current, -1, 1, lower, upper);
                        break;
                    case 'PageUp':
                        markNext = this.stepByMarks(current, 1, 10, lower, upper);
                        break;
                    case 'PageDown':
                        markNext = this.stepByMarks(current, -1, 10, lower, upper);
                        break;
                    case 'Home':
                        markNext = markPoints[0];
                        break;
                    case 'End':
                        markNext = markPoints[markPoints.length - 1];
                        break;
                    default:
                        return;
                }
                event.preventDefault();
                if (markNext === undefined || markNext === current) return;
                this.commitValue(index === 0 ? [markNext, end] : [start, markNext]);
                return;
            }
        }

        let rawNext: number;
        switch (event.key) {
            case 'ArrowRight':
                rawNext = reversed ? current - step : current + step;
                break;
            case 'ArrowLeft':
                rawNext = reversed ? current + step : current - step;
                break;
            case 'ArrowUp':
                rawNext = current + step;
                break;
            case 'ArrowDown':
                rawNext = current - step;
                break;
            case 'PageUp':
                rawNext = current + step * 10;
                break;
            case 'PageDown':
                rawNext = current - step * 10;
                break;
            case 'Home':
                rawNext = lower;
                break;
            case 'End':
                rawNext = upper;
                break;
            default:
                return;
        }

        event.preventDefault();

        let next = this.snapToStep(Math.max(lower, Math.min(upper, rawNext)), step, min, max);
        next = Math.max(lower, Math.min(upper, next));
        if (next === current) return;

        this.commitValue(index === 0 ? [next, end] : [start, next]);
    }

    /**
     * 设置值
     */
    public setValue(value: number | number[]): void {
        const min = this.$data.min ?? 0;
        const max = this.$data.max ?? 100;
        if (this.isRange() && Array.isArray(value)) {
            const first = this.normalizeValue(Number(value[0]));
            const second = this.normalizeValue(Number(value[1]));
            this.$data.value = first <= second ? [first, second] : [second, first];
            return;
        }
        const single = Array.isArray(value) ? Number(value[0]) : Number(value);
        this.$data.value = Math.max(min, Math.min(max, this.normalizeValue(single)));
    }

    /**
     * 获取值
     */
    public getValue(): number | [number, number] {
        if (this.isRange()) {
            return this.getRangeValues();
        }
        const raw = Array.isArray(this.$data.value) ? this.$data.value[0] : this.$data.value;
        return this.normalizeValue(Number(raw ?? this.$data.min ?? 0));
    }
}

export default SolelySlider;
export { SolelySlider };
