import { STORAGE_KEYS, UI } from "./config.js";
import { productName } from "./catalog-i18n.js";
import { t } from "./i18n.js";
import { getEffectivePrice, getSettings, productsRepo } from "./storage.js";
import { addToCart, updateCartBadge } from "./cart.js";
import { bindImageFallbacks, calcPumpScore, clampNumber, esc, formatDH, showToast } from "./utils.js";

let macroChart = null;
let radarChart = null;
let lastStackIds = [];

// Ici on lit les IDs du comparateur (max 3 produits)
export function getCompareIds() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.compare);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.slice(0, 3) : [];
  } catch {
    return [];
  }
}

export function updateCompareBadge() {
  const badge = document.getElementById("compare-count-badge");
  if (!badge) return;
  const count = getCompareIds().length;
  badge.textContent = String(count);
  badge.classList.toggle("hidden", count === 0);
}

// Ici on ajoute ou retire un produit du comparateur
export function toggleCompare(productId) {
  let ids = getCompareIds();
  if (ids.includes(productId)) {
    ids = ids.filter(id => id !== productId);
    showToast(t("toast_compare_removed"), "info");
  } else {
    if (ids.length >= 3) {
      showToast(t("toast_compare_limit"), "warn");
      return;
    }
    ids.push(productId);
    showToast(t("toast_compare_added"), "success");
  }
  localStorage.setItem(STORAGE_KEYS.compare, JSON.stringify(ids));
  updateCompareBadge();
}

export function clearCompare() {
  localStorage.setItem(STORAGE_KEYS.compare, "[]");
  updateCompareBadge();
}

// Ici on calcule les calories et macros via la formule Mifflin-St Jeor
function calcNutrition(params) {
  const base = 10 * params.weight + 6.25 * params.height - 5 * params.age + (params.sex === "male" ? 5 : -161);
  const tdee = base * params.activity;
  let calories = tdee;
  if (params.goal === "mass") calories = tdee + 350;
  else if (params.goal === "cut") calories = Math.max(1400, tdee - 450);
  else if (params.goal === "strength") calories = tdee + 150;
  calories = Math.round(calories);
  const proteinG = Math.round(params.weight * (params.goal === "cut" ? 2.2 : 1.9));
  const fatG = Math.round((calories * 0.25) / 9);
  const carbsG = Math.max(40, Math.round((calories - proteinG * 4 - fatG * 9) / 4));
  return { calories, proteinG, carbsG, fatG };
}

// Ici on construit un stack de complements adapte a l'objectif et au budget (algo glouton)
function buildStack(goal, budget) {
  const candidates = productsRepo.getAll()
    .filter(p => p.stock > 0 && ["cat1", "cat2", "cat3", "cat4", "cat5"].includes(p.category))
    .map(p => {
      const match = Array.isArray(p.goals) && p.goals.includes(goal) ? 35 : 0;
      const value = calcPumpScore(p) || 50;
      return { product: p, price: getEffectivePrice(p), score: match + value };
    })
    .sort((a, b) => b.score - a.score);

  const chosen = [];
  const usedCats = new Set();
  let spent = 0;
  for (const item of candidates) {
    if (chosen.length >= 4) break;
    if (usedCats.has(item.product.category)) continue;
    if (spent + item.price <= budget) {
      chosen.push(item);
      usedCats.add(item.product.category);
      spent += item.price;
    }
  }
  return { items: chosen, total: spent, perDay: Math.round(spent / 30) };
}

// Ici on affiche la page Gorilla Coach
export function renderCoachPage() {
  const settings = getSettings();
  if (!settings.coachEnabled) {
    return `<section class="mx-auto max-w-xl px-4 py-16 text-center">
      <div class="${UI.card} p-10">
        <div class="mb-3 text-5xl"><i class="ti ti-barbell" aria-hidden="true"></i></div>
        <h1 class="font-display text-2xl uppercase">${esc(t("coach_title"))}</h1>
        <p class="mt-3 text-[var(--text-soft)]">${esc(t("coach_disabled"))}</p>
      </div>
    </section>`;
  }
  return `<section class="mx-auto max-w-6xl px-4 py-10">
    <div class="mb-8 text-center">
      <span class="${UI.badge} bg-[var(--accent-soft)] text-[var(--accent)]">${esc(t("coach_signature"))}</span>
      <h1 class="mt-3 font-display text-4xl uppercase">${esc(t("coach_title"))}</h1>
      <p class="mx-auto mt-2 max-w-2xl text-[var(--text-soft)]">${esc(t("coach_sub"))}</p>
    </div>
    <div class="grid gap-8 lg:grid-cols-5">
      <form id="coach-form" class="${UI.card} space-y-4 p-6 lg:col-span-2">
        <div>
          <label class="${UI.label}">${esc(t("filter_goal"))}</label>
          <select name="goal" class="${UI.input}">
            <option value="mass">${esc(t("goal_mass"))}</option>
            <option value="cut">${esc(t("goal_cut"))}</option>
            <option value="strength">${esc(t("goal_strength"))}</option>
            <option value="endurance">${esc(t("goal_endurance"))}</option>
            <option value="health">${esc(t("goal_health"))}</option>
          </select>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="${UI.label}">${esc(t("coach_sex"))}</label><select name="sex" class="${UI.input}"><option value="male">${esc(t("coach_male"))}</option><option value="female">${esc(t("coach_female"))}</option></select></div>
          <div><label class="${UI.label}">${esc(t("coach_age"))}</label><input type="number" name="age" min="14" max="80" value="24" class="${UI.input}"></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="${UI.label}">${esc(t("coach_weight"))}</label><input type="number" name="weight" min="35" max="200" value="76" class="${UI.input}"></div>
          <div><label class="${UI.label}">${esc(t("coach_height"))}</label><input type="number" name="height" min="130" max="230" value="178" class="${UI.input}"></div>
        </div>
        <div>
          <label class="${UI.label}">${esc(t("coach_activity"))}</label>
          <select name="activity" class="${UI.input}">
            <option value="1.2">${esc(t("coach_activity_sedentary"))}</option>
            <option value="1.375">${esc(t("coach_activity_light"))}</option>
            <option value="1.55" selected>${esc(t("coach_activity_moderate"))}</option>
            <option value="1.725">${esc(t("coach_activity_intense"))}</option>
          </select>
        </div>
        <div>
          <label class="${UI.label}">${esc(t("coach_monthly_budget"))}</label>
          <input type="number" name="budget" min="150" max="5000" step="50" value="850" class="${UI.input}">
        </div>
        <button type="submit" class="${UI.btnPrimary} w-full"><i class="ti ti-calculator" aria-hidden="true"></i> ${esc(t("coach_calc"))}</button>
      </form>
      <div id="coach-results" class="${UI.card} flex flex-col justify-center p-6 lg:col-span-3">
        <div class="py-12 text-center text-[var(--text-soft)]">
          <div class="mb-3 text-6xl"><i class="ti ti-chart-bar" aria-hidden="true"></i></div>
          <p class="font-bold">${esc(t("coach_form_hint"))}</p>
        </div>
      </div>
    </div>
  </section>`;
}

export function bindCoachForm() {
  const form = document.getElementById("coach-form");
  if (!form) return;
  const runCalc = () => {
    const fd = new FormData(form);
    const params = {
      goal: String(fd.get("goal") || "mass"),
      sex: String(fd.get("sex") || "male"),
      age: clampNumber(fd.get("age"), 14, 80, 24),
      weight: clampNumber(fd.get("weight"), 35, 200, 76),
      height: clampNumber(fd.get("height"), 130, 230, 178),
      activity: clampNumber(fd.get("activity"), 1.2, 1.9, 1.55),
      budget: clampNumber(fd.get("budget"), 150, 5000, 850)
    };
    const nutrition = calcNutrition(params);
    const stack = buildStack(params.goal, params.budget);
    lastStackIds = stack.items.map(i => i.product.id);

    const out = document.getElementById("coach-results");
    out.innerHTML = `
      <div class="grid gap-6 md:grid-cols-2 items-center">
        <div>
          <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--accent)]">${esc(t("coach_target_calories"))}</p>
          <p class="font-display text-4xl text-[var(--text)]">${nutrition.calories.toLocaleString("fr-FR")} <span class="text-lg text-[var(--muted)]">kcal</span></p>
          <div class="mt-4 grid grid-cols-3 gap-2 text-center">
            <div class="rounded-xl bg-[var(--surface-2)] p-3"><div class="text-xs text-[var(--muted)]">${esc(t("coach_proteins"))}</div><div class="text-lg font-extrabold text-[var(--accent)]">${nutrition.proteinG}${esc(t("coach_gram"))}</div></div>
            <div class="rounded-xl bg-[var(--surface-2)] p-3"><div class="text-xs text-[var(--muted)]">${esc(t("coach_carbs"))}</div><div class="text-lg font-extrabold text-sky-400">${nutrition.carbsG}${esc(t("coach_gram"))}</div></div>
            <div class="rounded-xl bg-[var(--surface-2)] p-3"><div class="text-xs text-[var(--muted)]">${esc(t("coach_fats"))}</div><div class="text-lg font-extrabold text-amber-400">${nutrition.fatG}${esc(t("coach_gram"))}</div></div>
          </div>
        </div>
        <div class="mx-auto h-52 w-52"><canvas id="coach-macro-chart"></canvas></div>
      </div>
      <div class="mt-6 border-t border-[var(--border)] pt-5">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 class="font-display text-lg uppercase">${esc(t("coach_recommended_stack"))}</h2>
          <span class="text-sm font-bold text-[var(--accent)]">${esc(formatDH(stack.total))} / ${esc(t("coach_per_month"))} · ${esc(formatDH(stack.perDay))} / ${esc(t("coach_per_day"))}</span>
        </div>
        ${stack.items.length ? `<div class="space-y-2.5">
          ${stack.items.map(s => `<div class="flex items-center gap-3 rounded-xl bg-[var(--surface-2)] p-3">
            <img src="${esc(s.product.image)}" alt="${esc(productName(s.product))}" data-fallback-name="${esc(productName(s.product))}" class="h-12 w-12 rounded-lg object-cover">
            <div class="min-w-0 flex-1">
              <a href="#/product/${esc(s.product.id)}" class="line-clamp-1 font-bold hover:text-[var(--accent)]">${esc(productName(s.product))}</a>
              <p class="text-xs text-[var(--muted)]">${esc(s.product.brand)} · ${esc(t("pump_score"))} ${calcPumpScore(s.product) || "-"}/100</p>
            </div>
            <span class="font-extrabold text-[var(--accent)]">${esc(formatDH(s.price))}</span>
          </div>`).join("")}
        </div>
        <button type="button" data-action="coach-add-stack" class="${UI.btnPrimary} mt-5 w-full"><i class="ti ti-shopping-cart" aria-hidden="true"></i> ${esc(t("coach_add_stack"))}</button>` : `<p class="text-sm text-[var(--muted)]">${esc(t("coach_increase_budget"))}</p>`}
      </div>`;
    bindImageFallbacks(out);

    if (typeof window.Chart !== "undefined") {
      if (macroChart) macroChart.destroy();
      const ctx = document.getElementById("coach-macro-chart");
      macroChart = new window.Chart(ctx, {
        type: "doughnut",
        data: {
          labels: [t("coach_chart_proteins"), t("coach_chart_carbs"), t("coach_chart_fats")],
          datasets: [{ data: [nutrition.proteinG, nutrition.carbsG, nutrition.fatG], backgroundColor: ["#a3e635", "#38bdf8", "#f59e0b"], borderWidth: 0 }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom", labels: { color: "#8a9681", boxWidth: 12 } } } }
      });
    }
  };
  form.addEventListener("submit", e => {
    e.preventDefault();
    runCalc();
  });
  runCalc();
}

export function addCoachStackToCart() {
  if (!lastStackIds.length) return;
  let added = 0;
  lastStackIds.forEach(id => {
    if (addToCart(id, 1)) added++;
  });
  updateCartBadge();
  showToast(t("coach_stack_added").replace("{count}", String(added)), "success");
}

// Ici on affiche la page Comparateur (tableau + graphique radar Chart.js)
export function renderComparePage() {
  const products = getCompareIds().map(id => productsRepo.getById(id)).filter(Boolean);
  if (!products.length) {
    return `<section class="mx-auto max-w-4xl px-4 py-16 text-center">
      <div class="${UI.card} p-10">
        <div class="mb-3 text-5xl"><i class="ti ti-scale" aria-hidden="true"></i></div>
        <h1 class="font-display text-3xl uppercase">${esc(t("compare_title"))}</h1>
        <p class="mt-3 text-[var(--text-soft)]">${esc(t("compare_empty"))}</p>
        <a href="#/shop" class="${UI.btnPrimary} mt-6">${esc(t("cart_continue"))}</a>
      </div>
    </section>`;
  }
  const headCols = products.map(p => `<th class="min-w-[180px] p-4 text-start">
    <div class="flex flex-col items-start gap-2">
      <img src="${esc(p.image)}" alt="${esc(productName(p))}" data-fallback-name="${esc(productName(p))}" class="h-24 w-24 rounded-xl object-cover">
      <a href="#/product/${esc(p.id)}" class="font-bold hover:text-[var(--accent)]">${esc(productName(p))}</a>
      <button type="button" data-action="compare-toggle" data-id="${esc(p.id)}" class="text-xs font-bold text-red-400 hover:underline cursor-pointer">${esc(t("compare_remove"))}</button>
    </div>
  </th>`).join("");
  const row = (label, fn) => `<tr class="border-t border-[var(--border)]">
    <th class="p-3 text-start text-xs font-bold uppercase text-[var(--muted)]">${esc(label)}</th>
    ${products.map(p => `<td class="p-3 text-sm font-semibold">${fn(p)}</td>`).join("")}
  </tr>`;
  return `<section class="mx-auto max-w-6xl px-4 py-10">
    <div class="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 class="font-display text-3xl uppercase">${esc(t("compare_title"))}</h1>
      <button type="button" data-action="compare-clear" class="${UI.btnDanger} text-sm">${esc(t("compare_clear"))}</button>
    </div>
    <div class="${UI.card} overflow-x-auto">
      <table class="w-full text-sm">
        <thead><tr><th class="p-4 text-start text-xs uppercase text-[var(--muted)]">${esc(t("compare_criterion"))}</th>${headCols}</tr></thead>
        <tbody>
          ${row(t("filter_brand"), p => esc(p.brand))}
          ${row(t("compare_price"), p => `<span class="text-[var(--accent)] font-extrabold">${esc(formatDH(getEffectivePrice(p)))}</span>`)}
          ${row(t("compare_rating"), p => `<i class="ti ti-star-filled" aria-hidden="true"></i> ${p.rating} (${p.reviewsCount || 0})`)}
          ${row(t("compare_stock"), p => esc(String(p.stock)))}
          ${row(t("compare_servings"), p => p.servings ? esc(String(p.servings)) : "-")}
          ${row(t("compare_protein_per_serving"), p => p.proteinPerServing ? p.proteinPerServing + " g" : "-")}
          ${row(t("pump_score"), p => { const s = calcPumpScore(p); return s ? s + "/100" : "-"; })}
          ${row(t("filter_goal"), p => esc((p.goals || []).map(goal => t(`goal_${goal}`)).join(", ")))}
        </tbody>
      </table>
    </div>
    <div class="${UI.card} mt-8 p-6">
      <h2 class="mb-4 font-display text-xl uppercase">${esc(t("compare_radar_title"))}</h2>
      <div class="mx-auto h-72 max-w-xl"><canvas id="compare-radar-chart"></canvas></div>
    </div>
  </section>`;
}

export function renderCompareRadar() {
  const canvas = document.getElementById("compare-radar-chart");
  if (!canvas || typeof window.Chart === "undefined") return;
  const products = getCompareIds().map(id => productsRepo.getById(id)).filter(Boolean);
  if (!products.length) return;
  if (radarChart) radarChart.destroy();
  const colors = ["#a3e635", "#38bdf8", "#f97316"];
  const maxPrice = Math.max(...products.map(p => p.price), 100);
  radarChart = new window.Chart(canvas, {
    type: "radar",
    data: {
      labels: [t("compare_rating"), t("compare_value"), t("compare_stock"), t("compare_servings"), t("pump_score")],
      datasets: products.map((p, idx) => ({
        label: productName(p).slice(0, 22),
        data: [
          Math.round((p.rating / 5) * 100),
          Math.round((1 - p.price / (maxPrice * 1.15)) * 100),
          Math.min(100, p.stock * 3),
          Math.min(100, p.servings ? Math.round((p.servings / 90) * 100) : 50),
          calcPumpScore(p) || 60
        ],
        borderColor: colors[idx % 3],
        backgroundColor: colors[idx % 3] + "28",
        borderWidth: 2
      }))
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: { r: { min: 0, max: 100, ticks: { display: false }, grid: { color: "rgba(138,150,129,0.25)" }, pointLabels: { color: "#8a9681", font: { weight: "bold" } } } },
      plugins: { legend: { position: "bottom", labels: { color: "#8a9681" } } }
    }
  });
}
