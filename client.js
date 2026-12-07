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
    const PANEL_VERSION = '1.3.0'

    const DICT = {
      zh: {
        nav: '侧栏入口管理',
        title: '侧栏入口管理',
        desc: '自动列出侧栏中的所有入口，包括新安装的插件。开关控制显示/隐藏；拖动数字调整顺序（数字越小越靠上）。刷新后仍然生效。',
        reset: '全部显示',
        resetOrder: '恢复默认顺序',
        modeLabel: '排序模式',
        modeManual: '手动排序',
        modeAuto: '自动排序（名称字数少的在上）',
        autoHint: '自动模式：按入口名称字数从少到多排列，并列时保持原有顺序；滑块仅供查看，切回手动可继续拖动。',
        note: '调整只影响显示，不会卸载相关插件。新装插件会自动出现在下方。',
        empty: '暂未发现侧栏入口。',
      },
      en: {
        nav: 'Sidebar entries',
        title: 'Sidebar entries',
        desc: 'Lists every sidebar entry automatically, including newly installed plugins. Toggle visibility; drag the number to reorder (smaller = higher). Persists across reloads.',
        reset: 'Show all',
        resetOrder: 'Reset order',
        modeLabel: 'Sort mode',
        modeManual: 'Manual',
        modeAuto: 'Auto (shorter names first)',
        autoHint: 'Auto mode: entries are ordered by display-name length (shorter first), ties keep their previous order. Sliders are read-only; switch back to manual to drag.',
        note: 'Only display is affected; plugins are not uninstalled. Newly installed plugins appear here automatically.',
        empty: 'No sidebar entries detected yet.',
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
    let applyFn = null // set by apply(); applies hidden/order to the DOM

    // Effective order for the current mode. In auto mode we sort the visible
    // entries by display-name length (stable), WITHOUT touching the saved manual
    // order, so switching back restores the user's drag order exactly.
    function effectiveOrder() {
      if (mode !== 'auto') return order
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

    function Toggle({ on, onClick, label }) {
      return h('span', {
        role: 'switch', 'aria-checked': on ? 'true' : 'false', 'aria-label': label,
        onClick: onClick,
        style: {
          display: 'inline-flex', alignItems: 'center', width: 36, height: 20,
          borderRadius: 10, padding: 2, boxSizing: 'border-box', flexShrink: 0,
          cursor: 'pointer',
          background: on ? 'var(--dsw-alias-brand-primary, #c9a227)' : 'var(--dsw-alias-border-l3, #888)',
          transition: 'background .15s',
        },
      },
        h('span', {
          style: {
            width: 16, height: 16, borderRadius: '50%', background: '#fff',
            transform: on ? 'translateX(16px)' : 'translateX(0)',
            transition: 'transform .15s', boxShadow: '0 1px 2px rgba(0,0,0,.25)',
          },
        })
      )
    }

    function EntryToggleSection({ t, getEntries, getHidden, getOrder, getMode, onToggle, onReset, onReorder, onResetOrder, onModeChange, refreshTick }) {
      const [, setTick] = useState(0)
      // While dragging a slider, track its value locally so the blue fill
      // follows the pointer in real time. Commit the reorder only on release.
      const [dragging, setDraggingState] = useState(null)
      const draggingRef = useRef(null)
      const setDragging = function (v) { draggingRef.current = v; setDraggingState(v) }
      const latest = useRef({ onToggle, onReset, onReorder, onResetOrder, onModeChange, getEntries, getHidden, getOrder, getMode })
      latest.current = { onToggle, onReset, onReorder, onResetOrder, onModeChange, getEntries, getHidden, getOrder, getMode }

      // Poll lightly so newly discovered entries show up in the panel too.
      useEffect(function () {
        const id = setInterval(function () { setTick(x => x + 1) }, 2000)
        return function () { clearInterval(id) }
      }, [])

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

      // Read the LIVE state on every render (getters, not snapshots), so slider
      // drags and toggles reflect immediately instead of being pulled back by a
      // stale prop snapshot.
      const hiddenNow = (latest.current.getHidden && latest.current.getHidden()) || {}
      const orderNow = (latest.current.getOrder && latest.current.getOrder()) || []
      const modeNow = (latest.current.getMode && latest.current.getMode()) || 'manual'
      const discovered = (latest.current.getEntries && latest.current.getEntries()) || []
      // Keep the list in a FIXED discovery order (slot order). The slider's
      // number shows each entry's saved position; dragging changes that number
      // without making the names jump around (matches the original v1 feel).
      const list = discovered.slice()
      // The slider's shown position must match what the DOM actually uses. In
      // auto mode that is name-length order, not the saved manual order.
      const displayOrder = modeNow === 'auto'
        ? list.slice().map(function (e, i) { return { id: e.id, i: i, name: resolveLabel(e.label, e.id) } })
            .sort(function (a, b) {
              const la = Array.from(a.name || '').length
              const lb = Array.from(b.name || '').length
              return la === lb ? a.i - b.i : la - lb
            }).map(function (r) { return r.id })
        : orderNow
      return h('div', { style: { padding: '8px 4px', color: 'var(--dsw-alias-label-primary)' } },
        h('h3', { style: { margin: '0 0 4px', fontSize: 16 } }, t('title') + ' · ' + PANEL_VERSION),
        h('p', { style: { margin: '0 0 16px', opacity: 0.75, fontSize: 13, lineHeight: 1.5 } }, t('desc')),
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, flexWrap: 'wrap' } },
          h('span', { style: { fontSize: 13, opacity: 0.85 } }, t('modeLabel')),
          h('button', {
            type: 'button', onClick: function () { changeMode('manual') },
            style: {
              padding: '4px 12px', borderRadius: 6, cursor: 'pointer', fontSize: 13,
              border: '1px solid var(--dsh-alias-border-l2, #ddd)',
              background: modeNow === 'manual' ? 'var(--dsw-alias-brand-primary, #c9a227)' : 'transparent',
              color: modeNow === 'manual' ? '#fff' : 'inherit',
            },
          }, t('modeManual')),
          h('button', {
            type: 'button', onClick: function () { changeMode('auto') },
            style: {
              padding: '4px 12px', borderRadius: 6, cursor: 'pointer', fontSize: 13,
              border: '1px solid var(--dsh-alias-border-l2, #ddd)',
              background: modeNow === 'auto' ? 'var(--dsw-alias-brand-primary, #c9a227)' : 'transparent',
              color: modeNow === 'auto' ? '#fff' : 'inherit',
            },
          }, t('modeAuto')),
        ),
        modeNow === 'auto'
          ? h('p', { style: { margin: '0 0 12px', opacity: 0.7, fontSize: 12, lineHeight: 1.5 } }, t('autoHint'))
          : null,
        list.length === 0
          ? h('div', { style: { opacity: 0.7, fontSize: 13 } }, t('empty'))
          : h('div', { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
            list.map(function (e, index) {
              const name = resolveLabel(e.label, e.id)
              const on = !hiddenNow[e.id]
              const pos = (displayOrder.indexOf(e.id) < 0 ? index : displayOrder.indexOf(e.id)) + 1
              return h('div', {
                key: e.id,
                style: {
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '8px 12px', border: '1px solid var(--dsh-alias-border-l2, #ddd)',
                  borderRadius: 8, background: 'transparent', fontSize: 14,
                },
              },
                h('span', { style: { width: 130, flexShrink: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: name }, name),
                h('input', {
                  type: 'range', min: 1, max: Math.max(list.length, 1), step: 1,
                  value: (dragging && dragging.id === e.id) ? dragging.value : pos,
                  disabled: modeNow === 'auto',
                  onChange: function (ev) { if (modeNow !== 'auto') setDragging({ id: e.id, value: Number(ev.target.value) }) },
                  onPointerUp: function (ev) {
                    if (modeNow === 'auto') return
                    const d = draggingRef.current
                    if (d && d.id === e.id) { reorder(e.id, d.value - 1); setDragging(null) }
                  },
                  onKeyUp: function (ev) {
                    if (modeNow === 'auto') return
                    const d = draggingRef.current
                    if (d && d.id === e.id) { reorder(e.id, d.value - 1); setDragging(null) }
                  },
                  onBlur: function () { const d = draggingRef.current; if (d && d.id === e.id) setDragging(null) },
                  style: { flex: 1, minWidth: 60, cursor: modeNow === 'auto' ? 'not-allowed' : 'pointer', opacity: modeNow === 'auto' ? 0.5 : 1 },
                  'aria-label': '排序 ' + name,
                }),
                h('span', { style: { width: 16, textAlign: 'center', flexShrink: 0, opacity: 0.8 } },
                  String((dragging && dragging.id === e.id) ? dragging.value : pos)),
                h(Toggle, { on: on, label: name, onClick: function () { toggle(e.id) } })
              )
            })
          ),
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 12, marginTop: 16, flexWrap: 'wrap' } },
          h('button', { type: 'button', onClick: reset, style: { padding: '6px 12px', borderRadius: 6, cursor: 'pointer', fontSize: 13, border: '1px solid var(--dsw-alias-border-l2, #ddd)', background: 'transparent', color: 'inherit' } }, t('reset')),
          h('button', { type: 'button', onClick: resetOrder, disabled: modeNow === 'auto', style: { padding: '6px 12px', borderRadius: 6, cursor: modeNow === 'auto' ? 'not-allowed' : 'pointer', opacity: modeNow === 'auto' ? 0.5 : 1, fontSize: 13, border: '1px solid var(--dsh-alias-border-l2, #ddd)', background: 'transparent', color: 'inherit' } }, t('resetOrder')),
          h('span', { style: { opacity: 0.6, fontSize: 12 } }, t('note'))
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
                onToggle: onToggle,
                onReset: onReset,
                onReorder: onReorder,
                onResetOrder: onResetOrder,
                onModeChange: function (v) {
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
              onToggle: props.onToggle,
              onReset: props.onReset,
              onReorder: props.onReorder,
              onResetOrder: props.onResetOrder,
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
