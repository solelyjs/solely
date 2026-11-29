# Solely Framework Support

VS Code 扩展，为 [Solely](https://github.com/solelyjs/solely) 框架的 HTML 模板提供语法高亮、代码补全、智能跳转、悬停提示和错误诊断。

## 功能总览

| 功能         | 说明                                                                                 |
| ------------ | ------------------------------------------------------------------------------------ |
| **语法高亮** | 插值表达式、控制流标签、事件/属性绑定、指令、生命周期等均有独立配色                  |
| **代码补全** | `this.`/`$data.`/`$refs.` 成员补全，控制流标签 snippet，`s-`/`@`/`:` 指令补全        |
| **定义跳转** | 模板中 Ctrl+点击跳转到 TS 方法定义、属性定义、ref 引用，包括继承的 `BaseElement` API |
| **悬停提示** | 鼠标悬停显示方法签名、属性类型、ref 说明等信息                                       |
| **错误诊断** | 控制流配对、插值闭合、属性语法、HTML 引用诊断（方法/属性是否存在）                   |
| **模板关联** | 自动识别 `?solely`/`?raw` 导入，关联 HTML 模板与 TS 组件                             |
| **快速切换** | 命令面板一键在 HTML 模板与 TS 组件之间切换                                           |

---

## 语法高亮

打开任意 HTML 模板文件即可自动启用，支持以下语法着色：

### 插值表达式

```html
<span>{{ $data.message }}</span> <span>{{ this.getTitle() }}</span>
```

`$data`、`this`、属性名、方法名均有独立配色，包括 `this.emit()` 等继承自 `BaseElement` 的方法。

### 控制流标签

```html
<If test="$data.loading">加载中</If>
<ElseIf test="$data.error">出错了</ElseIf>
<Else>正常</Else>

<For each="$data.items" item="item" index="i"> {{ item }} - {{ i }} </For>

<Show test="$data.visible">可见内容</Show>
```

`<If>`、`<ElseIf>`、`<Else>`、`<For>`、`<Show>` 标签名及 `test`/`each`/`item`/`index`/`condition` 属性均有着色。

### 事件与属性绑定

```html
<button @click="this.handleClick(event)">点击</button>
<input :value="$data.text" />
<div :class="this.getClasses()" :style="this.getStyle()">内容</div>
<img :src="$data.imageUrl" :alt="$data.title" />
```

`@click` 事件绑定、`:src` 属性绑定、`:class`/`:style` 特殊绑定均有着色。

### 指令

```html
<input s-model="$data.formData.name" />
<div s-class="this.getClasses()" />
<button s-disabled="$data.isDisabled" s-visible="$data.isVisible">按钮</button>
```

`s-model`、`s-class`、`s-visible`/`s-disabled` 等布尔指令均有着色。

### 生命周期

```html
<div mounted="this.onMount(el)" updated="this.onUpdate(el)" unmounted="this.onUnmount(el)">内容</div>
<div activated="this.onActivate(el)" deactivated="this.onDeactivate(el)">缓存组件</div>
```

支持 `mounted`/`updated`/`unmounted`/`activated`/`deactivated` 及其 `onXxx` 别名。

### 模板引用

```html
<input ref="inputRef" />
<div ref="container">内容</div>
```

`ref="xxx"` 属性值有着色。

---

## 代码补全

在 HTML 模板中输入时自动触发补全：

### `this.` 成员补全

输入 `this.` 后，自动列出组件自身及父类的所有方法和 getter：

```
this.|→  handleClick(event: MouseEvent): void
        getButtonClasses(): Record<string, boolean>
        setLoading(loading: boolean): void
        ...
```

### `$data.` 属性补全

输入 `$data.` 后，自动列出组件的响应式数据属性（从 `super({...})` 和 `interface` 解析）：

```
$data.|→  todos
         newTodoText
         filter
         testData
         ...
```

### `$refs.` 引用补全

输入 `$refs.` 后，自动列出当前模板中所有 `ref="xxx"` 定义的引用名：

```
$refs.|→  inputRef
          container
          buttonRef
          ...
```

### 控制流标签补全

输入 `<` 后，自动列出 Solely 控制流标签，选择后自动生成完整结构：

```
<|→  If      → <If test="">...</If>
     ElseIf  → <ElseIf test="">...</ElseIf>
     Else    → <Else>...</Else>
     For     → <For each="" item="" index="">...</For>
     Show    → <Show test="">...</Show>
```

### `s-` 指令补全

输入 `s-` 后，自动列出 Solely 指令，选择后自动插入 `="..."` 结构：

```
s-|→  s-model     → s-model="..."
      s-class     → s-class="..."
      s-visible   → s-visible="..."
      s-disabled  → s-disabled="..."
      ...
```

### `@` 事件补全

输入 `@` 后，自动列出 DOM 事件，选择后自动插入 `="..."` 结构：

```
@|→  @click     → @click="..."
     @change    → @change="..."
     @keydown   → @keydown="..."
     ...
```

### `:` 属性绑定补全

输入 `:` 后，自动列出常用属性绑定，选择后自动插入 `="..."` 结构：

```
:|→  :class      → :class="..."
     :style      → :style="..."
     :src        → :src="..."
     ...
```

---

## 定义跳转

按住 `Ctrl`（Mac: `Cmd`）点击模板中的标识符，跳转到 TS 文件中对应的定义：

| 模板表达式           | 跳转目标                                         |
| -------------------- | ------------------------------------------------ |
| `this.method()`      | TS 类方法定义                                    |
| `this.prop`          | TS getter 定义                                   |
| `this.prop.method()` | 链式调用：先找属性类型，再跳转到对应类的方法     |
| `$data.prop`         | `super({...})` 或 `interface` 中的属性定义       |
| `$data`              | 数据定义（`interface`/`BaseElement<`/`super({`） |
| `ref="xxx"`          | TS 中 `this.$refs.xxx` 的使用位置                |
| `s-model="prop"`     | 同 `$data.prop`，跳转到属性定义                  |

跳转支持继承链：如果当前组件类中找不到定义，会自动向上查找父类文件。对于通过包名导入的父类（例如 `import { BaseElement } from 'solely'`），扩展会解析依赖包的 `types`/`typings` 声明入口、`export *` 链和 `.d.ts` 文件。例如 `this.emit()` 可以跳转到 `solely` 包中的 `BaseElement` 声明。

---

## 悬停提示

鼠标悬停在模板中的标识符上，显示相关信息：

| 悬停目标        | 显示内容                                         |
| --------------- | ------------------------------------------------ |
| `this.method()` | 方法签名 + 声明上方的注释 + 来源类 + 跳转提示    |
| `this.prop`     | getter 类型 + 声明上方的注释 + 来源类 + 跳转提示 |
| `$data.prop`    | 属性类型 + 声明上方的注释 + 定义位置 + 跳转提示  |
| `$data`         | 响应式数据说明                                   |
| `ref="xxx"`     | 模板引用说明 + `this.$refs.xxx` 访问方式         |

---

## 错误诊断

打开 HTML 模板时自动检查以下问题：

### 控制流标签配对

```html
<!-- ✅ 正确 -->
<If test="...">...</If>

<!-- ❌ 错误: <If> 未闭合 -->
<If test="..."
    >...

    <!-- ❌ 错误: <ElseIf> 必须在 <If> 或 <ElseIf> 之后 -->
    <div>内容</div>
    <ElseIf test="...">...</ElseIf></If
>
```

### 插值表达式闭合

```html
<!-- ✅ 正确 -->
<span>{{ $data.name }}</span>

<!-- ❌ 错误: 未闭合的插值 -->
<span>{{ $data.name </span>
```

### 属性语法

```html
<!-- ⚠️ 警告: 值没有加引号（框架本身支持，只是建议统一加引号） -->
<button @click="this.handleClick()">点击</button>
```

### HTML 引用诊断

检查模板中引用的方法和数据属性是否在 TS 组件中存在，帮助发现拼写错误：

```html
<!-- ❌ 错误: 方法 'hanldeClick' 在组件及其父类中未定义 -->
<button @click="this.hanldeClick()">点击</button>

<!-- ❌ 错误: 数据属性 'nweTodo' 在 super({}) 或 interface 中未定义 -->
<span>{{ $data.nweTodo }}</span>

<!-- ✅ 不报错: BaseElement 继承成员 emit() 可直接使用 -->
<button @click="this.emit('change')">触发事件</button>
```

诊断采用保守策略，避免误报：

- **只检查表达式区域**：`{{ ... }}` 的插值内容，以及 `@click` / `onclick` / `:class` / `s-model` / `test` 等动态属性的值（带引号或不带引号都会检查）。注释、`<style>`、`<script>` 和正文文案都不参与检查
- 只检查 `this.method()`（带括号）和 `$data.prop`
- 跳过 `$` 开头的框架内置成员
- 检查继承链（组件类 + 所有父类），并支持**多行签名**与泛型方法
- 放行 `BaseElement` 的 `emit()`/`emitNative()`/`refresh()`/`dispose()` 等公开成员，以及 `setAttribute()`/`querySelector()` 等 HTMLElement API
- 无法解析 `super({})` 时跳过 `$data.xxx` 检查
- **只有能关联到 TS 组件的 HTML 才会被当作 Solely 模板校验**，普通 HTML（Handlebars / Jinja / 静态演示页）不会被 `{{ }}` 之类的规则打扰

> 单文件多组件（一个 `.ts` 里既有父组件也有私有子组件）时，扩展会根据
> `@CustomElement({ template })` 里绑定的模板找到**对应那个类**，而不是文件里的第一个类。

---

## HTML ↔ TS 快速切换

通过命令面板在 HTML 模板和对应的 TS 组件之间一键切换：

1. 按 `Ctrl+Shift+P` 打开命令面板
2. 输入 `Solely: 切换到对应文件`
3. 执行后自动跳转到对应文件

- 在 HTML 模板中执行 → 跳转到对应的 TS 组件
- 在 TS 组件中执行 → 跳转到对应的 HTML 模板

扩展通过解析 `import template from './xxx.html?solely'` 或 `?raw` 自动建立关联。

---

## 模板关联机制

扩展通过以下方式自动关联 HTML 模板与 TS 组件：

1. **HTML → TS**：在 HTML 文件所在目录、其父目录、以及父目录下的兄弟目录里搜索 TS 文件，匹配 `import template from './xxx.html?solely'` 或 `?raw` 语句
2. **TS → HTML**：解析 TS 文件中的模板导入语句，定位 HTML 文件
3. **路径精确比对**：导入说明符会先解析成绝对路径再比较，不同目录下的同名 `index.html` 不会互相串台
4. **支持依赖包父类解析**：可解析 `node_modules` 中通过裸模块导入的父类，以及其 `types`/`typings`、`export *` 和 `.d.ts` 声明链
5. **实时生效**：TS 内容改动（包括未保存的编辑）会立即刷新模板侧的方法/属性解析，不需要重启扩展

```typescript
// TS 组件中的模板导入（两种方式均可）
import template from './index.html?solely'; // 框架预编译
import template from './index.html?raw'; // 原始字符串

@CustomElement({
    tagName: 'my-component',
    template,
})
class MyComponent extends BaseElement<MyData> {
    // ...
}
```

---

## `$data` 类型解析

`$data.xxx` 的补全、悬停、跳转与诊断都基于 `BaseElement<...>` 的类型参数，支持：

- 内联类型字面量：`BaseElement<{ count: number }>`
- 交叉类型：`BaseElement<TreeProps & { flattenedTree: TreeNode[] }>`
- `interface` 继承链：`interface MyData extends BaseData { ... }`（可跨文件、多级）
- 同名 `interface` 声明合并：多个 `interface MyData { ... }` 的键取并集
- 导入类型：`import type { TreeProps } from './types'`，含 barrel 的 `export { X } from` / `export * from`
- 类型别名：`type Data = A & B`
- 包装类型：`Partial` / `Required` / `Readonly` / `NonNullable` 透传键集；`Pick<T, K>` / `Omit<T, K>` 按 `K` 过滤，`K` 支持字面量联合、`keyof T` 与（同文件或跨文件的）类型别名，以及它们的混合写法（如 `K | 'c'`）
- 泛型参数里的对象约束（如 `interface S<T extends { id: string }> { a: string }`）不会污染数据键，键集仍取类体本身
- 成员修饰符与特殊键：`readonly a: string`、`'kebab-key': string`、`2: number`、`['computed']` 都算数据键；方法签名会被排除
- 多级属性：`$data.user.name` 的补全、悬停、跳转与诊断都会沿类型链解析到末段（`user: User` → `User.name`），路径支持可选链 `?.` 与下标 `[0]`；中间类型无法静态确定时跳过校验

父类跳转与链式调用还支持多种导入 / 导出写法：命名 / 默认导入及其别名、`import * as ns` 命名空间成员（`extends ns.Base`）、barrel 的命名与 `*` 再导出、`export { default }` / `export { X as default }` 默认再导出、`class X {} ... export default X` 先声明后导出；`this.prop.method()` 中 `prop` 声明在父类时也能沿继承链解析。

已知限制：

- 类型嵌套超过 32 层（别名 / 泛型展开）会停止解析，`$data` 退化为不校验，不会误报
- 泛型类型别名的类型实参暂不代入（如 `BaseElement<WithId<Data>>`，`WithId<T> = T & { id: string }`），索引访问（`Props['data']`）与条件类型同理：键集无法完整确定时会跳过 `$data` 校验，不误报
- `Pick` 的键集无法静态确定时（如 `K` 来自运行时计算），`Pick` 返回空集、`Omit` 保留全部键
- 索引签名 `[key: string]: T`、映射类型与 `Record<K, V>` 不透出具体键名，键集视为不完整，跳过校验

---

## 安装

**方式一：通过 VS Code 扩展面板安装（推荐）**

按 `Ctrl+Shift+X` 打开扩展面板，搜索 **"Solely Framework Support"** 即可安装。

**方式二：通过命令行安装**

```bash
code --install-extension solely.solely-vscode
```

**方式三：从源码构建**

```bash
cd vscode-extension
npm install
npm run compile
# 按 F5 选择「运行扩展（Extension Host）」启动调试
```

```bash
npm test   # 编译后跑 tests/ 下的解析与诊断用例
```

---

## 使用

安装后，在 Solely 项目中打开任意 HTML 模板文件即可自动启用，无需额外配置。

扩展支持单引号和双引号属性值：

```html
<!-- 两种写法均可识别 -->
<input ref="inputRef" />
<input ref="inputRef" />
```

> 模板需要能被 `import ... from './xxx.html?solely'`（或 `?raw`）关联到某个 TS 组件，
> 才会启用诊断与补全。没有关联的普通 HTML 不会被当作 Solely 模板处理。

---

## 版本要求

- VS Code `>= 1.85.0`
- 项目需使用 `import template from './xxx.html?raw'` 或 `?solely` 方式导入模板

## 问题反馈

如有问题或建议，请在 [GitHub Issues](https://github.com/solelyjs/solely/issues) 提交。

## License

[MIT](LICENSE)
