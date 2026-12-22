const API = '';
const money = n => 'R$ ' + Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const params = new URLSearchParams(window.location.search);
const customerId = Number(params.get('id'));

if (!localStorage.getItem('token')) window.location.href = '/login';

function authHeaders(extra = {}) {
    return { 'Authorization': `Bearer ${localStorage.getItem('token')}`, ...extra };
}
async function apiFetch(url, options = {}) {
    const res = await fetch(url, { ...options, headers: authHeaders(options.headers || {}) });
    if (res.status === 401) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/login';
        throw new Error('Não autorizado');
    }
    return res;
}

const currentUser = JSON.parse(localStorage.getItem('user') || 'null');
if (currentUser) {
    const el = document.getElementById('user-name');
    if (el) el.textContent = currentUser.username;
}

async function loadCustomer() {
    if (!customerId) {
        document.getElementById('c-name').textContent = 'Cliente não informado';
        return;
    }
    const res = await apiFetch(`${API}/api/customers/${customerId}`);
    const c = await res.json();
    if (!res.ok) {
        document.getElementById('c-name').textContent = c.error || 'Erro ao carregar cliente';
        return;
    }

    document.getElementById('c-name').textContent = c.name;
    document.getElementById('c-info').innerHTML =
        `CPF: ${c.cpf || '—'} · Telefone: ${c.phone || '—'} · Endereço: ${c.address || '—'}`;

    // OS
    const orders = c.serviceOrders || [];
    document.getElementById('c-os').innerHTML = orders.length
        ? orders.map(o => `
      <div class="card" style="padding:1rem;margin-bottom:.75rem;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.5rem;">
          <strong>#${o.orderNumber} — ${o.deviceModel}</strong>
          <span class="badge ${o.status === 'ABERTA' ? 'badge-service' : 'badge-product'}">${o.status}</span>
        </div>
        <div style="font-size:.85rem;color:var(--muted);margin-top:.4rem;">Defeito: ${o.reportedIssue}</div>
        <div style="font-size:.85rem;margin-top:.4rem;">
          Total: <strong>${money(o.totalAmount)}</strong> · ${new Date(o.createdAt).toLocaleString('pt-BR')}
        </div>
      </div>`).join('')
        : '<p style="color:var(--muted);font-size:.85rem;">Nenhuma OS registrada.</p>';

    // Vendas
    const sales = c.sales || [];
    document.getElementById('c-sales').innerHTML = sales.length
        ? sales.map(s => `
      <div class="card" style="padding:1rem;margin-bottom:.75rem;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.5rem;">
          <strong>Venda #${s.id}</strong>
          <span class="badge badge-product">${s.paymentMethod || '—'}</span>
        </div>
        <div style="font-size:.85rem;color:var(--muted);margin-top:.4rem;">
          ${s.items.map(i => `${i.product.name} x${i.quantity}`).join(', ')}
        </div>
        <div style="font-size:.85rem;margin-top:.4rem;">
          Total: <strong>${money(s.totalAmount)}</strong> · ${new Date(s.createdAt).toLocaleString('pt-BR')}
        </div>
      </div>`).join('')
        : '<p style="color:var(--muted);font-size:.85rem;">Nenhuma venda registrada.</p>';
}

function newSaleForCustomer() {
    localStorage.setItem('pendingSaleCustomer', customerId);
    window.location.href = '/?tab=pdv';
}

function newOSForCustomer() {
    localStorage.setItem('pendingOSCustomer', customerId);
    window.location.href = '/?tab=serviceOrders';
}

loadCustomer();