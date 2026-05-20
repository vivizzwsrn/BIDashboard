(function () {
  function normalizePayload(payload) {
    return {
      staff: payload.staff || window.JinyuMockData.staff,
      storeinfo: payload.storeinfo || [],
      selestotal: payload.selestotal || [],
      settledetils: payload.settledetils || []
    };
  }

  async function load(params) {
    const config = window.JinyuConfig;
    if (!config.useRemoteApi) return window.JinyuMockData;

    const query = new URLSearchParams({
      month: params.month,
      userid: params.staff?.username || params.staff?.wecom_userid || "",
      city: params.city || "all"
    });

    const response = await fetch(`${config.apiBaseUrl}${config.endpoints.dashboard}?${query.toString()}`, {
      headers: { Accept: "application/json" },
      credentials: "include"
    });

    if (!response.ok) {
      throw new Error(`数据接口返回 ${response.status}`);
    }

    return normalizePayload(await response.json());
  }

  window.JinyuDataSource = { load };
})();
