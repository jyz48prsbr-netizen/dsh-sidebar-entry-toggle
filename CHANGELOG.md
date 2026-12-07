# 更新记录 / Changelog

本文件记录 `dsh-sidebar-entry-toggle` 的版本变更。

## 1.2.3 (2026-12-07)

修复冷启动时侧栏短暂显示默认顺序的问题。

**变更**

- 冷启动时若侧栏 `nav` 尚未渲染，改为先观察 `document.body`；`nav` 一出现立即绑定并应用保存的顺序，不再等 2~3 秒的定时器。
- 定时器保留为兜底，不再是首次应用顺序的主要路径。

**不改变**

- 保存的顺序本身没有任何改动；冷启动时不会用当前发现的不完整入口列表去裁剪已保存的顺序，因此不会丢失用户的拖动排序。

## 1.2.2 (2026-12-06)

首个发布到 npm registry 的版本。

**变更**

- 同步发布至 npm，插件市场可以读取并显示版本号。
- 补齐包元数据：`repository`、`homepage`、`bugs`，以及显式的 `publishConfig`。
- `author` 统一为「口口口口亦大」。
- `README.md` 与 `CHANGELOG.md` 纳入发布文件白名单。

**分发方式**

- GitHub：`https://github.com/jyz48prsbr-netizen/dsh-sidebar-entry-toggle`
- npm：`dsh-sidebar-entry-toggle`

功能代码与 1.2.1 一致，本版本只调整分发与元数据。

## 1.2.1

上一版本。
