(function () {
  const config = window.JinyuConfig;
  let data = window.JinyuMockData;
  const adapter = window.JinyuDataAdapter;

  const state = {
    tab: "overview",
    month: config.defaultMonth,
    city: "all",
    staffId: resolveInitialStaffId(),
    selectedCompany: null,
    rankMode: "top",
    loading: false,
    error: "",
    tipTimer: null
  };

  const els = {
    title: document.querySelector("#pageTitle"),
    identity: document.querySelector("#identityLabel"),
    view: document.querySelector("#view"),
    month: document.querySelector("#monthFilter"),
    city: document.querySelector("#cityFilter"),
    staff: document.querySelector("#staffFilter"),
    tip: document.querySelector("#hoverTip"),
    profileButton: document.querySelector("#profileButton"),
    profileDialog: document.querySelector("#profileDialog"),
    staffScope: document.querySelector("#staffScope"),
    applyStaff: document.querySelector("#applyStaff")
  };

  const tabTitles = {
    overview: "经营总览",
    assets: "资产健康度监控",
    projects: "项目整体状态监控",
    operations: "经营洞察中心"
  };

  function resolveInitialStaffId() {
    const query = new URLSearchParams(window.location.search);
    const userid = query.get(config.wecomUserQueryParam);
    const matched = data.staff.find((person) =>
      [person.username, person.wecom_userid, person.staff_id, person.name].includes(userid)
    );
    return matched ? matched.staff_id : data.staff[0].staff_id;
  }

  function currentStaff() {
    return data.staff.find((person) => person.staff_id === state.staffId) || data.staff[0];
  }

  function dashboard() {
    return adapter.buildDashboard({
      data,
      month: state.month,
      staff: currentStaff(),
      city: state.city
    });
  }

  function dashboardForMonth(month) {
    return adapter.buildDashboard({
      data,
      month,
      staff: currentStaff(),
      city: state.city
    });
  }

  function shiftMonth(month, offset) {
    const [year, monthIndex] = month.split("-").map(Number);
    const date = new Date(year, monthIndex - 1 + offset, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  }

  function uniqueMonths() {
    return [...new Set([...data.selestotal, ...data.settledetils].map((row) => row.month))].sort().reverse();
  }

  function allowedCities() {
    const staff = currentStaff();
    const cityScope = staff.user_city_company_group || staff.city_scope || [];
    const cities = [...new Set(data.storeinfo.map((row) => row.city_company))].sort();
    if (cityScope.includes("all")) return cities;
    return cities.filter((city) => cityScope.includes(city));
  }

  function scopeLabel(staff) {
    const cityScope = staff.user_city_company_group || staff.city_scope || [];
    if (state.city !== "all") return state.city;
    if (cityScope.includes("all")) return "全部范围";
    return allowedCities().join("、") || "无授权范围";
  }

  function option(label, value, selected) {
    return `<option value="${value}"${selected ? " selected" : ""}>${label}</option>`;
  }

  function initFilters() {
    els.month.innerHTML = uniqueMonths()
      .map((month) => option(month.replace("-", "年") + "月", month, month === state.month))
      .join("");

    refreshCityFilter();

    els.staff.innerHTML = data.staff
      .map((person) => option(`${person.name}｜${person.role}`, person.staff_id, person.staff_id === state.staffId))
      .join("");
  }

  function refreshCityFilter() {
    const cities = allowedCities();
    if (state.city !== "all" && !cities.includes(state.city)) state.city = "all";
    els.city.innerHTML = [
      option("全部范围", "all", state.city === "all"),
      ...cities.map((city) => option(city, city, city === state.city))
    ].join("");
  }

  function showTip(text, event) {
    if (!text || !els.tip) return;
    window.clearTimeout(state.tipTimer);
    els.tip.textContent = text;
    els.tip.classList.add("is-visible");
    moveTip(event);
  }

  function moveTip(event) {
    if (!event || !els.tip) return;
    const margin = 12;
    const offset = 16;
    const rect = els.tip.getBoundingClientRect();
    let left = event.clientX + offset;
    let top = event.clientY + offset;

    if (left + rect.width > window.innerWidth - margin) {
      left = event.clientX - rect.width - offset;
    }

    if (top + rect.height > window.innerHeight - margin) {
      top = event.clientY - rect.height - offset;
    }

    els.tip.style.left = `${Math.max(margin, left)}px`;
    els.tip.style.top = `${Math.max(margin, top)}px`;
  }

  function hideTip(delay = 0) {
    if (!els.tip) return;
    window.clearTimeout(state.tipTimer);
    state.tipTimer = window.setTimeout(() => {
      els.tip.classList.remove("is-visible");
    }, delay);
  }

  function render() {
    if (state.loading) {
      els.view.innerHTML = `<section class="panel loading-panel">正在加载经营数据...</section>`;
      return;
    }

    if (state.error) {
      els.view.innerHTML = `<section class="panel loading-panel error-panel">${state.error}</section>`;
      return;
    }

    const vm = dashboard();
    els.title.textContent = tabTitles[state.tab];
    const staff = currentStaff();
    els.identity.textContent = `${staff.name}｜${scopeLabel(staff)}`;
    document.querySelectorAll(".tab-button").forEach((button) => {
      button.classList.toggle("is-active", button.dataset.tab === state.tab);
    });

    if (state.tab === "overview") renderOverview(vm);
    if (state.tab === "assets") renderAssets(vm);
    if (state.tab === "projects") renderProjects(vm);
    if (state.tab === "operations") renderOperations(vm);
  }

  function renderOverview(vm) {
    const { summary, charts } = vm;
    const previousMonth = dashboardForMonth(shiftMonth(state.month, -1)).summary;
    const lastYearMonth = dashboardForMonth(shiftMonth(state.month, -12)).summary;
    const compares = {
      rentIncome: {
        yoy: compareRate(summary.rentIncome, lastYearMonth.rentIncome),
        mom: compareRate(summary.rentIncome, previousMonth.rentIncome)
      },
      salesTotal: {
        yoy: compareRate(summary.salesTotal, lastYearMonth.salesTotal),
        mom: compareRate(summary.salesTotal, previousMonth.salesTotal)
      }
    };

    els.view.innerHTML = `
      <section class="hero-panel">
        <div>
          <p class="panel-kicker">${state.month.replace("-", "年")}月经营收入</p>
          <strong>${adapter.formatWan(summary.annualRevenue)}</strong>
          <span>租金 + 销售抽成</span>
        </div>
        ${gauge(summary.collectionRate, "租金收缴率")}
      </section>
      ${overviewMetrics(summary, compares)}
      ${panel("经营收益分析", barChart(charts.businessBars, "revenue"))}
      ${panel("欠款高危预警", barChart(charts.riskCounts, "risk"))}
    `;
  }

  function renderAssets(vm) {
    const { summary, charts } = vm;
    els.view.innerHTML = `
      <section class="metric-grid three">
        ${metric("平均租金单价（元/㎡/月）", summary.avgRentUnit.toFixed(2), "已租面积")}
        ${metric("空置面积（㎡）", adapter.formatNumber(Math.round(summary.vacantArea)), "招商口径", "warn")}
        ${metric("欠费总额（万）", (summary.arrearsTotal / 10000).toFixed(1), "月末余额", "danger")}
      </section>
      ${panel("合同到期分布", donutChart(charts.contractBuckets))}
      ${panel("收益风险监控", horizontalBars(charts.arrearsAging, "aging"))}
      ${panel("空置铺位去化", horizontalBars(charts.vacancy, "vacancy"))}
    `;
  }

  function renderProjects(vm) {
    const { summary, tables } = vm;
    const companyRows = tables.companyRows;
    const selectedCompany = state.selectedCompany;
    const projectRows = selectedCompany
      ? tables.projectRows.filter((row) => row.city === selectedCompany)
      : tables.projectRows;
    const selectedStats = selectedCompany
      ? {
          projectCount: projectRows.length,
          sales: projectRows.reduce((total, row) => total + row.sales, 0),
          occupancy: projectRows.length
            ? Math.round(projectRows.reduce((total, row) => total + row.occupancy, 0) / projectRows.length)
            : 0
        }
      : { projectCount: summary.projectCount, sales: summary.salesTotal, occupancy: summary.occupancy };

    els.view.innerHTML = `
      <section class="hero-panel compact">
        ${topStat("项目总数", selectedStats.projectCount)}
        ${topStat("总销售", adapter.formatWan(selectedStats.sales, 1))}
        ${topStat("平均出租率", `${selectedStats.occupancy}%`)}
      </section>
      ${panel("城市公司状态", companyTable(companyRows, selectedCompany))}
      ${panel("项目整体状态", projectTable(projectRows))}
    `;
  }

  function renderOperations(vm) {
    const { tables } = vm;
    const isTop = state.rankMode === "top";
    const salesRows = [...tables.salesRanking]
      .sort((a, b) => (isTop ? b.sales_amount - a.sales_amount : a.sales_amount - b.sales_amount))
      .slice(0, 10);
    const rentRows = [...tables.rentRanking]
      .filter((row) => row.rent_billed > 0)
      .sort((a, b) => {
        const rateDiff = isTop ? b.collection_rate - a.collection_rate : a.collection_rate - b.collection_rate;
        if (rateDiff) return rateDiff;
        return isTop ? b.rent_billed - a.rent_billed : a.rent_billed - b.rent_billed;
      })
      .slice(0, 10);

    els.view.innerHTML = `
      <section class="toolbar-card">
        <span>数据更新至 ${config.dataUpdatedAt}</span>
        <div class="segmented">
          <button type="button" class="${state.rankMode === "top" ? "is-active" : ""}" data-rank="top">TOP</button>
          <button type="button" class="${state.rankMode === "bottom" ? "is-active" : ""}" data-rank="bottom">BOTTOM</button>
        </div>
      </section>
      ${panel(`销售排行${state.rankMode === "top" ? "TOP10" : "BOTTOM10"}`, salesTable(salesRows))}
      ${panel(`租金收缴率${state.rankMode === "top" ? "TOP10" : "BOTTOM10"}`, rentTable(rentRows))}
    `;
  }

  function metric(label, value, sub, tone = "") {
    return `
      <article class="metric ${tone}">
        <span>${label}</span>
        <strong>${value}</strong>
        <small>${sub}</small>
      </article>
    `;
  }

  function overviewMetrics(summary, compares) {
    return `
      <section class="overview-metrics">
        <div class="overview-top">
          ${compareMetric("租金收入", adapter.formatWan(summary.rentIncome), compares.rentIncome, "rent")}
          ${compareMetric("销售总额", adapter.formatWan(summary.salesTotal), compares.salesTotal, "sales")}
        </div>
        <div class="overview-bottom">
          ${compactMetric("综合出租率", `${summary.occupancy}%`)}
          ${compactMetric("运营支出", adapter.formatWan(summary.operatingSpend, 1))}
          ${compactMetric("合同预警", `${summary.contractWarnings}份`, "danger")}
        </div>
      </section>
    `;
  }

  function compareMetric(label, value, compare, icon) {
    return `
      <article class="overview-metric with-compare">
        <span class="metric-label"><i class="${icon}"></i>${label}</span>
        <strong>${value}</strong>
        <small>同比 ${formatCompare(compare.yoy)}　环比 ${formatCompare(compare.mom)}</small>
      </article>
    `;
  }

  function compactMetric(label, value, tone = "") {
    return `
      <article class="overview-metric compact ${tone}">
        <span>${label}</span>
        <strong>${value}</strong>
      </article>
    `;
  }

  function compareRate(current, base) {
    if (!base) return null;
    return Math.round(((current - base) / base) * 1000) / 10;
  }

  function formatCompare(value) {
    if (value === null || Number.isNaN(value)) return "--";
    return `${value > 0 ? "+" : ""}${value}%`;
  }

  function panel(title, body) {
    return `
      <section class="panel">
        <div class="panel-title">
          <h2>${title}</h2>
        </div>
        ${body}
      </section>
    `;
  }

  function gauge(value, label) {
    const capped = Math.max(0, Math.min(value, 100));
    return `
      <div class="gauge" style="--value:${capped * 3.6}deg">
        <div>
          <strong>${capped}%</strong>
          <span>${label}</span>
        </div>
      </div>
    `;
  }

  function topStat(label, value) {
    return `
      <div class="top-stat">
        <span>${label}</span>
        <strong>${value}</strong>
      </div>
    `;
  }

  function barChart(rows, type) {
    const max = Math.max(...rows.map((row) => row.value), 1);
    return `
      <div class="bar-chart ${type}-chart" style="--bar-count:${rows.length}">
        ${rows
          .map((row, index) => {
            const height = Math.max((row.value / max) * 100, row.value ? 8 : 2);
            return `
              <button class="bar-item ${type}-${index}" type="button" data-insight-text="${row.name}：${type === "risk" ? `${row.value} 项` : adapter.formatWan(row.value)}">
                <span class="bar-value">${type === "risk" ? row.value : adapter.formatWan(row.value, 1)}</span>
                <span class="bar-track"><i style="height:${height}%"></i></span>
                <span class="bar-label">${row.name}</span>
              </button>
            `;
          })
          .join("")}
      </div>
    `;
  }

  function donutChart(rows) {
    const total = rows.reduce((count, row) => count + row.value, 0) || 1;
    let cursor = 0;
    const stops = rows
      .map((row) => {
        const start = cursor;
        cursor += (row.value / total) * 360;
        return `${row.color} ${start}deg ${cursor}deg`;
      })
      .join(", ");
    return `
      <div class="donut-layout">
        <button class="donut" type="button" style="background:conic-gradient(${stops})" data-insight-text="合同预警：${rows
          .map((row) => `${row.name.trim()} ${row.value}`)
          .join("，")}">
          <span>${total}</span>
        </button>
        <div class="legend">
          ${rows
            .map(
              (row) => `
                <button type="button" data-insight-text="${row.name.trim()}：${row.value} 份">
                  <i style="background:${row.color}"></i>
                  <span>${row.name.trim()}</span>
                  <strong>${row.value}</strong>
                </button>
              `
            )
            .join("")}
        </div>
      </div>
    `;
  }

  function horizontalBars(rows, mode) {
    const valueOf = (row) => {
      if (mode === "arrears") return row.arrears;
      if (mode === "aging") return row.amount;
      return row.value;
    };
    const max = Math.max(...rows.map(valueOf), 1);
    return `
      <div class="h-bars ${mode}-bars">
        ${rows
          .map((row) => {
            const value = valueOf(row);
            const label = mode === "vacancy" ? `${value}` : adapter.formatWan(value, 1);
            const detail = mode === "aging" ? `${label}，${row.count}户` : label;
            const valueHtml =
              mode === "aging"
                ? `<strong class="aging-value"><span>${label}</span><small>${row.count}户</small></strong>`
                : `<strong>${label}</strong>`;
            const width = Math.max((value / max) * 100, value ? 8 : 2);
            return `
              <button type="button" data-insight-text="${row.name}：${detail}">
                <span>${row.name}</span>
                <i><b style="width:${width}%;${row.color ? `background:${row.color}` : ""}"></b></i>
                ${valueHtml}
              </button>
            `;
          })
          .join("")}
      </div>
    `;
  }

  function companyTable(rows, selectedCompany) {
    return `
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>公司</th><th>年销售</th><th>出租率</th><th>收缴率</th></tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (row) => `
                  <tr class="${row.name === selectedCompany ? "is-selected" : ""}" data-company="${row.name}" data-insight-text="${row.name}：项目 ${row.projectCount} 个，出租率 ${row.occupancy}%，收缴率 ${row.collection}%">
                    <td>${row.name.replace("中心", "")}</td>
                    <td>${adapter.formatWan(row.sales, 1)}</td>
                    <td>${inlineBar(row.occupancy)}</td>
                    <td class="traffic-cell">${riskDot(row.collection)} ${row.collection}%</td>
                  </tr>
                `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function projectTable(rows) {
    return `
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>项目</th><th>年销售</th><th>出租率 ↑</th><th>收缴率</th></tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (row) => `
                  <tr data-insight-text="${row.name}：出租率 ${row.occupancy}%，欠费 ${adapter.formatWan(row.arrears, 1)}">
                    <td>${row.name}</td>
                    <td>${adapter.formatWan(row.sales, 1)}</td>
                    <td>${inlineBar(row.occupancy)}</td>
                    <td class="traffic-cell">${riskDot(row.collection)} ${row.collection}%</td>
                  </tr>
                `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function salesTable(rows) {
    const max = Math.max(...rows.map((row) => row.sales_amount), 1);
    return `
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>品牌名</th><th>城市公司</th><th>月累计销售</th></tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (row) => `
                  <tr data-insight-text="${row.brand_name}：销售 ${adapter.formatNumber(row.sales_amount)} 元，订单 ${adapter.formatNumber(row.order_count)} 笔">
                    <td>${row.brand_name}</td>
                    <td>${row.city_company}</td>
                    <td>${amountBar(row.sales_amount, max)}</td>
                  </tr>
                `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function rentTable(rows) {
    const max = Math.max(...rows.map((row) => row.rent_billed), 1);
    return `
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>店铺名称</th><th>城市公司</th><th>年应收</th><th>收缴率</th></tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (row) => `
                  <tr data-insight-text="${row.store_name}：应收 ${adapter.formatWan(row.rent_billed, 1)}，实收 ${adapter.formatWan(row.rent_paid, 1)}，收缴率 ${row.collection_rate}%">
                    <td>${row.store_name}</td>
                    <td>${row.city_company}</td>
                    <td>${amountBar(row.rent_billed, max)}</td>
                    <td>${row.collection_rate}%</td>
                  </tr>
                `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function inlineBar(value) {
    return `<span class="inline-bar"><i style="width:${Math.max(value, 2)}%"></i><b>${value}%</b></span>`;
  }

  function amountBar(value, max) {
    const width = Math.max((value / max) * 100, value ? 4 : 0);
    return `<span class="amount-bar"><i style="width:${width}%"></i><b>${adapter.formatNumber(value)}</b></span>`;
  }

  function riskDot(value) {
    const color = value >= 90 ? "good" : value >= 60 ? "mid" : "bad";
    return `<i class="risk-dot ${color}"></i>`;
  }

  function bindEvents() {
    document.querySelector(".tabbar").addEventListener("click", (event) => {
      const button = event.target.closest("[data-tab]");
      if (!button) return;
      state.tab = button.dataset.tab;
      hideTip();
      render();
      els.view.focus({ preventScroll: true });
    });

    els.month.addEventListener("change", () => {
      state.month = els.month.value;
      reloadData();
    });

    els.city.addEventListener("change", () => {
      state.city = els.city.value;
      state.selectedCompany = null;
      reloadData();
    });

    els.profileButton.addEventListener("click", () => {
      els.staff.value = state.staffId;
      updateStaffScope();
      els.profileDialog.showModal();
    });

    els.staff.addEventListener("change", updateStaffScope);

    els.applyStaff.addEventListener("click", () => {
      state.staffId = els.staff.value;
      state.city = "all";
      state.selectedCompany = null;
      refreshCityFilter();
      reloadData();
    });

    els.view.addEventListener("click", (event) => {
      const companyRow = event.target.closest("[data-company]");
      if (companyRow) {
        state.selectedCompany = companyRow.dataset.company;
        render();
        showTip(`已筛选 ${state.selectedCompany} 的项目明细`, event);
        return;
      }

      const rankButton = event.target.closest("[data-rank]");
      if (rankButton) {
        state.rankMode = rankButton.dataset.rank;
        render();
        return;
      }

      const target = event.target.closest("[data-insight-text]");
      if (target) {
        showTip(target.dataset.insightText, event);
        hideTip(2200);
      }
    });

    els.view.addEventListener("pointerover", (event) => {
      const target = event.target.closest("[data-insight-text]");
      if (!target || !els.view.contains(target)) return;
      showTip(target.dataset.insightText, event);
    });

    els.view.addEventListener("pointermove", (event) => {
      const target = event.target.closest("[data-insight-text]");
      if (!target || !els.view.contains(target)) return;
      showTip(target.dataset.insightText, event);
    });

    els.view.addEventListener("pointerout", (event) => {
      const target = event.target.closest("[data-insight-text]");
      if (!target) return;
      if (event.relatedTarget && target.contains(event.relatedTarget)) return;
      hideTip(80);
    });

    els.view.addEventListener("pointerleave", () => hideTip(80));
    window.addEventListener("scroll", () => hideTip(), { passive: true });
  }

  function updateStaffScope() {
    const person = data.staff.find((item) => item.staff_id === els.staff.value);
    if (!person) return;
    const cityGroup = person.user_city_company_group || person.city_scope || [];
    const cityScope = cityGroup.includes("all") ? "全部城市公司" : cityGroup.join("、");
    const projectScope = person.project_scope.includes("all") ? "全部项目" : `${person.project_scope.length} 个项目`;
    els.staffScope.textContent = `${person.username || person.wecom_userid} 已绑定 ${person.role} 权限，可查看 ${cityScope} / ${projectScope}。`;
  }

  async function reloadData() {
    state.loading = true;
    state.error = "";
    hideTip();
    render();
    try {
      data = await window.JinyuDataSource.load({
        month: state.month,
        city: state.city,
        staff: currentStaff()
      });
      refreshCityFilter();
    } catch (error) {
      state.error = `数据加载失败：${error.message}`;
    } finally {
      state.loading = false;
      render();
    }
  }

  initFilters();
  bindEvents();
  reloadData();
})();
