# Ant Design 6 deprecations — the list that actually warns

Transcribed from the deprecation warnings (`warning.deprecated(...)`, the destructured
`deprecated(...)` and `warning(cond, 'deprecated', ...)`) in `node_modules/antd/es/**`
at antd **6.2.2**, not from the docs, which lag behind and in places contradict
the runtime. Verified against the installed package on 2026-09-09, when a repo
sweep found 303 warning-emitting usages and cleared all of them. Corrected on
2026-10-13: Input's addons and TextArea `bordered` warn too, and these runtime
warnings were missing: Drawer `destroyInactivePanel`, Tabs `indicatorSize`,
Breadcrumb `routes`, ConfigProvider `autoInsertSpaceInButton`, Image preview
`maskClassName` / `rootClassName` / `mask`, notification `btn`, Table
`locale.filterCheckall`, `DatePicker.QuarterPicker`.

## How to re-derive this list after an antd upgrade

The runtime is the source of truth. Do not trust `@deprecated` JSDoc alone — the
tags include props that never warn (`Modal`'s `afterClose`), and a JSDoc block
containing a code example will fool a naive "comment above declaration" parser.

```bash
# Every deprecation call, including the destructured `const { deprecated } = devUseWarning(...)`
# form in input/Input.js and input/TextArea.js, which a plain "\.deprecated(" grep misses
grep -rnE --include=*.js "(^|[^A-Za-z_])deprecated\(" node_modules/antd/es/ | grep -v _util/warning.js
# Warnings raised as warning(cond, 'deprecated', ...) instead (List, showArrow, indicatorSize, ...)
grep -rn --include=*.js "'deprecated'," node_modules/antd/es/
```

Then read the array literal a few lines above each hit — most are of the form
`[['oldProp', 'newProp'], ...].forEach(...)`. Component-scope the result: `bordered`
warns on Card and Select but is perfectly valid on Table and Descriptions, and
`direction` warns on Space but not on ConfigProvider.

When in doubt, render it: `NODE_ENV=development node` with `react-dom/server`'s
`renderToString` and a patched `console.error` prints exactly what a component
warns about (this is how Input's addon warnings were confirmed on 2026-10-12).

The lint rules in `eslint.config.js` (`ANTD_DEPRECATED_PROPS` and the selectors
after it) follow this file. Update both together.

A component-scoped scanner and a codemod live in the audit scratchpad pattern:
parse JSX opening tags with brace/quote depth tracking so a `width` inside a
nested `style={{ }}` is never mistaken for a top-level prop.

## Traps this list exists to prevent

- **`popupClassName` is itself deprecated.** Older guidance said
  `dropdownClassName` → `popupClassName`. In 6.2.2 both warn; the target is
  `classNames.popup.root`.
- **`Drawer` `width` and `height` → `size`.** Easy to miss because `width={720}`
  looks entirely modern. `size` accepts the same number, so it is a drop-in.
- **`Space` `direction` → `orientation`.** Same values, so it is a pure rename —
  but `direction` is still correct on ConfigProvider, so rename by component.
- **`Alert` `message` → `title`.** The single largest category in this codebase.
- **`Input` and `InputNumber` addons.** `addonBefore` / `addonAfter` warn on
  both (`input/Input.js`, `input-number/index.js`); an earlier version of this
  file called Input's valid, because the plain `.deprecated(` grep missed
  Input's destructured call. antd points at `Space.Compact`, which is a
  structural rewrite. `suffix` / `prefix` are supported, warning-free, and
  already the convention here — prefer them for units (`%`, `PCS`, `MTR`).
- **`Timeline` items `children` / `dot`** warn as `items.children` →
  `items.content` and `items.dot` → `items.icon`. The last users
  (CostingHistoryModal, POView activity notes, PoOrderMappingDrawer and the two
  approval timelines) were renamed on 2026-12-17.
- **Inline style props fold into `styles`**, not into `style`.
- **`Divider orientation="left"` warns, but not as a deprecation.** In 6.2.2
  `orientation` means horizontal/vertical; a placement value (`left`, `right`,
  `center`, `start`, `end`) still positions the title but raises a `usage` warning
  (`divider/index.js:103`), which the `.deprecated(` grep above does not find.
  Use `titlePlacement="start"` (the repo convention). On 2026-10-05, 9 usages
  in 3 files were still outstanding: `grep -rnE '<Divider[^>]*orientation="(left|right|center|start|end)"' src`.

## Pure renames

| Component | Old | New |
|---|---|---|
| Alert | `message` | `title` |
| Alert | `closeText` | `closable.closeIcon` |
| Space, Space.Compact | `direction` | `orientation` |
| Space | `split` | `separator` |
| Steps | `direction` | `orientation` |
| Steps | `labelPlacement` | `titlePlacement` |
| Steps | `progressDot` | `type="dot"` |
| Steps (items) | `description` | `content` |
| Timeline (items) | `label` | `title` |
| Timeline (items) | `children` | `content` |
| Timeline (items) | `dot` | `icon` |
| Timeline (items) | `position` | `placement` |
| Timeline | `mode="left"` / `mode="right"` | `mode="start"` / `mode="end"` |
| Timeline | `pending`, `pendingDot` | a pending node in `items` |
| Drawer | `width`, `height` | `size` |
| Drawer | `destroyInactivePanel` | `destroyOnHidden` |
| Drawer | `destroyOnClose` | `destroyOnHidden` (documented deprecated; 6.2.2 maps it silently, no warning) |
| Modal | `destroyOnClose` | `destroyOnHidden` |
| Modal | `autoFocusButton` | `focusable.autoFocusButton` |
| Modal | `focusTriggerAfterClose` | `focusable.focusTriggerAfterClose` |
| Tabs | `tabPosition` | `tabPlacement` |
| Tabs | `destroyInactiveTabPane` | `destroyOnHidden` |
| Tabs | `popupClassName` | `classNames.popup` |
| Tabs | `indicatorSize` | `indicator={{ size }}` |
| Breadcrumb | `routes` | `items` |
| Collapse | `destroyInactivePanel` | `destroyOnHidden` |
| Collapse | `expandIconPosition` | `expandIconPlacement` |
| Collapse.Panel | `disabled` | `collapsible="disabled"` |
| Button | `iconPosition` | `iconPlacement` |
| Divider | `type` | `orientation` |
| Carousel | `dotPosition` | `dotPlacement` |
| Splitter | `layout` | `orientation` |
| FloatButton | `description` | `content` |
| Progress | `width` | `size` |
| Progress | `trailColor` | `railColor` |
| Progress | `gapPosition` | `gapPlacement` |
| Progress.Line | `strokeWidth` | `size` |
| Card, Cascader, DatePicker, Input, Input.TextArea, InputNumber, Select, TreeSelect | `bordered` | `variant` |
| Input, InputNumber | `addonBefore`, `addonAfter` | `prefix` / `suffix`, or `Space.Compact` |
| Tag | `bordered={false}` | `variant="filled"` |
| Tag | `color="*-inverse"` | `variant="solid"` |
| TimePicker | `addon` | `renderExtraFooter` |
| Slider | `tipFormatter`, `tooltipPlacement`, `tooltipVisible`, `tooltipPrefixCls`, `getTooltipPopupContainer` | `tooltip.*` |
| Avatar.Group | `maxCount`, `maxStyle`, `maxPopoverPlacement`, `maxPopoverTrigger` | `max={{ ... }}` |
| Calendar | `dateCellRender`, `monthCellRender` | `cellRender` |
| Calendar | `dateFullCellRender`, `monthFullCellRender` | `fullCellRender` |
| Table (column) | `filterDropdownOpen` | `filterDropdownProps.open` |
| Table (column) | `onFilterDropdownOpenChange` | `filterDropdownProps.onOpenChange` |
| Table | `pagination.position` | `pagination.placement` |
| Table | `onSelectInvert`, `onSelectAll`, `onSelectNone`, `onSelectMultiple` | `onChange` (in 6.2.2 only `onSelectInvert` warns, and only when it fires) |
| Table | `locale.filterCheckall` | `locale.filterCheckAll` |
| Transfer | `operations` | `actions` |
| Image (preview) | `visible` / `onVisibleChange` | `open` / `onOpenChange` |
| Image (preview) | `toolbarRender` | `actionsRender` |
| Image (preview) | `maskClassName` / `rootClassName` | `classNames.cover` / `classNames.root` |
| Image (preview) | `mask` as a ReactNode | `cover` |
| notification (`open`, `success`, …) | `message` / `btn` | `title` / `actions` |
| ConfigProvider | `dropdownMatchSelectWidth` | `popupMatchSelectWidth` |
| ConfigProvider | `autoInsertSpaceInButton` | `button={{ autoInsertSpace }}` |

## Select-family (Select, TreeSelect, Cascader, AutoComplete, DatePicker)

| Old | New |
|---|---|
| `dropdownRender` (also on Dropdown) | `popupRender` |
| `onDropdownVisibleChange`, `onPopupVisibleChange` | `onOpenChange` |
| `dropdownMatchSelectWidth` | `popupMatchSelectWidth` |
| `dropdownClassName`, `popupClassName` | `classNames.popup.root` |
| `dropdownStyle`, `popupStyle` | `styles.popup.root` |
| `dropdownMenuColumnStyle` (Cascader) | `popupMenuColumnStyle` |
| `bordered` | `variant` |
| `showArrow` | `suffixIcon={null}` to hide |
| `clearIcon` | `allowClear={{ clearIcon }}` |
| `dataSource` (AutoComplete) | `options` |
| `onSelect` (DatePicker) | `onCalendarChange` |

## Inline style props → the semantic `styles` object

| Component | Old | New |
|---|---|---|
| Statistic | `valueStyle` | `styles.content` |
| Descriptions | `labelStyle` / `contentStyle` | `styles.label` / `styles.content` |
| Card | `headStyle` / `bodyStyle` | `styles.header` / `styles.body` |
| Modal | `bodyStyle` / `maskStyle` | `styles.body` / `styles.mask` |
| Drawer | `headerStyle`, `bodyStyle`, `footerStyle`, `contentWrapperStyle`, `maskStyle`, `drawerStyle` | `styles.header`, `.body`, `.footer`, `.wrapper`, `.mask`, `.section` |
| Tooltip, Popover, Popconfirm | `overlayStyle` / `overlayInnerStyle` / `overlayClassName` | `styles.root` / `styles.container` / `classNames.root` |
| Tooltip | `destroyTooltipOnHide` | `destroyOnHidden` |
| Dropdown | `overlayStyle` / `overlayClassName` | `styles.root` / `classNames.root` |
| Dropdown | `destroyPopupOnHide` | `destroyOnHidden` |
| Empty | `imageStyle` | `styles.image` |
| Image | `wrapperStyle` | `styles.root` |
| Transfer | `listStyle` / `operationStyle` | `styles.section` / `styles.actions` |
| Divider | `orientationMargin` | `styles.content.margin` |

Merge into one object when a component needs several:
`styles={{ label: {...}, content: {...} }}`.

## Components replaced outright

| Gone | Use |
|---|---|
| `Input.Group`, `Button.Group`, `Dropdown.Button` | `Space.Compact` |
| `Statistic.Countdown` | `Statistic.Timer type="countdown"` |
| `BackTop` | `FloatButton.BackTop` |
| `Tabs.TabPane`, `Timeline.Item`, `Breadcrumb.Item`, `Mentions.Option` | the parent's `items` prop |
| `Anchor`/`Menu`/`Descriptions`/`Collapse` children | `items` (Anchor and Menu warn; Descriptions.Item and Collapse.Panel children are deprecated in the docs but silent in 6.2.2) |
| `DatePicker.QuarterPicker` | `<DatePicker picker="quarter">` |
| `Select.Option` / `Select.OptGroup` | `options` |
| `List` (the whole component — 6.2.2 warns "deprecated … will be removed in next major version", `antd/es/list/index.js:196`) | plain `ul`/`li` markup or a `Table` |
| `Dropdown placement="bottomCenter"` etc. | drop the `Center` suffix |

## Still valid — do not "fix" these

`bordered` on **Table** and **Descriptions**; `size="default"` on **Skeleton**;
`afterClose` on **Modal** (only Alert's is deprecated); `prefix`/`suffix` on
**Input** and **InputNumber**; `getPopupContainer` everywhere.
