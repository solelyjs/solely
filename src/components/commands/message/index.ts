import type { MessageOptions, MessageInstance, MessageConfig, MessageType, MessagePlacement } from './types';
import {
    generateId,
    injectStyle,
    createElement,
    createLinearIcon,
    addClosingAnimation,
    observeTheme,
    ANIMATION_DURATION,
    Z_INDEX,
} from '../utils';
import { oneOf } from '../../../shared/enum';
import { createStatusIcon } from '../../../shared/icons';
import styles from './style.css?inline';

const STYLE_ID = 'solely-message-styles';

/** 命令式入口常接动态值：非法 placement 会让容器缺少 inset，消息漂到错误位置 */
function normalizePlacement(placement: unknown): MessagePlacement {
    return oneOf(
        placement,
        ['top', 'topLeft', 'topRight', 'bottom', 'bottomLeft', 'bottomRight', 'left', 'right'],
        'top',
    );
}

const globalConfig: MessageConfig = {
    duration: 3000,
    maxCount: 5,
    gap: 8,
    top: 24,
    bottom: 24,
    left: 24,
    right: 24,
    placement: 'top',
};

let containerCleanupTimer: number | undefined;
/** 进行中的关闭任务：同一 id 复用同一个 Promise，destroy() 才能等到动画结束 */
const closingTasks = new Map<number, Promise<void>>();

interface MessageInfo {
    id: number;
    element: HTMLElement;
    timer?: number;
    onClose?: () => void;
    placement: MessagePlacement;
}

const messageList: MessageInfo[] = [];

// 创建 Loading 旋转图标（纯 CSS）
function createLoadingSpinner(): HTMLElement {
    return createElement('span', { className: 'solely-message__loading-spinner' });
}

const ICON_MAP: Record<MessageType, string | Element | (() => Element)> = {
    // 惰性创建：模块顶层调用 document.createElement 会导致 Node/SSR 下 import 直接崩溃
    info: () => createStatusIcon('info'),
    success: () => createStatusIcon('success'),
    warning: () => createStatusIcon('warning'),
    error: () => createStatusIcon('error'),
    loading: createLoadingSpinner,
};

/** 命令式入口常接动态值：非法 type 统一回退 info，避免 ICON_MAP 取空后抛 TypeError */
function normalizeMessageType(type: unknown): MessageType {
    return typeof type === 'string' && Object.prototype.hasOwnProperty.call(ICON_MAP, type)
        ? (type as MessageType)
        : 'info';
}

// ---------- 样式与主题 ----------
function ensureStylesInjected(): void {
    injectStyle(STYLE_ID, styles);
}

const containers: Map<string, { element: HTMLElement; cleanupTheme: () => void }> = new Map();

function getContainer(placement: MessagePlacement = 'top'): HTMLElement {
    const containerKey = normalizePlacement(placement);
    if (containers.has(containerKey)) {
        return (containers.get(containerKey) as { element: HTMLElement; cleanupTheme: () => void }).element;
    }

    const container = createElement('div', {
        className: 'solely-message-container',
    });

    // 根据位置设置样式
    const styles: Partial<CSSStyleDeclaration> = {
        position: 'fixed',
        display: 'flex',
        flexDirection: 'column',
        gap: `${globalConfig.gap}px`,
        pointerEvents: 'none',
        zIndex: String(Z_INDEX.TOAST),
    };

    switch (containerKey) {
        // 顶部位置
        case 'top':
            styles.top = `${globalConfig.top}px`;
            styles.left = '50%';
            styles.transform = 'translateX(-50%)';
            break;
        case 'topLeft':
            styles.top = `${globalConfig.top}px`;
            styles.left = `${globalConfig.left}px`;
            styles.alignItems = 'flex-start';
            break;
        case 'topRight':
            styles.top = `${globalConfig.top}px`;
            styles.right = `${globalConfig.right}px`;
            styles.alignItems = 'flex-end';
            break;
        // 底部位置
        case 'bottom':
            styles.bottom = `${globalConfig.bottom}px`;
            styles.left = '50%';
            styles.transform = 'translateX(-50%)';
            break;
        case 'bottomLeft':
            styles.bottom = `${globalConfig.bottom}px`;
            styles.left = `${globalConfig.left}px`;
            styles.alignItems = 'flex-start';
            break;
        case 'bottomRight':
            styles.bottom = `${globalConfig.bottom}px`;
            styles.right = `${globalConfig.right}px`;
            styles.alignItems = 'flex-end';
            break;
        // 左侧居中
        case 'left':
            styles.top = '50%';
            styles.left = `${globalConfig.left}px`;
            styles.transform = 'translateY(-50%)';
            styles.alignItems = 'flex-start';
            break;
        // 右侧居中
        case 'right':
            styles.top = '50%';
            styles.right = `${globalConfig.right}px`;
            styles.transform = 'translateY(-50%)';
            styles.alignItems = 'flex-end';
            break;
    }

    Object.assign(container.style, styles);

    document.body.appendChild(container);
    ensureStylesInjected();

    // 使用共享主题观察者
    const cleanupTheme = observeTheme(() => container);

    containers.set(containerKey, { element: container, cleanupTheme });
    return container;
}

function scheduleContainerCleanup(): void {
    // 测试环境销毁 / SSR 场景没有 window：直接跳过清理，避免 unhandled rejection
    if (typeof window === 'undefined') return;
    if (containerCleanupTimer) {
        clearTimeout(containerCleanupTimer);
    }
    containerCleanupTimer = window.setTimeout(() => {
        if (messageList.length === 0) {
            containers.forEach((entry, placement) => {
                if (entry.element.childElementCount === 0) {
                    entry.element.remove();
                    entry.cleanupTheme();
                    containers.delete(placement);
                }
            });
        }
        containerCleanupTimer = undefined;
    }, 300);
}

// ---------- 创建元素 ----------
function createIconElement(icon: string | Element, type: MessageType): HTMLElement {
    const iconEl = createElement('span', {
        className: `solely-message__icon solely-message__icon--${type}`,
    });

    if (typeof icon === 'string') {
        iconEl.textContent = icon;
    } else {
        iconEl.appendChild(icon.cloneNode(true));
    }

    return iconEl;
}

function createMessageElement(options: MessageOptions, id: number): HTMLElement {
    const type = normalizeMessageType(options.type);
    const showIcon = options.showIcon !== false;
    const shouldClone = options.cloneElement ?? true;

    const element = createElement('div', {
        className: `solely-message solely-message--${type}${options.className ? ` ${options.className}` : ''}`,
        styles: options.style,
    });

    element.setAttribute('role', type === 'error' || type === 'warning' ? 'alert' : 'status');
    element.setAttribute('aria-live', type === 'error' || type === 'warning' ? 'assertive' : 'polite');

    // 标题行：图标 + 主文本 + 关闭按钮；描述作为第二行独立子元素，
    // 避免自动宽度 inline-flex 中描述参与同行固有宽度计算导致气泡被撑宽
    const header = createElement('div', { className: 'solely-message__header' });

    if (showIcon) {
        const iconSource = options.icon ?? ICON_MAP[type];
        // icon="" 明确表示不要图标，不渲染空占位
        if (iconSource !== '') {
            const icon = createIconElement(typeof iconSource === 'function' ? iconSource() : iconSource, type);
            header.appendChild(icon);
        }
    }

    const content = createElement('span', { className: 'solely-message__content' });

    const textEl = createElement('span', {
        className: 'solely-message__text',
    });

    // 支持字符串和 DOM 元素作为内容
    if (typeof options.content === 'string') {
        textEl.textContent = options.content;
    } else if (options.content instanceof HTMLElement) {
        textEl.appendChild(shouldClone ? options.content.cloneNode(true) : options.content);
    }

    content.appendChild(textEl);
    header.appendChild(content);

    if (options.closable) {
        const close = createElement('button', {
            className: 'solely-message__close',
            attrs: { type: 'button', 'aria-label': '关闭' },
        });
        close.appendChild(createLinearIcon('close'));
        close.onclick = () => closeMessage(id);
        header.appendChild(close);
    }

    element.appendChild(header);

    if (options.description) {
        const descEl = createElement('span', {
            className: 'solely-message__description',
        });

        // 支持字符串和 DOM 元素作为描述
        if (typeof options.description === 'string') {
            descEl.textContent = options.description;
        } else if (options.description instanceof HTMLElement) {
            descEl.appendChild(shouldClone ? options.description.cloneNode(true) : options.description);
        }

        element.appendChild(descEl);
    }

    return element;
}

// ---------- 关闭消息 ----------
function closeMessage(id: number): Promise<void> {
    const pending = closingTasks.get(id);
    if (pending) return pending;

    const task = performClose(id);
    closingTasks.set(id, task);
    // 用 then 的双回调清理，避免 finally 派生的 rejected Promise 变成 unhandled rejection
    void task.then(
        () => closingTasks.delete(id),
        () => closingTasks.delete(id),
    );
    return task;
}

async function performClose(id: number): Promise<void> {
    const index = messageList.findIndex(m => m.id === id);
    if (index === -1) return;

    const message = messageList[index];

    if (message.timer) {
        clearTimeout(message.timer);
        message.timer = undefined;
    }

    await addClosingAnimation(message.element, ANIMATION_DURATION.NORMAL);

    message.element.remove();

    const currentIndex = messageList.findIndex(m => m.id === id);
    if (currentIndex !== -1) {
        messageList.splice(currentIndex, 1);
    }

    try {
        message.onClose?.();
    } catch (err) {
        console.error('[Solely Message] onClose callback error:', err);
    }

    scheduleContainerCleanup();
}

// ---------- 公开 API ----------
function open(options: MessageOptions): MessageInstance {
    const id = generateId();
    const placement = normalizePlacement(options.placement || globalConfig.placement);
    const container = getContainer(placement);

    // 只检查对应位置的消息数量；关闭动画中的消息不再占位，
    // 否则批量打开时新消息会重复淘汰同一条正在关闭的消息，最终超出 maxCount。
    const activeAtPlacement = messageList.filter(m => m.placement === placement && !closingTasks.has(m.id));
    while (activeAtPlacement.length >= globalConfig.maxCount) {
        const oldestMessage = activeAtPlacement.shift();
        if (!oldestMessage) break;
        closeMessage(oldestMessage.id);
    }

    const element = createMessageElement(options, id);
    container.appendChild(element);

    const messageInfo: MessageInfo = {
        id,
        element,
        onClose: options.onClose,
        placement,
    };

    const duration = options.duration ?? globalConfig.duration;
    if (duration > 0) {
        messageInfo.timer = window.setTimeout(() => {
            closeMessage(id);
        }, duration);
    }

    messageList.push(messageInfo);

    return {
        close: () => closeMessage(id),
        update: (newContent: string | HTMLElement | Partial<Pick<MessageOptions, 'content' | 'description'>>) => {
            if (typeof newContent === 'string' || newContent instanceof HTMLElement) {
                const textEl = element.querySelector('.solely-message__text') as HTMLElement;
                if (textEl) {
                    // 清空现有内容
                    textEl.innerHTML = '';

                    // 支持字符串和 DOM 元素
                    if (typeof newContent === 'string') {
                        textEl.textContent = newContent;
                    } else if (newContent instanceof HTMLElement) {
                        textEl.appendChild(newContent.cloneNode(true));
                    }
                }
                return;
            }
            if (newContent.content !== undefined) {
                const textEl = element.querySelector('.solely-message__text') as HTMLElement;
                if (textEl) {
                    // 清空现有内容
                    textEl.innerHTML = '';

                    // 支持字符串和 DOM 元素
                    if (typeof newContent.content === 'string') {
                        textEl.textContent = newContent.content;
                    } else if (newContent.content instanceof HTMLElement) {
                        textEl.appendChild(newContent.content.cloneNode(true));
                    }
                }
            }
            if (newContent.description !== undefined) {
                let descEl = element.querySelector('.solely-message__description') as HTMLElement;
                if (!descEl && newContent.description) {
                    descEl = createElement('span', {
                        className: 'solely-message__description',
                    });

                    // 支持字符串和 DOM 元素
                    if (typeof newContent.description === 'string') {
                        descEl.textContent = newContent.description;
                    } else if (newContent.description instanceof HTMLElement) {
                        descEl.appendChild(newContent.description.cloneNode(true));
                    }

                    element.appendChild(descEl);
                } else if (descEl) {
                    if (newContent.description) {
                        // 清空现有内容
                        descEl.innerHTML = '';

                        // 支持字符串和 DOM 元素
                        if (typeof newContent.description === 'string') {
                            descEl.textContent = newContent.description;
                        } else if (newContent.description instanceof HTMLElement) {
                            descEl.appendChild(newContent.description.cloneNode(true));
                        }
                    } else {
                        descEl.remove();
                    }
                }
            }
        },
    };
}

function info(
    content: string | HTMLElement,
    options?: number | Partial<Omit<MessageOptions, 'content' | 'type'>>,
): MessageInstance {
    const opts = typeof options === 'number' ? { duration: options } : options;
    return open({ content, type: 'info', ...opts });
}

function success(
    content: string | HTMLElement,
    options?: number | Partial<Omit<MessageOptions, 'content' | 'type'>>,
): MessageInstance {
    const opts = typeof options === 'number' ? { duration: options } : options;
    return open({ content, type: 'success', ...opts });
}

function warning(
    content: string | HTMLElement,
    options?: number | Partial<Omit<MessageOptions, 'content' | 'type'>>,
): MessageInstance {
    const opts = typeof options === 'number' ? { duration: options } : options;
    return open({ content, type: 'warning', ...opts });
}

function error(
    content: string | HTMLElement,
    options?: number | Partial<Omit<MessageOptions, 'content' | 'type'>>,
): MessageInstance {
    const opts = typeof options === 'number' ? { duration: options } : options;
    return open({ content, type: 'error', ...opts });
}

function loading(
    content: string | HTMLElement,
    options?: number | Partial<Omit<MessageOptions, 'content' | 'type'>>,
): MessageInstance {
    if (options === undefined) {
        return open({ content, type: 'loading', duration: 0, closable: true });
    }
    if (typeof options === 'number') {
        return open({ content, type: 'loading', duration: options, closable: true });
    }
    return open({
        content,
        type: 'loading',
        duration: 0,
        closable: true,
        ...options,
    });
}

function config(options: Partial<MessageConfig>): void {
    Object.assign(globalConfig, options);

    // 更新现有容器的样式
    containers.forEach((entry, placement) => {
        const container = entry.element;
        // 顶部位置
        if (options.top !== undefined) {
            if (['top', 'topLeft', 'topRight'].includes(placement)) {
                container.style.top = `${options.top}px`;
            }
        }
        // 底部位置
        if (options.bottom !== undefined) {
            if (['bottom', 'bottomLeft', 'bottomRight'].includes(placement)) {
                container.style.bottom = `${options.bottom}px`;
            }
        }
        // 左侧位置
        if (options.left !== undefined) {
            if (['topLeft', 'bottomLeft', 'left'].includes(placement)) {
                container.style.left = `${options.left}px`;
            }
        }
        // 右侧位置
        if (options.right !== undefined) {
            if (['topRight', 'bottomRight', 'right'].includes(placement)) {
                container.style.right = `${options.right}px`;
            }
        }
        if (options.gap !== undefined) {
            container.style.gap = `${options.gap}px`;
        }
    });
}

async function destroy(): Promise<void> {
    if (containerCleanupTimer) {
        clearTimeout(containerCleanupTimer);
        containerCleanupTimer = undefined;
    }
    const messages = [...messageList];
    await Promise.all(messages.map(m => closeMessage(m.id)));
}

export const Message = {
    open,
    info,
    success,
    warning,
    error,
    loading,
    config,
    destroy,
};

export default Message;
