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
  tag.src = "https://mc.yandex.ru/metrika/tag.js";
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
const address = byId("address");
const error = byId("address-error");
const quote = byId("quote");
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

address.addEventListener("input", () => {
  quote.hidden = true;
  error.hidden = true;
  address.removeAttribute("aria-invalid");
});

byId("address-form").addEventListener("submit", (event) => {
  event.preventDefault();
  quote.hidden = true;
  track("address_submit");
  const supplied = address.value.trim();
  const normalized = supplied.toLowerCase().replace(/[^а-яa-z0-9]/g, "").replace(/b$/, "в");
  const valid = /^(санктпетербург|спб)?(невский(проспект|пр)?|проспектневский)(дом|д)?35в$/.test(normalized);
  if (!valid || !cart.size) {
    const type = !cart.size ? "empty_cart" : supplied ? "outside_zone" : "empty_address";
    const messages = {
      empty_cart: "Добавьте пиццу в корзину.",
      outside_zone: "Этот адрес вне учебной зоны доставки. Попробуйте «Невский проспект, 35В».",
      empty_address: "Введите тестовый адрес доставки.",
    };
    error.textContent = messages[type];
    error.hidden = false;
    if (cart.size) address.setAttribute("aria-invalid", "true");
    track("address_error", { type });
    address.focus();
    return;
  }
  error.hidden = true;
  address.removeAttribute("aria-invalid");
  byId("subtotal").textContent = rubles(subtotal());
  byId("shipping").textContent = rubles(deliveryFee);
  byId("total").textContent = rubles(subtotal() + deliveryFee);
  quote.hidden = false;
  byId("quote-title").focus();
  track("delivery_quote_view");
});

byId("confirm").addEventListener("click", () => {
  if (quote.hidden || !cart.size) return;
  const total = rubles(subtotal() + deliveryFee);
  orderNumber += 1;
  byId("receipt").textContent = `Заказ № У-${String(orderNumber).padStart(3, "0")} · ${total}`;
  cart.clear();
  renderCart();
  address.value = "";
  quote.hidden = true;
  showScreen("success");
  track("order_success");
});

byId("return-menu").addEventListener("click", () => {
  showScreen("menu");
  track("menu_view");
});

track("menu_view");
