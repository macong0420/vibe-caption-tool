# VibeCaption 图片配字工具

一个免安装的纯前端图片配字工具。图片只在浏览器本地处理，不需要后端服务，适合直接部署到 Vercel。

## 第一版功能

- 上传本地图片并作为画布背景
- 支持点击上传、拖拽上传、粘贴剪贴板图片
- 支持原图比例、3:4、1:1、9:16、16:9
- 支持铺满裁切或完整显示图片
- 添加可拖拽移动的文字图层
- 支持黑体、宋体、手写、手账风字体选择
- 支持文字字号、颜色、描边、阴影、透明度、旋转、对齐
- 支持弯箭头、直箭头、手绘圈、星星、波浪线、爱心贴纸
- 支持贴纸颜色、大小、线条、透明度、旋转
- 支持选中图层后拖拽顶部旋转手柄，按住 Shift 可 15 度吸附
- 支持图层上移、下移、复制、删除、居中
- 支持 PNG / JPEG，1x / 2x / 3x 导出

## 本地使用

直接在浏览器打开 `index.html` 即可使用。

也可以用任意静态服务器预览：

```bash
python3 -m http.server 5173
```

然后访问：

```txt
http://localhost:5173
```

## 部署到 Vercel

1. 把 `vibe-caption-tool` 目录推到 GitHub。
2. 在 Vercel 新建项目。
3. Root Directory 选择 `vibe-caption-tool`。
4. Framework Preset 选择 `Other`。
5. Build Command 留空。
6. Output Directory 留空。
7. 点击 Deploy。

## 字体说明

页面会优先加载 Google Fonts 中的 `Noto Sans SC`、`Noto Serif SC`、`Ma Shan Zheng`、`ZCOOL KuaiLe`、`Long Cang`。如果网络无法加载，会回退到用户系统里的中文字体或通用字体。
