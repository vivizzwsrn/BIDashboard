# 数据接入约定

当前前端使用 `src/mockData.js` 里的四张表模拟真实数据。替换数据库或接口时，尽量保持下面的字段语义，UI 层就不需要大改。

## 1. storeinfo

门店、铺位、项目、城市公司主数据。

| 字段 | 含义 |
| --- | --- |
| store_id | 门店/铺位唯一 ID |
| project_id | 项目唯一 ID |
| project_name | 项目名称 |
| store_name | 店铺名称 |
| brand_name | 品牌名称 |
| city_company | 城市公司 |
| business_company | 商业公司或管理中心 |
| asset_type | 业态分类 |
| area_sqm | 总建筑/可租面积 |
| leased_area_sqm | 已出租面积 |
| vacant_area_sqm | 空置面积 |
| lease_end | 合同结束日期，格式 `YYYY-MM-DD` |
| status | `leased`、`vacant`、`maintenance` |

## 2. selestotal

销售汇总表。保留用户给出的表名 `selestotal`，建议后续数据库里如果能修正，可在接口层映射为 `sales_total`。

| 字段 | 含义 |
| --- | --- |
| month | 月份，格式 `YYYY-MM` |
| store_id | 关联 `storeinfo.store_id` |
| sales_amount | 月销售额，单位元 |
| order_count | 月订单数 |

## 3. settledetils

租金结算明细。保留用户给出的表名 `settledetils`，建议接口层映射为 `settle_details`。

| 字段 | 含义 |
| --- | --- |
| month | 月份，格式 `YYYY-MM` |
| store_id | 关联 `storeinfo.store_id` |
| rent_billed | 应收租金，单位元 |
| rent_paid | 已收租金，单位元 |
| arrears_amount | 欠费余额，单位元 |
| arrears_months | 欠费账龄，单位月；用于 `3个月内 / 3-6个月 / 6-9个月 / 9个月以上` 风险分层 |
| operating_expense | 运营支出，单位元 |

## 4. staff

人员、企业微信账号和数据权限绑定。

| 字段 | 含义 |
| --- | --- |
| staff_id | 内部人员 ID |
| username | 用户名，企业微信回传的 `userid` 按此字段匹配 |
| name | 姓名 |
| wecom_userid | 旧版兼容字段，可选 |
| role | 角色 |
| user_city_company_group | 用户城市公司组，`["all"]` 表示全部 |
| city_scope | 旧版兼容字段，可选 |
| project_scope | 可查看项目，`["all"]` 表示全部 |

权限建议优先按城市管理中心划分。示例：唐山管理中心员工在 `staff` 中配置为：

```json
{
  "staff_id": "u004",
  "username": "tangshan",
  "name": "唐山运营",
  "role": "城市公司",
  "user_city_company_group": ["唐山管理中心"],
  "project_scope": ["all"]
}
```

该员工登录后，后端或前端聚合层都必须只返回/计算 `storeinfo.city_company = "唐山管理中心"` 的项目数据。

## 推荐接口

后端可以先提供一个聚合接口，降低 H5 页面复杂度：

```http
GET /api/dashboard?month=2026-01&userid=chengyu&city=成渝管理中心
```

返回值可直接包含四张清洗表：

```json
{
  "storeinfo": [],
  "selestotal": [],
  "settledetils": [],
  "staff": []
}
```

如果数据量较大，建议后端按用户权限和月份过滤后再返回，避免在企业微信 WebView 中传输过多明细。

## 企业微信接入

正式环境建议流程：

1. 企业微信应用主页配置为客户服务器 H5 地址。
2. 用户打开页面后，后端通过企业微信 OAuth 获取当前 `userid`，该值是用户名。
3. 后端用 `staff.username = userid` 找到人员，再用 `staff.user_city_company_group` 限定城市管理中心范围。
4. 查询或聚合 `storeinfo`、`selestotal`、`settledetils`。
5. 返回页面需要的数据，前端只负责筛选、展示和轻量交互。

当前静态演示版用 URL 参数模拟企业微信身份，例如：

```text
/?userid=chengyu
/?userid=tangshan
```
