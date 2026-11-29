# Changelog

Solely VS Code 扩展的变更记录。扩展版本独立于库版本（见 `package.json`），格式基于
[Keep a Changelog](https://keepachangelog.com/zh-CN/1.0.0/)。

> 0.1.7 及更早的条目散落在[仓库根 CHANGELOG.md](https://github.com/solelyjs/solely/blob/main/CHANGELOG.md) 中（历史遗留，非完整记录）。

## [Unreleased]

## [0.1.8] - 2026-11-29

### Added

- 悬停提示展示声明上方的注释
    - 方法、getter、`$data` 属性（含多级路径末段与 `super({})` 键）都会带上紧贴声明上方的注释
    - 支持行注释与块注释；注释写在装饰器上方、或装饰器与成员之间均可识别
    - 只取最近一段注释：遇到空行、行尾注释或其它代码即截断；摘要最多 4 行 / 200 字，`@param` 等标签不展示
    - 重载方法优先取实现上的签名与注释
