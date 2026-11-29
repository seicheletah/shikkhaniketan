/* ==========================================================
   teacher_revenue.js
   - Converts paise amounts (/ 100) to INR
   - Renders interactive SVG Daily Revenue Trend + Course Breakdown
   - Filters via GET /api/v1/teachers/me/revenue
   - Exports Excel via GET /api/v1/teachers/me/revenue-export
   ========================================================== */
(function () {
  const root = document.getElementById("tr-wrapper");
  if (!root) return;

  const mainContent = document.getElementById("main-content");
  if (mainContent) {
    mainContent.style.overflowY = "auto";
    mainContent.style.webkitOverflowScrolling = "touch";
  }

  const API_BASE = "api/v1";
  const token = localStorage.getItem("access_token");

  if (!token) {
    window.location.replace("login.html");
    return;
  }

  const $ = (id) => document.getElementById(id);

  const filterForm = $("trFilterForm");
  const courseSelect = $("trCourseFilter");
  const fromDateInput = $("trFromDate");
  const toDateInput = $("trToDate");
  const applyBtn = $("trApplyBtn");
  const resetBtn = $("trResetBtn");
  const exportBtn = $("trExportBtn");

  const totalRevenueEl = $("trTotalRevenue");
  const totalSalesEl = $("trTotalSales");
  const avgSaleEl = $("trAvgSale");
  const trendReadoutEl = $("trTrendReadout");
  const trendContainerEl = $("trTrendContainer");
  const courseBreakdownEl = $("trCourseBreakdown");

  const rangeBadgeEl = $("trRangeBadge");
  const tableBody = $("trTableBody");
  const pageInfoEl = $("trPageInfo");
  const prevBtn = $("trPrevBtn");
  const nextBtn = $("trNextBtn");
  const toast = $("trToast");

  const PAGE_LIMIT = 50;
  let currentOffset = 0;
  let toastTimer = null;

  function showToast(message, bgColor = "#096858") {
    toast.textContent = message;
    toast.style.backgroundColor = bgColor;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
  }

  function handleUnauthorized() {
    localStorage.removeItem("access_token");
    window.location.replace("login.html");
  }

  function extractError(data, fallback) {
    if (!data) return fallback;
    if (typeof data.detail === "string") return data.detail;
    if (Array.isArray(data.detail) && data.detail[0] && data.detail[0].msg) {
      return data.detail[0].msg;
    }
    return fallback;
  }

  // Convert paise (integer from API) to rupees
  function paiseToRupees(paise) {
    return (Number(paise) || 0) / 100;
  }

  function formatRupees(rupees, currency) {
    const val = Number(rupees) || 0;
    const code = String(currency || "INR").toUpperCase();
    const hasDecimals = Math.round(val * 100) % 100 !== 0;

    const formatted = val.toLocaleString("en-IN", {
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: 2,
    });

    return code === "INR" ? `₹${formatted}` : `${code} ${formatted}`;
  }

  function formatPaise(paise, currency) {
    return formatRupees(paiseToRupees(paise), currency);
  }

  function parseUtcDate(isoString) {
    if (!isoString) return null;
    const raw = String(isoString).trim();
    const hasTimezone = /([zZ]|[+-]\d{2}:\d{2})$/.test(raw);
    const parsed = new Date(hasTimezone ? raw : `${raw}Z`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  function formatDateIST(isoString) {
    const parsed = parseUtcDate(isoString);
    if (!parsed) return isoString || "-";

    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(parsed);
  }

  // Returns { key: 'YYYY-MM-DD', shortLabel: '30 Nov', fullLabel: '30 Nov 2026' } in IST
  function getIstDayBucket(isoString) {
    const parsed = parseUtcDate(isoString);
    if (!parsed) return { key: "unknown", shortLabel: "Unknown", fullLabel: "Unknown Date" };

    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(parsed);

    const map = {};
    parts.forEach((p) => {
      map[p.type] = p.value;
    });

    const key = `${map.year}-${map.month}-${map.day}`;
    const shortLabel = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
    }).format(parsed);

    const fullLabel = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(parsed);

    return { key, shortLabel, fullLabel };
  }

  function validateDates() {
    const fromVal = fromDateInput.value;
    const toVal = toDateInput.value;
    if (fromVal && toVal && fromVal > toVal) {
      showToast("'From Date' cannot be later than 'To Date'.", "#b91c1c");
      return false;
    }
    return true;
  }

  function buildFilterParams(includePagination) {
    const params = new URLSearchParams();
    const courseId = courseSelect.value;
    const fromDate = fromDateInput.value;
    const toDate = toDateInput.value;

    if (courseId) params.set("course_id", courseId);
    if (fromDate) params.set("from_date", fromDate);
    if (toDate) params.set("to_date", toDate);

    if (includePagination) {
      params.set("offset", String(currentOffset));
      params.set("limit", String(PAGE_LIMIT));
    }

    return params;
  }

  function populateCourseFilter(courses) {
    if (!Array.isArray(courses)) return;
    const selectedBefore = courseSelect.value;

    courseSelect.innerHTML = '<option value="">All Courses</option>';
    courses.forEach((course) => {
      const opt = document.createElement("option");
      opt.value = course.id;
      opt.textContent = course.course_name;
      courseSelect.appendChild(opt);
    });

    if (selectedBefore && courses.some((c) => String(c.id) === String(selectedBefore))) {
      courseSelect.value = selectedBefore;
    }
  }

  /* ==========================================================
     RENDER CHARTS (Daily Revenue SVG + Course Breakdown Bars)
     ========================================================== */
  function renderDailyTrendChart(list, currency) {
    trendContainerEl.innerHTML = "";

    if (!list.length) {
      trendReadoutEl.textContent = "No data";
      trendContainerEl.innerHTML =
        '<div class="tr-chart-empty">No sales data to chart for the selected filters.</div>';
      return;
    }

    // Group paise & sale counts by IST date
    const bucketMap = new Map();
    list.forEach((sale) => {
      const day = getIstDayBucket(sale.created_at);
      if (!bucketMap.has(day.key)) {
        bucketMap.set(day.key, {
          key: day.key,
          shortLabel: day.shortLabel,
          fullLabel: day.fullLabel,
          paise: 0,
          count: 0,
        });
      }
      const entry = bucketMap.get(day.key);
      entry.paise += Number(sale.amount) || 0;
      entry.count += 1;
    });

    const days = Array.from(bucketMap.values()).sort((a, b) => a.key.localeCompare(b.key));
    const maxRupees = Math.max(...days.map((d) => paiseToRupees(d.paise)), 1);

    const svgNS = "http://www.w3.org/2000/svg";
    const width = Math.max(540, days.length * 46);
    const height = 220;
    const padLeft = 56;
    const padRight = 18;
    const padTop = 18;
    const padBottom = 34;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("class", "tr-svg-chart");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Daily revenue bar chart");
    if (days.length > 10) {
      svg.style.minWidth = `${width}px`;
    }

    // Horizontal gridlines + Y-axis labels (0%, 50%, 100%)
    [0, 0.5, 1].forEach((ratio) => {
      const y = padTop + plotH - ratio * plotH;

      const line = document.createElementNS(svgNS, "line");
      line.setAttribute("x1", String(padLeft));
      line.setAttribute("x2", String(width - padRight));
      line.setAttribute("y1", String(y));
      line.setAttribute("y2", String(y));
      line.setAttribute("stroke", ratio === 0 ? "#cbd5e1" : "#e6f2ef");
      line.setAttribute("stroke-width", "1");
      svg.appendChild(line);

      const label = document.createElementNS(svgNS, "text");
      label.setAttribute("x", String(padLeft - 8));
      label.setAttribute("y", String(y + 4));
      label.setAttribute("text-anchor", "end");
      label.setAttribute("fill", "#5e7e7a");
      label.setAttribute("font-size", "11");
      label.setAttribute("font-weight", "600");
      label.textContent = formatRupees(Math.round(maxRupees * ratio), currency);
      svg.appendChild(label);
    });

    const step = plotW / days.length;
    const barW = Math.min(36, Math.max(14, step * 0.56));
    const labelEvery = days.length > 12 ? Math.ceil(days.length / 8) : 1;

    const groups = [];

    function setActiveDay(idx) {
      groups.forEach((g, i) => g.classList.toggle("is-active", i === idx));
      const d = days[idx];
      trendReadoutEl.textContent = `${d.fullLabel}: ${formatPaise(d.paise, currency)} (${d.count} ${
        d.count === 1 ? "sale" : "sales"
      })`;
    }

    days.forEach((day, idx) => {
      const rupees = paiseToRupees(day.paise);
      const rawH = (rupees / maxRupees) * plotH;
      const barH = rupees > 0 ? Math.max(4, rawH) : 2;
      const x = padLeft + idx * step + (step - barW) / 2;
      const y = padTop + plotH - barH;

      const g = document.createElementNS(svgNS, "g");
      g.setAttribute("class", "tr-bar-group");

      // Full-height transparent hit target for easy mobile tapping
      const hit = document.createElementNS(svgNS, "rect");
      hit.setAttribute("x", String(padLeft + idx * step));
      hit.setAttribute("y", String(padTop));
      hit.setAttribute("width", String(step));
      hit.setAttribute("height", String(plotH + padBottom));
      hit.setAttribute("fill", "transparent");
      g.appendChild(hit);

      const rect = document.createElementNS(svgNS, "rect");
      rect.setAttribute("class", "tr-bar-rect");
      rect.setAttribute("x", String(x));
      rect.setAttribute("y", String(y));
      rect.setAttribute("width", String(barW));
      rect.setAttribute("height", String(barH));
      rect.setAttribute("rx", "5");
      g.appendChild(rect);

      if (idx % labelEvery === 0 || idx === days.length - 1) {
        const xLabel = document.createElementNS(svgNS, "text");
        xLabel.setAttribute("x", String(x + barW / 2));
        xLabel.setAttribute("y", String(height - 10));
        xLabel.setAttribute("text-anchor", "middle");
        xLabel.setAttribute("fill", "#5e7e7a");
        xLabel.setAttribute("font-size", "11");
        xLabel.setAttribute("font-weight", "600");
        xLabel.textContent = day.shortLabel;
        g.appendChild(xLabel);
      }

      g.addEventListener("mouseenter", () => setActiveDay(idx));
      g.addEventListener("click", () => setActiveDay(idx));

      svg.appendChild(g);
      groups.push(g);
    });

    trendContainerEl.appendChild(svg);
    setActiveDay(days.length - 1);
  }

  function renderCourseBreakdown(list, currency) {
    courseBreakdownEl.innerHTML = "";

    if (!list.length) {
      courseBreakdownEl.innerHTML =
        '<div class="tr-chart-empty">No course breakdown available yet.</div>';
      return;
    }

    const courseMap = new Map();
    let totalPaise = 0;

    list.forEach((sale) => {
      const name = sale.course_name || "Untitled Course";
      const amt = Number(sale.amount) || 0;
      totalPaise += amt;

      if (!courseMap.has(name)) {
        courseMap.set(name, { name, paise: 0, count: 0 });
      }
      const entry = courseMap.get(name);
      entry.paise += amt;
      entry.count += 1;
    });

    const sorted = Array.from(courseMap.values()).sort((a, b) => b.paise - a.paise);

    sorted.forEach((item) => {
      const pct = totalPaise > 0 ? Math.round((item.paise / totalPaise) * 100) : 0;

      const row = document.createElement("div");
      row.className = "tr-cbar-item";

      const top = document.createElement("div");
      top.className = "tr-cbar-top";

      const nameEl = document.createElement("span");
      nameEl.className = "tr-cbar-name";
      nameEl.textContent = `${item.name} (${item.count})`;

      const metaEl = document.createElement("span");
      metaEl.className = "tr-cbar-meta";
      metaEl.textContent = `${formatPaise(item.paise, currency)} · ${pct}%`;

      top.append(nameEl, metaEl);

      const track = document.createElement("div");
      track.className = "tr-cbar-track";

      const fill = document.createElement("div");
      fill.className = "tr-cbar-fill";
      fill.style.width = `${Math.max(pct, item.paise > 0 ? 4 : 0)}%`;
      track.appendChild(fill);

      row.append(top, track);
      courseBreakdownEl.appendChild(row);
    });
  }

  /* ==========================================================
     RENDER KPI CARDS, CHARTS & SALES TABLE
     ========================================================== */
  function renderSales(sales) {
    const list = Array.isArray(sales) ? sales : [];
    const primaryCurrency = list.length ? list[0].currency : "INR";

    // Sum amounts in paise, then convert to rupees
    const totalPaise = list.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    const avgPaise = list.length ? totalPaise / list.length : 0;

    totalRevenueEl.textContent = formatPaise(totalPaise, primaryCurrency);
    totalSalesEl.textContent = String(list.length);
    avgSaleEl.textContent = formatPaise(avgPaise, primaryCurrency);

    // Render graphs
    renderDailyTrendChart(list, primaryCurrency);
    renderCourseBreakdown(list, primaryCurrency);

    // Render table
    tableBody.innerHTML = "";

    if (!list.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 4;
      td.className = "tr-state-cell";
      td.textContent = "No revenue records found for the selected filters.";
      tr.appendChild(td);
      tableBody.appendChild(tr);

      rangeBadgeEl.textContent = "0 records";
    } else {
      list.forEach((sale, idx) => {
        const tr = document.createElement("tr");

        const tdIndex = document.createElement("td");
        tdIndex.setAttribute("data-label", "#");
        tdIndex.textContent = String(currentOffset + idx + 1);

        const tdCourse = document.createElement("td");
        tdCourse.setAttribute("data-label", "Course");
        tdCourse.className = "tr-course-cell";
        tdCourse.textContent = sale.course_name || "Untitled Course";

        const tdAmount = document.createElement("td");
        tdAmount.setAttribute("data-label", "Amount");
        const badge = document.createElement("span");
        badge.className = "tr-amount-badge";
        badge.textContent = formatPaise(sale.amount, sale.currency);
        tdAmount.appendChild(badge);

        const tdDate = document.createElement("td");
        tdDate.setAttribute("data-label", "Purchased On");
        tdDate.className = "tr-date-cell";
        tdDate.textContent = formatDateIST(sale.created_at);

        tr.append(tdIndex, tdCourse, tdAmount, tdDate);
        tableBody.appendChild(tr);
      });

      const start = currentOffset + 1;
      const end = currentOffset + list.length;
      rangeBadgeEl.textContent = `Showing ${start}–${end}`;
    }

    const pageNumber = Math.floor(currentOffset / PAGE_LIMIT) + 1;
    pageInfoEl.textContent = `Page ${pageNumber}`;
    prevBtn.disabled = currentOffset === 0;
    nextBtn.disabled = list.length < PAGE_LIMIT;
  }

  async function loadRevenue() {
    if (!validateDates()) return;

    applyBtn.disabled = true;
    tableBody.innerHTML =
      '<tr><td colspan="4" class="tr-state-cell">Loading revenue records...</td></tr>';

    try {
      const query = buildFilterParams(true).toString();
      const url = `${API_BASE}/teachers/me/revenue${query ? `?${query}` : ""}`;

      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        const msg = extractError(data, "Failed to load revenue data.");
        showToast(msg, "#b91c1c");
        tableBody.innerHTML = `<tr><td colspan="4" class="tr-state-cell">${msg}</td></tr>`;
        return;
      }

      populateCourseFilter(data.course_filter);
      renderSales(data.course_sale);
    } catch (err) {
      console.error("Load revenue error:", err);
      showToast("Network error while loading revenue.", "#b91c1c");
      tableBody.innerHTML =
        '<tr><td colspan="4" class="tr-state-cell">Could not load revenue records.</td></tr>';
    } finally {
      applyBtn.disabled = false;
    }
  }

  async function exportRevenueExcel() {
    if (!validateDates()) return;

    const originalHtml = exportBtn.innerHTML;
    exportBtn.disabled = true;
    exportBtn.innerHTML =
      '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Exporting...';

    try {
      const query = buildFilterParams(false).toString();
      const url = `${API_BASE}/teachers/me/revenue-export${query ? `?${query}` : ""}`;

      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(extractError(data, "Failed to export Excel report."), "#b91c1c");
        return;
      }

      const blob = await res.blob();

      let filename = "teacher_revenue.xlsx";
      const disposition = res.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename\*?=(?:UTF-8''|")?([^";\n]+)/i);
      if (match && match[1]) {
        filename = decodeURIComponent(match[1].replace(/"/g, "").trim());
      }

      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(downloadUrl);

      showToast("Revenue Excel sheet downloaded!");
    } catch (err) {
      console.error("Export revenue error:", err);
      showToast("Network error while exporting Excel.", "#b91c1c");
    } finally {
      exportBtn.disabled = false;
      exportBtn.innerHTML = originalHtml;
    }
  }

  filterForm.addEventListener("submit", (e) => {
    e.preventDefault();
    currentOffset = 0;
    loadRevenue();
  });

  resetBtn.addEventListener("click", () => {
    courseSelect.value = "";
    fromDateInput.value = "";
    toDateInput.value = "";
    currentOffset = 0;
    loadRevenue();
  });

  exportBtn.addEventListener("click", exportRevenueExcel);

  prevBtn.addEventListener("click", () => {
    if (currentOffset >= PAGE_LIMIT) {
      currentOffset -= PAGE_LIMIT;
      loadRevenue();
    }
  });

  nextBtn.addEventListener("click", () => {
    currentOffset += PAGE_LIMIT;
    loadRevenue();
  });

  loadRevenue();
})();