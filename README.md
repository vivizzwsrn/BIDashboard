# 金隅经营通 H5 看板

这是基于 `mobile/` 参考图落地的可交互移动端经营看板。当前实现是无构建依赖的静态 H5，适合先放到 GitHub Pages、客户服务器静态目录，或作为企业微信应用里的 WebView 页面。

## 已实现

- 四个业务页签：总览、资产、项目、经营。
- 月份和城市公司范围筛选。
- 企业微信用户模拟绑定：通过人员权限过滤城市公司/项目数据。
- 项目页城市公司点选联动项目列表，复刻参考图里的选中态。
- 经营页 TOP/BOTTOM 排行切换。
- 图表、表格行可点击，底部展示当前点击对象的明细提示。
- 数据层已按 `storeinfo`、`selestotal`、`settledetils`、`staff` 四张表拆分，后续可替换真实接口。

## 本地预览

静态文件可以直接打开 `index.html`。如果希望用本地服务预览：

```bash
python3 -m http.server 5173
```

然后访问：

```text
http://localhost:5173
```

模拟企业微信用户：

```text
http://localhost:5173/?userid=chengyu
http://localhost:5173/?userid=tangshan
```

## 文件结构

```text
index.html                 页面入口
src/config.js              应用配置、接口开关、企业微信 userid 参数名
src/mockData.js            当前样例数据，字段对应清洗后的业务表
src/dataSource.js          数据源开关，支持本地样例和远程 API
src/dataAdapter.js         数据聚合层，把表数据转成页面 view model
src/app.js                 页面交互和渲染逻辑
src/styles.css             移动端样式
docs/data-contract.md      真实数据表字段和接口替换说明
.github/workflows/         GitHub Pages 自动部署工作流
```

## 部署方向

GitHub Pages：推送到 GitHub 后，在仓库 Settings 里启用 Pages，或直接使用本仓库的 workflow。

客户服务器：把根目录下 `index.html`、`src/`、`mobile/` 放到 Nginx/Apache 静态目录即可。

企业微信：在企业微信管理后台创建自建应用，把应用主页指向客户服务器地址。正式接入时后端用企业微信 OAuth 换取 `userid`，该值按用户名匹配 `staff.username`。权限优先按城市管理中心组分配，例如 `user_city_company_group: ["唐山管理中心"]` 的员工登录后只能看到唐山管理中心下的项目、铺位、销售和结算数据。

## 切换真实接口

编辑 `src/config.js`：

```js
window.JinyuConfig = {
  useRemoteApi: true,
  apiBaseUrl: "https://your-domain.example.com"
};
```

前端会请求：

```text
GET /api/dashboard?month=2026-01&userid=chengyu&city=all
```

接口返回字段按 `docs/data-contract.md` 即可。
