# Solely - 轻量级 Web 组件框架

<div align="center">

<img src="https://raw.githubusercontent.com/solelyjs/solely/main/public/solely.svg" alt="Solely Logo" width="180" />

**一个轻量级、现代化的 Web 组件开发框架**

[![npm version](https://img.shields.io/npm/v/solely.svg)](https://www.npmjs.com/package/solely)
[![codecov](https://codecov.io/gh/solelyjs/solely/branch/main/graph/badge.svg)](https://codecov.io/gh/solelyjs/solely)
[![VS Code Extension](https://img.shields.io/badge/VS%20Code-Solely-blue?logo=visualstudiocode)](https://marketplace.visualstudio.com/items?itemName=solely.solely-vscode)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue.svg)](https://www.typescriptlang.org/)

</div>

## 🎬 工作原理演示

[![Solely 工作原理演示](https://raw.githubusercontent.com/solelyjs/solely/main/docs/motion/poster.png)](https://solelyjs.github.io/solely/)

54 秒动画演示 Solely 从模板到 DOM 的完整链路：模板 → AST → IR → 渲染函数 → 响应式更新。

- 在线观看：<https://solelyjs.github.io/solely/>
- 本地打开：[docs/motion/index.html](./docs/motion/index.html)（支持 `?clean` 隐藏控制条、`?still&t=20` 静帧）

## ✨ 核心特性

- **🚀 高性能**：轻量级架构，浏览器运行时零依赖（`magic-string` 仅构建期使用），快速渲染
- **🔧 类型安全**：完整的 TypeScript 支持，类型提示完善
- **🎨 强大模板**：基于 AST 的模板编译，支持条件渲染和列表渲染
- **⚡ 响应式系统**：高效的响应式数据绑定，变更按微任务批量刷新
- **🧩 Web 组件**：原生 Web 组件支持，可自定义元素
- **🛡️ 安全可靠**：编译时模板固定，文本节点自动转义，SVG 图标注入前消毒
- **📦 插件系统**：灵活的插件扩展机制
- **🧪 测试覆盖**：1800+ 个单元测试，全量源码覆盖率 90%+（门禁 80%+）
- **🗺️ 路由支持**：内置路由系统，支持单页应用开发

## 📚 文档

- [工作原理演示](./docs/motion/index.html) - 54 秒动画了解 Solely 从模板到 DOM 的完整链路
- [快速开始指南](./docs/guide.md) - 从零开始学习 Solely
- [API 文档](./docs/api.md) - 完整的 API 参考
- [验证与发布检查清单](./docs/verification.md) - 改动后如何验证、发版前检查项
- [示例项目](./examples/) - 实际应用示例
- [VS Code 扩展](./vscode-extension/) - 语法高亮、智能跳转、错误诊断
- [插件系统](#插件系统) - 了解 Vite 插件的使用方法
- [安全机制说明](#安全机制) - 了解框架的 XSS 防护机制
- [安全演示](./examples/security-demo/) - 查看 XSS 防护实际效果

## 📦 安装

```bash
# 使用 npm
npm install solely

# 使用 yarn
yarn add solely

# 使用 pnpm
pnpm add solely
```

## 🛠️ VS Code 扩展

Solely 提供了官方 VS Code 扩展，为 `.html` 模板文件提供语法高亮、智能跳转、悬停提示和错误诊断。

### 安装

**方式一：通过 VS Code 扩展面板安装（推荐）**

按 `Ctrl+Shift+X` 打开扩展面板，搜索 **"Solely Framework Support"** 即可安装。

**方式二：通过命令行安装**

需确保 `code` 命令已在系统 PATH 中（可通过 `Shell Command: Install 'code' command in PATH` 命令添加）：

```bash
code --install-extension solely.solely-vscode
```

### 功能

| 功能         | 说明                                                                              |
| ------------ | --------------------------------------------------------------------------------- |
| **语法高亮** | `$data.xxx`、`this.xxx()`、`<If>`/`<For>`、`@click`、`ref="xxx"` 等均有独立配色   |
| **定义跳转** | Ctrl+点击模板中的方法名/属性名/引用，跳转到 TS 文件中对应定义                     |
| **悬停提示** | 鼠标悬停显示方法签名、属性信息和跳转提示                                          |
| **错误诊断** | `<If>`/`<ElseIf>`/`<Else>`/`<For>` 标签配对检查和嵌套错误提示                     |
| **模板关联** | 自动识别 `import template from './xxx.html?raw'` / `?solely`，正确关联 HTML 与 TS |

### 版本要求

- VS Code `>= 1.85.0`

## 🎯 快速开始

### 1. 创建一个简单的组件

创建一个 TypeScript 文件：

```typescript
// counter.ts
import { BaseElement, CustomElement } from 'solely';

@CustomElement({
    tagName: 'my-counter',
    template: `
    <div class="counter">
      <h2>计数器: {{ $data.count }}</h2>
      <button @click="$data.count++">增加</button>
    </div>
  `,
    props: [{ name: 'count', type: 'number' }],
    styles: `
    .counter {
      text-align: center;
      padding: 20px;
    }
    button {
      padding: 10px 20px;
      font-size: 16px;
      cursor: pointer;
    }
  `,
})
class MyCounter extends BaseElement<{ count: number }> {
    constructor() {
        super({ count: 0 });
    }
}
```

> **提示**：`super(initialData)` 传入的对象会成为该实例的 `$data` 响应式代理。若多个实例传入**同一个对象**，
> 它们会共享同一份状态（修改一个会同时触发另一个刷新）。需要实例隔离时，请为每个实例传入新对象；
> 开发模式下框架会对此输出告警。

### 2. 在 HTML 中使用

```html
<!-- index.html -->
<!DOCTYPE html>
<html lang="zh-CN">
    <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>Solely 示例</title>
        <script type="module" src="./counter.ts"></script>
    </head>
    <body>
        <my-counter></my-counter>
    </body>
</html>
```

## 🌐 浏览器支持与 SSR

### 浏览器基线

组件库依赖原生 Web Components 能力，支持基线为 **Chrome / Edge 84+、Firefox 98+、Safari 16.4+**。
Safari 16.4 是首个支持表单关联自定义元素（`formAssociated` / `ElementInternals`）的版本，是本库的硬底线。

低于基线时模块仍可导入，但会在运行期失败：缺少 `WeakRef` 时响应式系统初始化抛 `TypeError`；缺少
`requestSubmit` 时 `nativeType="submit"` 的按钮点击后表单不提交；缺少 `ElementInternals` 时表单关联告警并降级为
不参与表单。本库不提供 polyfill，也不做静默降级。

**结论：不为 `WeakRef` / `requestSubmit` 单独增加存在性守卫。** 两者在声明基线内均受支持，守卫只会覆盖同时缺少
`ElementInternals`、本就无法使用组件语义的旧环境，反而把「环境不达标」伪装成「组件静默失效」。
详见 [快速上手 · 浏览器支持基线](./docs/components-docs/views/quickstart.html)。

### SSR 限制

**服务端可以安全导入，但不可实例化。** 导入组件模块不会触发 `customElements.define`（装饰器在没有 `window` /
`customElements` 时会跳过注册），主题自动注入也会在没有 `document` 时跳过；但构造组件实例会调用
`this.attachShadow()`，在 Node 中报 `attachShadow is not a function`。

推荐用法：服务端只导入模块并输出标签字符串（如 `<solely-button>`），把组件模块放到客户端入口（hydration 之前）导入；
不要在服务端 `new` 组件，也不要调用依赖 DOM 的实例方法或主题 API。当前版本不提供 SSR 适配层与 hydration 支持。

## 📚 模板语法

所有模板必须是 **合法 HTML**；框架会提前编译成高效更新函数，无运行时解析开销。

### 语法对照表

| 功能         | 推荐语法                          | 兼容语法                          | 完整示例                                          |
| ------------ | --------------------------------- | --------------------------------- | ------------------------------------------------- |
| **文本插值** | `{{ 表达式 }}`                    | `{{ 表达式 }}`                    | `<span>{{ $data.msg }}</span>`                    |
| **属性绑定** | `:属性名="表达式"`                | `s-属性名="表达式"`               | `<img :src="$data.url" s-alt="$data.name">`       |
| **布尔属性** | `:属性名="表达式"`                | `s-属性名="表达式"`               | `<button :disabled="$data.loading">提交</button>` |
| **双向绑定** | `s-model="字段路径"`              | `s-model="字段路径"`              | `<input s-model="$data.username">`                |
| **原始事件** | `@事件名="语句"`                  | `on-事件名="语句"`                | `<button @click="$data.count++">增加</button>`    |
| **条件渲染** | `<If test="表达式">`              | `<If condition="表达式">`         | `<If test="$data.ok"><p>成功</p></If>`            |
| **显隐控制** | `<Show test="表达式">`            | `<Show condition="表达式">`       | `<Show test="$data.visible">内容</Show>`          |
| **列表渲染** | `<For each="数组" item="项变量">` | `<For each="数组" item="项变量">` | `<For each="$data.list" item="it">{{ it }}</For>` |
| **组件缓存** | `<If keepalive>`                  | -                                 | `<If test="$data.ok" keepalive>...</If>`          |
| **动态类**   | `:class="对象/数组/字符串"`       | `s-class="对象/数组/字符串"`      | `<div :class="{ active: $data.isActive }">`       |
| **动态样式** | `:style="对象"`                   | `s-style="对象"`                  | `<div :style="{ color: $data.c }">`               |

### 详细语法说明

#### 1. 文本插值

使用 `{{ 表达式 }}` 在模板中插入动态文本：

```html
<h1>Hello, {{ $data.name }}!</h1>
<p>总数: {{ $data.items.length }}</p>
<p>{{ $data.price * $data.quantity }}</p>
```

#### 2. 属性绑定

使用 `:属性名` 绑定动态属性（推荐）：

```html
<img :src="$data.imageUrl" :alt="$data.imageAlt" /> <a :href="$data.linkUrl">访问链接</a>
```

兼容语法：

```html
<img s-src="$data.imageUrl" s-alt="$data.imageAlt" /> <a s-href="$data.linkUrl">访问链接</a>
```

#### 3. 布尔属性

当表达式为真值时才会输出属性：

```html
<button :disabled="$data.isLoading">提交</button> <input :checked="$data.isAgreed" />
```

兼容语法：

```html
<button s-disabled="$data.isLoading">提交</button> <input s-checked="$data.isAgreed" />
```

#### 4. 双向绑定

使用 `s-model` 实现表单双向绑定（推荐）：

```html
<input s-model="$data.username" />
<textarea s-model="$data.content"></textarea>
<select s-model="$data.selectedId">
    <option value="1">选项1</option>
    <option value="2">选项2</option>
</select>
```

兼容语法：

```html
<input s-model="$data.username" />
<textarea s-model="$data.content"></textarea>
<select s-model="$data.selectedId">
    <option value="1">选项1</option>
    <option value="2">选项2</option>
</select>
```

#### 5. 事件处理

使用 `@事件名` 绑定事件，可直接读写 `$data`（推荐）：

```html
<button @click="$data.count++">增加</button>
<button @click="$data.items.push($data.newItem); $data.newItem=''">添加</button>
<input @input="$data.searchText = event.target.value" />
```

兼容语法：

```html
<button onclick="$data.count++">增加</button>
<button onclick="$data.items.push($data.newItem); $data.newItem=''">添加</button>
<input oninput="$data.searchText = event.target.value" />
```

#### 6. 条件渲染

使用 `<If>`、`<ElseIf>`、`<Else>` 进行条件渲染：

```html
<If test="$data.isLoggedIn">
    <p>欢迎回来，{{ $data.username }}!</p>
</If>
<ElseIf test="$data.isLoading">
    <p>加载中...</p>
</ElseIf>
<Else>
    <p>请登录</p>
</Else>
```

兼容语法：

```html
<If condition="$data.isLoggedIn">
    <p>欢迎回来，{{ $data.username }}!</p>
</If>
<ElseIf condition="$data.isLoading">
    <p>加载中...</p>
</ElseIf>
<Else>
    <p>请登录</p>
</Else>
```

#### 7. 显隐控制

使用 `<Show>` 控制元素显隐（隐藏时缓存 DOM 而非销毁，显示时从缓存恢复）：

```html
<Show test="$data.isVisible">
    <p>隐藏时 DOM 被缓存，显示时恢复，状态不丢失</p>
</Show>
```

> **`<Show>` 是 `<If keepalive>` 的语法糖**，编译时自动转换为单分支 Conditional + keepalive。适合频繁切换且需要保持状态的场景。
>
> **`<Show>` vs `<If>`**：`<Show>` 隐藏时将 DOM 移入缓存，显示时从缓存恢复，状态保留；`<If>` 根据条件渲染对应分支，切换时销毁/重建 DOM，适合条件稳定或需要完整生命周期控制的场景。

兼容语法：

```html
<Show condition="$data.isVisible">
    <p>隐藏时 DOM 被缓存，显示时恢复，状态不丢失</p>
</Show>
```

#### 8. 列表渲染

使用 `<For>` 渲染列表：

```html
<ul>
    <For each="$data.items" item="item" index="i">
        <li>{{ i + 1 }}. {{ item.name }}</li>
    </For>
</ul>
```

兼容语法：

```html
<ul>
    <For each="$data.items" item="item" index="i">
        <li>{{ i + 1 }}. {{ item.name }}</li>
    </For>
</ul>
```

#### 9. 组件缓存

在 `<If>` / `<ElseIf>` / `<Else>` 上添加 `keepalive` 属性，条件不满足时将 DOM 移入缓存而非销毁，切换回来时从缓存恢复：

```html
<If test="$data.tab === 'list'" keepalive>
    <my-heavy-list />
</If>
<ElseIf test="$data.tab === 'detail'" keepalive>
    <my-detail-view />
</ElseIf>
```

> **`keepalive` vs 普通 `If`**：普通 `If` 切换时会销毁/重建 DOM，状态丢失；`keepalive` 切换时将 DOM 移入缓存，状态保留。适合标签页切换等需要保持组件状态的场景。
>
> **keepalive 生命周期**：keepalive 分支失活时触发 `deactivated`（而非 `unmounted`），恢复时触发 `activated`（而非 `mounted`）。LRU 缓存淘汰时触发 `unmounted`（永久销毁）。嵌套 keepalive 不受支持。
>
> **keepalive 语义说明**：恢复时执行完整的 Reconciliation——内部 `<If>`/`<For>` 会根据当前数据重新求值，动态属性和动态文本也会同步更新。分支内部因条件/列表变化产生的多余节点会触发 `unmounted` 并清理事件，而非错误地进入 keepalive 缓存。

#### 10. 动态类

使用 `:class` 动态控制 CSS 类（推荐）：

```html
<div :class="{ active: $data.isActive, 'has-error': $data.hasError }">内容</div>
<!-- 也支持数组和字符串 -->
<div :class="[$data.class1, $data.class2]">内容</div>
```

兼容语法：

```html
<div s-class="{ active: $data.isActive, 'has-error': $data.hasError }">内容</div>
<!-- 也支持数组和字符串 -->
<div s-class="[$data.class1, $data.class2]">内容</div>
```

#### 11. 动态样式

使用 `:style` 动态设置样式（推荐）：

```html
<div :style="{ color: $data.textColor, fontSize: $data.fontSize + 'px' }">动态样式</div>
```

兼容语法：

```html
<div s-style="{ color: $data.textColor, fontSize: $data.fontSize + 'px' }">动态样式</div>
```

## 🏗️ 技术架构

Solely 采用模块化设计，主要由以下部分组成：

```
solely/
├── compiler/         # 模板编译器
│   ├── ir/           # 中间表示层
│   └── parser/       # AST 解析器
├── runtime/          # 运行时核心
│   ├── component/    # 组件基类和装饰器
│   ├── reactivity/   # 响应式系统
│   └── renderer/     # 渲染器
├── router/           # 路由系统
├── components/       # 组件库（元素组件 / 命令式组件 / 主题）
├── shared/           # 共享工具函数
├── types/            # TypeScript 类型定义
├── plugins/          # 插件系统
└── tests/            # 测试文件
```

### 核心模块说明

1. **编译器**：将模板转换为高效的渲染函数，支持 AST 解析和中间表示优化
2. **运行时**：包含组件系统、响应式系统、渲染器和路由系统
3. **响应式系统**：基于 Proxy 的响应式数据绑定，采用 DAG 弱引用双向图和全局代理生成器自动追踪依赖，支持路径过滤、批量防抖与深度比较
4. **路由系统**：顶层独立模块，支持单页应用的路由管理，包括路由定义、嵌套路由、路由守卫和 keepAlive 缓存
5. **插件系统**：提供扩展机制，支持自定义功能

## 🔌 插件系统

Solely 提供了强大的插件系统，支持构建时扩展。目前内置了 Vite 插件，用于模板预编译和构建优化。

### Vite 插件

Solely 提供了官方的 Vite 插件 `solelyVitePlugin`，用于在构建时将 HTML 模板预编译为高效的 IR（中间表示），提升运行时性能。

#### 安装

```bash
npm install solely
```

#### 基本配置

```typescript
// vite.config.ts
import { defineConfig } from 'vite';
import { solelyVitePlugin } from 'solely/plugin';

export default defineConfig({
    plugins: [
        solelyVitePlugin({
            precompile: true, // 启用预编译（默认 true）
            sourceMap: true, // 生成源码映射（默认 true）
            minify: false, // 压缩生成的代码（默认 false）
            debug: false, // 调试模式（默认 false）
        }),
    ],
});
```

#### 配置选项

| 选项         | 类型                                          | 默认值              | 说明                   |
| ------------ | --------------------------------------------- | ------------------- | ---------------------- |
| `precompile` | `boolean`                                     | `true`              | 是否启用模板预编译     |
| `sourceMap`  | `boolean`                                     | `true`              | 是否生成源码映射       |
| `minify`     | `boolean`                                     | `false`             | 是否压缩生成的代码     |
| `include`    | `string \| RegExp \| Array<string \| RegExp>` | `/\.html(?:\?\|$)/` | 包含的文件匹配模式     |
| `exclude`    | `string \| RegExp \| Array<string \| RegExp>` | `/node_modules/`    | 排除的文件匹配模式     |
| `debug`      | `boolean`                                     | `false`             | 调试模式，输出详细日志 |

#### 在组件中使用

使用 `?solely` 查询参数导入 HTML 模板，插件会自动将其预编译为 IR：

```typescript
// my-component.ts
import { BaseElement, CustomElement } from 'solely';
import template from './template.html?solely'; // 使用 ?solely 查询参数

@CustomElement({
    tagName: 'my-component',
    template, // 直接使用预编译的 IR
})
class MyComponent extends BaseElement {
    // ...
}
```

#### 预编译 vs 运行时编译

| 特性   | 预编译模式 (`?solely`)    | 运行时编译模式 (`?raw`) |
| ------ | ------------------------- | ----------------------- |
| 构建时 | 模板编译为 IR             | 保持原始 HTML 字符串    |
| 运行时 | 直接执行 IR，无解析开销   | 需要解析 HTML 并构建 IR |
| 性能   | 更高（推荐生产环境）      | 较低（适合开发环境）    |
| 包体积 | 较小（IR 比 HTML 更紧凑） | 较大（包含原始 HTML）   |

**开发环境**（使用运行时编译）：

```typescript
import template from './template.html?raw'; // 运行时编译
```

**生产环境**（使用预编译）：

```typescript
import template from './template.html?solely'; // 预编译
```

#### 热更新支持

插件支持 Vite 的热模块替换（HMR），当模板文件修改时会自动触发页面刷新：

```typescript
// vite.config.ts
export default defineConfig({
    plugins: [
        solelyVitePlugin({
            debug: true, // 启用调试模式查看 HMR 日志
        }),
    ],
});
```

#### 错误处理

插件具有健壮的错误处理机制：

- 编译失败时会自动回退到原始模板
- 在控制台输出详细的错误信息
- 不会中断构建流程

```typescript
// vite.config.ts
export default defineConfig({
    plugins: [
        solelyVitePlugin({
            debug: true, // 查看详细的编译日志和错误信息
        }),
    ],
});
```

## 🛡️ 安全机制

Solely 框架内置了多层安全防护机制，有效防止常见的 XSS（跨站脚本攻击）：

### 编译时安全

- **模板编译时固定**：模板在构建阶段编译为中间表示（IR），运行时无法更改模板结构
- **预编译模式无 `eval`**：使用 `?solely` 预编译时，表达式在构建期编译为普通函数，运行时不需要 `new Function`
- **运行时编译模式**：直接传入模板字符串时会使用 `new Function` 编译表达式，受 CSP 约束（需要 `'unsafe-eval'` 或改用预编译）

### 自动转义

- **文本插值安全**：`{{ }}` 的结果通过 `textContent` 写入，不会被浏览器解析为 HTML

    ```html
    <!-- 用户输入: <script>alert('XSS')</script> -->
    <div>{{ $data.userInput }}</div>
    <!-- 渲染结果: 原样显示 <script>alert('XSS')</script> 文本，不执行 -->
    ```

### URL 协议防护

- `:href` / `:src` / `:srcset` / `:action` / `:formaction` / `:poster` / `:xlink:href` 绑定会自动拦截
  `javascript:`、`vbscript:`、`data:text/html` 协议（含 `java\tscript:` 等混淆写法），开发模式下会打印告警
- `:srcdoc` 绑定默认拦截（iframe 内嵌 HTML 无法用协议白名单判断）
- 这只是兜底，仍建议业务层按白名单校验 URL

### SVG 消毒

`registerIcon` / `loadIconSprite` 注入的 SVG 会经过白名单消毒：

- 仅保留合法 SVG 元素，移除 `script`、`foreignObject` 及未知命名空间
- 移除 `on*` 事件属性，以及 SMIL 动画通过 `attributeName` 写入事件/危险 URL 的载荷
- `<style>` 保留（iconfont 依赖），但会移除包含 `@import`、`expression()`、`behavior:`、`-moz-binding` 的样式块

### 安全最佳实践

| ✅ 推荐做法                        | ❌ 避免做法                   |
| ---------------------------------- | ----------------------------- |
| 使用 `{{ }}` 插值显示用户内容      | 将用户输入绑定到 `:innerHTML` |
| 对用户输入进行验证和清理           | 直接操作 DOM 插入不可信内容   |
| 使用 CSP (Content Security Policy) | 信任未经检验的第三方 API 数据 |
| 富文本使用白名单过滤               | 动态构造模板字符串            |
| 对 `:href` 进行协议白名单过滤      | 将用户输入直接绑定到 `:href`  |
| 对 `:src` 也建议进行过滤           | -                             |
| 使用 `@click` 框架事件绑定         | -                             |

### 注意事项

⚠️ **`:innerHTML` 指令（高危）**：

- **永远不要**将用户输入绑定到 `:innerHTML`
- **永远不要**将第三方 API 数据直接绑定到 `:innerHTML`
- 仅对完全可信的静态内容使用 `:innerHTML`
- 如需渲染富文本，请使用专门的富文本组件并进行白名单过滤

⚠️ **`:href` 属性绑定（高危）**：

- 框架会默认拦截 `javascript:`、`vbscript:`、`data:text/html`（含混淆写法），但**不要**依赖它做业务校验
- 仍建议对 URL 进行协议白名单过滤（只允许 `http://`, `https://`）
- 示例：

    ```typescript
    function sanitizeUrl(url: string): string {
      if (!url) return '#';
      // 只允许 http/https 协议
      if (/^(https?:)?\/\//i.test(url)) {
        return url;
      }
      return '#';
    }
    // 使用过滤后的 URL
    <a :href="sanitizeUrl($data.userWebsite)">链接</a>
    ```

ℹ️ **`:src` 属性绑定（低风险）**：

- 虽然现代浏览器不会执行 `javascript:` 协议，但仍建议进行过滤
- Solely 框架不支持 IE，因此不存在旧版浏览器的风险

ℹ️ **`:onclick` 属性绑定（无风险）**：

- Solely 通过设置 DOM property 实现绑定，字符串值不会被执行
- 但仍建议使用 `@click` 框架事件绑定语法，语义更清晰

ℹ️ **`:style` 属性绑定（无风险）**：

- 通过 CSS `url('javascript:...')` 执行代码仅在旧版 IE 中有效
- Solely 框架不支持 IE，且现代浏览器已修复此漏洞

查看 [安全演示示例](./examples/security-demo/) 了解框架如何防护 XSS 攻击。

## 📖 API 参考

### CustomElement 装饰器

组件的注册装饰器，用于定义组件的元信息：

```typescript
@CustomElement({
  tagName: 'my-component',     // 必须：组件标签名
  template: '...',             // 必须：HTML 模板字符串或预编译 IR
  props: [...],                // 可选：属性定义，设置后会自动同步到 $data 中，外部修改会触发响应式
  styles: '...',               // 可选：组件样式
  shadowDOM: { use: true },    // 可选：使用 Shadow DOM
  dataChangeEvent: false       // 可选：关闭每次数据变更时的 dataChange 事件派发（默认开启）
})
```

#### Props 属性名转换规则

框架会自动处理属性名的转换，遵循 **HTML attribute 使用 kebab-case，组件内部使用 camelCase** 的约定：

| 声明方式                        | HTML 使用                 | 组件内部访问    | `$data` 键名 |
| ------------------------------- | ------------------------- | --------------- | ------------ |
| `props: ['myProp']`             | `<my-comp my-prop="x">`   | `this.myProp`   | `myProp`     |
| `props: [{ name: 'userName' }]` | `<my-comp user-name="x">` | `this.userName` | `userName`   |

**转换规则**：

- HTML attribute 名：camelCase → kebab-case（如 `myProp` → `my-prop`）
- 组件代码中：保持原始 camelCase（如 `this.myProp`）
- `$data` 对象：使用 camelCase 作为键名（如 `$data.myProp`）

> **注意**：如果属性名已经是 kebab-case（如 `a-b`），框架**不会**进行额外转换。此时 HTML 和代码中都需使用原始名称：
>
> ```typescript
> props: ['a-b']; // HTML: <my-comp a-b="x">, 代码: this['a-b'], $data['a-b']
> ```
>
> 建议统一使用 camelCase 命名，让框架自动处理转换。

```typescript
@CustomElement({
    tagName: 'user-card',
    template: `<div>{{ $data.userName }} - {{ $data.age }}</div>`,
    props: [
        { name: 'userName', type: 'string' }, // HTML: user-name, 内部: userName
        { name: 'age', type: 'number' }, // HTML: age, 内部: age
    ],
})
class UserCard extends BaseElement<{ userName: string; age: number }> {
    // 使用方式：
    // HTML: <user-card user-name="张三" age="25"></user-card>
    // 代码: this.userName, this.$data.userName
}
```

```typescript
class MyComponent extends BaseElement<MyData> {
    // 组件逻辑
}
```

#### Props 配置选项

完整的 `PropDescriptor` 配置：

```typescript
interface PropDescriptor {
    name: string; // 属性名（camelCase）
    type?: 'string' | 'number' | 'boolean' | 'object' | 'array'; // 类型转换
    default?: unknown; // 默认值（object/array 会按实例克隆）
    reflect?: boolean; // 是否同步回 HTML attribute
    reactive?: boolean; // 是否响应式同步到 $data（默认 true）
}
```

**`reactive` 参数说明**：

| 值             | 行为                                            | 适用场景                     |
| -------------- | ----------------------------------------------- | ---------------------------- |
| `true`（默认） | 属性变化自动同步到 `$data`，触发模板更新        | 需要响应式绑定的数据         |
| `false`        | 仅作为普通属性，不触发 `$data` 更新和模板重渲染 | 纯配置项，如 `theme`、`size` |

**示例**：

```typescript
@CustomElement({
    tagName: 'my-button',
    template: `
        <button class="btn {{ $data.size }}">
            {{ $data.label }}
        </button>
    `,
    props: [
        { name: 'label', type: 'string', default: 'Button' }, // reactive: true（默认）
        { name: 'size', type: 'string', default: 'medium', reactive: false }, // 非响应式
        { name: 'disabled', type: 'boolean', reactive: true },
    ],
})
class MyButton extends BaseElement<{ label: string; size: string; disabled: boolean }> {
    // 使用方式：
    // <my-button label="提交" size="large" :disabled="$data.isLoading"></my-button>
    // - label 变化 → 自动更新模板
    // - size 变化 → 不触发模板更新（需在样式中处理）
    // - disabled 变化 → 自动更新模板
}
```

### BaseElement

组件的基类，提供响应式属性、生命周期钩子和渲染方法。

#### 属性设置方式

Solely 支持两种属性设置方式：

1. **静态属性设置** (`attr="value"`)：
    - 语法：`attr="value"`
    - 作用：设置普通 HTML attribute，值为字符串
    - 行为：**只有在组件的 `props` 中定义的属性**才会自动同步到组件的 `$data` 中，外部修改会触发响应式更新
    - 示例：`<my-component title="Hello"></my-component>`（需在组件的 `props` 中定义 `title`）

2. **动态属性绑定** (`:attr="表达式"`)：
    - 语法：`:attr="表达式"`
    - 作用：绑定动态表达式的值
    - 行为：声明在 `props` 中的属性**会自动触发响应式更新**；对于自定义逻辑，可实现 `get`/`set` 方法来处理
    - 示例：`<my-component :title="$data.pageTitle"></my-component>`

#### 属性自动升级（Upgrade Property）

框架会自动处理元素定义前设置的属性，无需手动配置：

```typescript
// 1. 创建元素实例（此时自定义元素尚未注册）
const element = document.createElement('my-component');

// 2. 设置属性（此时属性会直接成为实例属性）
element.value = 'initial value';
element.count = 5;

// 3. 定义并注册自定义元素
class MyComponent extends BaseElement<{ value: string; count: number }> {
    constructor() {
        super({ value: '', count: 0 });
    }
}

customElements.define('my-component', MyComponent);

// 4. 添加到 DOM
document.body.appendChild(element);
// 框架自动升级属性：
// - 声明在 props 中的属性 → 同步到 $data 并触发响应式
// - 有自定义 getter/setter 的属性 → 触发 setter 让用户逻辑处理
```

**自动升级规则**：

| 属性类型                      | 升级行为       | 说明                                                      |
| ----------------------------- | -------------- | --------------------------------------------------------- |
| 声明在 `props` 中的属性       | 同步到 `$data` | 通过框架生成的 setter 自动同步                            |
| 有自定义 getter/setter 的属性 | 触发 setter    | 用户自定义逻辑执行（是否写入 `$data` 由 setter 自身决定） |
| 普通数据属性                  | 保持原样       | 不干预，作为普通实例属性                                  |

> 框架只调用自定义 setter，不会在调用后补写 `$data`；若 setter 未写入 `$data`，依赖该值的模板不会更新。

#### 生命周期钩子

Solely 提供了完整的生命周期钩子函数，用于在组件的不同阶段执行自定义逻辑：

| 钩子函数                                     | 调用时机          | 说明                                                              |
| -------------------------------------------- | ----------------- | ----------------------------------------------------------------- |
| `created()`                                  | 组件实例创建后    | 在组件构造函数执行完成后调用，此时组件尚未挂载到 DOM              |
| `mounted()`                                  | 组件挂载到 DOM 后 | 组件首次渲染完成后调用，可在此进行 DOM 操作                       |
| `beforeUpdate()`                             | 数据更新前        | 在组件数据更新导致重新渲染前调用                                  |
| `updated()`                                  | 数据更新后        | 在组件数据更新导致重新渲染后调用                                  |
| `beforeAttributesUpdate()`                   | 属性更新前        | 在属性更新导致重新渲染前调用                                      |
| `afterAttributesUpdate()`                    | 属性更新后        | 在属性更新导致重新渲染后调用                                      |
| `attributeChanged(name, oldValue, newValue)` | 属性变化时        | 当组件的观察属性发生变化时调用，参数分别为属性名、旧值和新值      |
| `unmounted()`                                | 组件从 DOM 移除后 | 组件被永久销毁时调用（keepalive 缓存时不触发），可在此清理资源    |
| `activated()`                                | keepalive 恢复后  | keepalive 缓存的组件从缓存恢复到 DOM 时调用                       |
| `deactivated()`                              | keepalive 缓存时  | keepalive 缓存的组件从 DOM 移入缓存时调用（临时失活，非永久销毁） |

#### 生命周期调用顺序

1. **组件创建阶段**：`created()` → `mounted()`
2. **数据更新阶段**：`beforeUpdate()` → 渲染更新 → `updated()`
3. **属性更新阶段**：`attributeChanged()` → `beforeAttributesUpdate()` → 渲染更新 → `updated()` → `afterAttributesUpdate()`
4. **组件销毁阶段**：`unmounted()`（普通销毁）或 `deactivated()`（keepalive 缓存）
5. **keepalive 恢复阶段**：`activated()` → `beforeUpdate()` → 渲染更新 → `updated()`

> **迁移提示**：`onInit()` 生命周期钩子已移除，原有的异步初始化逻辑请迁移到 `mounted()` 中执行。

#### 模板级生命周期钩子

Solely 支持在组件模板的普通元素上定义生命周期钩子，用于在元素的挂载和更新时执行自定义逻辑：

| 钩子属性      | 调用时机         | 说明                                                                   |
| ------------- | ---------------- | ---------------------------------------------------------------------- |
| `mounted`     | 元素挂载后       | 在元素首次渲染完成后调用，可调用组件方法并接收元素本身作为参数         |
| `updated`     | 元素更新后       | 在元素数据更新导致重新渲染后调用，可调用组件方法并接收元素本身作为参数 |
| `activated`   | keepalive 恢复后 | keepalive 缓存的元素从缓存恢复到 DOM 时调用                            |
| `deactivated` | keepalive 缓存时 | keepalive 缓存的元素从 DOM 移入缓存时调用                              |

**示例**：

```html
<!-- 组件模板中 -->
<label mounted="this.onOptionMounted(el)" updated="this.onOptionUpdated(el)">步长:</label>
```

```typescript
// 组件类中
class MyComponent extends BaseElement<MyData> {
    // 元素挂载时调用
    onOptionMounted(label: HTMLLabelElement) {
        console.log('Label mounted:', label);
    }

    // 元素更新时调用
    onOptionUpdated(label: HTMLLabelElement) {
        console.log('Label updated:', label);
    }
}
```

**说明**：

- 钩子属性中可以使用 `this` 访问组件实例
- 钩子函数会接收元素本身作为参数（通过 `el` 变量）
- 可以在钩子中调用组件的方法，实现更复杂的逻辑
- 这些钩子是针对模板中的具体元素的，与组件级生命周期钩子是分开的

#### 元素引用 (ref)

Solely 支持在模板元素上使用 `ref` 属性来获取元素引用，方便在组件中直接访问 DOM 元素：

**示例**：

```html
<!-- 组件模板中 -->
<input ref="usernameInput" type="text" placeholder="请输入用户名" />
<button ref="submitButton" @click="this.handleSubmit()">提交</button>
```

```typescript
// 组件类中
class MyComponent extends BaseElement<MyData> {
    // 处理提交
    handleSubmit() {
        // 通过 $refs 访问元素
        const username = this.$refs.usernameInput.value;
        console.log('提交的用户名:', username);

        // 可以直接操作 DOM 元素
        this.$refs.submitButton.disabled = true;
    }
}
```

**说明**：

- 在模板元素上添加 `ref="名称"` 属性
- 在组件中通过 `this.$refs.名称` 访问对应的 DOM 元素
- 支持在任何模板元素上使用，包括原生 HTML 元素和自定义组件
- 元素挂载后即可通过 `$refs` 访问

#### 示例代码

```typescript
class MyComponent extends BaseElement<MyData> {
    constructor() {
        super({
            /* 初始数据 */
        });
    }

    // 组件实例创建后调用
    created() {
        console.log('组件实例已创建');
    }

    // 组件挂载到 DOM 后调用
    mounted() {
        console.log('组件已挂载到 DOM');
        // 可在此进行 DOM 操作
    }

    // 数据更新前调用
    beforeUpdate() {
        console.log('组件即将更新');
    }

    // 数据更新后调用
    updated() {
        console.log('组件已更新');
    }

    // 组件从 DOM 移除后调用
    unmounted() {
        console.log('组件已卸载');
        // 可在此清理资源
    }

    // 属性变化时调用
    attributeChanged(name, oldValue, newValue) {
        console.log(`属性 ${name} 从 ${oldValue} 变为 ${newValue}`);
    }

    // 组件挂载后调用，支持异步初始化
    async mounted() {
        console.log('组件初始化中');
        // 可在此进行异步操作，如数据获取
        await fetchData();
        console.log('组件初始化完成');
    }
}
```

#### 核心方法

| 方法                               | 说明              | 参数                                                       | 返回值       |
| ---------------------------------- | ----------------- | ---------------------------------------------------------- | ------------ |
| `$data`                            | 获取/设置组件数据 | 新数据对象（设置时）                                       | 当前数据对象 |
| `refresh()`                        | 手动触发组件刷新  | 无                                                         | 无           |
| `emit(eventName, detail, options)` | 派发自定义事件    | eventName: 事件名<br>detail: 事件详情<br>options: 事件选项 | 无           |
| `emitNative(eventName, options)`   | 派发原生事件      | eventName: 事件名<br>options: 事件选项                     | 无           |

### observe

创建响应式数据对象，用于非组件场景的响应式数据：

```typescript
import { observe } from 'solely';

const { proxy: state } = observe(
    {
        name: 'Solely',
        items: [1, 2, 3],
    },
    change => {
        console.log('数据变化:', change);
    },
);

state.name = 'New Name'; // 触发回调
```

#### 特殊对象处理

响应式系统会自动处理以下特殊情况：

| 对象类型               | 处理方式 | 说明                                                                           |
| ---------------------- | -------- | ------------------------------------------------------------------------------ |
| 不可扩展对象           | 跳过代理 | `Object.freeze()` / `Object.seal()` 等不可扩展的对象不会被代理，直接返回原对象 |
| `File` / `Blob`        | 跳过代理 | 浏览器原生文件对象不会被代理                                                   |
| `FormData`             | 跳过代理 | 表单数据对象不会被代理                                                         |
| `ArrayBuffer`          | 跳过代理 | 二进制数据缓冲区不会被代理                                                     |
| `Response` / `Request` | 跳过代理 | Fetch API 对象不会被代理                                                       |

**示例**：

```typescript
// 冻结对象不会被代理
const frozen = Object.freeze({ count: 0 });
const { proxy: state } = observe({ frozen }, change => {
    console.log('变化:', change);
});

// 修改冻结对象的属性不会触发回调
state.frozen.count = 1; // 静默失败，无回调

// File 对象不会被代理
const file = new File(['content'], 'test.txt');
const { proxy: state2 } = observe({ file }, change => {
    console.log('变化:', change);
});

// File 对象保持原样
console.log(state2.file instanceof File); // true
```

#### 配置选项

`observe` 支持通过第三个参数传入配置选项：

| 选项          | 类型                              | 默认值  | 说明                                                                       |
| ------------- | --------------------------------- | ------- | -------------------------------------------------------------------------- |
| `throttle`    | `number`                          | `0`     | 变更回调的防抖间隔（毫秒），`0` 表示不防抖                                 |
| `immediate`   | `boolean`                         | `false` | 是否在初始化时立即触发一次所有属性的 `set` 回调                            |
| `filter`      | `string \| string[]`              | `[]`    | 路径过滤规则，支持完整路径或父路径匹配（如 `'user'` 可匹配 `'user.name'`） |
| `deepCompare` | `boolean`                         | `false` | 是否对新旧值进行深度比较，避免无意义更新                                   |
| `onBatch`     | `(changes: ChangeItem[]) => void` | -       | 批量回调，在 `throttle` 间隔结束后一次性接收所有变更                       |

#### 返回值

| 属性/方法     | 说明                                 |
| ------------- | ------------------------------------ |
| `proxy`       | 响应式代理对象，修改其属性会触发回调 |
| `unobserve()` | 暂停观察，后续变更不再触发回调       |
| `resume()`    | 恢复观察                             |
| `dispose()`   | 彻底销毁观察器，清理所有引用         |

#### 变更对象结构

回调接收的 `ChangeItem` 对象包含以下字段：

| 字段                    | 说明                                                                                    |
| ----------------------- | --------------------------------------------------------------------------------------- |
| `type`                  | 变更类型：`set`、`delete`、`array-push`、`array-splice`、`array-replace`、`array-reset` |
| `key`                   | 发生变更的属性键（数组变更类型除外）                                                    |
| `path`                  | 完整路径数组，从根对象到变更属性的全路径（**包含 `key`**）                              |
| `newValue` / `oldValue` | 新值与旧值（依变更类型而异）                                                            |

**示例**：

```typescript
const { proxy, unobserve, resume, dispose } = observe(
    { user: { name: 'Solely' } },
    change => {
        console.log(`Change at ${change.path.join('.')}:`, change);
    },
    { filter: 'user', throttle: 16 },
);

proxy.user.name = 'New Name'; // 触发回调，path 为 ['user', 'name']
unobserve(); // 暂停
proxy.user.name = 'Another'; // 不触发
resume(); // 恢复
dispose(); // 彻底销毁
```

### 路由系统

Solely 提供了功能强大的内置路由系统，支持单页应用开发，包括路由定义、导航、参数传递、路由守卫等功能。

#### 路由配置

首先，定义路由配置：

```typescript
import { createRouter } from 'solely';

const routes = [
    { path: '/', tagName: 'home-page' },
    { path: '/about', tagName: 'about-page' },
    { path: '/users/:id', tagName: 'user-detail' },
    { path: '*', tagName: 'not-found' }, // 404 页面
];

const router = createRouter({
    routes,
    base: '/', // 基础路径
    mode: 'history', // 路由模式：'hash' | 'history'
});

// 启动路由监听
router.setupListeners();
```

#### 路由配置选项

| 选项          | 类型            | 说明                   | 示例                                             |
| ------------- | --------------- | ---------------------- | ------------------------------------------------ |
| `path`        | `string`        | 路由路径，支持动态参数 | `'/users/:id'`                                   |
| `tagName`     | `string`        | 组件标签名             | `'user-detail'`                                  |
| `component`   | `Function`      | 异步组件加载函数       | `() => import('./pages/user.js')`                |
| `name`        | `string`        | 路由名称               | `'user'`                                         |
| `keepAlive`   | `boolean`       | 是否缓存组件实例       | `true`                                           |
| `forceReload` | `boolean`       | 是否强制重新加载       | `true`                                           |
| `redirect`    | `string`        | 重定向路径             | `'/login'`                                       |
| `props`       | `Object`        | 传递给组件的属性       | `{ title: '用户详情' }`                          |
| `meta`        | `Object`        | 路由元信息             | `{ requiresAuth: true }`                         |
| `children`    | `RouteConfig[]` | 嵌套子路由             | `[{ path: 'profile', tagName: 'user-profile' }]` |

#### 路由导航

使用路由方法进行页面导航：

```typescript
// 基本导航
router.push('/about');

// 替换当前历史记录
router.replace('/about');

// 带查询参数
router.pushWithQuery('/search', { q: 'solely', page: '1' });

// 返回上一页
router.back();

// 解析路径为真实 URL
const url = router.resolve('/users/1'); // 根据模式返回 #/users/1 或 /users/1
```

#### 路由参数

获取路由参数：

```typescript
// 获取当前路由信息
const currentRoute = router.getCurrentRoute();

if (currentRoute) {
    // 获取路径参数
    console.log(currentRoute.params.id); // 从 /users/:id 中获取 id

    // 获取查询参数
    console.log(currentRoute.query.q); // 从 ?q=solely 中获取 q

    // 获取完整路径
    console.log(currentRoute.fullPath); // /users/123?q=solely

    // 获取路由元信息
    console.log(currentRoute.meta); // { requiresAuth: true }

    // 获取匹配的路由层级
    console.log(currentRoute.matched); // 匹配的路由数组
}
```

#### 路由守卫

Solely 支持全局路由守卫，用于控制导航流程：

```typescript
// 创建路由时配置守卫
const router = createRouter({
    routes,
    beforeEach: async (to, from) => {
        // 验证权限
        if (to.meta.requiresAuth && !isLoggedIn) {
            return '/login'; // 重定向到登录页
        }

        // 阻止导航
        if (to.fullPath === '/admin' && !isAdmin) {
            return false;
        }

        // 允许导航
        return true;
    },
    afterEach: (to, from) => {
        // 导航完成后执行
        console.log('从', from?.fullPath ?? '初始', '导航到', to.fullPath);
        document.title = to.meta.title || 'Solely App';
    },
});
```

#### 嵌套路由

Solely 支持嵌套路由，实现复杂的页面结构：

```typescript
const routes = [
    {
        path: '/user',
        tagName: 'user-layout',
        children: [
            { path: 'profile', tagName: 'user-profile' },
            { path: 'settings', tagName: 'user-settings' },
            { path: ':id', tagName: 'user-detail' },
        ],
    },
];

// 对应的 URL：
// /user/profile
// /user/settings
// /user/123
```

#### 异步路由

支持异步组件加载，实现代码分割：

```typescript
const routes = [
    {
        path: '/dashboard',
        component: async () => {
            const module = await import('./pages/dashboard.js');
            return module.default; // 返回包含 tagName 的对象
        },
    },
];
```

#### 路由缓存

使用 `keepAlive` 选项缓存组件实例，提升切换性能：

```typescript
const routes = [
    {
        path: '/profile',
        tagName: 'user-profile',
        keepAlive: true, // 缓存组件实例
    },
];
```

**KeepAlive 级联规则**

KeepAlive 遵循**独立原则**：

1. **嵌套内部切换**：在嵌套路由内部切换时（如 `/nested/child1` ↔ `/nested/child2`），子路由的 `keepAlive` 独立生效

2. **父路由被切换**：当切换到其他父路由（如 `/nested/child1` → `/` 首页）时，**子路由的 `keepAlive` 仍然有效**，子页面状态会被保留

```typescript
// ✅ 场景A：全部缓存（切换到外路由后返回，嵌套状态保留）
{
  path: '/nested',
  tagName: 'nested-layout',
  keepAlive: true,  // 父路由启用
  children: [
    { path: 'child1', tagName: 'child1', keepAlive: true },  // 子路由也启用
    { path: 'child2', tagName: 'child2', keepAlive: true },
  ],
}

// ✅ 场景B：仅子级缓存（父级不缓存，子级缓存仍然有效）
{
  path: '/nested',
  tagName: 'nested-layout',
  // 父路由没有 keepAlive
  children: [
    { path: 'child1', tagName: 'child1', keepAlive: true },  // 子级缓存独立生效
    { path: 'child2', tagName: 'child2', keepAlive: true },
  ],
}

// ✅ 场景C：仅布局缓存（子页面始终刷新）
{
  path: '/nested',
  tagName: 'nested-layout',
  keepAlive: true,  // 布局缓存
  children: [
    { path: 'child1', tagName: 'child1' },  // 不缓存
    { path: 'child2', tagName: 'child2' },
  ],
}
```

**总结：**

- 子路由的 `keepAlive` **独立于父路由**，无论父路由是否启用 `keepAlive`，子路由的缓存都有效
- 使用全局缓存机制，即使父组件被重新创建，子路由的状态也能恢复

#### 路由模式

Solely 支持两种路由模式：

| 模式      | 说明                   | URL 格式      | 适用场景                     |
| --------- | ---------------------- | ------------- | ---------------------------- |
| `hash`    | 基于 URL hash          | `#/users/123` | 兼容旧浏览器，无需服务器配置 |
| `history` | 基于 HTML5 History API | `/users/123`  | 更美观的 URL，需要服务器支持 |

> 未指定 `mode` 时默认使用 `history`。

```typescript
// History 模式（默认）
const router = createRouter({
    routes,
    base: '/app', // 应用基础路径（可选）
});

// Hash 模式
const router = createRouter({
    routes,
    mode: 'hash',
});
```

#### 路由监听

监听路由变化：

```typescript
// 添加监听器
const unsubscribe = router.listen(() => {
    console.log('路由已变化');
});

// 移除监听器
unsubscribe();
```

#### 等待路由就绪

组件可能先于 `createRouter()` 挂载，此时可以等待 `routerReady`：

```typescript
const router = await routerReady;
```

`routerReady` 的语义是「等待一个可用的 router 实例」：调用 `router.destroy()` 后它会保持 pending，
直到下一次 `createRouter()` 完成；若不再创建新实例，则不会 resolve（属预期行为，不会抛错）。

#### 路由组件

Solely 提供了两个内置的路由组件：

**router-link**

```html
<!-- 基本用法 -->
<router-link to="/about">关于我们</router-link>

<!-- 带激活状态 -->
<router-link to="/users" active-class="active">用户列表</router-link>

<!-- 精确匹配 -->
<router-link to="/users" exact>用户列表</router-link>

<!-- 自定义链接内容 -->
<router-link to="/profile">
    <img src="avatar.png" alt="个人资料" />
    <span>个人资料</span>
</router-link>

<!-- 自定义模式（移除 a 标签包裹） -->
<router-link to="/dashboard" custom>
    <button @click="event.preventDefault()">仪表盘</button>
</router-link>

<!-- 预加载路由 -->
<router-link to="/heavy-page" prefetch>重型页面</router-link>
```

**router-view**

```html
<!-- 基本用法 -->
<router-view></router-view>

<!-- 启动占位 + 404 兜底（两者都是内置组件，直接用） -->
<router-view loading="solely-skeleton" not-found="solely-not-found"></router-view>
```

`router-view` 区分三种结果：**还在等待**时渲染 `loading` 指定的占位组件（未配置则保持空白，**不会**误渲染成 404）——「还在等待」既包括首次导航尚未完成，也包括之后又发起了一次导航（此时即便当前无匹配，也先显示占位而不是 404）；等待结束且有匹配时渲染页面；结束且无匹配时才渲染 `not-found`。

想确保启动期不出现空白，也可以在挂载前等待首次导航：

```typescript
const router = await routerReady;
await router.isReady();
```

**嵌套路由视图**

```html
<div class="layout">
    <aside>
        <router-link to="/user/profile">个人资料</router-link>
        <router-link to="/user/settings">设置</router-link>
    </aside>
    <main>
        <router-view></router-view>
    </main>
</div>
```

#### 路由匹配规则

Solely 的路由匹配遵循以下优先级：

1. **精确匹配**：完全匹配路径
2. **动态参数**：`/users/:id` 匹配 `/users/123`
3. **通配符**：`*` 匹配所有未匹配的路径

```typescript
const routes = [
    { path: '/users', tagName: 'user-list' }, // 精确匹配 /users
    { path: '/users/:id', tagName: 'user-detail' }, // 匹配 /users/123
    { path: '*', tagName: 'not-found' }, // 匹配所有其他路径
];
```

#### 路由元信息

使用路由元信息存储自定义数据：

```typescript
const routes = [
    {
        path: '/admin',
        tagName: 'admin-panel',
        meta: {
            requiresAuth: true,
            requiresAdmin: true,
            title: '管理面板',
        },
    },
];

// 在守卫中使用
beforeEach: (to, from) => {
    if (to.meta.requiresAuth && !isLoggedIn) {
        return '/login';
    }
};
```

## 📖 示例项目

查看 [examples](./examples) 目录获取更多示例：

- **计数器示例** (`examples/counter/`) - 基础交互示例
- **待办事项示例** (`examples/todo/`) - 列表管理和状态示例
- **表单示例** (`examples/form/`) - 表单处理和验证示例
- **天气示例** (`examples/weather/`) - 异步数据获取示例
- **安全演示** (`examples/security-demo/`) - XSS 防护机制演示

### 运行示例

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev

# 访问示例
# 打开浏览器访问 http://localhost:5173/examples/
```

## 🧪 测试

```bash
# 一次性运行所有测试
npm run test:run

# 开发时监听变更（watch 模式）
npm test

# 运行测试并查看 UI
npm run test:ui

# 生成测试覆盖率报告
npm run test:coverage
```

> 当前测试套件包含 1800+ 个单元测试（60 个测试文件），覆盖编译器、运行时、响应式系统、路由系统和组件库等模块。
> 覆盖率门禁（statements 80 / branches 75 / functions 85 / lines 80）针对 `src/` 全量源码，已包含 `src/components/**`；
> 当前实测 statements / lines 约 90.7%、branches 约 82%、functions 约 92%。

## 🔧 构建和开发

```bash
# 构建生产版本
npm run build

# 本地预览构建结果
npm run preview

# 全局链接（用于本地测试）
npm run link

# 本地打包（用于其他项目引用）
npm run pack:local
```

### 开发/生产环境判定

`IS_DEV` 依次按以下规则判定：

1. `globalThis.__IS_PROD__ === true` → 生产（**最高优先级**，用于生产构建部署在 localhost / 内网 / Electron 的场景）
2. `?debug`、`globalThis.__DEBUG__`、`globalThis.__IS_DEV__` → 开发
3. `globalThis.process.env.NODE_ENV` → `production` / `development`
4. 主机名为 `localhost` / `127.0.0.1` / `0.0.0.0` → 开发
5. 其余 → 生产

> 若你的生产环境跑在 localhost（如桌面端、内网部署），在入口脚本最前面加一行
> `globalThis.__IS_PROD__ = true` 即可关闭开发模式下的告警与错误面板。

## 🤝 贡献指南

欢迎贡献代码！请遵循以下步骤：

1. **Fork 仓库**：在 GitHub 上 fork 本项目
2. **克隆仓库**：`git clone https://github.com/your-username/solely.git`
3. **创建分支**：`git checkout -b feature/your-feature`
4. **安装依赖**：`npm install`
5. **开发和测试**：编写代码并运行测试
6. **提交代码**：`git commit -m "Add your feature"`
7. **推送到远程**：`git push origin feature/your-feature`
8. **创建 Pull Request**：在 GitHub 上创建 PR

### 代码规范

- 遵循 TypeScript 编码规范
- 确保所有测试通过
- 保持代码风格一致
- 提供清晰的注释

## 📄 许可证

本项目采用 MIT 许可证 - 查看 [LICENSE](LICENSE) 文件了解详情。

## 🙏 致谢

感谢所有为这个项目做出贡献的人！

### 第三方资源

- [Bootstrap Icons](https://icons.getbootstrap.com/) - 用于文档演示的图标库（MIT License）

---

**Happy Coding with Solely! 🚀**
