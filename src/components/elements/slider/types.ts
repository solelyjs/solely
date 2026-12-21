/**
 * Slider 组件类型定义
 */

/** 单个刻度：文案 / 数字，或带 label、style（标签）、dotStyle（圆点）、tooltip（悬停提示）的配置对象 */
export type SliderMarkValue = string | number | { label?: string; style?: string; dotStyle?: string; tooltip?: string };

/** 刻度数据映射：key 为刻度数值，value 为刻度展示配置 */
export type SliderMarksData = Record<string | number, SliderMarkValue>;

/** 步长：数字步长，或 'marks' 表示吸附到 marksData 刻度 */
export type SliderStep = number | 'marks';

/** Tooltip 自定义内容：字符串 / 数字 / DOM 节点 */
export type SliderTooltipContent = string | number | HTMLElement;

/** Tooltip 格式化函数 */
export type SliderTooltipFormatter = (value: number) => SliderTooltipContent;

/** 滑块值：单值为 number，range 模式为 [起始值, 结束值] */
export type SliderValue = number | [number, number];

export interface SliderProps {
    /** 当前值（range 模式下为 [起始值, 结束值]） */
    value?: number | number[];
    /** 最小值 */
    min?: number;
    /** 最大值 */
    max?: number;
    /** 步长；传 'marks' 时吸附到 marksData 刻度 */
    step?: SliderStep;
    /** 是否禁用 */
    disabled?: boolean;
    /** 是否显示 Tooltip */
    tooltipVisible?: boolean;
    /** 是否双滑块范围选择 */
    range?: boolean;
    /** 是否显示刻度标记 */
    marks?: boolean;
    /** 刻度标记数据（对象映射，值可为字符串 / 数字或 { label, style, dotStyle, tooltip }） */
    marksData?: SliderMarksData;
    /** 是否垂直模式 */
    vertical?: boolean;
    /** 是否撑满父容器宽度 */
    block?: boolean;
    /** 是否反转方向（横向；未设置时自动跟随 dir="rtl"） */
    reverse?: boolean;
    /** 单滑块模式下的无障碍名称 */
    ariaLabel?: string;
    /** range 模式下起始手柄的无障碍名称 */
    startAriaLabel?: string;
    /** range 模式下结束手柄的无障碍名称 */
    endAriaLabel?: string;
    /** 表单字段名 */
    name?: string;
    /** 表单重置时的默认值（数字或 [起始值, 结束值] 的 JSON / 逗号分隔写法） */
    defaultValue?: string | number | number[];
}
