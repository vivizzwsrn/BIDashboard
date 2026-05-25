(function () {
  const DAY_MS = 24 * 60 * 60 * 1000;

  function sum(rows, selector) {
    return rows.reduce((total, row) => total + Number(selector(row) || 0), 0);
  }

  function percent(numerator, denominator) {
    if (!denominator) return 0;
    return Math.round((numerator / denominator) * 1000) / 10;
  }

  function formatWan(value, digits = 2) {
    const wan = Number(value || 0) / 10000;
    if (Math.abs(wan) >= 1000) return `${Math.round(wan).toLocaleString("zh-CN")}万`;
    return `${wan.toFixed(digits)}万`;
  }

  function formatNumber(value) {
    return Number(value || 0).toLocaleString("zh-CN");
  }

  function daysUntil(dateText, month) {
    if (!dateText) return Infinity;
    const base = new Date(`${month}-01T00:00:00`);
    const target = new Date(`${dateText}T00:00:00`);
    return Math.ceil((target - base) / DAY_MS);
  }

  function groupBy(rows, keySelector) {
    return rows.reduce((map, row) => {
      const key = keySelector(row);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(row);
      return map;
    }, new Map());
  }

  function joinRows(data, month, stores) {
    const storeIds = new Set(stores.map((store) => store.store_id));
    const storeById = new Map(stores.map((store) => [store.store_id, store]));
    const salesByStore = new Map();
    const settleByStore = new Map();

    data.selestotal
      .filter((row) => row.month === month && storeIds.has(row.store_id))
      .forEach((row) => salesByStore.set(row.store_id, row));

    data.settledetils
      .filter((row) => row.month === month && storeIds.has(row.store_id))
      .forEach((row) => settleByStore.set(row.store_id, row));

    return stores.map((store) => {
      const sales = salesByStore.get(store.store_id) || {};
      const settle = settleByStore.get(store.store_id) || {};
      return {
        ...store,
        sales_amount: Number(sales.sales_amount || 0),
        order_count: Number(sales.order_count || 0),
        rent_billed: Number(settle.rent_billed || 0),
        rent_paid: Number(settle.rent_paid || 0),
        arrears_amount: Number(settle.arrears_amount || 0),
        arrears_months: Number(settle.arrears_months || 0),
        operating_expense: Number(settle.operating_expense || 0),
        collection_rate: percent(settle.rent_paid || 0, settle.rent_billed || 0)
      };
    });
  }

  function scopeStores(data, staff, city) {
    const cityScope = staff.user_city_company_group || staff.city_scope || [];
    const projectScope = staff.project_scope || [];
    return data.storeinfo.filter((store) => {
      const cityAllowed = cityScope.includes("all") || cityScope.includes(store.city_company);
      const projectAllowed = projectScope.includes("all") || projectScope.includes(store.project_id);
      const citySelected = city === "all" || store.city_company === city;
      return cityAllowed && projectAllowed && citySelected;
    });
  }

  function riskLevel(row) {
    if (row.arrears_amount >= 100000 || row.collection_rate < 50) return "高危";
    if (row.arrears_amount > 0 || row.collection_rate < 90) return "预警";
    return "正常";
  }

  function buildBusinessBars(rows) {
    const groups = groupBy(rows, (row) => row.asset_type);
    return Array.from(groups, ([name, items]) => ({
      name,
      value: sum(items, (row) => row.rent_paid + row.sales_amount * 0.01)
    })).sort((a, b) => b.value - a.value);
  }

  function buildCompanyRows(rows) {
    const groups = groupBy(rows, (row) => row.city_company);
    return Array.from(groups, ([name, items]) => {
      const totalArea = sum(items, (row) => row.area_sqm);
      const leasedArea = sum(items, (row) => row.leased_area_sqm);
      const rentBilled = sum(items, (row) => row.rent_billed);
      const rentPaid = sum(items, (row) => row.rent_paid);
      return {
        name,
        sales: sum(items, (row) => row.sales_amount),
        occupancy: percent(leasedArea, totalArea),
        collection: percent(rentPaid, rentBilled),
        projectCount: new Set(items.map((row) => row.project_id)).size
      };
    }).sort((a, b) => b.occupancy - a.occupancy);
  }

  function buildProjectRows(rows) {
    const groups = groupBy(rows, (row) => row.project_id);
    return Array.from(groups, ([projectId, items]) => {
      const totalArea = sum(items, (row) => row.area_sqm);
      const leasedArea = sum(items, (row) => row.leased_area_sqm);
      const rentBilled = sum(items, (row) => row.rent_billed);
      const rentPaid = sum(items, (row) => row.rent_paid);
      return {
        id: projectId,
        name: items[0].project_name,
        city: items[0].city_company,
        sales: sum(items, (row) => row.sales_amount),
        occupancy: percent(leasedArea, totalArea),
        collection: percent(rentPaid, rentBilled),
        arrears: sum(items, (row) => row.arrears_amount),
        vacantArea: sum(items, (row) => row.vacant_area_sqm)
      };
    }).sort((a, b) => b.occupancy - a.occupancy);
  }

  function buildContractBuckets(rows, month) {
    const buckets = [
      { name: "半 年 内 到 期", value: 0, color: "var(--blue)" },
      { name: "即 将 到 期", value: 0, color: "var(--amber)" },
      { name: "正常履行", value: 0, color: "var(--green)" }
    ];
    rows.forEach((row) => {
      if (row.status !== "leased") return;
      const days = daysUntil(row.lease_end, month);
      if (days <= 90) buckets[1].value += 1;
      else if (days <= 180) buckets[0].value += 1;
      else buckets[2].value += 1;
    });
    return buckets;
  }

  function buildArrearsAging(rows) {
    const buckets = [
      { name: "欠费3个月内", min: 0, max: 3, amount: 0, count: 0, color: "var(--blue)" },
      { name: "欠费3-6个月", min: 3, max: 6, amount: 0, count: 0, color: "var(--amber)" },
      { name: "欠费6-9个月", min: 6, max: 9, amount: 0, count: 0, color: "#ef6c3f" },
      { name: "欠费9个月以上", min: 9, max: Infinity, amount: 0, count: 0, color: "var(--red)" }
    ];

    rows
      .filter((row) => row.arrears_amount > 0)
      .forEach((row) => {
        const months = Number(row.arrears_months || 0);
        const bucket = buckets.find((item) => months >= item.min && months < item.max) || buckets[0];
        bucket.amount += row.arrears_amount;
        bucket.count += 1;
      });

    return buckets;
  }

  function buildDashboard({ data, month, staff, city }) {
    const scopedStores = scopeStores(data, staff, city);
    const rows = joinRows(data, month, scopedStores);
    const totalArea = sum(rows, (row) => row.area_sqm);
    const leasedArea = sum(rows, (row) => row.leased_area_sqm);
    const vacantArea = sum(rows, (row) => row.vacant_area_sqm);
    const rentBilled = sum(rows, (row) => row.rent_billed);
    const rentPaid = sum(rows, (row) => row.rent_paid);
    const salesTotal = sum(rows, (row) => row.sales_amount);
    const arrearsTotal = sum(rows, (row) => row.arrears_amount);
    const operatingSpend = sum(rows, (row) => row.operating_expense);
    const companyRows = buildCompanyRows(rows);
    const projectRows = buildProjectRows(rows);
    const businessBars = buildBusinessBars(rows);
    const riskRows = rows.map((row) => ({ ...row, risk: riskLevel(row) }));
    const riskCounts = ["高危", "预警", "正常"].map((name) => ({
      name,
      value: riskRows.filter((row) => row.risk === name).length
    }));
    const salesRanking = [...rows].sort((a, b) => b.sales_amount - a.sales_amount);
    const rentRanking = [...rows].sort((a, b) => b.rent_paid - a.rent_paid);
    const contractBuckets = buildContractBuckets(rows, month);

    return {
      month,
      rows,
      scopedStores,
      summary: {
        annualRevenue: rentPaid + salesTotal * 0.01,
        rentIncome: rentPaid,
        salesTotal,
        collectionRate: percent(rentPaid, rentBilled),
        occupancy: percent(leasedArea, totalArea),
        operatingSpend,
        contractWarnings: rows.filter((row) => row.status === "leased" && daysUntil(row.lease_end, month) <= 180).length,
        avgRentUnit: leasedArea ? rentBilled / leasedArea : 0,
        vacantArea,
        arrearsTotal,
        projectCount: projectRows.length
      },
      charts: {
        businessBars,
        riskCounts,
        contractBuckets,
        arrearsAging: buildArrearsAging(rows),
        riskProjects: [...projectRows].sort((a, b) => b.arrears - a.arrears).slice(0, 5),
        vacancy: [
          { name: "维护了租约信息", value: rows.filter((row) => row.status === "maintenance").length },
          { name: "空闲", value: rows.filter((row) => row.status === "vacant").length }
        ]
      },
      tables: {
        companyRows,
        projectRows,
        salesRanking,
        rentRanking
      }
    };
  }

  window.JinyuDataAdapter = {
    buildDashboard,
    formatNumber,
    formatWan,
    percent
  };
})();
