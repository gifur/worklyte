# Worklyte 应用程序检测逻辑描述

本文档描述了 Worklyte 应用程序中各项检测功能的计算逻辑和实现组件。

## 1. 有人无人判断

### 计算逻辑
- 使用 MediaPipe FaceMesh 检测人脸是否存在
- 当检测到人脸时，状态为"有人"；未检测到人脸时，状态为"无人"
- 启用 `presenceStateStabilization` 设置时：
  - 状态切换需要持续时间确认：有人状态需要3秒稳定，无人状态需要5秒稳定
  - 避免短暂的人脸丢失导致状态频繁切换
- 状态变化时记录进入/离开时间，用于统计

### 实现组件
- **MediaPipe FaceMesh**: 主要人脸检测库
- **FaceMesh.onResults()**: 回调函数处理检测结果
- **localStorage**: 存储最后无人状态时间

## 2. 人眼眨眼检测

### 计算逻辑
- 使用 FaceMesh 提取左右眼部地标（共12个关键点）
- 计算眼睛纵横比（Eye Aspect Ratio, EAR）：
  - EAR = (左眼高度 + 右眼高度) / (2 × 左眼宽度)
  - 高度 = 上下眼睑距离，宽度 = 内外眼角距离
- 动态阈值计算：
  - 基于历史眨眼数据调整阈值（baselineOpenEAR 和 baselineClosedEAR）
  - 阈值范围：0.16-0.28
- 眨眼检测：
  - 闭眼：连续2帧 EAR < 阈值
  - 张眼：连续2帧 EAR > 阈值 + 0.05
  - 眨眼持续时间：40-1400ms
- `eyeBasedBlinkDetection` 设置控制是否启用眼部检测，否则使用传统逻辑

### 实现组件
- **MediaPipe FaceMesh**: 提取眼部地标
- **computeEAR()**: 计算眼睛纵横比
- **updateEyeBaseline()**: 更新眨眼基准值
- **getDynamicEarThreshold()**: 获取动态阈值

## 3. 久坐提醒

### 计算逻辑
- **基于人脸框检测**：
  - 计算人脸框高度占画面高度的比例
  - 比例 > `sitFaceHeightRatioThreshold`（默认0.25）时判断为坐着
- **基于姿势检测**（MoveNet）：
  - 计算髋部与肩部Y坐标距离
  - 躯干比例 < 0.28 时判断为坐着
  - 膝盖与髋部距离 < 画面高度×0.22 时辅助判断
- 坐姿持续时间超过 `sitTimeoutMin`（默认30分钟）触发提醒
- 每分钟重复提醒一次，直到用户重置计时器

### 实现组件
- **MediaPipe FaceMesh**: 人脸框检测
- **TensorFlow.js MoveNet**: 姿势关键点检测
- **getFaceBoundingBox()**: 计算人脸边界框
- **detectSittingByPose()**: 姿势坐姿检测
- **updateSitting()**: 更新坐姿状态和提醒

## 4. 喝水提醒

### 计算逻辑
- **手腕靠近鼻子检测**：
  - 使用 MoveNet 检测左右手腕和鼻子位置
  - 手腕与鼻子距离 < `drinkDistanceThresholdPx`（默认60像素）时判断为喝水动作
- **头部倾斜检测**：
  - 计算鼻子与下巴Y坐标差值
  - 差值 > 0.06 时判断头部向下倾斜
- **嘴巴张开检测**：
  - 计算上唇与下唇Y坐标差值
  - 差值 > 0.02 时判断嘴巴张开
- **水对象检测**：
  - 使用 COCO-SSD 检测杯子、瓶子等水容器
  - 水对象与人脸重叠 > 15% 或靠近时辅助判断
- 喝水动作检测后重置计时器
- 未检测到喝水动作超过 `drinkTimeoutMin`（默认10分钟）触发提醒

### 实现组件
- **TensorFlow.js MoveNet**: 姿势关键点检测（手腕、鼻子）
- **MediaPipe FaceMesh**: 头部和嘴巴地标检测
- **@tensorflow-models/coco-ssd**: 对象检测
- **detectDrinking()**: 综合喝水动作检测
- **isObjectNearFace()**: 判断对象是否靠近人脸

## 5. 人注视屏幕状态检测

### 计算逻辑
- 使用 MoveNet 检测鼻子和左右眼位置
- 计算眼睛中心点X坐标与鼻子X坐标的差值
- 差值 < 30像素 时判断为注视屏幕（朝向摄像头）
- 未注视时不触发提醒，仅用于状态显示

### 实现组件
- **TensorFlow.js MoveNet**: 关键点检测
- **detectFocusByPose()**: 注视状态检测
- **updateFocus()**: 更新注视状态显示

## 通用组件和设置

### 主要技术栈
- **Electron**: 桌面应用框架
- **MediaPipe FaceMesh**: 人脸和眼部检测
- **TensorFlow.js MoveNet**: 人体姿势检测
- **COCO-SSD**: 通用对象检测
- **localStorage**: 本地数据存储

### 检测设置
- `detectionIntervalMs`: 检测间隔（默认100ms）
- `blinkTimeoutSec`: 眨眼提醒间隔（默认20秒）
- `sitTimeoutMin`: 久坐提醒间隔（默认30分钟）
- `drinkTimeoutMin`: 喝水提醒间隔（默认10分钟）
- `sitFaceHeightRatioThreshold`: 人脸坐姿阈值（默认0.25）
- `drinkDistanceThresholdPx`: 喝水距离阈值（默认60像素）
- `earThreshold`: 眨眼EAR阈值（默认0.25）
- `eyeBasedBlinkDetection`: 启用眼部检测
- `presenceStateStabilization`: 状态稳定化

### 数据统计
- 每日统计：眨眼提醒次数、久坐提醒次数、喝水提醒次数、工作时间、加班时间
- 存储在 localStorage 中，支持按日期查询历史数据</content>
<parameter name="filePath">d:\Projects\worklyte\worklyte\detection_logic.md