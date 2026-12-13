# 星光圣诞树协作指南

本指南适用于整个仓库。先读 [README](README.md) 了解现有交互。调整视觉或动效时，对照 [设计说明](design.md) 区分已实现的效果、参考站观察和待选扩展。

## 按改动定位源码

| 改动 | 入口 |
| --- | --- |
| 首屏、控件与布局 | `index.html`、`src/style.css`、`tokens.css`、`src/icons.svg` |
| 静态封面与 WebGL 2 初始化 | `public/tree.webp`、`src/main.ts` |
| 相机、手势、键盘、动画循环、沉浸模式与自动降档 | `src/scene.ts` |
| 星点、螺旋灯带、点亮波与底环 | `src/tree.ts` |
| 背景雪花与可选泛光 | `src/snow.ts`、`src/bloom.ts` |
| 动效速度、曲目与本地音频 | `src/settings.ts`、`src/music/` |
| 多页构建、旧链接与发布 | `vite.config.js`、`car/index.html`、[Pages 工作流](.github/workflows/pages.yml) |

## 修改时保留的行为

- 保留静态首屏。WebGL 2 不可用或上下文丢失时应能看到封面，恢复后可重新交互。场景和高画质 Bloom 保持按需加载。
- 所有设备共用一个场景。降档时保留树形、星冠、灯带、尾迹和底环。调整星点生成时保持随机种子可复现，检查实例排列与 `setQuality` 的裁剪顺序。
- 修改控件时同步检查 HTML、样式和 TypeScript 选择器，保留键盘操作、可访问名称和「减少动态效果」行为。本地音频只在页面内读取。
- 保留首页和 `car/index.html` 两个构建入口。旧链接通过 `%BASE_URL%` 返回站点首页，并保留查询参数和片段。不要写死仓库名或部署根路径。
- 沿用 npm 和 `package-lock.json`。修改源文件，避免手改 `dist/`。临时材料放在 `work/`，未经授权不删除文件。

## 按改动范围验证

- **仅文档**　核对命令、链接、锚点和行为描述，运行 `git diff --check`。保留 [设计说明引用的本地运行锚点](README.md#本地运行)，或同步更新引用。
- **源码、依赖或构建配置**　首次安装或锁文件变化后运行 `npm ci`。执行 `npm run build` 做类型检查和生产构建。当前没有独立的测试或 lint 脚本。
- **画面与交互**　用 `npm run preview` 预览构建结果。按影响范围检查桌面横屏和手机竖屏，重点看星冠与底环是否完整、控件是否遮挡、拖动和缩放是否误触点亮。分别验证手动暂停与系统减少动态效果。
- **加载与画质**　对比默认首页、`?quality=high` 和禁用 WebGL 2 的首屏。涉及性能时记录设备、画质和观察时长。车机验收按 README 的停车实测要求执行。
- **路径与部署**　用 `npm run build -- --base /demo/` 构建，再用 `npm run preview -- --base /demo/` 检查 `/demo/car/?quality=high#tree` 是否跳到 `/demo/?quality=high#tree`，确认封面、字体和音乐能加载。

推送到 `main` 或手动运行 Pages 工作流会触发部署。仅在获得相应授权后执行。交付时分别说明本地检查、浏览器验收、实车测试和线上部署的实际结果。
