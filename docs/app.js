"use strict";

const pizzas = [
  { id: "pepperoni", name: "Пепперони", description: "Пепперони, моцарелла и томатный соус", price: 590 },
  { id: "margherita", name: "Маргарита", description: "Томаты, моцарелла и базилик", price: 490 },
  { id: "mushroom", name: "Грибная", description: "Шампиньоны, моцарелла и сливочный соус", price: 550 },
];
const sizeExtra = { 25: 0, 30: 110, 35: 230 };
const deliveryFee = 149;
const cart = new Map();
const byId = (id) => document.getElementById(id);
const rubles = (amount) => new Intl.NumberFormat("ru-RU").format(amount) + " ₽";
const price = (pizza, size) => pizza.price + sizeExtra[size];
const subtotal = () => [...cart.values()].reduce((sum, item) =>
  sum + price(item.pizza, item.size) * item.quantity, 0);

const params = new URLSearchParams(location.search);
const debug = params.has("debug");
const counterId = Number(document.querySelector('meta[name="metrika-id"]').content);
if (counterId > 0 && !debug) {
  window.ym = (...args) => {
    (window.ym.a ||= []).push(args);
  };
  window.ym.l = Date.now();
  const tag = document.createElement("script");
  tag.src = "https://mc.yandex.ru/metrika/tag.js?id=" + counterId;
  tag.async = true;
  document.head.append(tag);
  window.ym(counterId, "init", { clickmap: false, trackLinks: false, webvisor: false });
}

function track(event, details = {}) {
  if (debug) console.info("[analytics]", event, details);
  if (counterId > 0 && !debug) window.ym(counterId, "reachGoal", event, details);
}

const pizzaDialog = byId("pizza-dialog");
const pizzaForm = byId("pizza-form");
const cartDialog = byId("cart-dialog");
const addressForm = byId("address-form");
const street = byId("street");
const house = byId("house");
const error = byId("address-error");
const quote = byId("quote");
let map;
let marker;
let mapPoint;
let mapLoading = false;
let currentPizza;
let orderNumber = 0;

function showScreen(screen) {
  for (const id of ["menu", "checkout", "success"]) byId(id).hidden = id !== screen;
  window.scrollTo(0, 0);
  const heading = byId(screen + "-title");
  if (heading) heading.focus();
}

function renderCart() {
  const count = [...cart.values()].reduce((total, item) => total + item.quantity, 0);
  byId("cart-count").textContent = count;
  const items = byId("cart-items");
  items.replaceChildren();
  for (const [key, item] of cart) {
    const row = document.createElement("div");
    row.className = "cart-row";
    row.innerHTML = `<div><strong>${item.pizza.name} · ${item.size} см</strong><br>
      ${rubles(price(item.pizza, item.size) * item.quantity)}</div>
      <div class="quantity"><button type="button" data-change="-1" aria-label="Уменьшить количество: ${item.pizza.name}, ${item.size} см">−</button>
      <span>${item.quantity}</span>
      <button type="button" data-change="1" aria-label="Увеличить количество: ${item.pizza.name}, ${item.size} см">+</button></div>`;
    for (const button of row.querySelectorAll("button")) {
      button.dataset.item = key;
    }
    items.append(row);
  }
  byId("cart-total").textContent = count ? "Стоимость пиццы — " + rubles(subtotal()) : "Корзина пока пуста.";
  byId("start-checkout").disabled = count === 0;
}

function openCart() {
  renderCart();
  cartDialog.showModal();
  if (cart.size) track("cart_view");
}

function updatePizzaPrice() {
  byId("add-pizza").textContent = "Добавить · " + rubles(price(currentPizza, pizzaForm.elements.size.value));
}

for (const pizza of pizzas) {
  const card = document.createElement("article");
  card.className = "card";
  card.innerHTML = `<div class="pizza-art ${pizza.id}" aria-hidden="true"></div>
    <h3>${pizza.name}</h3><p>${pizza.description}</p>
    <button type="button" class="outline" aria-label="${pizza.name}, выбрать размер">От ${rubles(pizza.price)} · Выбрать</button>`;
  card.querySelector("button").addEventListener("click", () => {
    currentPizza = pizza;
    pizzaForm.reset();
    byId("pizza-title").textContent = pizza.name;
    byId("pizza-description").textContent = pizza.description;
    updatePizzaPrice();
    pizzaDialog.showModal();
    track("pizza_view", { pizza_id: pizza.id });
  });
  byId("catalog").append(card);
}

for (const dialog of [pizzaDialog, cartDialog]) {
  dialog.querySelector(".close").addEventListener("click", () => dialog.close());
}

pizzaForm.addEventListener("change", updatePizzaPrice);
pizzaForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const size = Number(pizzaForm.elements.size.value);
  const key = currentPizza.id + "-" + size;
  const quantity = (cart.get(key)?.quantity ?? 0) + 1;
  cart.set(key, { pizza: currentPizza, size, quantity });
  track("cart_add", { pizza_id: currentPizza.id, size });
  renderCart();
  pizzaDialog.close();
});

byId("cart-items").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-item]");
  if (!button) return;
  const item = cart.get(button.dataset.item);
  item.quantity += Number(button.dataset.change);
  if (!item.quantity) cart.delete(button.dataset.item);
  quote.hidden = true;
  renderCart();
  const replacement = [...byId("cart-items").querySelectorAll("button")].find((candidate) =>
    candidate.dataset.item === button.dataset.item && candidate.dataset.change === button.dataset.change);
  (replacement ?? cartDialog.querySelector(".close")).focus();
});

byId("open-cart").addEventListener("click", openCart);
byId("back-cart").addEventListener("click", () => {
  showScreen("menu");
  openCart();
});

byId("start-checkout").addEventListener("click", () => {
  if (!cart.size) return;
  cartDialog.close();
  showScreen("checkout");
  track("checkout_start");
});

function clearQuote() {
  quote.hidden = true;
  error.hidden = true;
  street.removeAttribute("aria-invalid");
  house.removeAttribute("aria-invalid");
}

function choosePoint(point) {
  mapPoint = point.wrap();
  if (marker) marker.setLatLng(point);
  else marker = window.L.circleMarker(point, { radius: 9, color: "#fff4df", fillColor: "#c03924", fillOpacity: 1 }).addTo(map);
  byId("map-selection").textContent = "Точка выбрана · " + pointLabel();
  clearQuote();
}

function pointLabel() {
  return [mapPoint.lat.toFixed(5), mapPoint.lng.toFixed(5)].join(", ");
}

function showMap() {
  if (map) {
    map.invalidateSize();
    return;
  }
  if (mapLoading) return;
  mapLoading = true;
  byId("map-hint").textContent = "Загружаем карту…";
  const base = "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet";
  const stylesheet = document.createElement("link");
  stylesheet.rel = "stylesheet";
  stylesheet.href = base + ".css";
  document.head.append(stylesheet);
  const script = document.createElement("script");
  script.src = base + ".js";
  script.onload = () => {
    mapLoading = false;
    map = window.L.map("map", { scrollWheelZoom: false }).setView([59.934, 30.335], 13);
    const tiles = window.L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    const instructions = "Нажмите на карту или переместите её и выберите точку в центре.";
    byId("map-hint").textContent = instructions;
    tiles.on("tileerror", () => {
      byId("map-hint").textContent = "Часть карты не загрузилась. Можно ввести адрес вручную.";
    });
    tiles.on("load", () => {
      if (byId("map").querySelector(".leaflet-tile-loaded")) byId("map-hint").textContent = instructions;
    });
    map.on("click", (event) => choosePoint(event.latlng));
    byId("map-center").disabled = false;
  };
  script.onerror = () => {
    mapLoading = false;
    script.remove();
    stylesheet.remove();
    byId("map-hint").textContent = "Карта недоступна. Введите адрес вручную или попробуйте открыть карту снова.";
  };
  document.head.append(script);
}

function updateAddressMethod() {
  const useMap = addressForm.elements.method.value === "map";
  byId("manual-address").hidden = useMap;
  byId("map-address").hidden = !useMap;
  clearQuote();
  if (useMap) showMap();
}

byId("map-center").addEventListener("click", () => choosePoint(map.getCenter()));
addressForm.addEventListener("input", clearQuote);
addressForm.addEventListener("change", (event) => {
  if (event.target.name === "method") updateAddressMethod();
});

addressForm.addEventListener("submit", (event) => {
  event.preventDefault();
  clearQuote();
  const method = addressForm.elements.method.value;
  const useMap = method === "map";
  track("address_submit", { method });
  const missingField = useMap ? null : [street, house].find((field) => !field.value.trim());
  if (!cart.size || missingField || (useMap && !mapPoint)) {
    const type = !cart.size ? "empty_cart" : missingField ? "incomplete_address" : "missing_point";
    error.textContent = {
      empty_cart: "Добавьте пиццу в корзину.",
      incomplete_address: "Укажите улицу и номер дома.",
      missing_point: "Выберите точку на карте или введите адрес вручную.",
    }[type];
    error.hidden = false;
    if (missingField) {
      missingField.setAttribute("aria-invalid", "true");
      missingField.focus();
    }
    track("address_error", { type, method });
    return;
  }
  const details = [
    ["entrance", "подъезд"], ["floor", "этаж"], ["unit", "квартира"],
  ].flatMap(([name, label]) => {
    const value = addressForm.elements.namedItem(name).value.trim();
    return value ? [label + " " + value] : [];
  });
  const destination = useMap ? "Точка на карте · " + pointLabel() : street.value.trim() + ", " + house.value.trim();
  byId("delivery-destination").textContent = [destination, ...details].join(" · ");
  byId("subtotal").textContent = rubles(subtotal());
  byId("shipping").textContent = rubles(deliveryFee);
  byId("total").textContent = rubles(subtotal() + deliveryFee);
  quote.hidden = false;
  byId("quote-title").focus();
  track("delivery_quote_view", { method });
});

byId("confirm").addEventListener("click", () => {
  if (quote.hidden || !cart.size) return;
  const total = rubles(subtotal() + deliveryFee);
  orderNumber += 1;
  byId("receipt").textContent = `Заказ № У-${String(orderNumber).padStart(3, "0")} · ${total}`;
  cart.clear();
  renderCart();
  addressForm.reset();
  mapPoint = null;
  if (marker) marker.remove();
  marker = null;
  byId("map-selection").textContent = "Точка ещё не выбрана";
  updateAddressMethod();
  showScreen("success");
  track("order_success");
});

byId("return-menu").addEventListener("click", () => {
  showScreen("menu");
  track("menu_view");
});

track("menu_view");
