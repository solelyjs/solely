/**
 * Solely CoordinateInput 组件
 * 经纬度输入框，支持度分秒（DMS）格式
 */

import { BaseElement, CustomElement } from '../../../runtime/component';
import { normalizeSize, type SizeInput } from '../../../shared/size';
import { oneOf } from '../../../shared/enum';
import type {
    CoordinateInputProps,
    CoordinateInputRefs,
    CoordinateType,
    DMS,
    Coordinate,
    DMSCoordinate,
    Direction,
} from './types';
import styles from './style.css?inline';
import template from './index.html?solely';

/** 类型白名单：非法值回退到 both，避免模板三个分支都不渲染 */
const COORDINATE_TYPES: readonly CoordinateType[] = ['latitude', 'longitude', 'both'];

@CustomElement({
    tagName: 'solely-coordinate-input',
    template,
    styles: styles,
    shadowDOM: { use: true, mode: 'open' },
    props: [
        { name: 'type', type: 'string', default: 'both' },
        { name: 'latitude', type: 'number' },
        { name: 'longitude', type: 'number' },
        { name: 'disabled', type: 'boolean', default: false },
        { name: 'readonly', type: 'boolean', default: false },
        { name: 'placeholder', type: 'string', default: '' },
        { name: 'size', type: 'string', default: 'medium' },
        { name: 'showDirection', type: 'boolean', default: false },
        { name: 'precision', type: 'number', default: 3 },
        { name: 'showDecimal', type: 'boolean', default: false },
        { name: 'autoTab', type: 'boolean', default: false },
        { name: 'latitudeDirectionOpen', type: 'boolean', default: false },
        { name: 'longitudeDirectionOpen', type: 'boolean', default: false },
        { name: 'block', type: 'boolean', default: false },
    ],
})
class SolelyCoordinateInput extends BaseElement<CoordinateInputProps, CoordinateInputRefs> {
    /** 统一尺寸语义：middle / default 归一为 medium */
    get size(): 'small' | 'medium' | 'large' {
        return normalizeSize(this.$data.size);
    }

    set size(value: SizeInput) {
        this.$data.size = normalizeSize(value);
    }

    /** 统一类型语义：非法值回退到 both，保证模板始终渲染有效分支 */
    get type(): CoordinateType {
        return oneOf(this.$data.type, COORDINATE_TYPES, 'both');
    }

    set type(value: CoordinateType) {
        this.$data.type = oneOf(value, COORDINATE_TYPES, 'both');
    }

    /** 纬度 DMS 值 */
    #latitudeDms: DMS = { degrees: 0, minutes: 0, seconds: 0, direction: 'N' };
    /** 经度 DMS 值 */
    #longitudeDms: DMS = { degrees: 0, minutes: 0, seconds: 0, direction: 'E' };
    /** 聚焦状态 */
    #focused: { latitude: boolean; longitude: boolean } = { latitude: false, longitude: false };

    /** 外部点击关闭处理器引用 */
    #closeHandler: ((e: MouseEvent) => void) | null = null;

    /**
     * 纬度（十进制）
     *
     * 自定义访问器保证 property 赋值与 attribute 路径一样同步更新 DMS 内部状态：
     * property → attribute 的镜像会跳过 attributeChanged 钩子，仅靠钩子无法覆盖编程赋值。
     */
    get latitude(): number | undefined {
        return this.$data.latitude;
    }

    set latitude(value: number | string | undefined) {
        const raw =
            typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
        const num = Number.isFinite(raw) ? raw : undefined;
        this.$data.latitude = num as number;
        this.#latitudeDms =
            num === undefined
                ? { degrees: 0, minutes: 0, seconds: 0, direction: 'N' }
                : this.decimalToDms(num, 'latitude');
        this.refresh();
        this.updateSecondsInputs();
    }

    /** 经度（十进制），与 latitude 同理保持 property / attribute / DMS 三者同步 */
    get longitude(): number | undefined {
        return this.$data.longitude;
    }

    set longitude(value: number | string | undefined) {
        const raw =
            typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
        const num = Number.isFinite(raw) ? raw : undefined;
        this.$data.longitude = num as number;
        this.#longitudeDms =
            num === undefined
                ? { degrees: 0, minutes: 0, seconds: 0, direction: 'E' }
                : this.decimalToDms(num, 'longitude');
        this.refresh();
        this.updateSecondsInputs();
    }

    /** 延迟注册外部点击监听器的定时器 */
    #closeTimer: ReturnType<typeof setTimeout> | null = null;

    /**
     * 组件挂载后
     */
    mounted(): void {
        this.refresh();
        this.initializeValues();
    }

    /**
     * 组件卸载前
     */
    unmounted(): void {
        this.clearCloseTimer();

        if (this.#closeHandler) {
            document.removeEventListener('click', this.#closeHandler);
            this.#closeHandler = null;
        }
    }

    /**
     * 清理延迟注册定时器
     */
    private clearCloseTimer(): void {
        if (this.#closeTimer !== null) {
            clearTimeout(this.#closeTimer);
            this.#closeTimer = null;
        }
    }

    /**
     * 注册外部点击关闭事件
     */
    private registerCloseHandler(): void {
        // 先清理上一次的定时器和处理器
        this.clearCloseTimer();
        if (this.#closeHandler) {
            document.removeEventListener('click', this.#closeHandler);
        }

        // 创建新的处理器
        this.#closeHandler = (e: MouseEvent) => {
            const target = e.target as HTMLElement;
            // 如果点击的不是当前组件内的方向选择器，关闭下拉框
            if (!this.contains(target as Node) || !target.closest('.dms-input__direction')) {
                if (this.$data.latitudeDirectionOpen || this.$data.longitudeDirectionOpen) {
                    this.$data.latitudeDirectionOpen = false;
                    this.$data.longitudeDirectionOpen = false;
                    this.refresh();
                }
                // 关闭后移除监听器
                if (this.#closeHandler) {
                    document.removeEventListener('click', this.#closeHandler);
                    this.#closeHandler = null;
                }
            }
        };

        // 延迟添加监听器，避免当前点击事件立即触发
        this.#closeTimer = setTimeout(() => {
            this.#closeTimer = null;
            if (this.#closeHandler) {
                document.addEventListener('click', this.#closeHandler);
            }
        }, 0);
    }

    /**
     * 属性变化时
     */
    attributeChanged(name: string, _oldValue: unknown, newValue: unknown): void {
        if (name === 'latitude' && typeof newValue === 'number') {
            this.#latitudeDms = this.decimalToDms(newValue, 'latitude');
            this.refresh();
            this.updateSecondsInputs();
        } else if (name === 'longitude' && typeof newValue === 'number') {
            this.#longitudeDms = this.decimalToDms(newValue, 'longitude');
            this.refresh();
            this.updateSecondsInputs();
        }
    }

    /**
     * 初始化值
     */
    private initializeValues(): void {
        if (this.$data.latitude !== undefined && !isNaN(this.$data.latitude)) {
            this.#latitudeDms = this.decimalToDms(this.$data.latitude, 'latitude');
        }
        if (this.$data.longitude !== undefined && !isNaN(this.$data.longitude)) {
            this.#longitudeDms = this.decimalToDms(this.$data.longitude, 'longitude');
        }
        this.refresh();
        this.updateSecondsInputs();
    }

    /**
     * 更新秒输入框的显示值
     */
    private updateSecondsInputs(): void {
        const latitudeSecondsInput = this.$refs.latitudeSecondsInput as HTMLInputElement;
        const longitudeSecondsInput = this.$refs.longitudeSecondsInput as HTMLInputElement;

        if (latitudeSecondsInput) {
            const value = this.#latitudeDms.seconds;
            if (value > 0) {
                const precision = this.$data.precision ?? 3;
                if (value === Math.floor(value)) {
                    latitudeSecondsInput.value = String(Math.floor(value));
                } else {
                    latitudeSecondsInput.value = value.toFixed(precision);
                }
            } else {
                latitudeSecondsInput.value = '';
            }
        }

        if (longitudeSecondsInput) {
            const value = this.#longitudeDms.seconds;
            if (value > 0) {
                const precision = this.$data.precision ?? 3;
                if (value === Math.floor(value)) {
                    longitudeSecondsInput.value = String(Math.floor(value));
                } else {
                    longitudeSecondsInput.value = value.toFixed(precision);
                }
            } else {
                longitudeSecondsInput.value = '';
            }
        }
    }

    /**
     * 获取容器 class
     */
    getContainerClasses(): string {
        // 基础类必须保留：style.css 的 display:flex / gap / 布局规则挂在 .coordinate-input 上
        const classes: string[] = ['coordinate-input'];
        const size = this.size;
        const type = this.type;

        // 尺寸映射
        if (size === 'small') {
            classes.push('coordinate-input--sm');
        } else if (size === 'large') {
            classes.push('coordinate-input--lg');
        } else {
            classes.push('coordinate-input--md');
        }
        if (type === 'both') {
            classes.push('coordinate-input--horizontal');
        }

        return classes.join(' ');
    }

    /**
     * 获取 DMS 输入框的 class
     */
    getDmsInputClasses(coordType: 'latitude' | 'longitude'): string {
        const classes: string[] = [];
        const isFocused = this.#focused[coordType];
        const isDisabled = this.$data.disabled;
        const isReadonly = this.$data.readonly;

        if (isFocused) classes.push('dms-input--focused');
        if (isDisabled) classes.push('dms-input--disabled');
        if (isReadonly) classes.push('dms-input--readonly');

        return classes.join(' ');
    }

    /**
     * 获取方向选择器的 class
     */
    getDirectionClasses(coordType: 'latitude' | 'longitude'): string {
        const classes: string[] = ['dms-input__direction'];
        const isOpen = coordType === 'latitude' ? this.$data.latitudeDirectionOpen : this.$data.longitudeDirectionOpen;

        if (isOpen) classes.push('dms-input__direction--open');

        return classes.join(' ');
    }

    /**
     * 获取方向选项的 class
     */
    getDirectionOptionClasses(coordType: 'latitude' | 'longitude', direction: string): string {
        const classes: string[] = ['dms-input__direction-option'];
        const currentDirection = coordType === 'latitude' ? this.#latitudeDms.direction : this.#longitudeDms.direction;

        if (currentDirection === direction) classes.push('dms-input__direction-option--selected');

        return classes.join(' ');
    }

    /**
     * 获取秒输入框的 placeholder
     * 根据 precision 参数动态生成
     */
    getSecondsPlaceholder(): string {
        const precision = this.$data.precision ?? 3;
        if (precision === 0) {
            return '00';
        }
        return '00.' + '0'.repeat(precision);
    }

    /**
     * 获取度 / 分 / 秒输入框的 placeholder
     *
     * 提供了 placeholder 属性时三个字段统一使用该文案；未提供时沿用各自默认值。
     */
    getFieldPlaceholder(field: 'degrees' | 'minutes' | 'seconds'): string {
        if (this.$data.placeholder) {
            return this.$data.placeholder;
        }
        if (field === 'seconds') {
            return this.getSecondsPlaceholder();
        }
        return field === 'degrees' ? '0' : '00';
    }

    /**
     * 获取秒输入框的 step 属性
     */
    getSecondsStep(): string {
        const precision = this.$data.precision ?? 3;
        if (precision === 0) {
            return '1';
        }
        return '0.' + '0'.repeat(precision - 1) + '1';
    }

    /**
     * 获取 DMS 值用于显示
     */
    getDmsDisplayValue(coordType: 'latitude' | 'longitude', field: keyof DMS): string {
        const dms = coordType === 'latitude' ? this.#latitudeDms : this.#longitudeDms;
        const value = dms[field];

        if (field === 'seconds') {
            // 秒值根据 precision 参数保留小数位数，但0值显示为空
            const precision = this.$data.precision ?? 3;
            if (typeof value === 'number' && !isNaN(value) && value > 0) {
                // 如果是整数，不显示小数部分
                if (value === Math.floor(value)) {
                    return String(Math.floor(value));
                }
                return value.toFixed(precision);
            }
            return '';
        }
        if (field === 'direction') {
            return value as string;
        }

        return value !== undefined && value !== null && !isNaN(Number(value)) && Number(value) > 0 ? String(value) : '';
    }

    /**
     * 获取十进制显示值
     */
    getDecimalDisplayValue(coordType: 'latitude' | 'longitude'): string {
        const value = coordType === 'latitude' ? this.$data.latitude : this.$data.longitude;
        if (value === undefined || isNaN(value)) return '-';
        // 十进制显示使用6位小数（与秒精度分开）
        return value.toFixed(6);
    }

    /**
     * 处理 DMS 输入
     */
    handleDmsInput(
        coordType: 'latitude' | 'longitude',
        field: 'degrees' | 'minutes' | 'seconds',
        event: InputEvent,
    ): void {
        if (this.$data.disabled || this.$data.readonly) return;

        const target = event.target as HTMLInputElement;
        let value = parseFloat(target.value);

        // 验证输入范围
        const limits = this.getFieldLimits(coordType, field);
        if (isNaN(value)) {
            value = 0;
        } else if (value < limits.min) {
            value = limits.min;
        } else if (value > limits.max) {
            value = limits.max;
        }

        // 更新 DMS 值
        const dms = coordType === 'latitude' ? this.#latitudeDms : this.#longitudeDms;
        dms[field] = value;

        // 更新十进制值
        this.updateDecimalValue(coordType);

        // 自动跳转到下一个输入框
        if (this.$data.autoTab !== false && this.shouldAutoTab(field, value, limits.max)) {
            this.focusNextInput(coordType, field);
        }
    }

    /**
     * 处理度分秒输入框的 change 事件
     */
    handleDmsChange(
        _coordType: 'latitude' | 'longitude',
        _field: 'degrees' | 'minutes' | 'seconds',
        _event: Event,
    ): void {
        // change 事件由原生输入框触发，需要手动派发到组件外部
        this.dispatchEvent(
            new Event('change', {
                bubbles: true,
                composed: true,
            }),
        );
    }

    /**
     * 处理秒输入框的 change 事件
     */
    handleSecondsChange(coordType: 'latitude' | 'longitude', event: Event): void {
        const target = event.target as HTMLInputElement;
        let value = parseFloat(target.value);

        // 验证输入范围
        const limits = this.getFieldLimits(coordType, 'seconds');
        if (isNaN(value)) {
            value = 0;
        } else if (value < limits.min) {
            value = limits.min;
        } else if (value > limits.max) {
            value = limits.max;
        }

        // 根据精度格式化
        const precision = this.$data.precision ?? 3;
        value = parseFloat(value.toFixed(precision));

        // 更新 DMS 值
        const dms = coordType === 'latitude' ? this.#latitudeDms : this.#longitudeDms;
        dms.seconds = value;

        // 更新十进制值
        this.updateDecimalValue(coordType);

        this.refresh();
        this.updateSecondsInputs();

        // change 事件由原生输入框触发，需要手动派发到组件外部
        this.dispatchEvent(
            new Event('change', {
                bubbles: true,
                composed: true,
            }),
        );
    }

    /**
     * 判断是否满足自动跳转条件
     * 对于秒输入，需要根据精度参数判断是否包含小数点
     */
    private shouldAutoTab(field: 'degrees' | 'minutes' | 'seconds', value: number, max: number): boolean {
        // 度和分：当位数达到最大值位数时自动跳转
        if (field !== 'seconds') {
            const valueStr = String(Math.floor(value));
            const maxStr = String(Math.floor(max));
            return valueStr.length >= maxStr.length;
        }

        // 秒：根据精度参数判断是否跳转
        // 获取精度（默认3位小数）
        const precision = this.$data.precision ?? 3;

        // 将值转为字符串，检查小数位数
        const valueStr = String(value);
        const decimalIndex = valueStr.indexOf('.');

        // 如果没有小数点，且精度>0，不跳转（用户可能还要输入小数）
        if (decimalIndex === -1) {
            // 整数部分位数是否已达到最大值位数
            const intPart = Math.floor(value);
            const intStr = String(intPart);
            const maxStr = String(Math.floor(max));
            // 只有整数部分达到最大值位数，才允许跳转
            return intStr.length >= maxStr.length;
        }

        // 有小数点，检查小数位数是否达到精度
        const decimalPlaces = valueStr.length - decimalIndex - 1;
        return decimalPlaces >= precision;
    }

    /**
     * 聚焦到下一个输入框
     */
    private focusNextInput(coordType: 'latitude' | 'longitude', currentField: 'degrees' | 'minutes' | 'seconds'): void {
        const fieldMap: Record<string, string> = {
            degrees: 'Minutes',
            minutes: 'Seconds',
            seconds: 'Direction',
        };

        const nextField = fieldMap[currentField];
        if (!nextField) return;

        const refName = `${coordType}${nextField}Input`;
        const nextInput = this.$refs[refName] as HTMLElement | undefined;
        if (nextInput) {
            nextInput.focus();
            if (nextInput instanceof HTMLInputElement) {
                nextInput.select();
            }
        }
    }

    /**
     * 切换方向下拉框
     */
    toggleDirection(coordType: 'latitude' | 'longitude'): void {
        if (this.$data.disabled || this.$data.readonly) return;

        const key = coordType === 'latitude' ? 'latitudeDirectionOpen' : 'longitudeDirectionOpen';
        const isOpen = this.$data[key] || false;

        // 关闭另一个下拉框
        this.$data.latitudeDirectionOpen = false;
        this.$data.longitudeDirectionOpen = false;

        // 切换当前下拉框
        this.$data[key] = !isOpen;
        this.refresh();

        // 如果打开了下拉框，注册外部点击关闭事件
        if (this.$data[key]) {
            this.registerCloseHandler();
        }
    }

    /**
     * 处理下拉框点击（阻止冒泡到 toggleDirection）
     */
    handleDropdownClick(event: Event): void {
        event.stopPropagation();
    }

    /**
     * 方向开关键盘事件（Enter / Space 切换，Escape 关闭）
     */
    handleDirectionKeydown(coordType: 'latitude' | 'longitude', event: KeyboardEvent): void {
        if (event.key === 'Escape') {
            if (!this.$data.latitudeDirectionOpen && !this.$data.longitudeDirectionOpen) return;
            event.preventDefault();
            event.stopPropagation();
            this.$data.latitudeDirectionOpen = false;
            this.$data.longitudeDirectionOpen = false;
            this.refresh();
            return;
        }

        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            event.stopPropagation();
            this.toggleDirection(coordType);
        }
    }

    /**
     * 方向选项键盘事件（Enter / Space 选择，选择后焦点回到开关）
     */
    handleDirectionOptionKeydown(
        coordType: 'latitude' | 'longitude',
        direction: Direction,
        event: KeyboardEvent,
    ): void {
        if (event.key !== 'Enter' && event.key !== ' ') return;

        // 阻止冒泡，避免同时触发方向开关的键盘处理逻辑
        event.preventDefault();
        event.stopPropagation();
        this.selectDirection(coordType, direction);

        const refName = coordType === 'latitude' ? 'latitudeDirectionInput' : 'longitudeDirectionInput';
        (this.$refs[refName] as HTMLElement | undefined)?.focus();
    }

    /**
     * 选择方向
     */
    selectDirection(coordType: 'latitude' | 'longitude', direction: Direction): void {
        if (this.$data.disabled || this.$data.readonly) return;

        const before = coordType === 'latitude' ? this.$data.latitude : this.$data.longitude;
        const dms = coordType === 'latitude' ? this.#latitudeDms : this.#longitudeDms;
        dms.direction = direction;

        // 关闭下拉框
        const key = coordType === 'latitude' ? 'latitudeDirectionOpen' : 'longitudeDirectionOpen';
        this.$data[key] = false;

        // 更新十进制值
        this.updateDecimalValue(coordType);
        this.refresh();

        // 方向改变会导致十进制值符号翻转（如 N → S），需要通知外部
        const after = coordType === 'latitude' ? this.$data.latitude : this.$data.longitude;
        if ((before ?? 0) !== (after ?? 0)) {
            this.dispatchEvent(
                new Event('change', {
                    bubbles: true,
                    composed: true,
                }),
            );
        }
    }

    /**
     * 处理聚焦
     */
    handleFocus(coordType: 'latitude' | 'longitude', _event: FocusEvent): void {
        this.#focused[coordType] = true;
        this.refresh();
    }

    /**
     * 处理失焦
     */
    handleBlur(coordType: 'latitude' | 'longitude', _event: FocusEvent): void {
        this.#focused[coordType] = false;
        this.refresh();
    }

    /**
     * 处理秒输入框失焦
     */
    handleSecondsBlur(coordType: 'latitude' | 'longitude', event: FocusEvent): void {
        this.#focused[coordType] = false;

        const target = event.target as HTMLInputElement;
        let value = parseFloat(target.value);

        // 验证输入范围
        const limits = this.getFieldLimits(coordType, 'seconds');
        if (isNaN(value)) {
            value = 0;
        } else if (value < limits.min) {
            value = limits.min;
        } else if (value > limits.max) {
            value = limits.max;
        }

        // 根据精度格式化
        const precision = this.$data.precision ?? 3;
        value = parseFloat(value.toFixed(precision));

        // 更新 DMS 值
        const dms = coordType === 'latitude' ? this.#latitudeDms : this.#longitudeDms;
        dms.seconds = value;

        // 更新十进制值
        this.updateDecimalValue(coordType);

        this.refresh();
        this.updateSecondsInputs();
    }

    /**
     * 处理秒输入框键盘事件
     */
    handleSecondsKeyDown(_coordType: 'latitude' | 'longitude', event: KeyboardEvent): void {
        const target = event.target as HTMLInputElement;
        const precision = this.$data.precision ?? 3;
        const key = event.key;

        // 允许控制键
        if (['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Enter', 'Escape'].includes(key)) {
            // 控制键允许默认行为，事件自然传播
            return;
        }

        // 允许 Ctrl/Cmd + A/C/V/X
        if ((event.ctrlKey || event.metaKey) && ['a', 'c', 'v', 'x'].includes(key.toLowerCase())) {
            return;
        }

        // 只允许数字和小数点
        if (!/[0-9.]/.test(key)) {
            event.preventDefault();
            return;
        }

        // 处理小数点
        if (key === '.') {
            // 如果已经有小数点，阻止再次输入
            if (target.value.includes('.')) {
                event.preventDefault();
                return;
            }
            // 如果精度为0，阻止输入小数点
            if (precision === 0) {
                event.preventDefault();
                return;
            }
            return;
        }

        // 检查数值范围（秒最大59）
        const currentValue = target.value;
        const selectionStart = target.selectionStart ?? 0;
        const selectionEnd = target.selectionEnd ?? 0;

        // 构造输入后的值
        const newValue = currentValue.slice(0, selectionStart) + key + currentValue.slice(selectionEnd);
        const numValue = parseFloat(newValue);

        // 如果输入后的值超过59，阻止输入
        if (!isNaN(numValue) && numValue > 59) {
            event.preventDefault();
            return;
        }

        // 检查小数位数限制
        const decimalIndex = currentValue.indexOf('.');
        if (decimalIndex !== -1 && selectionStart > decimalIndex) {
            const decimalPlaces = currentValue.length - decimalIndex - 1;
            // 如果已经达到精度限制，阻止数字输入
            if (decimalPlaces >= precision) {
                event.preventDefault();
                return;
            }
        }
    }

    /**
     * 获取字段的限制范围
     */
    private getFieldLimits(
        coordType: 'latitude' | 'longitude',
        field: 'degrees' | 'minutes' | 'seconds',
    ): { min: number; max: number } {
        const isLatitude = coordType === 'latitude';

        switch (field) {
            case 'degrees':
                return { min: 0, max: isLatitude ? 90 : 180 };
            case 'minutes':
            case 'seconds':
                return { min: 0, max: 59 };
            default:
                return { min: 0, max: 0 };
        }
    }

    /**
     * 更新十进制值
     */
    private updateDecimalValue(coordType: 'latitude' | 'longitude'): void {
        const dms = coordType === 'latitude' ? this.#latitudeDms : this.#longitudeDms;
        const decimal = this.dmsToDecimal(dms);

        if (coordType === 'latitude') {
            this.$data.latitude = decimal;
        } else {
            this.$data.longitude = decimal;
        }

        this.refresh();
    }

    /**
     * DMS 转十进制
     */
    private dmsToDecimal(dms: DMS): number {
        let decimal = dms.degrees + dms.minutes / 60 + dms.seconds / 3600;

        // 根据方向调整符号
        if (dms.direction === 'S' || dms.direction === 'W') {
            decimal = -decimal;
        }

        // 保留完整精度，不做截断，确保 DMS -> 十进制 -> DMS 可以还原
        return decimal;
    }

    /**
     * 十进制转 DMS
     */
    private decimalToDms(decimal: number, coordType: 'latitude' | 'longitude'): DMS {
        const isLatitude = coordType === 'latitude';
        let direction: Direction = isLatitude ? 'N' : 'E';

        // 处理负值
        if (decimal < 0) {
            decimal = -decimal;
            direction = isLatitude ? 'S' : 'W';
        }

        const degrees = Math.floor(decimal);
        const minutesDecimal = (decimal - degrees) * 60;
        const minutes = Math.floor(minutesDecimal);
        const seconds = parseFloat(((minutesDecimal - minutes) * 60).toFixed(3));

        return { degrees, minutes, seconds, direction };
    }

    /**
     * 获取坐标值（十进制）
     */
    getValue(): Coordinate {
        return {
            latitude: this.$data.latitude || 0,
            longitude: this.$data.longitude || 0,
        };
    }

    /**
     * 获取 DMS 格式的坐标值
     */
    getDmsCoordinateValue(): DMSCoordinate {
        return {
            latitude: { ...this.#latitudeDms },
            longitude: { ...this.#longitudeDms },
        };
    }

    /**
     * 设置坐标值（十进制）
     */
    setValue(latitude: number, longitude: number): void {
        this.$data.latitude = latitude;
        this.$data.longitude = longitude;
        this.#latitudeDms = this.decimalToDms(latitude, 'latitude');
        this.#longitudeDms = this.decimalToDms(longitude, 'longitude');
        this.refresh();
        // 秒输入框没有 :value 绑定，需显式同步
        this.updateSecondsInputs();
    }

    /**
     * 清空值
     */
    clear(): void {
        this.$data.latitude = 0;
        this.$data.longitude = 0;
        this.#latitudeDms = { degrees: 0, minutes: 0, seconds: 0, direction: 'N' };
        this.#longitudeDms = { degrees: 0, minutes: 0, seconds: 0, direction: 'E' };
        this.refresh();
        // 秒输入框没有 :value 绑定，需显式同步
        this.updateSecondsInputs();

        // 派发原生 clear 事件
        this.dispatchEvent(
            new Event('clear', {
                bubbles: true,
                composed: true,
            }),
        );
    }

    /**
     * value 属性 getter
     * 返回坐标值对象 { latitude, longitude }
     */
    get value(): Coordinate {
        return this.getValue();
    }

    /**
     * value 属性 setter
     * 接受坐标值对象 { latitude, longitude } 或 [latitude, longitude]
     */
    set value(val: Coordinate | [number, number]) {
        if (Array.isArray(val)) {
            this.setValue(val[0], val[1]);
        } else {
            this.setValue(val.latitude, val.longitude);
        }
    }
}

export default SolelyCoordinateInput;
export { SolelyCoordinateInput };
