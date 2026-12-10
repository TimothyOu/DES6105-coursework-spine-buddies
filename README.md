# Spine Buddies · Spine Opera

在浏览器中用身体动作演奏四个动物声部。项目也提供独立的人体姿态识别测试页，可以通过示例图片或摄像头查看四个脊柱代表点、脊柱轮廓和弯曲角度。

## 本地运行

```sh
pnpm install
pnpm dev
```

打开 Vite 终端显示的地址，当前配置为 `http://localhost:46105/`。根路径的游戏舞台先显示开始界面，点击舞台即可进入演奏。也可以先点击「开启摄像头」，授权后把任意一只手抬到肩膀上方进入演奏。`/test/` 进入人体姿态识别测试页。摄像头需要通过 localhost 或 HTTPS 访问。

```sh
pnpm build
pnpm preview
```

构建会先运行 TypeScript 类型检查，生成的 `dist/` 可由静态服务器提供。模型权重、WebAssembly 和示例图片均随构建产物提供，识别在浏览器中进行。

开发服务和构建预览使用相同的页面路径，无效的页面路径返回 404。参考版可通过 `/references/spine_opera_motion.html` 打开。

## 部署到 GitHub Pages

1. 在 GitHub 仓库的 **Settings → Pages → Build and deployment** 中，将 **Source** 设为 **GitHub Actions**。 [GitHub Pages 设置说明](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#publishing-with-a-custom-github-actions-workflow)
2. 将 [部署工作流](.github/workflows/deploy-pages.yml) 提交并推送到 `main`。工作流会运行 `pnpm build` 并发布 `dist/`。
3. 在 **Actions** 中查看 **Deploy to GitHub Pages** 的运行结果，打开部署任务给出的站点地址。站点首页是小游戏，地址后加 `test/` 可进入姿态识别测试页。

项目使用相对资源路径，JavaScript、样式、MediaPipe WASM 和模型文件会从发布站点的仓库子路径加载。

## Spine Opera

运行 `pnpm dev` 后打开 [Spine Opera](http://localhost:46105/)。`src/main.ts` 将 `#area-game`、`#area-side` 和 `#area-debug` 传给场景。开始场景位于 `src/scenes/start/index.ts`，从 [参考 HTML](references/spine_opera_motion.html) 迁移的演奏场景位于 `src/scenes/performance/index.ts`。进入演奏后，实时数据出现在侧栏，调试控件随之启用。摄像头画面和识别叠层显示在 `#camera-preview`，返回开始页时会关闭摄像头。

进入演奏时，四只动物都在沉睡。开启摄像头后，面向镜头做动作。点头唤醒树懒，扩胸唤醒长颈鹿，扭腰唤醒大象，微蹲或重心转移唤醒鳐鱼。唤醒判定观察最近约半秒内的变化，例如微蹲时的骨盆下降和扭腰时的肩髋相对转角变化。唤醒的动物会响应体感演奏。侧栏的「唤醒阈值」显示近期测算值、判定状态和可调阈值。

四只动物都醒后，再抬手或点击「选乐器」进入 `src/scenes/shop/index.ts`。移动手掌可高亮乐器，先张开手再抓握可将它加入选择，可以依次选择多件。也可点击乐器或用键盘切换选定状态。乐器插画取自 [乐器间参考图](references/shop.svg)。

也可以使用弯曲和伸缩滑块、演奏按钮或数字键 1–4 调试。知识冒险支持点击、左右方向键和抬手选择。平衡指针反映舞台中动物脊柱的偏移量。

舞台使用项目的 npm 依赖 `three`。姿态识别通过 npm 别名 `spine-opera-mediapipe` 使用原稿的 `@mediapipe/tasks-vision@0.10.22-rc.20250304`，WASM 和模型随页面构建。声音使用浏览器 Web Audio。

## 人体姿态识别测试页

打开 [姿态识别测试页](http://localhost:46105/test/)。页面入口是 `test/index.html`，逻辑位于 `src/test/`。

在 `src/test/pose.ts` 中用 `createPoseDetector('VIDEO')` 创建检测器。对每个新视频帧调用 `detectForVideo(video, timestampMs)`，使用单调递增的毫秒时间戳。再把检测结果、视频宽度和高度传给 `readPose`。它在检测到人时返回 `PoseFrame`，否则返回 `null`。

- `landmarks` 提供 33 个归一化姿态关键点，`worldLandmarks` 提供对应的三维世界坐标。
- `visibleCount` 统计在画面内且可见度至少为 0.5 的关键点。
- `torso` 包含双肩与双髋的中点以及两者连线与画面竖直方向的夹角，单位为度。肩或髋不可见时为 `null`。镜像开关作用于画面显示，坐标仍对应原始视频。
- `spine` 提供四个脊柱段的代表点，坐标为原始画面中的归一化 `{ x, y }`。所需关键点不可见时，对应节点为 `null`。
- `spineBend.lumbar` 是骶骨 → 腰椎与腰椎 → 胸椎两条线的方向变化量，单位为度。
- `spineBend.overall` 是腰椎与胸椎两处方向变化量之和，单位为度。两个角度均从估算出的三维代表点计算，坐标不足时为 `null`。

| 字段 | 脊柱段 | 代表点估算方式 |
| --- | --- | --- |
| `cervical` | 颈椎 | 从双耳中点到双肩中点的 70% 处 |
| `thoracic` | 胸椎 | 从双髋中点到双肩中点的贝塞尔曲线上，参数为 0.70 |
| `lumbar` | 腰椎 | 从双髋中点到双肩中点的贝塞尔曲线上，参数为 0.25 |
| `sacrum` | 骶骨 | 双髋中点 |

曲线两端的方向由肩线和髋线估算。双膝可见且两侧大腿方向接近时，曲线下端也参考大腿方向。角度反映这个姿态模型的折弯程度，髋部屈伸也会影响读数。从正面观察前屈时，变化可能更多体现在角度读数上。

关键点定义见 [MediaPipe Pose Landmarker 文档](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker?tab=Web#pose-landmarker-model)。

## 资源来源

- 姿态识别模型来自 Google MediaPipe。 [模型卡](https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite)
- 乐器间的手部识别使用 Google MediaPipe Hand Landmarker。 [模型说明](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker#models)
- 示例图来自 Google AI Edge 的官方 Web Demo。 [pose_model.png](https://github.com/google-ai-edge/mediapipe-samples-web/blob/main/public/pose_model.png)
- MediaPipe SDK、模型和示例图使用 [Apache 2.0 许可证](public/third-party/Apache-2.0.txt)。
