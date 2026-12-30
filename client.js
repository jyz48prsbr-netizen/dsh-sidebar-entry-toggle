window.__ModuleLoader__.load({
  id: 'dsh-sidebar-entry-toggle',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useCallback, useRef, useEffect } = React

    const NS = 'sidebar-entry-toggle'
    const HIDDEN_KEY = 'dsh.sidebar-entry-toggle.hidden.v2'
    const ORDER_KEY = 'dsh.sidebar-entry-toggle.order.v2'
    // v1 keys kept only to migrate old label-based choices to the new id keys.
    const HIDDEN_KEY_V1 = 'dsh.sidebar-entry-toggle.hidden.v1'
    const ORDER_KEY_V1 = 'dsh.sidebar-entry-toggle.order.v1'
    // Sorting mode: 'manual' (drag order) or 'auto' (by display-name length).
    const MODE_KEY = 'dsh.sidebar-entry-toggle.mode.v1'
    const STYLE_ID = 'dsh-sidebar-entry-toggle-style'
    const AUTO_OVERRIDE_KEY = 'dsh.sidebar-entry-toggle.autoOverride.v1'
    const LONG_PRESS_MS = 500
    const PANEL_VERSION = '1.5.0'

    const DICT = {
      zh: {
        nav: '侧栏入口管理',
        title: '侧栏入口管理',
        desc: '自动列出侧栏中的所有入口，包括新安装的插件。开关控制显示/隐藏；拖动数字调整顺序（数字越小越靠上）。自动模式下长按滑块可解锁自由排序并保存。刷新后仍然生效。',
        reset: '全部显示',
        resetOrder: '恢复默认顺序',
        modeLabel: '排序模式',
        modeManual: '手动排序',
        modeAuto: '自动排序（名称字数少的在上）',
        autoHint: '自动模式：按入口名称字数从少到多排列，并列时保持原有顺序；长按任意滑块 0.5 秒可解锁自由拖动。',
        autoUnlocked: '已解锁自由拖动：拖动滑块调整顺序，点击「保存排序」生效；未保存前不会改动侧栏。',
        saveOrder: '保存排序',
        resetAuto: '恢复自动',
        saved: '已保存自定义排序',
        autoRestored: '已恢复自动排序',
        note: '调整只影响显示，不会卸载相关插件。新装插件会自动出现在下方。',
        empty: '暂未发现侧栏入口。',
        posLabel: '位置',
        hiddenLabel: '已隐藏',
      },
      en: {
        nav: 'Sidebar entries',
        title: 'Sidebar entries',
        desc: 'Lists every sidebar entry automatically, including newly installed plugins. Toggle visibility; drag the number to reorder (smaller = higher). In auto mode, long-press a slider to unlock free reordering and save. Persists across reloads.',
        reset: 'Show all',
        resetOrder: 'Reset order',
        modeLabel: 'Sort mode',
        modeManual: 'Manual',
        modeAuto: 'Auto (shorter names first)',
        autoHint: 'Auto mode: entries are ordered by display-name length (shorter first), ties keep their previous order. Long-press any slider for 0.5s to unlock dragging.',
        autoUnlocked: 'Free dragging unlocked: drag sliders to preview, then click Save order to apply.',
        saveOrder: 'Save order',
        resetAuto: 'Restore auto',
        saved: 'Custom order saved',
        autoRestored: 'Auto sorting restored',
        note: 'Only display is affected; plugins are not uninstalled. Newly installed plugins appear here automatically.',
        empty: 'No sidebar entries detected yet.',
        posLabel: 'Position',
        hiddenLabel: 'Hidden',
      },
    }

    // ---- Persistent state (keyed by stable slot id, not by localized label) ----
    function readJSON(key, fallback) {
      try {
        const raw = localStorage.getItem(key)
        if (!raw) return fallback
        const v = JSON.parse(raw)
        return v && typeof v === 'object' ? v : fallback
      } catch (_) { return fallback }
    }
    function writeJSON(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)) } catch (_) {}
    }
    function readMode() {
      try { return localStorage.getItem(MODE_KEY) === 'auto' ? 'auto' : 'manual' } catch (_) { return 'manual' }
    }
    function writeMode(v) {
      try { localStorage.setItem(MODE_KEY, v) } catch (_) {}
    }

    // One-time migration from v1 (label-based) to v2 (id-based). The v1 keys
    // used Chinese labels; map the ones we knew to their canonical plugin ids
    // so existing user choices are not lost. New plugins simply start default.
    const V1_LABEL_TO_ID = {
      '插件': 'plugins', 'Plugins': 'plugins',
      '插件市场': 'market', 'Plugin Market': 'market', 'Market': 'market',
      'DeepSeek 网页版': 'deepseek', 'DeepSeek Web': 'deepseek',
      '自动化任务': 'schedule', '定时任务': 'schedule', 'Scheduled tasks': 'schedule', 'Automation tasks': 'schedule',
      '智能体': 'agents', 'Agents': 'agents', 'Agent teams': 'agents',
      '技能中心': 'skills', 'Skill Center': 'skills',
      'SSH': 'ssh',
      '更多': 'more', 'More': 'more',
    }
    let migrated = false
    function migrateOnce() {
      if (migrated) return
      migrated = true
      try {
        if (localStorage.getItem(HIDDEN_KEY) === null) {
          const old = readJSON(HIDDEN_KEY_V1, {})
          const next = {}
          for (const k of Object.keys(old)) {
            if (old[k] && V1_LABEL_TO_ID[k]) next[V1_LABEL_TO_ID[k]] = true
          }
          writeJSON(HIDDEN_KEY, next)
        }
        if (localStorage.getItem(ORDER_KEY) === null) {
          const old = readJSON(ORDER_KEY_V1, null)
          if (Array.isArray(old)) writeJSON(ORDER_KEY, old.map(k => V1_LABEL_TO_ID[k] || k).filter(Boolean))
        }
      } catch (_) {}
    }

    function resolveLabel(label, id) {
      if (typeof label === 'string') return label || id
      if (typeof label === 'function') {
        try {
          const v = label()
          if (typeof v === 'string' && v) return v
        } catch (_) {}
      }
      return id
    }

    // ---- Current entry list, discovered from the slot registry ----
    let entries = []   // [{ id, order, label }]
    let hidden = {}
    let order = []
    let mode = 'manual' // 'manual' | 'auto'
    let autoOverride = []     // persisted custom order used inside auto mode
    let previewAutoOrder = null // unsaved draft order in auto mode
    let applyFn = null // set by apply(); applies hidden/order to the DOM

    // Pure auto order: by display-name length (stable), without touching saved order.
    function autoOrderByNameLength() {
      const list = entries || []
      const ranked = list.slice().map(function (e, i) {
        return { id: e.id, i: i, name: resolveLabel(e.label, e.id) }
      })
      ranked.sort(function (a, b) {
        const la = Array.from(a.name || '').length
        const lb = Array.from(b.name || '').length
        return la === lb ? a.i - b.i : la - lb
      })
      return ranked.map(function (r) { return r.id })
    }

    // Effective order for the current mode. In auto mode an optional saved
    // autoOverride (or an unsaved preview) takes precedence over name length;
    // the saved manual order is never mutated by auto-mode dragging.
    function effectiveOrder() {
      if (mode !== 'auto') return order
      const base = autoOrderByNameLength()
      const chosen = previewAutoOrder || autoOverride
      if (!chosen || !chosen.length) return base
      const known = new Set(entries.map(e => e.id))
      const result = chosen.filter(id => known.has(id))
      for (const id of base) if (!result.includes(id)) result.push(id)
      return result
    }

    function readEntriesFromSlots(ctx) {
      let raw = []
      try {
        if (typeof ctx.slots.entriesOfSlot === 'function') {
          raw = ctx.slots.entriesOfSlot('sidebar.panellist')
        }
      } catch (_) { raw = [] }
      const seen = new Set()
      const result = []
      for (const entry of (raw || [])) {
        const opts = entry && entry.options ? entry.options : entry
        const id = opts && (opts.id || opts.key)
        if (!id || seen.has(id)) continue
        seen.add(id)
        result.push({ id: String(id), order: Number(opts.order) || 0, label: opts.label })
      }
      result.sort((a, b) => a.order - b.order)
      return result
    }

    function syncEntries(ctx) {
      entries = readEntriesFromSlots(ctx)
      // The official "More" launcher is NOT a sidebar.panellist slot entry —
      // it is a hardcoded PanelMoreMenu rendered directly in the nav. Add it as
      // a virtual entry unconditionally: when the button is absent the switch
      // is simply a no-op, which is harmless, and this guarantees it shows up
      // in the panel regardless of when the nav DOM finishes rendering.
      if (!entries.some(e => e.id === 'more')) {
        entries.push({ id: 'more', order: 9999, label: function () { return '更多' }, virtual: true })
        entries.sort((a, b) => a.order - b.order)
      }
      const ids = entries.map(e => e.id)
      // Keep the saved order as the single source of truth. A cold start can
      // discover only part of the slot entries; filtering the saved order by the
      // current (incomplete) ids would silently drop entries and lose the user's
      // drag order after a full restart. So: never remove saved ids here — only
      // append newly discovered ones. Stale ids of uninstalled plugins simply
      // stay unused (harmless) and are cleaned up only by an explicit reset.
      const next = (order || []).slice()
      for (const id of ids) if (!next.includes(id)) next.push(id)
      order = next.length ? next : ids.slice()
      if (applyFn) applyFn(hidden, order, entries)
      return entries
    }

    // ---- Apply visibility/order to the real DOM rows ----
    // Row selector from DSH SidebarRoot: nav[class*="panelList"] > div[class*="panelEntry"].
    // Rows are rendered in slot order, so the Nth row corresponds to the Nth
    // entry (after the host's own filtering). We read each row button's
    // aria-label to map it back to an id via the entry's resolved label when
    // possible; as a fallback we align by index.
    function applyStyle(hidden, orderArg, entries) {
      // In auto mode, position rows by name length without mutating saved order.
      const order = (mode === 'auto') ? effectiveOrder() : orderArg
      let el = document.getElementById(STYLE_ID)
      if (!el) {
        el = document.createElement('style')
        el.id = STYLE_ID
        document.head.appendChild(el)
      }
      const list = entries || []
      const idByLabel = {}
      for (const e of list) {
        const label = resolveLabel(e.label, e.id)
        if (label) idByLabel[label] = e.id
      }
      const rules = []
      for (const e of list) {
        const label = resolveLabel(e.label, e.id)
        const idx = (order || []).indexOf(e.id)
        const val = (idx < 0 ? list.length : idx) + 1
        const isHidden = Boolean(hidden && hidden[e.id])
        if (e.virtual && e.id === 'more') {
          // "More" has no panelEntry wrapper; its flex item is [class*="moreAnchor"].
          rules.push('nav[class*="panelList"] > [class*="moreAnchor"] { order: ' + val + ' !important; ' + (isHidden ? 'display: none !important;' : '') + ' }')
          if (isHidden) rules.push('nav[class*="panelList"] button[aria-haspopup="menu"] { display: none !important; }')
          continue
        }
        // CSS path (works when label matches aria-label)
        const sel = 'nav[class*="panelList"] button[aria-label="' + String(label).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"]'
        rules.push('[class*="panelEntry"]:has(' + sel + ') { order: ' + val + ' !important; ' + (isHidden ? 'display: none !important;' : '') + ' }')
        if (isHidden) rules.push(sel + ' { display: none !important; }')
      }
      el.textContent = rules.join('\n')

      // JS fallback: operate on every panelEntry row, matching its button's
      // aria-label to a known entry id; unknown rows get a high order and are
      // left visible (never hide an entry we cannot identify).
      try {
        const rows = document.querySelectorAll('nav[class*="panelList"] [class*="panelEntry"]')
        rows.forEach(function (row) {
          const btn = row.querySelector('button[class*="panelRow"]') || row.querySelector('button[aria-label]')
          const label = btn ? (btn.getAttribute('aria-label') || '') : ''
          const id = idByLabel[label] || null
          if (!id) return // never touch an entry we cannot map
          const idx = (order || []).indexOf(id)
          const val = (idx < 0 ? list.length : idx) + 1
          row.style.setProperty('order', String(val))
          if (hidden && hidden[id]) {
            row.style.setProperty('display', 'none', 'important')
            btn.style.setProperty('display', 'none', 'important')
          } else {
            if (row.style.getPropertyPriority('display') === 'important') row.style.removeProperty('display')
            if (btn.style.getPropertyPriority('display') === 'important') btn.style.removeProperty('display')
          }
        })
        // "More" launcher: no panelEntry wrapper, handle its flex-item wrapper.
        const moreBtn = document.querySelector('nav[class*="panelList"] button[aria-haspopup="menu"]')
        if (moreBtn) {
          const wrapper = moreBtn.closest('[class*="moreAnchor"]') || moreBtn.parentElement
          const mIdx = (order || []).indexOf('more')
          const mVal = (mIdx < 0 ? list.length : mIdx) + 1
          if (wrapper) wrapper.style.setProperty('order', String(mVal))
          if (hidden && hidden.more) {
            if (wrapper) wrapper.style.setProperty('display', 'none', 'important')
            moreBtn.style.setProperty('display', 'none', 'important')
          } else {
            if (wrapper && wrapper.style.getPropertyPriority('display') === 'important') wrapper.style.removeProperty('display')
            if (moreBtn.style.getPropertyPriority('display') === 'important') moreBtn.style.removeProperty('display')
          }
        }
      } catch (_) {}
    }

    // ---- Presentational helpers (UI only; no state/ordering logic) ----------
    const BRAND = 'var(--dsw-alias-brand-primary, #6c5ce7)'
    const BORDER = 'var(--dsw-alias-border-l2, rgba(128,128,128,.28))'
    const LABEL = 'var(--dsw-alias-label-primary, inherit)'

    // Small inline SVG icon set so the panel needs no external assets.
    function Icon({ name, size = 16, color = 'currentColor' }) {
      const paths = {
        grip: h('path', { d: 'M9 5h.01M9 9h.01M9 13h.01M9 17h.01M15 5h.01M15 9h.01M15 13h.01M15 17h.01', strokeLinecap: 'round', strokeWidth: 2.4 }),
        sort: h('path', { d: 'M4 7h10M4 12h7M4 17h4M17 9v8m0 0-3-3m3 3 3-3', strokeLinecap: 'round', strokeLinejoin: 'round' }),
        eye: h('path', { d: 'M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', strokeLinejoin: 'round' }),
        reset: h('path', { d: 'M4 4v6h6M4.5 10a8 8 0 1 1 1.8 6', strokeLinecap: 'round', strokeLinejoin: 'round' }),
        list: h('path', { d: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01', strokeLinecap: 'round' }),
        save: h('path', { d: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6', strokeLinecap: 'round', strokeLinejoin: 'round' }),
      }
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: color, strokeWidth: 1.8, 'aria-hidden': 'true',
        style: { flexShrink: 0, display: 'block' },
      }, paths[name] || null)
    }

    function cardStyle(extra) {
      return Object.assign({
        borderRadius: 12, border: '1px solid ' + BORDER,
        background: 'var(--dsw-alias-bg-l2, rgba(128,128,128,.05))',
      }, extra || {})
    }

    function pillBtn(active) {
      return {
        display: 'inline-flex', alignItems: 'center', gap: 6,
        padding: '8px 14px', borderRadius: 9, cursor: 'pointer', fontSize: 13, fontWeight: 500,
        border: '1px solid ' + (active ? BRAND : BORDER),
        background: active ? BRAND : 'transparent',
        color: active ? '#fff' : LABEL,
        boxShadow: active ? '0 2px 8px rgba(108,92,231,.28)' : 'none',
        transition: 'all .15s',
      }
    }

    function Toggle({ on, onClick, label }) {
      return h('span', {
        role: 'switch', 'aria-checked': on ? 'true' : 'false', 'aria-label': label,
        onClick: onClick,
        style: {
          display: 'inline-flex', alignItems: 'center', width: 40, height: 22,
          borderRadius: 11, padding: 2, boxSizing: 'border-box', flexShrink: 0,
          cursor: 'pointer',
          background: on ? BRAND : 'var(--dsw-alias-border-l3, rgba(128,128,128,.45))',
          transition: 'background .18s',
        },
      },
        h('span', {
          style: {
            width: 18, height: 18, borderRadius: '50%', background: '#fff',
            transform: on ? 'translateX(18px)' : 'translateX(0)',
            transition: 'transform .18s', boxShadow: '0 1px 3px rgba(0,0,0,.3)',
          },
        })
      )
    }

    function EntryToggleSection({ t, getEntries, getHidden, getOrder, getMode, getAutoDisplayOrder, getHasAutoOverride, onToggle, onReset, onReorder, onResetOrder, onModeChange, onAutoPreview, onSaveAutoOrder, onResetAutoOverride, refreshTick }) {
      const [, setTick] = useState(0)
      // While dragging a slider, track its value locally so the blue fill
      // follows the pointer in real time. Commit the reorder only on release.
      const [dragging, setDraggingState] = useState(null)
      const draggingRef = useRef(null)
      const setDragging = function (v) { draggingRef.current = v; setDraggingState(v) }
      const [autoUnlocked, setAutoUnlocked] = useState(false)
      const [statusText, setStatusText] = useState('')
      const longPressTimer = useRef(null)
      const cancelLongPress = useCallback(function () {
        if (longPressTimer.current !== null) { clearTimeout(longPressTimer.current); longPressTimer.current = null }
      }, [])
      const latest = useRef({ onToggle, onReset, onReorder, onResetOrder, onModeChange, onAutoPreview, onSaveAutoOrder, onResetAutoOverride, getEntries, getHidden, getOrder, getMode, getAutoDisplayOrder, getHasAutoOverride })
      latest.current = { onToggle, onReset, onReorder, onResetOrder, onModeChange, onAutoPreview, onSaveAutoOrder, onResetAutoOverride, getEntries, getHidden, getOrder, getMode, getAutoDisplayOrder, getHasAutoOverride }
      const modeNow = (latest.current.getMode && latest.current.getMode()) || 'manual'

      useEffect(function () {
        cancelLongPress()
        setAutoUnlocked(false)
        setStatusText('')
      }, [modeNow, cancelLongPress])

      // Poll lightly so newly discovered entries show up in the panel too.
      useEffect(function () {
        const id = setInterval(function () { setTick(x => x + 1) }, 2000)
        return function () { clearInterval(id) }
      }, [])
      useEffect(function () { return function () { cancelLongPress() } }, [cancelLongPress])

      const toggle = useCallback(function (id) {
        latest.current.onToggle(id)
        setTick(x => x + 1)
      }, [])
      const reorder = useCallback(function (id, targetIndex) {
        latest.current.onReorder(id, targetIndex)
        setTick(x => x + 1)
      }, [])
      const reset = useCallback(function () { latest.current.onReset(); setTick(x => x + 1) }, [])
      const resetOrder = useCallback(function () { latest.current.onResetOrder(); setTick(x => x + 1) }, [])
      const changeMode = useCallback(function (v) { latest.current.onModeChange(v); setTick(x => x + 1) }, [])
      const saveAuto = useCallback(function () {
        latest.current.onSaveAutoOrder()
        setAutoUnlocked(false)
        setStatusText(t('saved'))
        setTick(x => x + 1)
      }, [t])
      const resetAuto = useCallback(function () {
        latest.current.onResetAutoOverride()
        setAutoUnlocked(false)
        setStatusText(t('autoRestored'))
        setTick(x => x + 1)
      }, [t])
      const startLongPress = useCallback(function () {
        if (modeNow !== 'auto' || autoUnlocked) return
        cancelLongPress()
        longPressTimer.current = setTimeout(function () {
          longPressTimer.current = null
          setAutoUnlocked(true)
          setStatusText('')
          setTick(x => x + 1)
        }, LONG_PRESS_MS)
      }, [modeNow, autoUnlocked, cancelLongPress])

      // Read the LIVE state on every render (getters, not snapshots), so slider
      // drags and toggles reflect immediately instead of being pulled back by a
      // stale prop snapshot.
      const hiddenNow = (latest.current.getHidden && latest.current.getHidden()) || {}
      const orderNow = (latest.current.getOrder && latest.current.getOrder()) || []
      const discovered = (latest.current.getEntries && latest.current.getEntries()) || []
      // Keep the list in a FIXED discovery order (slot order). The slider's
      // number shows each entry's saved position; dragging changes that number
      // without making the names jump around (matches the original v1 feel).
      const list = discovered.slice()
      // The slider's shown position must match what the DOM actually uses.
      const displayOrder = modeNow === 'auto'
        ? ((latest.current.getAutoDisplayOrder && latest.current.getAutoDisplayOrder()) || [])
        : orderNow
      const hasAutoOverride = Boolean(latest.current.getHasAutoOverride && latest.current.getHasAutoOverride())
      return h('div', { style: { padding: '8px 4px', color: LABEL } },
        // Header card
        h('div', { style: cardStyle({ padding: '14px 16px', marginBottom: 14 }) },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 } },
            h('span', {
              style: {
                width: 34, height: 34, borderRadius: 10, display: 'inline-flex',
                alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                background: 'linear-gradient(135deg, ' + BRAND + ', rgba(108,92,231,.55))', color: '#fff',
              },
            }, h(Icon, { name: 'list', size: 19 })),
            h('div', { style: { display: 'flex', flexDirection: 'column', gap: 2 } },
              h('h3', { style: { margin: 0, fontSize: 16, fontWeight: 650 } }, t('title')),
              h('span', { style: { fontSize: 11, opacity: 0.6, letterSpacing: '.4px' } }, 'v' + PANEL_VERSION),
            ),
          ),
          h('p', { style: { margin: 0, opacity: 0.75, fontSize: 12.5, lineHeight: 1.6 } }, t('desc')),
        ),
        // Mode selector card
        h('div', { style: cardStyle({ padding: '12px 14px', marginBottom: 14 }) },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 } },
            h(Icon, { name: 'sort', size: 15, color: BRAND }),
            h('span', { style: { fontSize: 13, fontWeight: 600 } }, t('modeLabel')),
          ),
          h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
            h('button', { type: 'button', onClick: function () { changeMode('manual') }, style: pillBtn(modeNow === 'manual') },
              h(Icon, { name: 'grip', size: 15 }), t('modeManual')),
            h('button', { type: 'button', onClick: function () { changeMode('auto') }, style: pillBtn(modeNow === 'auto') },
              h(Icon, { name: 'sort', size: 15 }), t('modeAuto')),
          ),
          modeNow === 'auto'
            ? h('p', { style: { margin: '10px 0 0', opacity: autoUnlocked ? 0.95 : 0.7, color: autoUnlocked ? BRAND : LABEL, fontSize: 12, lineHeight: 1.55 } }, autoUnlocked ? t('autoUnlocked') : t('autoHint'))
            : null,
          (statusText && modeNow === 'auto')
            ? h('p', { style: { margin: '6px 0 0', color: BRAND, fontSize: 12, fontWeight: 500 } }, statusText)
            : null,
        ),
        list.length === 0
          ? h('div', { style: Object.assign(cardStyle({ padding: 18, textAlign: 'center' }), { opacity: 0.7, fontSize: 13 }) }, t('empty'))
          : h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } },
            list.map(function (e, index) {
              const name = resolveLabel(e.label, e.id)
              const on = !hiddenNow[e.id]
              const pos = (displayOrder.indexOf(e.id) < 0 ? index : displayOrder.indexOf(e.id)) + 1
              return h('div', {
                key: e.id,
                style: cardStyle({
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '11px 14px', fontSize: 14,
                  opacity: on ? 1 : 0.55,
                  transition: 'opacity .15s, border-color .15s',
                }),
              },
                // Position badge
                h('span', {
                  style: {
                    width: 28, height: 28, borderRadius: 8, flexShrink: 0,
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 13, fontWeight: 600,
                    background: on ? 'rgba(108,92,231,.14)' : 'rgba(128,128,128,.14)',
                    color: on ? BRAND : LABEL,
                  },
                  title: t('posLabel'),
                }, String((dragging && dragging.id === e.id) ? dragging.value : pos)),
                // Name
                h('span', {
                  style: { width: 120, flexShrink: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 500 },
                  title: on ? name : name + ' · ' + t('hiddenLabel'),
                }, name),
                h('input', {
                  type: 'range', min: 1, max: Math.max(list.length, 1), step: 1,
                  value: (dragging && dragging.id === e.id) ? dragging.value : pos,
                  onChange: function (ev) {
                    if (modeNow === 'auto' && !autoUnlocked) return
                    setDragging({ id: e.id, value: Number(ev.target.value) })
                  },
                  onPointerDown: function () { cancelLongPress(); startLongPress() },
                  onPointerCancel: cancelLongPress,
                  onPointerLeave: cancelLongPress,
                  onContextMenu: function (ev) { ev.preventDefault() },
                  onPointerUp: function () {
                    cancelLongPress()
                    const d = draggingRef.current
                    if (modeNow === 'auto') {
                      if (!autoUnlocked) return
                      if (d && d.id === e.id) {
                        const next = displayOrder.slice()
                        const from = next.indexOf(e.id)
                        const to = Math.max(0, Math.min(next.length - 1, d.value - 1))
                        if (from >= 0 && from !== to) {
                          next.splice(from, 1); next.splice(to, 0, e.id)
                          latest.current.onAutoPreview(next)
                        }
                      }
                      setDragging(null)
                      setStatusText('')
                      setTick(x => x + 1)
                      return
                    }
                    if (d && d.id === e.id) { reorder(e.id, d.value - 1); setDragging(null) }
                  },
                  onKeyUp: function () {
                    cancelLongPress()
                    const d = draggingRef.current
                    if (modeNow === 'auto') {
                      if (!autoUnlocked) return
                      if (d && d.id === e.id) {
                        const next = displayOrder.slice()
                        const from = next.indexOf(e.id)
                        const to = Math.max(0, Math.min(next.length - 1, d.value - 1))
                        if (from >= 0 && from !== to) {
                          next.splice(from, 1); next.splice(to, 0, e.id)
                          latest.current.onAutoPreview(next)
                        }
                      }
                      setDragging(null)
                      setTick(x => x + 1)
                      return
                    }
                    if (d && d.id === e.id) { reorder(e.id, d.value - 1); setDragging(null) }
                  },
                  onBlur: function () { cancelLongPress(); const d = draggingRef.current; if (d && d.id === e.id) setDragging(null) },
                  style: { flex: 1, minWidth: 60, cursor: (modeNow === 'auto' && !autoUnlocked) ? 'grab' : 'pointer', opacity: (modeNow === 'auto' && !autoUnlocked) ? 0.75 : 1, accentColor: BRAND },
                  'aria-label': '排序 ' + name,
                }),
                h(Toggle, { on: on, label: name, onClick: function () { toggle(e.id) } })
              )
            })
          ),
        h('div', { style: cardStyle({ padding: '12px 14px', marginTop: 14 }) },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
            modeNow === 'auto'
              ? h('button', { type: 'button', onClick: saveAuto, disabled: !autoUnlocked, style: Object.assign(pillBtn(true), { opacity: autoUnlocked ? 1 : 0.45, cursor: autoUnlocked ? 'pointer' : 'not-allowed' }) },
                  h(Icon, { name: 'save', size: 15 }), t('saveOrder'))
              : null,
            modeNow === 'auto' && hasAutoOverride
              ? h('button', { type: 'button', onClick: resetAuto, style: pillBtn(false) },
                  h(Icon, { name: 'reset', size: 15 }), t('resetAuto'))
              : null,
            h('button', { type: 'button', onClick: reset, style: pillBtn(false) },
              h(Icon, { name: 'eye', size: 15 }), t('reset')),
            modeNow === 'manual'
              ? h('button', { type: 'button', onClick: resetOrder, style: pillBtn(false) },
                  h(Icon, { name: 'reset', size: 15 }), t('resetOrder'))
              : null,
          ),
          h('p', { style: { margin: '10px 0 0', opacity: 0.6, fontSize: 12, lineHeight: 1.55 } }, t('note'))
        )
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, DICT), 'sidebar-entry-toggle: dictionaries')
        migrateOnce()
        hidden = readJSON(HIDDEN_KEY, {})
        order = readJSON(ORDER_KEY, [])
        mode = readMode()
        const savedOverride = readJSON(AUTO_OVERRIDE_KEY, [])
        autoOverride = Array.isArray(savedOverride) ? savedOverride : []
        previewAutoOrder = null
        applyFn = applyStyle

        const refresh = function () {
          const prevIds = entries.map(e => e.id).join(',')
          syncEntries(ctx)
          const nowIds = entries.map(e => e.id).join(',')
          if (prevIds !== nowIds && settingsSection) settingsSection.refresh()
        }
        syncEntries(ctx)

        // Subscribe to slot changes (new plugins registering/unregistering)
        // and to locale changes (labels resolved in another language).
        try {
          if (typeof ctx.slots.subscribe === 'function') {
            ctx.effect(() => ctx.slots.subscribe('sidebar.panellist', refresh), 'sidebar-entry-toggle: slot subscription')
          }
        } catch (_) {}
        try {
          if (typeof ctx.locale.subscribe === 'function') {
            ctx.effect(() => ctx.locale.subscribe(refresh), 'sidebar-entry-toggle: locale subscription')
          }
        } catch (_) {}

        // MutationObserver: re-apply styles when the sidebar DOM is rebuilt
        // (sidebar collapse/expand, late plugin mount). On a cold start the nav
        // does not exist yet, so watch document.body first and bind the nav the
        // instant it appears — otherwise the saved order only lands on the next
        // timer tick and the sidebar flashes the default order for 1-3 seconds.
        // This only changes WHEN the order is applied; the saved order itself is
        // never filtered against a partially-discovered entry list.
        let mo = null
        let bodyMo = null
        function bindObserver() {
          const nav = document.querySelector('nav[class*="panelList"]')
          if (nav && !mo) {
            if (bodyMo) { bodyMo.disconnect(); bodyMo = null }
            mo = new MutationObserver(function () {
              if (applyFn) applyFn(hidden, order, entries)
            })
            mo.observe(nav, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-label'] })
            // nav just appeared: apply the saved order immediately, do not wait
            // for the first mutation or the next timer tick.
            if (applyFn) applyFn(hidden, order, entries)
            return true
          }
          // nav not rendered yet: watch body so we can bind it as soon as it is
          // inserted, instead of polling every 2s.
          if (!nav && !bodyMo && document.body) {
            bodyMo = new MutationObserver(function () {
              if (document.querySelector('nav[class*="panelList"]')) bindObserver()
            })
            bodyMo.observe(document.body, { childList: true, subtree: true })
          }
          return false
        }
        bindObserver()
        // Slow timers stay as a safety net only; with the body observer above the
        // order normally lands immediately when the nav appears.
        const observerTimer = setInterval(bindObserver, 2000)
        // Re-discover entries periodically so the virtual "More" entry appears
        // even on a cold start where the nav was not rendered at apply() time.
        const reapplyTimer = setInterval(function () {
          if (refresh) refresh()
          if (applyFn) applyFn(hidden, order, entries)
        }, 3000)
        ctx.effect(() => function () {
          if (mo) mo.disconnect()
          if (bodyMo) bodyMo.disconnect()
          clearInterval(observerTimer)
          clearInterval(reapplyTimer)
        }, 'sidebar-entry-toggle: observers')

        const onToggle = function (id, nextHidden) {
          hidden = nextHidden !== undefined ? nextHidden : (function () {
            const n = Object.assign({}, hidden); if (n[id]) delete n[id]; else n[id] = true; return n
          })()
          writeJSON(HIDDEN_KEY, hidden)
          applyStyle(hidden, order, entries)
        }
        const onReorder = function (id, targetIndex) {
          const next = order.slice()
          const from = next.indexOf(id)
          if (from < 0 || targetIndex < 0 || targetIndex >= next.length || from === targetIndex) return
          next.splice(from, 1); next.splice(targetIndex, 0, id)
          order = next
          writeJSON(ORDER_KEY, order)
          applyStyle(hidden, order, entries)
        }
        const onReset = function () { hidden = {}; writeJSON(HIDDEN_KEY, hidden); applyStyle(hidden, order, entries) }
        const onResetOrder = function () { order = entries.map(e => e.id); writeJSON(ORDER_KEY, order); applyStyle(hidden, order, entries) }
        const onAutoPreview = function (ids) {
          if (mode !== 'auto' || !Array.isArray(ids)) return
          previewAutoOrder = ids.slice()
          applyStyle(hidden, order, entries)
        }
        const onSaveAutoOrder = function () {
          if (mode !== 'auto') return
          const chosen = previewAutoOrder || effectiveOrder()
          autoOverride = chosen.slice()
          previewAutoOrder = null
          writeJSON(AUTO_OVERRIDE_KEY, autoOverride)
          applyStyle(hidden, order, entries)
        }
        const onResetAutoOverride = function () {
          autoOverride = []
          previewAutoOrder = null
          writeJSON(AUTO_OVERRIDE_KEY, [])
          applyStyle(hidden, order, entries)
        }

        let settingsSection = null
        ctx.slots.inject('settings.section', () => {
          const reg = ctx.slots.register({
            name: 'settings.section',
            id: 'sidebar-entry-toggle',
            order: 90,
            label: function () { return ctx.locale.bind(NS)('nav') },
            locale: NS,
            inject: function () {
              return {
                t: ctx.locale.bind(NS),
                getEntries: function () { return entries },
                getHidden: function () { return hidden },
                getOrder: function () { return order },
                getMode: function () { return mode },
                getAutoDisplayOrder: function () { return mode === 'auto' ? effectiveOrder() : order },
                getHasAutoOverride: function () { return Boolean(previewAutoOrder || (autoOverride && autoOverride.length)) },
                onToggle: onToggle,
                onReset: onReset,
                onReorder: onReorder,
                onResetOrder: onResetOrder,
                onAutoPreview: onAutoPreview,
                onSaveAutoOrder: onSaveAutoOrder,
                onResetAutoOverride: onResetAutoOverride,
                onModeChange: function (v) {
                  previewAutoOrder = null
                  mode = v
                  writeMode(v)
                  applyStyle(hidden, order, entries)
                  if (settingsSection) settingsSection.refresh()
                },
              }
            },
          }, function (props) {
            // Bridge: pass current hidden/order as props and re-render on refresh.
            const [state, setState] = React.useState(0)
            React.useEffect(function () {
              settingsSection = { refresh: function () { setState(x => x + 1) } }
              return function () { settingsSection = null }
            }, [])
            return h(EntryToggleSection, {
              t: props.t,
              getEntries: props.getEntries,
              getHidden: props.getHidden,
              getOrder: props.getOrder,
              getMode: props.getMode,
              getAutoDisplayOrder: props.getAutoDisplayOrder,
              getHasAutoOverride: props.getHasAutoOverride,
              onToggle: props.onToggle,
              onReset: props.onReset,
              onReorder: props.onReorder,
              onResetOrder: props.onResetOrder,
              onAutoPreview: props.onAutoPreview,
              onSaveAutoOrder: props.onSaveAutoOrder,
              onResetAutoOverride: props.onResetAutoOverride,
              onModeChange: props.onModeChange,
              refreshTick: state,
            })
          })
          return reg
        })
      },
    }
  },
})
