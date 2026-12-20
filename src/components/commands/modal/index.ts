/**
 * Solely Modal 命令式组件
 * 模态对话框，支持多种类型和自定义配置
 * 使用公共样式系统，遵循 BEM 命名规范和 CSS 变量体系
 *
 * 使用方式：
 * ```typescript
 * import { Modal } from 'solely/components/commands';
 *
 * // 确认对话框
 * Modal.confirm({
 *   title: '确认删除？',
 *   content: '删除后无法恢复',
 *   onConfirm: () => deleteItem()
 * });
 *
 * // 信息提示
 * Modal.info({ title: '提示', content: '操作成功' });
 *
 * // 成功提示
 * Modal.success({ title: '成功', content: '保存完成' });
 *
 * // 错误提示
 * Modal.error({ title: '错误', content: '操作失败' });
 *
 * // 警告提示
 * Modal.warning({ title: '警告', content: '请谨慎操作' });
 * ```
 */

import type { ModalOptions, ModalInstance, ModalConfig, ModalType, ModalButton } from './types';
import {
    generateId,
    injectStyle,
    createElement,
    createLinearIcon,
    addClosingAnimation,
    safeAsyncCallback,
    observeTheme,
    ANIMATION_DURATION,
} from '../utils';
import { registerOverlay, type OverlayHandle } from '../../../shared/floating/overlay-stack';
import { oneOf } from '../../../shared/enum';
import { createStatusIcon } from '../../../shared/icons';
import styles from './style.css?inline';

const STYLE_ID = 'solely-modal-styles';

const globalConfig: ModalConfig = {
    width: 520,
    mask: true,
    maskClosable: true,
    okText: '确定',
    cancelText: '取消',
};

interface ModalInfo {
    id: number;
    element: HTMLElement;
    instance: ModalInstance | null;
    cleanup?: () => void;
    overlay?: OverlayHandle;
    /** 统一关闭回调：所有关闭路径都从这里触发一次 */
    onClose?: (result?: unknown) => void;
}

const modalList: ModalInfo[] = [];
// 正在关闭的 Modal：缓存关闭 Promise，避免 destroy() 在关闭动画期间空转
const closingTasks = new Map<number, Promise<void>>();
// 已通知过 onCancel 的实例：关闭动画期间重复点击遮罩/取消按钮时只回调一次
const cancelNotifiedIds = new Set<number>();

/** onCancel 只通知一次：关闭动画期间监听器尚未清理，可能被重复点击 */
function notifyCancelOnce(id: number, onCancel?: () => void): void {
    if (cancelNotifiedIds.has(id)) return;
    cancelNotifiedIds.add(id);
    onCancel?.();
}

/** 惰性创建状态图标：模块顶层不触碰 document（SSR 安全） */
const ICON_MAP: Record<ModalType, string | (() => Element)> = {
    info: () => createStatusIcon('info'),
    success: () => createStatusIcon('success'),
    warning: () => createStatusIcon('warning'),
    error: () => createStatusIcon('error'),
    confirm: () => createStatusIcon('question'),
};

function ensureStylesInjected(): void {
    injectStyle(STYLE_ID, styles);
}

async function closeModalById(id: number, result?: unknown): Promise<void> {
    // 已在关闭中：复用同一个 Promise，避免并发关闭或 destroy() 空转
    const running = closingTasks.get(id);
    if (running) return running;

    const task = (async () => {
        const index = modalList.findIndex(m => m.id === id);
        if (index === -1) {
            // 实例已不存在：顺手清理取消标记，避免 Set 单调增长
            cancelNotifiedIds.delete(id);
            return;
        }

        const modalInfo = modalList[index];

        // 关闭动画开始：出栈并停止 Esc / Tab 陷阱（焦点与锁在动画结束后释放）
        modalInfo.overlay?.deactivate();

        const mask = modalInfo.element.querySelector('.solely-modal-mask') as HTMLElement;
        const modal = modalInfo.element.querySelector('.solely-modal') as HTMLElement;

        if (mask) mask.classList.add('is-closing');
        if (modal) modal.classList.add('is-closing');

        await addClosingAnimation(modalInfo.element, ANIMATION_DURATION.NORMAL);

        // 清理事件监听器
        modalInfo.cleanup?.();

        // 重新查找索引（动画期间可能发生变化）
        const currentIndex = modalList.findIndex(m => m.id === id);
        if (currentIndex !== -1) {
            modalList[currentIndex].element.remove();
            modalList.splice(currentIndex, 1);
        }
        cancelNotifiedIds.delete(id);

        // 动画结束：还原焦点、释放 scroll lock 与 inert
        modalInfo.overlay?.dispose();

        // 任何关闭路径（确定/取消/关闭按钮/遮罩/Esc/close()）统一触发一次 onClose
        try {
            modalInfo.onClose?.(result);
        } catch (error) {
            console.error('[Solely Modal] onClose callback error:', error);
        }
    })();

    closingTasks.set(id, task);
    try {
        await task;
    } finally {
        closingTasks.delete(id);
    }
}

async function closeTopModal(): Promise<void> {
    if (modalList.length === 0) return;
    const topModal = modalList[modalList.length - 1];
    await closeModalById(topModal.id);
}

function createButton(
    text: string | HTMLElement,
    type: string,
    onClick: () => void | Promise<void>,
    cloneElement = false,
): HTMLButtonElement {
    const button = createElement('button', {
        className: `solely-modal__btn solely-modal__btn--${type === 'default' ? 'default' : type}`,
        attrs: { type: 'button' },
    }) as HTMLButtonElement;

    // 支持字符串和 DOM 元素作为按钮文字
    if (typeof text === 'string') {
        button.textContent = text;
    } else if (text instanceof HTMLElement) {
        button.appendChild(cloneElement ? text.cloneNode(true) : text);
    }

    button.onclick = () => safeAsyncCallback(onClick);

    return button;
}

function open(options: ModalOptions): ModalInstance {
    const id = generateId();

    ensureStylesInjected();

    // 非法 type 会让 ICON_MAP 取到 undefined、图标渲染成 "undefined"，必须白名单化
    const type = oneOf(options.type, ['info', 'success', 'warning', 'error', 'confirm'], 'info');
    const width = options.width ?? globalConfig.width;
    const showCancel = options.showCancel ?? type === 'confirm';
    const mask = options.mask ?? globalConfig.mask;
    const maskClosable = options.maskClosable ?? globalConfig.maskClosable;

    const wrap = createElement('div', {
        className: 'solely-modal-wrap',
        attrs: { tabIndex: '-1', part: 'wrap' },
    });

    // 主题适配（使用共享观察者）
    const cleanupTheme = observeTheme(() => wrap);

    // 存储需要清理的事件处理函数
    const handlersToCleanup: Array<{ element: HTMLElement; type: string; handler: EventListener }> = [];

    if (mask) {
        const maskEl = createElement('div', { className: 'solely-modal-mask' });
        if (maskClosable) {
            const handleMaskClick = () => {
                closeModalById(id);
                notifyCancelOnce(id, options.onCancel);
            };
            // onClose 由 closeModalById 统一触发，避免各路径遗漏或重复
            // 与清理逻辑统一使用 addEventListener，removeEventListener 才能生效
            maskEl.addEventListener('click', handleMaskClick);
            handlersToCleanup.push({ element: maskEl, type: 'click', handler: handleMaskClick });
        }
        wrap.appendChild(maskEl);
    }

    const titleId = `solely-modal-title-${id}`;
    const hasTitle =
        typeof options.title === 'string' ? (options.title || '').trim() !== '' : options.title instanceof HTMLElement;

    const modal = createElement('div', {
        className: `solely-modal${options.className ? ` ${options.className}` : ''}`,
        attrs: {
            role: 'dialog',
            'aria-modal': 'true',
            tabIndex: '-1',
            ...(hasTitle ? { 'aria-labelledby': titleId } : { 'aria-label': '对话框' }),
        },
        styles: {
            ...(options.style as Partial<CSSStyleDeclaration>),
            width: typeof width === 'number' ? `${width}px` : width,
        },
    });

    const header = createElement('div', { className: 'solely-modal__header' });

    // 根据 showIcon 决定是否显示图标，默认为 true
    // icon="" 明确表示不要图标；showIcon=false 优先级最高
    // 图标归属标题行：与标题同行放在头部，正文区域不再被图标占掉左侧一列
    const showIcon = options.showIcon !== false;
    const iconSource = options.icon ?? ICON_MAP[type];
    if (showIcon && iconSource !== '') {
        const icon = createElement('span', {
            className: `solely-modal__icon solely-modal__icon--${type}`,
        });
        if (typeof iconSource === 'string') {
            icon.textContent = iconSource;
        } else if (typeof iconSource === 'function') {
            icon.appendChild(iconSource());
        } else if (iconSource instanceof Element) {
            icon.appendChild(iconSource.cloneNode(true));
        }
        header.appendChild(icon);
    }

    const title = createElement('h3', {
        className: 'solely-modal__title',
        attrs: { id: titleId },
    });

    // 支持字符串和 DOM 元素作为标题
    if (typeof options.title === 'string') {
        title.textContent = options.title || '';
    } else if (options.title instanceof HTMLElement) {
        const shouldClone = options.cloneElement ?? false;
        title.appendChild(shouldClone ? options.title.cloneNode(true) : options.title);
    }

    header.appendChild(title);

    if (options.closable !== false) {
        const close = createElement('button', {
            className: 'solely-modal__close',
            attrs: { type: 'button', 'aria-label': '关闭', part: 'close' },
        });
        close.appendChild(createLinearIcon('close'));
        const handleCloseClick = () => {
            closeModalById(id);
        };
        close.addEventListener('click', handleCloseClick);
        handlersToCleanup.push({ element: close, type: 'click', handler: handleCloseClick });
        header.appendChild(close);
    }

    modal.appendChild(header);

    const body = createElement('div', { className: 'solely-modal__body' });

    const content = createElement('div', { className: 'solely-modal__content' });

    // 支持字符串和 DOM 元素作为内容
    if (typeof options.content === 'string') {
        content.textContent = options.content || '';
    } else if (options.content instanceof HTMLElement) {
        // 根据 cloneElement 选项决定是否克隆，默认不克隆以支持双向数据操作
        const shouldClone = options.cloneElement ?? false;
        content.appendChild(shouldClone ? options.content.cloneNode(true) : options.content);
    }

    body.appendChild(content);
    modal.appendChild(body);

    const footer = createElement('div', { className: 'solely-modal__footer' });

    if (options.buttons && options.buttons.length > 0) {
        options.buttons.forEach((buttonConfig: ModalButton) => {
            const btn = createButton(
                buttonConfig.text,
                buttonConfig.type || 'default',
                async () => {
                    await safeAsyncCallback(() => buttonConfig.onClick());
                },
                options.cloneElement,
            );
            if (buttonConfig.style) {
                Object.assign(btn.style, buttonConfig.style);
            }
            footer.appendChild(btn);
        });
    } else {
        if (showCancel) {
            const cancelBtn = createButton(
                options.cancelText || globalConfig.cancelText,
                'default',
                () => {
                    closeModalById(id);
                    notifyCancelOnce(id, options.onCancel);
                },
                options.cloneElement,
            );
            footer.appendChild(cancelBtn);
        }

        const okBtn = createButton(
            options.okText || globalConfig.okText,
            options.okType || 'primary',
            () => undefined,
            options.cloneElement,
        );

        // 异步 onConfirm：pending 期间按钮 loading / disabled，避免连点重复执行
        let confirmPending = false;
        const setConfirmPending = (value: boolean): void => {
            confirmPending = value;
            okBtn.disabled = value;
            okBtn.setAttribute('aria-busy', value ? 'true' : 'false');
            okBtn.classList.toggle('is-loading', value);
        };

        okBtn.onclick = () => {
            if (confirmPending) return;

            // 兼容 onOk（废弃别名），优先使用 onConfirm
            const confirmHandler = options.onConfirm || options.onOk;
            if (!confirmHandler) {
                closeModalById(id);
                return;
            }

            setConfirmPending(true);
            void safeAsyncCallback(() => confirmHandler()).then(result => {
                setConfirmPending(false);
                // 契约：返回 false 保持打开；其余返回值作为结果透传给 onClose
                if (result === false) return;
                closeModalById(id, result);
            });
        };
        footer.appendChild(okBtn);
    }

    modal.appendChild(footer);
    wrap.appendChild(modal);

    document.body.appendChild(wrap);

    // 注册浮层：z-index / Esc / 焦点陷阱 / scroll lock / 背景 inert 统一由基座接管
    const overlay = registerOverlay({
        kind: 'modal',
        // 以 wrap 作为浮层根节点：z-index 作用于遮罩+对话框整体，
        // 嵌套 modal 时也能让基座正确排除其它浮层、避免把下层对话框 inert 掉
        container: wrap,
        trigger: null,
        escClosable: true,
        trapFocus: true,
        lockScroll: true,
        inertBackground: true,
        autoFocus: true,
        initialFocus: modal,
        onEscape: () => {
            closeModalById(id);
        },
    });
    overlay.activate();

    // 创建清理函数
    const cleanup = () => {
        handlersToCleanup.forEach(({ element, type, handler }) => {
            element.removeEventListener(type, handler);
        });
        cleanupTheme();
    };

    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    modalList.push({ id, element: wrap, instance: null!, cleanup, overlay, onClose: options.onClose });

    const instance: ModalInstance = {
        close: () => {
            closeModalById(id);
        },
        update: (newOptions: Partial<ModalOptions>) => {
            // 更新标题
            if (newOptions.title !== undefined) {
                const titleEl = wrap.querySelector('.solely-modal__title') as HTMLElement;
                if (titleEl) {
                    // 清空现有内容
                    titleEl.innerHTML = '';

                    // 支持字符串和 DOM 元素
                    if (typeof newOptions.title === 'string') {
                        titleEl.textContent = newOptions.title;
                    } else if (newOptions.title instanceof HTMLElement) {
                        // 根据 cloneElement 选项决定是否克隆，默认不克隆
                        const shouldClone = newOptions.cloneElement ?? false;
                        titleEl.appendChild(shouldClone ? newOptions.title.cloneNode(true) : newOptions.title);
                    }

                    // 标题有无变化会影响可访问名称来源：有标题用 aria-labelledby，无标题回退 aria-label
                    const modalEl = wrap.querySelector('.solely-modal') as HTMLElement | null;
                    if (modalEl) {
                        const hasTitleNow =
                            typeof newOptions.title === 'string'
                                ? (newOptions.title || '').trim() !== ''
                                : newOptions.title instanceof HTMLElement;
                        if (hasTitleNow) {
                            modalEl.setAttribute('aria-labelledby', titleEl.id);
                            modalEl.removeAttribute('aria-label');
                        } else {
                            modalEl.removeAttribute('aria-labelledby');
                            modalEl.setAttribute('aria-label', '对话框');
                        }
                    }
                }
            }

            // 更新内容
            if (newOptions.content !== undefined) {
                const contentEl = wrap.querySelector('.solely-modal__content') as HTMLElement;
                if (contentEl) {
                    // 清空现有内容
                    contentEl.innerHTML = '';

                    // 支持字符串和 DOM 元素
                    if (typeof newOptions.content === 'string') {
                        contentEl.textContent = newOptions.content;
                    } else if (newOptions.content instanceof HTMLElement) {
                        // 根据 cloneElement 选项决定是否克隆，默认不克隆
                        const shouldClone = newOptions.cloneElement ?? false;
                        contentEl.appendChild(shouldClone ? newOptions.content.cloneNode(true) : newOptions.content);
                    }
                }
            }

            // 更新宽度
            if (newOptions.width !== undefined) {
                const modalEl = wrap.querySelector('.solely-modal') as HTMLElement;
                if (modalEl) {
                    modalEl.style.width =
                        typeof newOptions.width === 'number' ? `${newOptions.width}px` : newOptions.width;
                }
            }

            // 更新类名
            if (newOptions.className !== undefined) {
                const modalEl = wrap.querySelector('.solely-modal') as HTMLElement;
                if (modalEl) {
                    // 保留基础类名 'solely-modal'，替换其余类名
                    modalEl.className = `solely-modal ${newOptions.className}`.trim();
                }
            }

            // 更新样式
            if (newOptions.style !== undefined) {
                const modalEl = wrap.querySelector('.solely-modal') as HTMLElement;
                if (modalEl) {
                    Object.assign(modalEl.style, newOptions.style);
                }
            }
        },
    };

    const modalInfo = modalList.find(m => m.id === id);
    if (modalInfo) {
        modalInfo.instance = instance;
    }

    return instance;
}

function confirm(options: Omit<ModalOptions, 'type'>): ModalInstance {
    // 确认框默认不响应遮罩点击，避免误关；调用方可显式覆盖
    return open({ maskClosable: false, ...options, type: 'confirm', showCancel: true });
}

function info(options: Omit<ModalOptions, 'type'>): ModalInstance {
    return open({ ...options, type: 'info' });
}

function success(options: Omit<ModalOptions, 'type'>): ModalInstance {
    return open({ ...options, type: 'success' });
}

function error(options: Omit<ModalOptions, 'type'>): ModalInstance {
    return open({ ...options, type: 'error' });
}

function warning(options: Omit<ModalOptions, 'type'>): ModalInstance {
    return open({ ...options, type: 'warning' });
}

function config(options: Partial<ModalConfig>): void {
    Object.assign(globalConfig, options);
}

async function destroy(): Promise<void> {
    while (modalList.length > 0) {
        await closeTopModal();
    }
}

export const Modal = {
    open,
    confirm,
    info,
    success,
    error,
    warning,
    config,
    destroy,
};

export default Modal;
