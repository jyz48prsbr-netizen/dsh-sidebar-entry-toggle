# Sidebar entry toggle / 侧栏入口开关

A DeepSeek Harness plugin that adds a Settings section to show/hide and reorder left-sidebar navigation entries.

一个 DeepSeek Harness 插件，在设置中增加分区，控制左侧栏入口的显示/隐藏与排序。

## What it does / 功能

- Lists **every** sidebar entry automatically by reading DSH's `sidebar.panellist` slot registry.
- Newly installed plugins (e.g. IM bots) appear in the list automatically — **no manual allowlist needed**.
- Toggle each entry on/off; two sort modes: **manual** (drag the number, smaller = higher) and **auto** (by display-name length, shorter first). Settings persist across reloads.
- Uses stable slot **ids** as keys, so localized labels / language switches never break saved choices.

- 自动读取 DSH 的 `sidebar.panellist` slot 注册表，**列出所有**侧栏入口。
- **新安装的插件（如 IM机器人）自动出现在列表中，无需手动加白名单。**
 - 独立开关控制显示/隐藏；两种排序模式：**手动**（拖动数字，越小越靠上）与**自动**（按名称字数从少到多排列）。自动模式下长按任意滑块 0.5 秒可解锁自由拖动，点「保存排序」持久化自定义顺序，点「恢复自动」回到纯字数排序。刷新后仍生效。
- 用稳定的 slot **id** 作 key，语言切换不会让已保存的选择失效。

## Update notes / 更新说明

 - **v1.5.0**: auto mode now supports 0.5s long-press to unlock free slider dragging with live preview, a Save order button to persist a custom order inside auto mode, and a Restore auto button to clear it. Saved manual order is untouched.
 - **v1.5.0**：自动排序新增长按 0.5 秒解锁滑块自由拖动、草稿实时预览、「保存排序」持久化自定义顺序与「恢复自动」按钮；手动模式的已保存顺序不受影响。

- **v1.4.0**: redesigned the settings panel with a card-based layout — status chips, inline SVG icons, highlighted switches and a clearer two-column view. Visual only; no change to sorting, visibility, persistence or user data.
- **v1.3.0**: added a sort-mode switch — manual (drag) and auto (by name length, shorter first). Auto mode does not overwrite the saved manual order; switching back restores it. The mode persists across reloads.
- **v1.2.3**: fixed a cold-start flash where the sidebar briefly showed the default order. When the nav is not yet rendered, the plugin now observes `document.body` and applies the saved order immediately once the nav appears, instead of waiting 2–3 seconds on a timer.
- **v1.1.1**: added the official "More" launcher to the managed entry list as a virtual entry, so it can be shown/hidden and reordered like other sidebar entries. It is detected from the DOM at runtime (the "More" menu is not a `sidebar.panellist` slot entry). Note: hiding "More" also hides access to unpinned entries, browse plugins and create plugin.

- **v1.1.0**: replaced the hard-coded label allowlist with automatic slot-based discovery. Existing label-based preferences are migrated to id-based keys. New plugins are picked up at runtime via `slots.subscribe` and a DOM MutationObserver, with no code change required. The reorder slider now keeps entry names fixed while the slider follows the pointer in real time.

- **v1.4.0**：设置面板改为卡片化布局——状态徽标、内联 SVG 图标、高亮开关与更清晰的两列视图。仅外观变化；排序、显示/隐藏、持久化与用户数据均无改动。
- **v1.3.0**：新增排序模式切换——手动（拖动）与自动（按名称字数，少者在前）。自动模式不覆盖已保存的手动顺序，切回手动即恢复；模式选择重启后保持。
- **v1.2.3**：修复冷启动时侧栏短暂显示默认顺序的问题：nav 尚未渲染时先观察 `document.body`，nav 一出现立即应用保存顺序，不再等 2~3 秒定时器。
- **v1.1.1**：把官方"更多"启动器作为虚拟入口纳入管理，可像其他侧栏入口一样隐藏/排序；它是运行时从 DOM 检测的（"更多"不是 `sidebar.panellist` slot 入口）。注意：隐藏"更多"会一并失去未固定入口、浏览插件、创建插件的入口。

- **v1.1.0**：把硬编码的标签白名单改为基于 slot 的自动发现；旧的选择会迁移到 id key；通过 `slots.subscribe` 与 DOM MutationObserver 在运行时自动识别新插件，无需改代码。排序滑块现在保持入口名字固定、蓝色滑块实时跟手。

## Notes / 注意

- Only display is affected; the plugin never uninstalls anything and never suspends work.
- Entries it cannot identify are left visible (never hidden by accident).

## Install / 安装

```
dsh plugin add https://github.com/jyz48prsbr-netizen/dsh-sidebar-entry-toggle
```

Or install from npm: `dsh plugin add dsh-sidebar-entry-toggle`.

## License

MIT
