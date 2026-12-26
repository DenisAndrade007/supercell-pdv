const API = '';
const money = n => 'R$ ' + Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
let products = [], cart = [], paymentMethod = 'Dinheiro', activeCategory = 'Todos', currentType = 'product', allCustomers = [], saleCustomerId = null;
let supplierList = [], productList = [];
let osPayment = { id: null, total: 0, method: 'Dinheiro' };

if (!localStorage.getItem('token')) window.location.href = '/login';

function authHeaders(extra = {}) { return { 'Authorization': `Bearer ${localStorage.getItem('token')}`, ...extra }; }
async function apiFetch(url, options = {}) {
  const res = await fetch(url, { ...options, headers: authHeaders(options.headers || {}) });
  if (res.status === 401) { localStorage.removeItem('token'); localStorage.removeItem('user'); window.location.href = '/login'; throw new Error('Não autorizado'); }
  return res;
}
function logout() { localStorage.removeItem('token'); localStorage.removeItem('user'); window.location.href = '/login'; }

const currentUser = JSON.parse(localStorage.getItem('user') || 'null');
if (currentUser) { const el = document.getElementById('user-name'); if (el) el.textContent = currentUser.username; }

function openAccount() { document.getElementById('account-modal').classList.remove('hidden'); document.getElementById('account-error').textContent = ''; }
function closeAccount() { document.getElementById('account-modal').classList.add('hidden'); }
function accountError(msg) { document.getElementById('account-error').textContent = msg; }
async function changePassword() {
  accountError('');
  const currentPassword = document.getElementById('pw-current').value, newPassword = document.getElementById('pw-new').value;
  if (!currentPassword || !newPassword) return accountError('Preencha todos os campos');
  const res = await apiFetch(`${API}/api/auth/password`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ currentPassword, newPassword }) });
  const data = await res.json();
  if (!res.ok) return accountError(data.error || 'Erro ao alterar senha');
  document.getElementById('pw-current').value = ''; document.getElementById('pw-new').value = '';
  alert('Senha alterada com sucesso!');
}
async function changeUsername() {
  accountError('');
  const currentPassword = document.getElementById('un-current').value, newUsername = document.getElementById('un-new').value.trim();
  if (!currentPassword || !newUsername) return accountError('Preencha todos os campos');
  const res = await apiFetch(`${API}/api/auth/username`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ currentPassword, newUsername }) });
  const data = await res.json();
  if (!res.ok) return accountError(data.error || 'Erro ao alterar usuário');
  localStorage.setItem('token', data.token);
  localStorage.setItem('user', JSON.stringify({ ...currentUser, username: data.username }));
  const el = document.getElementById('user-name'); if (el) el.textContent = data.username;
  document.getElementById('un-current').value = ''; document.getElementById('un-new').value = '';
  alert('Usuário alterado com sucesso!');
}

function showTab(id, btn) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.side-item').forEach(b => b.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  if (btn) btn.classList.add('active');
  if (id === 'dashboard') loadDashboard();
  if (id === 'pdv') { loadProducts(); loadCustomersForSale(); setTimeout(() => document.getElementById('search')?.focus(), 100); }
  if (id === 'cadastro') loadProducts();
  if (id === 'sales') loadSales();
  if (id === 'customers') loadCustomers();
  if (id === 'suppliers') loadSuppliers();
  if (id === 'serviceOrders') { loadAllCustomers(); loadServiceOrders(); }
  if (id === 'cash') loadCash();
  if (id === 'reports') loadReport();
}
function goTo(id) {
  const btn = document.querySelector(`.side-item[onclick*="showTab('${id}'"]`);
  showTab(id, btn);
}

function setType(type) {
  currentType = type;
  document.getElementById('type-product').classList.toggle('active', type === 'product');
  document.getElementById('type-service').classList.toggle('active', type === 'service');
  document.getElementById('c-category-field').classList.toggle('hidden', type === 'service');
  document.getElementById('c-stock-field').classList.toggle('hidden', type === 'service');
  document.getElementById('c-cost-label').textContent = type === 'service' ? 'Custo (peças, R$)' : 'Custo (R$)';
  document.getElementById('c-sale-label').textContent = type === 'service' ? 'Preço cobrado (R$)' : 'Venda (R$)';
  document.getElementById('c-submit').textContent = type === 'service' ? 'Cadastrar Serviço' : 'Cadastrar Produto';
}

async function loadDashboard() {
  const today = new Date().toISOString().slice(0, 10);
  const [salesRes, osRes, custRes, prodRes, repRes] = await Promise.all([
    apiFetch(`${API}/api/sales`), apiFetch(`${API}/api/service-orders`), apiFetch(`${API}/api/customers`),
    apiFetch(`${API}/api/products`), apiFetch(`${API}/api/reports/sales?start=${today}&end=${today}`),
  ]);
  const sales = await salesRes.json(), orders = await osRes.json(), customers = await custRes.json(), prods = await prodRes.json(), rep = await repRes.json();
  const vendasHoje = sales.filter(s => s.createdAt.slice(0, 10) === today);
  document.getElementById('d-vendas-hoje').textContent = money(vendasHoje.reduce((s, v) => s + v.totalAmount, 0));
  document.getElementById('d-vendas-qtd').textContent = `${vendasHoje.length} venda(s)`;
  document.getElementById('d-os-abertas').textContent = orders.filter(o => o.status === 'ABERTA').length;
  document.getElementById('d-clientes').textContent = customers.length;
  document.getElementById('d-estoque-baixo').textContent = prods.filter(p => !p.isService && p.stock <= 3).length;
  document.getElementById('d-receitas').textContent = money(rep.totalSales);
  document.getElementById('d-custo').textContent = money(rep.totalCost);
  document.getElementById('d-lucro').textContent = money(rep.grossProfit);
}

async function loadProducts() {
  const res = await apiFetch(`${API}/api/products`);
  products = await res.json();
  renderPdvCategories(); renderProductsForSale(); renderItemsTable();
}
function renderPdvCategories() {
  const cats = ['Todos', ...new Set(products.map(p => p.isService ? 'Serviço' : p.category))];
  document.getElementById('pdv-categories').innerHTML = cats.map(c => `<button class="${c === activeCategory ? 'active' : ''}" onclick="setCategory('${c}')">${c}</button>`).join('');
}
function setCategory(c) { activeCategory = c; renderPdvCategories(); renderProductsForSale(); }
function renderProductsForSale() {
  const q = (document.getElementById('search').value || '').toLowerCase();
  const filtered = products.filter(p => {
    const matchQ = p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
    const cat = p.isService ? 'Serviço' : p.category;
    return matchQ && (activeCategory === 'Todos' || cat === activeCategory);
  });
  document.getElementById('product-list').innerHTML = filtered.map(p => `
    <div class="product-item" onclick="addToCart(${p.id})">
      <div>
        <div class="name">${p.name} ${p.isService ? '<span class="badge badge-service">Serviço</span>' : ''}</div>
        <div class="meta">${p.isService ? 'Serviço' : p.category + ' · Estoque: ' + p.stock}</div>
        <div class="add-hint">Clique para adicionar</div>
      </div>
      <div class="price">${p.salePrice > 0 ? money(p.salePrice) : 'R$ —'}</div>
    </div>`).join('') || '<div class="empty">Nenhum item encontrado</div>';
}
function addToCart(id) {
  const p = products.find(x => x.id === id); if (!p) return;
  if (!p.isService && p.stock <= 0) { alert('Estoque esgotado'); return; }
  const existing = cart.find(i => i.productId === id);
  if (existing) { if (!p.isService && existing.quantity >= p.stock) { alert('Estoque insuficiente'); return; } existing.quantity++; }
  else cart.push({ productId: id, name: p.name, unitPrice: Number(p.salePrice) || 0, quantity: 1, isService: p.isService });
  renderCart();
}
function updateItemPrice(idx, value) {
  cart[idx].unitPrice = Number(value) || 0;
  renderCart();
}
function renderCart() {
  const container = document.getElementById('cart-items');
  container.innerHTML = cart.length === 0 ? '<div class="empty">Nenhum item adicionado</div>' : cart.map((i, idx) => `
    <div class="cart-item">
      <div style="flex:1;">
        <strong>${i.name}</strong>
        <div style="margin-top:.35rem;display:flex;align-items:center;gap:.4rem;">
          <span style="color:var(--muted);font-size:.75rem;">Preço un.</span>
          <input type="number" step="0.01" value="${i.unitPrice}" onchange="updateItemPrice(${idx}, this.value)" style="width:90px;padding:.3rem .4rem;font-size:.85rem;" />
        </div>
      </div>
      <div class="qty"><button onclick="changeQty(${idx},-1)">−</button><span>${i.quantity}</span><button onclick="changeQty(${idx},1)">+</button>
      <button onclick="removeFromCart(${idx})" style="border-color:var(--danger);color:var(--danger);">×</button></div>
      <div style="min-width:80px;text-align:right;font-weight:700;">${money(i.unitPrice * i.quantity)}</div>
    </div>`).join('');

  const subtotal = cart.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  const discount = Number(document.getElementById('discount').value) || 0;
  const total = Math.max(0, subtotal - discount);
  document.getElementById('cart-total').textContent = money(total);
}
function changeQty(idx, delta) {
  const item = cart[idx]; const p = products.find(x => x.id === item.productId); const next = item.quantity + delta;
  if (next <= 0) cart.splice(idx, 1);
  else if (!p.isService && next > p.stock) { alert('Estoque insuficiente'); return; }
  else item.quantity = next;
  renderCart();
}
function removeFromCart(idx) { cart.splice(idx, 1); renderCart(); }
function clearCart() { cart = []; document.getElementById('discount').value = 0; document.getElementById('amount-paid').value = 0; renderCart(); }
function setPayment(btn) {
  document.querySelectorAll('#payment-methods button').forEach(b => b.classList.remove('active'));
  btn.classList.add('active'); paymentMethod = btn.dataset.method;
  renderCart();
}
async function registerSale() {
  if (cart.length === 0) return alert('Adicione itens ao carrinho');
  const discount = Number(document.getElementById('discount').value) || 0;
  const amountPaid = Number(document.getElementById('amount-paid').value) || 0;
  const res = await apiFetch(`${API}/api/sales`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: cart.map(i => ({ productId: i.productId, quantity: i.quantity, unitPrice: i.unitPrice })), paymentMethod, discount, amountPaid, customerId: saleCustomerId })
  });
  const data = await res.json();
  if (!res.ok) return alert(data.error || 'Erro ao registrar venda');
  alert(`✅ Venda #${data.id} registrada!\nTotal: ${money(data.totalAmount)}`);
  clearCart(); saleCustomerId = null; localStorage.removeItem('pendingSaleCustomer');
  const sel = document.getElementById('sale-customer'); if (sel) sel.value = '';
  loadProducts();
}
async function createItem() {
  const name = document.getElementById('c-name').value.trim(); if (!name) return alert('Informe o nome');
  const isService = currentType === 'service';
  const body = { name, category: isService ? 'Serviço' : (document.getElementById('c-category').value.trim() || 'Outro'), costPrice: Number(document.getElementById('c-cost').value) || 0, salePrice: Number(document.getElementById('c-sale').value) || 0, stock: isService ? 0 : Number(document.getElementById('c-stock').value) || 0, isService };
  const res = await apiFetch(`${API}/api/products`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) return alert('Erro ao cadastrar');
  ['c-name', 'c-category', 'c-cost', 'c-sale', 'c-stock'].forEach(id => document.getElementById(id).value = '');
  loadProducts(); alert(isService ? 'Serviço cadastrado!' : 'Produto cadastrado!');
}
function renderItemsTable() {
  document.getElementById('items-table').innerHTML = products.map(p => `
    <tr><td>${p.name}</td><td>${p.isService ? '—' : p.category}</td><td>${money(p.costPrice)}</td><td>${money(p.salePrice)}</td>
    <td>${p.isService ? '—' : p.stock} ${!p.isService && p.stock <= 3 ? '<span class="badge badge-low">Baixo</span>' : ''}</td>
    <td><span class="badge ${p.isService ? 'badge-service' : 'badge-product'}">${p.isService ? 'Serviço' : 'Produto'}</span></td>
    <td style="display:flex;gap:.4rem;flex-wrap:wrap;">
      <button class="btn btn-primary btn-sm" onclick="openEditProduct(${p.id})">Editar</button>
      <button class="btn btn-danger btn-sm" onclick="deleteProduct(${p.id})">Excluir</button>
    </td></tr>`).join('') || '<tr><td colspan="7" class="empty">Nenhum item cadastrado</td></tr>';
}

function openEditProduct(id) {
  const p = products.find(x => x.id === id); if (!p) return;
  document.getElementById('edit-product-id').value = p.id;
  document.getElementById('edit-product-name').value = p.name;
  document.getElementById('edit-product-category').value = p.category;
  document.getElementById('edit-product-cost').value = p.costPrice;
  document.getElementById('edit-product-sale').value = p.salePrice;
  document.getElementById('edit-product-stock').value = p.stock;
  document.getElementById('edit-product-error').textContent = '';
  document.getElementById('edit-product-modal').classList.remove('hidden');
}
function closeEditProduct() { document.getElementById('edit-product-modal').classList.add('hidden'); }
async function saveProduct() {
  const id = Number(document.getElementById('edit-product-id').value);
  const name = document.getElementById('edit-product-name').value.trim();
  if (!name) { document.getElementById('edit-product-error').textContent = 'Informe o nome'; return; }
  const body = {
    name,
    category: document.getElementById('edit-product-category').value.trim() || 'Outro',
    costPrice: Number(document.getElementById('edit-product-cost').value) || 0,
    salePrice: Number(document.getElementById('edit-product-sale').value) || 0,
    stock: Number(document.getElementById('edit-product-stock').value) || 0,
  };
  const res = await apiFetch(`${API}/api/products/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) { document.getElementById('edit-product-error').textContent = 'Erro ao salvar'; return; }
  closeEditProduct();
  loadProducts();
  alert('Produto atualizado!');
}

async function deleteProduct(id) { if (!confirm('Excluir este item?')) return; await apiFetch(`${API}/api/products/${id}`, { method: 'DELETE' }); loadProducts(); }

async function loadSales() {
  const res = await apiFetch(`${API}/api/sales`); const sales = await res.json();
  document.getElementById('sales-table').innerHTML = sales.map(s => {
    const itens = s.items.map(i => `${i.product ? i.product.name : (i.description || 'Serviço')} x${i.quantity}`).join(', ');
    return `
    <tr><td>#${s.id}</td><td>${new Date(s.createdAt).toLocaleString('pt-BR')}</td>
    <td>${itens}</td>
    <td>${s.paymentMethod || '—'}</td><td>${money(s.totalAmount)}</td><td>${money(s.amountPaid)}</td>
    <td><button class="btn btn-danger btn-sm" onclick="cancelSale(${s.id})">Cancelar</button></td></tr>`;
  }).join('') || '<tr><td colspan="7" class="empty">Nenhuma venda</td></tr>';
}
async function cancelSale(id) {
  if (!confirm('Cancelar esta venda? O estoque será devolvido.')) return;
  const res = await apiFetch(`${API}/api/sales/${id}`, { method: 'DELETE' });
  if (!res.ok) return alert('Erro ao cancelar');
  loadSales(); loadProducts();
}

async function loadCustomers() {
  const res = await apiFetch(`${API}/api/customers`); const customers = await res.json();
  document.getElementById('customers-table').innerHTML = customers.map(c => `
    <tr>
      <td><a href="/cliente.html?id=${c.id}" style="color:var(--primary);font-weight:600;">${c.name}</a></td>
      <td>${c.cpf || '—'}</td><td>${c.phone || '—'}</td><td>${c.address || '—'}</td>
      <td><button class="btn btn-danger btn-sm" onclick="deleteCustomer(${c.id})">Excluir</button></td>
    </tr>`).join('') || '<tr><td colspan="5" class="empty">Nenhum cliente</td></tr>';
}
async function createCustomer() {
  const body = { name: document.getElementById('cust-name').value.trim(), cpf: document.getElementById('cust-cpf').value.trim() || null, phone: document.getElementById('cust-phone').value.trim() || null, address: document.getElementById('cust-address').value.trim() || null };
  if (!body.name) return alert('Informe o nome');
  const res = await apiFetch(`${API}/api/customers`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) return alert('Erro ao cadastrar cliente');
  ['cust-name', 'cust-cpf', 'cust-phone', 'cust-address'].forEach(id => document.getElementById(id).value = '');
  loadCustomers();
}
async function deleteCustomer(id) {
  if (!confirm('Excluir este cliente?')) return;
  const res = await apiFetch(`${API}/api/customers/${id}`, { method: 'DELETE' });
  if (!res.ok) return alert('Não foi possível excluir (pode ter OS vinculada)');
  loadCustomers();
}

async function loadSuppliers() {
  const [supRes, prodRes, entRes] = await Promise.all([
    apiFetch(`${API}/api/suppliers`),
    apiFetch(`${API}/api/products`),
    apiFetch(`${API}/api/suppliers/entries/all`),
  ]);
  supplierList = await supRes.json();
  productList = await prodRes.json();
  const entries = await entRes.json();

  document.getElementById('suppliers-table').innerHTML = supplierList.map(s => `
    <tr>
      <td>${s.name}</td><td>${s.phone || '—'}</td><td>${s.document || '—'}</td><td>${s.address || '—'}</td>
      <td><button class="btn btn-danger btn-sm" onclick="deleteSupplier(${s.id})">Excluir</button></td>
    </tr>`).join('') || '<tr><td colspan="5" class="empty">Nenhum fornecedor</td></tr>';

  document.getElementById('entries-table').innerHTML = entries.map(e => `
    <tr>
      <td>${new Date(e.createdAt).toLocaleString('pt-BR')}</td>
      <td>${e.supplier.name}</td>
      <td>${e.product.name}</td>
      <td>${e.quantity}</td>
      <td>${money(e.unitCost)}</td>
      <td>${money(e.totalCost)}</td>
    </tr>`).join('') || '<tr><td colspan="6" class="empty">Nenhuma entrada registrada</td></tr>';
}

function filterSupplierSuggestions() {
  const q = (document.getElementById('entry-supplier-search').value || '').toLowerCase();
  const box = document.getElementById('entry-supplier-suggestions');
  const filtered = supplierList.filter(s => s.name.toLowerCase().includes(q));
  if (!q) { box.classList.remove('show'); box.innerHTML = ''; return; }
  box.innerHTML = filtered.map(s => `<div onclick="selectSupplierEntry(${s.id}, '${s.name.replace(/'/g, "\\'")}')">${s.name}</div>`).join('');
  box.classList.add('show');
}
function selectSupplierEntry(id, name) {
  document.getElementById('entry-supplier').value = id;
  document.getElementById('entry-supplier-search').value = name;
  document.getElementById('entry-supplier-suggestions').classList.remove('show');
}
function filterProductSuggestions() {
  const q = (document.getElementById('entry-product-search').value || '').toLowerCase();
  const box = document.getElementById('entry-product-suggestions');
  const filtered = productList.filter(p => !p.isService && p.name.toLowerCase().includes(q));
  if (!q) { box.classList.remove('show'); box.innerHTML = ''; return; }
  box.innerHTML = filtered.map(p => `<div onclick="selectProductEntry(${p.id}, '${p.name.replace(/'/g, "\\'")}')">${p.name} (estoque ${p.stock})</div>`).join('');
  box.classList.add('show');
}
function selectProductEntry(id, name) {
  document.getElementById('entry-product').value = id;
  document.getElementById('entry-product-search').value = name;
  document.getElementById('entry-product-suggestions').classList.remove('show');
}
async function createSupplier() {
  const body = {
    name: document.getElementById('sup-name').value.trim(),
    phone: document.getElementById('sup-phone').value.trim() || null,
    document: document.getElementById('sup-doc').value.trim() || null,
    address: document.getElementById('sup-address').value.trim() || null,
  };
  if (!body.name) return alert('Informe o nome');
  const res = await apiFetch(`${API}/api/suppliers`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) return alert('Erro ao cadastrar fornecedor');
  ['sup-name', 'sup-phone', 'sup-doc', 'sup-address'].forEach(id => document.getElementById(id).value = '');
  loadSuppliers();
}
async function deleteSupplier(id) {
  if (!confirm('Excluir este fornecedor?')) return;
  const res = await apiFetch(`${API}/api/suppliers/${id}`, { method: 'DELETE' });
  if (!res.ok) return alert('Não foi possível excluir (pode ter compras vinculadas)');
  loadSuppliers();
}
async function createStockEntry() {
  const supplierId = Number(document.getElementById('entry-supplier').value);
  const productId = Number(document.getElementById('entry-product').value);
  const quantity = Number(document.getElementById('entry-qty').value);
  const unitCost = Number(document.getElementById('entry-cost').value);
  if (!supplierId || !productId || !quantity || !unitCost) {
    return alert('Selecione fornecedor, produto, informe a quantidade e o custo unitário');
  }
  const res = await apiFetch(`${API}/api/suppliers/entries`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ supplierId, productId, quantity, unitCost })
  });
  const data = await res.json();
  if (!res.ok) return alert(data.error || 'Erro ao registrar entrada');
  document.getElementById('entry-qty').value = '';
  document.getElementById('entry-cost').value = '';
  document.getElementById('entry-supplier').value = '';
  document.getElementById('entry-product').value = '';
  document.getElementById('entry-supplier-search').value = '';
  document.getElementById('entry-product-search').value = '';
  document.getElementById('entry-supplier-suggestions').classList.remove('show');
  document.getElementById('entry-product-suggestions').classList.remove('show');
  alert('Entrada registrada! Estoque atualizado.');
  loadSuppliers();
}

async function loadCustomersForSale() {
  const res = await apiFetch(`${API}/api/customers`); const customers = await res.json();
  const sel = document.getElementById('sale-customer');
  if (!sel) return;
  sel.innerHTML = '<option value="">Sem cliente</option>' + customers.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
  const pending = localStorage.getItem('pendingSaleCustomer');
  if (pending) { sel.value = pending; saleCustomerId = Number(pending); }
}

async function loadAllCustomers() {
  const res = await apiFetch(`${API}/api/customers`); allCustomers = await res.json();
  filterCustomersForSelect(); renderSearchSuggestions();
  const pendingOS = localStorage.getItem('pendingOSCustomer');
  if (pendingOS) {
    const c = allCustomers.find(x => x.id === Number(pendingOS));
    if (c) { document.getElementById('os-customer').value = c.id; document.getElementById('os-customer-search').value = c.name; }
  }
}
function filterCustomersForSelect() {
  const q = (document.getElementById('os-customer-search').value || '').toLowerCase();
  const box = document.getElementById('os-customer-suggestions');
  const filtered = allCustomers.filter(c => c.name.toLowerCase().includes(q));
  if (!q) { box.classList.remove('show'); box.innerHTML = ''; return; }
  box.innerHTML = filtered.map(c => `<div onclick="selectCustomer(${c.id}, '${c.name.replace(/'/g, "\\'")}')">${c.name}${c.phone ? ' — ' + c.phone : ''}</div>`).join('');
  box.classList.add('show');
}
function selectCustomer(id, name) { document.getElementById('os-customer').value = id; document.getElementById('os-customer-search').value = name; document.getElementById('os-customer-suggestions').classList.remove('show'); }
function renderSearchSuggestions() {
  const q = (document.getElementById('os-search').value || '').toLowerCase();
  const box = document.getElementById('os-search-suggestions');
  const filtered = allCustomers.filter(c => c.name.toLowerCase().includes(q));
  if (!q) { box.classList.remove('show'); box.innerHTML = ''; return; }
  box.innerHTML = filtered.map(c => `<div onclick="selectSearchCustomer('${c.name.replace(/'/g, "\\'")}')">${c.name}${c.phone ? ' — ' + c.phone : ''}</div>`).join('');
  box.classList.add('show');
}
function selectSearchCustomer(name) { document.getElementById('os-search').value = name; document.getElementById('os-search-suggestions').classList.remove('show'); loadServiceOrders(); }

async function loadServiceOrders() {
  const q = (document.getElementById('os-search').value || '').trim();
  const url = q ? `${API}/api/service-orders?q=${encodeURIComponent(q)}` : `${API}/api/service-orders`;
  const res = await apiFetch(url); const orders = await res.json();
  document.getElementById('os-table').innerHTML = orders.map(o => `
    <tr>
      <td>#${o.orderNumber}</td>
      <td>${o.customer ? o.customer.name : '—'}</td>
      <td>${o.deviceModel}</td>
      <td>${o.reportedIssue}</td>
      <td>${o.status}</td>
      <td>${money(o.totalAmount)}</td>
      <td style="display:flex;gap:.4rem;flex-wrap:wrap;">
        ${o.status === 'ABERTA' ? `<button class="btn btn-success btn-sm" onclick="openOsPayment(${o.id}, ${o.totalAmount}, '${o.customer ? o.customer.name.replace(/'/g, "\\'") : ''}', '${o.deviceModel.replace(/'/g, "\\'")}')">Finalizar</button>` : ''}
        <button class="btn btn-danger btn-sm" onclick="deleteServiceOrder(${o.id})">Excluir</button>
      </td>
    </tr>`).join('') || '<tr><td colspan="7" class="empty">Nenhuma OS</td></tr>';
}

function openOsPayment(id, total, customerName, device) {
  osPayment.id = id;
  osPayment.total = Number(total) || 0;
  osPayment.method = 'Dinheiro';
  document.getElementById('os-pay-info').textContent = `${customerName || 'Cliente'} — ${device || ''} (OS #${id})`;
  document.getElementById('os-pay-total').value = osPayment.total > 0 ? osPayment.total : '';
  document.getElementById('os-pay-error').textContent = '';
  document.querySelectorAll('#os-pay-methods button').forEach(b => b.classList.toggle('active', b.dataset.method === 'Dinheiro'));
  document.getElementById('os-payment-modal').classList.remove('hidden');
}
function closeOsPayment() { document.getElementById('os-payment-modal').classList.add('hidden'); }
function setOsPayment(btn) {
  document.querySelectorAll('#os-pay-methods button').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  osPayment.method = btn.dataset.method;
}
async function confirmFinishServiceOrder() {
  const total = Number(document.getElementById('os-pay-total').value) || 0;
  if (total <= 0) { document.getElementById('os-pay-error').textContent = 'Informe o valor da OS'; return; }
  const res = await apiFetch(`${API}/api/service-orders/${osPayment.id}/finish`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paymentMethod: osPayment.method, totalAmount: total })
  });
  const data = await res.json();
  if (!res.ok) { document.getElementById('os-pay-error').textContent = data.error || 'Erro ao finalizar OS'; return; }
  closeOsPayment();
  alert(`✅ OS finalizada!\nVenda gerada: #${data.sale.id}\nTotal: ${money(data.sale.totalAmount)}`);
  loadServiceOrders(); loadSales();
}

async function createServiceOrder() {
  const customerId = Number(document.getElementById('os-customer').value);
  const body = { customerId, deviceModel: document.getElementById('os-device').value.trim(), reportedIssue: document.getElementById('os-issue').value.trim() };
  if (!body.customerId || !body.deviceModel || !body.reportedIssue) return alert('Selecione o cliente, informe o aparelho e o defeito');
  const res = await apiFetch(`${API}/api/service-orders`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) return alert('Erro ao abrir OS');
  ['os-device', 'os-issue'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('os-customer-search').value = ''; document.getElementById('os-customer').value = '';
  localStorage.removeItem('pendingOSCustomer');
  loadServiceOrders();
}
async function deleteServiceOrder(id) { if (!confirm('Excluir esta OS?')) return; await apiFetch(`${API}/api/service-orders/${id}`, { method: 'DELETE' }); loadServiceOrders(); }

async function loadCash() {
  const res = await apiFetch(`${API}/api/cash/current`); const session = await res.json();
  const statusEl = document.getElementById('cash-status'), actionsEl = document.getElementById('cash-actions');
  if (session) {
    const sumRes = await apiFetch(`${API}/api/cash/summary`); const summary = await sumRes.json();
    statusEl.innerHTML = `
      <div class="cash-top"><span class="cash-status-pill open">● Caixa Aberto</span><span class="cash-opened-at">Aberto em ${new Date(session.openedAt).toLocaleString('pt-BR')}</span></div>
      <div class="cash-strip">
        <div class="cash-strip-item"><div class="lbl">Abertura</div><div class="val primary">${money(summary.openingAmount)}</div></div>
        <div class="cash-strip-item"><div class="lbl">Dinheiro</div><div class="val success">${money(summary.vendasDinheiro)}</div></div>
        <div class="cash-strip-item"><div class="lbl">PIX</div><div class="val success">${money(summary.vendasPix)}</div></div>
        <div class="cash-strip-item"><div class="lbl">Cartão</div><div class="val success">${money(summary.vendasCartao)}</div></div>
        <div class="cash-strip-item"><div class="lbl">Vendas totais</div><div class="val success">${money(summary.vendasTotal)}</div></div>
        <div class="cash-strip-item"><div class="lbl">Custo das vendas</div><div class="val warning">${money(summary.custoVendas)}</div></div>
        <div class="cash-strip-item"><div class="lbl">Lucro bruto</div><div class="val success">${money(summary.lucroBruto)}</div></div>
        <div class="cash-strip-item"><div class="lbl">Compras (fornecedores)</div><div class="val warning">${money(summary.compras)}</div></div>
        <div class="cash-strip-item"><div class="lbl">Entradas</div><div class="val success">${money(summary.entradas)}</div></div>
        <div class="cash-strip-item"><div class="lbl">Retiradas</div><div class="val warning">${money(summary.retiradas)}</div></div>
        <div class="cash-strip-item"><div class="lbl">Resultado final</div><div class="val primary">${money(summary.resultado)}</div></div>
      </div>`;
    actionsEl.innerHTML = `
      <div class="cash-row">
        <div class="cash-action-card"><h3>Movimentação</h3>
          <div class="cash-inline">
            <div class="f"><label>Tipo</label><select id="cash-mov-type"><option value="ENTRADA">Entrada</option><option value="RETIRADA">Retirada</option></select></div>
            <div class="f"><label>Valor (R$)</label><input id="cash-mov-amount" type="number" step="0.01" /></div>
            <div class="f"><label>Motivo</label><input id="cash-mov-desc" /></div>
            <button class="btn btn-primary" onclick="addCashMovement()">Registrar</button>
          </div>
        </div>
        <div class="cash-close-highlight"><h3>Fechar caixa</h3>
          <p style="color:var(--muted);font-size:.8rem;margin-bottom:.5rem;">Conferência do total recebido.</p>
          <div class="cash-inline">
            <div class="f"><label>Valor contado (R$)</label><input id="cash-close-amount" type="number" step="0.01" value="${summary.esperado}" /></div>
            <button class="btn btn-danger" onclick="closeCash()">Fechar Caixa</button>
          </div>
        </div>
      </div>`;
  } else {
    statusEl.innerHTML = `<div class="cash-top"><span class="cash-status-pill closed">● Caixa Fechado</span></div><p class="cash-empty-note">Nenhum caixa aberto no momento.</p>`;
    actionsEl.innerHTML = `<div class="cash-action-card" style="max-width:460px;"><h3>Abrir caixa</h3>
      <div class="cash-inline"><div class="f"><label>Valor inicial (R$)</label><input id="cash-open-amount" type="number" step="0.01" /></div><button class="btn btn-success" onclick="openCash()">Abrir Caixa</button></div></div>`;
  }
  const histRes = await apiFetch(`${API}/api/cash/history`); const history = await histRes.json();
  document.getElementById('cash-history').innerHTML = history.map(h => `
    <tr><td>#${h.id}</td><td>${new Date(h.openedAt).toLocaleString('pt-BR')}</td><td>${h.closedAt ? new Date(h.closedAt).toLocaleString('pt-BR') : '—'}</td>
    <td>${money(h.openingAmount)}</td><td>${h.closingAmount != null ? money(h.closingAmount) : '—'}</td>
    <td>${h.status === 'ABERTA' ? '<span class="badge badge-product">Aberto</span>' : '<span class="badge badge-low">Fechado</span>'}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">Nenhum registro</td></tr>';
}
async function openCash() {
  const openingAmount = Number(document.getElementById('cash-open-amount').value) || 0;
  const res = await apiFetch(`${API}/api/cash/open`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ openingAmount }) });
  if (!res.ok) return alert('Erro ao abrir caixa');
  loadCash();
}
async function addCashMovement() {
  const type = document.getElementById('cash-mov-type').value;
  const amount = Number(document.getElementById('cash-mov-amount').value) || 0;
  const description = document.getElementById('cash-mov-desc').value.trim();
  if (amount <= 0) return alert('Informe o valor');
  const res = await apiFetch(`${API}/api/cash/movement`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type, amount, description }) });
  if (!res.ok) return alert('Erro ao registrar movimentação');
  loadCash();
}
async function closeCash() {
  const closingAmount = Number(document.getElementById('cash-close-amount').value) || 0;
  const res = await apiFetch(`${API}/api/cash/close`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ closingAmount }) });
  const data = await res.json();
  if (!res.ok) return alert(data.error || 'Erro ao fechar caixa');
  const diff = data.difference;
  const diffMsg = diff === 0 ? 'Caixa bateu certinho!' : diff > 0 ? `Sobrou ${money(diff)} no caixa` : `Faltou ${money(Math.abs(diff))} no caixa`;
  alert(`Caixa fechado!\n\nDinheiro: ${money(data.vendasDinheiro)}\nPIX: ${money(data.vendasPix)}\nCartão: ${money(data.vendasCartao)}\nVendas totais: ${money(data.vendasTotal)}\nCusto das vendas: ${money(data.custoVendas)}\nLucro bruto: ${money(data.lucroBruto)}\nCompras fornecedores: ${money(data.compras)}\nEntradas: ${money(data.entradas)}\nRetiradas: ${money(data.retiradas)}\nResultado final: ${money(data.resultado)}\nEsperado: ${money(data.expected)}\nContado: ${money(data.closingAmount)}\n\n${diffMsg}`);
  loadCash();
}

async function loadReport() {
  const params = new URLSearchParams();
  const s = document.getElementById('r-start').value, e = document.getElementById('r-end').value;
  if (s) params.set('start', s); if (e) params.set('end', e);

  const [salesRes, closingRes] = await Promise.all([
    apiFetch(`${API}/api/reports/sales?${params}`),
    apiFetch(`${API}/api/reports/closing?${params}`),
  ]);
  const d = await salesRes.json();
  const c = await closingRes.json();

  document.getElementById('r-total').textContent = money(d.totalSales);
  document.getElementById('r-cost').textContent = money(d.totalCost);
  document.getElementById('r-profit').textContent = money(d.grossProfit);
  document.getElementById('r-count').textContent = d.salesCount;

  document.getElementById('f-entradas').textContent = money(c.entradas);
  document.getElementById('f-saidas').textContent = money(c.saidas);
  document.getElementById('f-resultado').textContent = money(c.resultado);

  document.getElementById('f-vendas').innerHTML = (c.vendas || []).map(v => `
    <tr>
      <td>#${v.id}</td>
      <td>${new Date(v.data).toLocaleString('pt-BR')}</td>
      <td>${v.cliente || '—'}</td>
      <td>${v.itens || '—'}</td>
      <td>${v.pagamento || '—'}</td>
      <td>${money(v.total)}</td>
    </tr>`).join('') || '<tr><td colspan="6" class="empty">Nenhuma venda no período</td></tr>';

  document.getElementById('f-compras').innerHTML = (c.compras || []).map(v => `
    <tr>
      <td>${new Date(v.data).toLocaleString('pt-BR')}</td>
      <td>${v.fornecedor}</td>
      <td>${v.produto}</td>
      <td>${v.quantidade}</td>
      <td>${money(v.custoUnit)}</td>
      <td>${money(v.total)}</td>
    </tr>`).join('') || '<tr><td colspan="6" class="empty">Nenhuma compra no período</td></tr>';
}

const urlTab = new URLSearchParams(window.location.search).get('tab');
showTab(urlTab || 'dashboard');