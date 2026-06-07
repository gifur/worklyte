# Worklyte Icon System

## 分类

- UI icons：按钮、状态、设置、引导说明等功能图标，统一由 `src/ui/icons.js` 提供。
- Brand assets：应用 Logo、托盘图、启动图、二维码和引导图片等位图资源，保留在 `assets/` 下，不强行线性化。

## UI Icon 规范

- 画板：`24 x 24`
- 表现：默认只使用 `stroke`，不使用实心填充
- 线宽：`2`
- 圆角：`stroke-linecap="round"`、`stroke-linejoin="round"`
- 来源：HTML 使用 `data-icon="iconName"` 引用图标，由 `hydrateIcons()` 注入 SVG
- 尺寸：使用 `.ui-icon`、`.ui-icon-sm`、`.ui-icon-md`、`.ui-icon-lg`
- 颜色：外层语义类或 `.ui-icon-muted`、`.ui-icon-primary`、`.ui-icon-success`、`.ui-icon-warning`、`.ui-icon-danger`、`.ui-icon-disabled` 控制

## 使用方式

```html
<span class="preference-icon preference-icon-primary" aria-hidden="true">
  <span data-icon="detect"></span>
</span>
```

```js
import { hydrateIcons } from './ui/icons.js'

hydrateIcons()
```

动态渲染时直接使用 `ICONS.<name>`，不要在业务代码里重新拼 SVG path。
