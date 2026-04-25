async function api(path, method = 'GET', body = null) {
    const opts = { method, headers: { 'Content-Type': 'application/json' } };
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(`/api${path}`, opts);
    
    const contentType = res.headers.get("content-type");
    if (contentType && contentType.indexOf("application/json") !== -1) {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP error! status: ${res.status}`);
        return data;
    } else {
        const text = await res.text();
        if (!res.ok) throw new Error(text || `HTTP error! status: ${res.status}`);
        return text;
    }
}

let currentPortfolioId = null;
let usdRate = 1200; // Default fallback

async function fetchUSDRate() {
    try {
        const res = await fetch('https://dolarapi.com/v1/dolares/blue');
        const data = await res.json();
        usdRate = data.venta;
        const arsInput = document.getElementById('contribution-ars');
        if (arsInput) arsInput.placeholder = `USD @ $${usdRate.toLocaleString()}`;
        
        // Show rate in the badge
        const badge = document.getElementById('usd-rate-badge');
        const rateVal = document.getElementById('current-usd-rate-val');
        if (badge && rateVal) {
            rateVal.textContent = usdRate.toLocaleString('es-ES', {minimumFractionDigits: 2});
            badge.style.display = 'block';
        }
    } catch (e) {
        console.error("Error fetching USD rate:", e);
    }
}

async function init() {
    await fetchUSDRate();
    await loadPortfolios();
    await loadExchanges();
    await loadAssets();
    
    // Auto select first portfolio if exists
    const selector = document.getElementById('portfolio-selector');
    if (selector.options.length > 1) {
        selector.selectedIndex = 1;
        await loadPortfolioData();
    }

    // Default today's date for operations
    const dateInput = document.getElementById('op-date');
    if (dateInput) dateInput.valueAsDate = new Date();
}

async function loadPortfolios() {
    const portfolios = await api('/portfolios');
    const selector = document.getElementById('portfolio-selector');
    const configSelector = document.getElementById('config-portfolio-selector');
    const list = document.getElementById('portfolios-list');
    
    selector.innerHTML = '<option value="">Seleccionar Portafolio</option>';
    configSelector.innerHTML = '<option value="">Seleccionar Portafolio</option>';
    const reportSelector = document.getElementById('report-portfolio-selector');
    if (reportSelector) reportSelector.innerHTML = '<option value="">Seleccionar Portafolio</option>';
    list.innerHTML = '';

    portfolios.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.ID;
        opt.textContent = p.name;
        selector.appendChild(opt);
        configSelector.appendChild(opt.cloneNode(true));
        if (reportSelector) reportSelector.appendChild(opt.cloneNode(true));

        list.innerHTML += `
            <div class="list-item">
                <span>${p.name}</span>
                <button onclick="deletePortfolio(${p.ID})" style="width: auto; padding: 0.25rem 0.5rem; background: var(--danger);">Eliminar</button>
            </div>
        `;
    });
}

async function loadExchanges() {
    const exchanges = await api('/exchanges');
    const list = document.getElementById('exchanges-list');
    const opSelect = document.getElementById('op-exchange');
    const configSelect = document.getElementById('config-exchange-selector');
    const filterSelect = document.getElementById('filter-exchange');
    
    list.innerHTML = '';
    opSelect.innerHTML = '';
    configSelect.innerHTML = '<option value="">Exchange</option>';
    if (filterSelect) filterSelect.innerHTML = '<option value="">Todos</option>';
    
    // Global storage of exchanges for editing helper
    window._exchanges = exchanges;

    exchanges.forEach(e => {
        list.innerHTML += `
            <div class="list-item" style="flex-direction: column; gap: 0.5rem; align-items: stretch;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <span style="font-weight: 600;">${e.name}</span>
                    <div style="display: flex; gap: 0.5rem;">
                        <button onclick="editExchangeUI(${e.ID})" style="width: auto; padding: 0.25rem 0.5rem; background: var(--primary);">Editar</button>
                        <button onclick="deleteExchange(${e.ID})" style="width: auto; padding: 0.25rem 0.5rem; background: var(--danger);">Eliminar</button>
                    </div>
                </div>
                ${e.observations ? `<div style="font-size: 0.75rem; color: var(--text-muted); padding-left: 0.25rem;">📝 ${e.observations}</div>` : ''}
            </div>
        `;
        opSelect.innerHTML += `<option value="${e.ID}">${e.name}</option>`;
        configSelect.innerHTML += `<option value="${e.ID}">${e.name}</option>`;
        if (filterSelect) filterSelect.innerHTML += `<option value="${e.ID}">${e.name}</option>`;
    });
}

async function loadAssets() {
    const assets = await api('/assets');
    const list = document.getElementById('assets-list');
    const opSelect = document.getElementById('op-asset');
    const configSelect = document.getElementById('config-asset-selector');
    
    list.innerHTML = '';
    opSelect.innerHTML = '';
    configSelect.innerHTML = '<option value="">Seleccionar Activo</option>';

    assets.forEach(a => {
        list.innerHTML += `
            <div class="list-item">
                <span>${a.symbol} (${a.type})</span>
                <button onclick="deleteAsset(${a.ID})" style="width: auto; padding: 0.25rem 0.5rem; background: var(--danger);">Eliminar</button>
            </div>
        `;
        opSelect.innerHTML += `<option value="${a.ID}">${a.symbol}</option>`;
        configSelect.innerHTML += `<option value="${a.ID}">${a.symbol}</option>`;
    });
}

async function showTab(tab) {
    document.querySelectorAll('.tab-content').forEach(t => t.style.display = 'none');
    const targetTab = document.getElementById(`tab-${tab}`);
    if (targetTab) targetTab.style.display = 'block';
    
    // Clear all actives
    document.querySelectorAll('nav a, .nav-dropdown-trigger').forEach(el => el.classList.remove('active'));
    
    // Mark link active
    const activeLink = document.getElementById(`nav-${tab}`);
    if (activeLink) {
        activeLink.classList.add('active');
        
        // Find if it's inside a dropdown and highlight parent
        const dropdown = activeLink.closest('.nav-dropdown');
        if (dropdown) {
            const parentTrigger = dropdown.previousElementSibling;
            if (parentTrigger && parentTrigger.classList.contains('nav-dropdown-trigger')) {
                parentTrigger.classList.add('active');
            }
        }
    }

    if (tab === 'simulation') {
        loadSimulationData();
    }
}

async function loadPortfolioData() {
    currentPortfolioId = document.getElementById('portfolio-selector').value;
    if (!currentPortfolioId) return;

    // Load Metrics
    const metrics = await api(`/metrics/${currentPortfolioId}`);
    document.getElementById('metrics-invested').textContent = `$${metrics.total_invested.toLocaleString()}`;
    document.getElementById('metrics-value').textContent = `$${metrics.total_market_value.toLocaleString()}`;
    
    const profitEl = document.getElementById('metrics-profit');
    profitEl.textContent = `$${metrics.total_profit.toLocaleString()}`;
    profitEl.className = 'metric-value ' + (metrics.total_profit >= 0 ? 'positive' : 'negative');

    // Load Rebalance Analysis
    const rebalanceList = document.getElementById('rebalance-analysis-list');
    rebalanceList.innerHTML = `
        <div class="list-item rebalance-grid" style="font-weight: 800; border-bottom: 2px solid var(--primary)">
            <span>Activo / Exchange</span>
            <span style="text-align: right">Objetivo %</span>
            <span style="text-align: right">Real %</span>
            <span style="text-align: right">Desvío %</span>
        </div>
    `;
    metrics.assets.forEach(a => {
        rebalanceList.innerHTML += `
            <div class="list-item rebalance-grid">
                <div>
                    <span style="font-weight: 600">${a.symbol}</span>
                    <div style="font-size: 0.75rem; color: var(--text-muted)">${a.exchange}</div>
                </div>
                <span style="font-weight: 600; text-align: right">${a.target_weight.toFixed(2)}%</span>
                <span style="text-align: right">${a.actual_weight.toFixed(2)}%</span>
                <span class="${a.difference >= 0 ? 'positive' : 'negative'}" style="font-weight: 800; text-align: right">
                    ${a.difference >= 0 ? '+' : ''}${a.difference.toFixed(2)}%
                </span>
            </div>
        `;
    });

    // Load Performance breakdown
    const list = document.getElementById('portfolio-assets-list');
    list.innerHTML = `
        <div class="list-item performance-grid" style="font-weight: 800; border-bottom: 2px solid var(--primary)">
            <span>Activo / Exchange</span>
            <span style="text-align: right">Cantidad</span>
            <span style="text-align: right">Invertido</span>
            <span style="text-align: right">Valor</span>
            <span style="text-align: right">P/L</span>
        </div>
    `;
    metrics.assets.forEach(a => {
        list.innerHTML += `
            <div class="list-item performance-grid">
                <div>
                    <span style="font-weight: 600">${a.symbol}</span>
                    <div style="font-size: 0.75rem; color: var(--text-muted)">${a.exchange}</div>
                </div>
                <span style="text-align: right">${a.quantity.toFixed(4)}</span>
                <span style="text-align: right">$${a.invested.toLocaleString('es-ES', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                <span style="text-align: right">$${a.market_value.toLocaleString('es-ES', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                <span class="${a.profit >= 0 ? 'positive' : 'negative'}" style="text-align: right">$${a.profit.toLocaleString('es-ES', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
            </div>
        `;
    });

    loadOperations();
    updateOpExchanges();
}

async function loadOperations() {
    if (!currentPortfolioId) return;
    const ops = await api('/operations');
    
    // Get filter values
    const assetFilter = document.getElementById('filter-asset').value.toLowerCase();
    const exchangeFilter = document.getElementById('filter-exchange').value;
    const dateFrom = document.getElementById('filter-date-from').value;
    const dateTo = document.getElementById('filter-date-to').value;

    let filtered = ops.filter(o => o.portfolio_id == currentPortfolioId);

    // Apply filters
    if (assetFilter) {
        filtered = filtered.filter(o => 
            o.asset.symbol.toLowerCase().includes(assetFilter) || 
            o.asset.name.toLowerCase().includes(assetFilter)
        );
    }
    if (exchangeFilter) {
        filtered = filtered.filter(o => o.exchange_id == exchangeFilter);
    }
    if (dateFrom) {
        const fromDate = new Date(dateFrom + 'T00:00:00Z');
        filtered = filtered.filter(o => new Date(o.date) >= fromDate);
    }
    if (dateTo) {
        const toDate = new Date(dateTo + 'T23:59:59Z');
        filtered = filtered.filter(o => new Date(o.date) <= toDate);
    }

    const list = document.getElementById('operations-list');
    list.innerHTML = `
        <div class="list-item operations-grid" style="font-weight: 800; border-bottom: 2px solid var(--primary); padding-bottom: 0.5rem; margin-bottom: 0.5rem;">
            <span>Fecha</span>
            <span>Activo</span>
            <span>Exchange</span>
            <span>Tipo</span>
            <span style="text-align: right">Cantidad</span>
            <span style="text-align: right">Total USD</span>
            <span style="text-align: right">Acción</span>
        </div>
    `;

    filtered.sort((a, b) => new Date(b.date) - new Date(a.date)).forEach(o => {
        const dateStr = new Date(o.date).toLocaleDateString(undefined, { timeZone: 'UTC' });
        const total = (o.quantity * o.price).toLocaleString('es-ES', {minimumFractionDigits: 2, maximumFractionDigits: 2});
        
        list.innerHTML += `
            <div class="list-item operations-grid">
                <span style="color: var(--text-muted)">${dateStr}</span>
                <span style="font-weight: 600">${o.asset.symbol}</span>
                <span>${o.exchange.name}</span>
                <span class="${o.type === 'Buy' ? 'positive' : 'negative'}" style="font-weight: 700">
                    ${o.type === 'Buy' ? 'Compra' : 'Venta'}
                </span>
                <span style="text-align: right">${o.quantity.toFixed(4)}</span>
                <span style="text-align: right; font-weight: 600">$${total}</span>
                <div style="text-align: right">
                    <button onclick="deleteOperation(${o.ID})" style="width: auto; padding: 0.25rem 0.5rem; background: var(--danger); font-size: 0.75rem;">Eliminar</button>
                </div>
            </div>
        `;
    });
}

async function addExchange() {
    const name = document.getElementById('new-exchange-name').value;
    const observations = document.getElementById('new-exchange-observations').value;
    if (!name) return;
    await api('/exchanges', 'POST', { name, observations });
    document.getElementById('new-exchange-name').value = '';
    document.getElementById('new-exchange-observations').value = '';
    loadExchanges();
}

function editExchangeUI(id) {
    const exchange = window._exchanges.find(e => e.ID === id);
    if (!exchange) return;

    document.getElementById('edit-exchange-id').value = exchange.ID;
    document.getElementById('edit-exchange-name').value = exchange.name;
    document.getElementById('edit-exchange-observations').value = exchange.observations || '';
    
    document.getElementById('edit-exchange-container').style.display = 'block';
    window.scrollTo({ top: document.getElementById('edit-exchange-container').offsetTop - 100, behavior: 'smooth' });
}

function cancelExchangeEdit() {
    document.getElementById('edit-exchange-container').style.display = 'none';
}

async function saveExchangeEdit() {
    const id = document.getElementById('edit-exchange-id').value;
    const name = document.getElementById('edit-exchange-name').value;
    const observations = document.getElementById('edit-exchange-observations').value;

    if (!name) return alert('El nombre es obligatorio');

    await api(`/exchanges/${id}`, 'PUT', { name, observations });
    cancelExchangeEdit();
    loadExchanges();
}

async function addAsset() {
    const symbol = document.getElementById('new-asset-symbol').value;
    const name = document.getElementById('new-asset-name').value;
    const type = document.getElementById('new-asset-type').value;
    if (!symbol) return;
    await api('/assets', 'POST', { symbol, name, type });
    document.getElementById('new-asset-symbol').value = '';
    document.getElementById('new-asset-name').value = '';
    loadAssets();
}

async function addPortfolio() {
    const name = document.getElementById('new-portfolio-name').value;
    if (!name) return;
    // For simplicity, create without assets initially
    // Real app would need a way to add assets with weights
    const p = await api('/portfolios', 'POST', { name });
    document.getElementById('new-portfolio-name').value = '';
    loadPortfolios();
}

async function saveOperation() {
    if (!currentPortfolioId) return alert('Selecciona un portafolio primero');
    const asset_id = parseInt(document.getElementById('op-asset').value);
    const exchange_id = parseInt(document.getElementById('op-exchange').value);
    const type = document.getElementById('op-type').value;
    const quantity = parseFloat(document.getElementById('op-quantity').value);
    const price = parseFloat(document.getElementById('op-price').value);
    const date = document.getElementById('op-date').value;
    
    // Use mid-day to avoid TZ shifts or just keep it simple with UTC midnight
    const finalDate = date ? new Date(date + 'T12:00:00Z').toISOString() : new Date().toISOString();

    const res = await api('/operations', 'POST', {
        portfolio_id: parseInt(currentPortfolioId),
        asset_id,
        exchange_id,
        type,
        quantity,
        price,
        date: finalDate
    });

    if (res.error) {
        alert(res.error);
    } else {
        // Clear inputs
        document.getElementById('op-quantity').value = '';
        document.getElementById('op-price').value = '';
        
        // Refresh data (including operations history) without changing tabs
        loadPortfolioData();
    }
}

async function updateOpExchanges() {
    const assetId = document.getElementById('op-asset').value;
    const portfolioId = document.getElementById('portfolio-selector').value;
    const opExSelect = document.getElementById('op-exchange');
    
    if (!assetId || !portfolioId) {
        opExSelect.innerHTML = '<option value="">Seleccionar Activo Primero</option>';
        return;
    }

    const portfolios = await api('/portfolios');
    const p = portfolios.find(x => x.ID == portfolioId);
    if (!p) return;

    // Filter exchanges configured for this asset in the current portfolio
    const validConfigs = p.assets.filter(a => a.asset_id == assetId);
    
    if (validConfigs.length === 0) {
        opExSelect.innerHTML = '<option value="">Activo no configurado en Portafolio</option>';
        return;
    }

    opExSelect.innerHTML = '<option value="">Seleccionar Exchange</option>';
    validConfigs.forEach(c => {
        opExSelect.innerHTML += `<option value="${c.exchange.ID}">${c.exchange.name}</option>`;
    });
}

// CRUD Delete actions
async function calculateContribution() {
    if (!currentPortfolioId) return alert('Selecciona un portafolio primero');
    const amount = parseFloat(document.getElementById('contribution-amount').value);
    if (!amount) return;

    const results = await api('/calculate-contribution', 'POST', {
        portfolio_id: parseInt(currentPortfolioId),
        amount
    });

    // Sort results by exchange_name first, then by symbol
    results.sort((a, b) => {
        if (a.exchange_name !== b.exchange_name) {
            return a.exchange_name.localeCompare(b.exchange_name);
        }
        return a.symbol.localeCompare(b.symbol);
    });

    const container = document.getElementById('contribution-results');
    container.innerHTML = '<h4>Distribución Sugerida por Activo:</h4>';
    
    // Detailed list by asset
    results.forEach(r => {
        const amountARS = r.amount_usd * usdRate;
        container.innerHTML += `
            <div class="list-item" style="align-items: center;">
                <div>
                    <span>Comprar <strong>${r.symbol}</strong> en <strong>${r.exchange_name}</strong>:</span>
                </div>
                <div style="text-align: right;">
                    <div style="font-weight: 800; color: var(--text-main);">$${r.amount_usd.toLocaleString('es-ES', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</div>
                    <div class="positive" style="font-size: 0.875rem; font-weight: 600; margin-top: 0.2rem;">ARS ${amountARS.toLocaleString('es-ES', {maximumFractionDigits: 0})}</div>
                </div>
            </div>
        `;
    });

    // Calculate totals per exchange
    const totalsByExchange = {};
    results.forEach(r => {
        if (!totalsByExchange[r.exchange_name]) {
            totalsByExchange[r.exchange_name] = 0;
        }
        totalsByExchange[r.exchange_name] += r.amount_usd;
    });

    // Display totals per exchange
    if (Object.keys(totalsByExchange).length > 0) {
        container.innerHTML += '<h4 style="margin-top: 2rem; margin-bottom: 1rem;">Totales por Exchange:</h4>';
        container.innerHTML += '<div class="grid" style="grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 1rem;">';
        
        Object.entries(totalsByExchange).forEach(([exchange, total]) => {
            const totalARS = total * usdRate;
            container.innerHTML += `
                <div class="card" style="padding: 1.25rem; background: rgba(99, 102, 241, 0.1); border-radius: 1rem; border: 1px solid var(--primary);">
                    <div style="font-size: 1rem; color: var(--primary); margin-bottom: 0.75rem; font-weight: 800; border-bottom: 1px solid var(--border); padding-bottom: 0.5rem;">${exchange}</div>
                    <div style="display: flex; flex-direction: column; gap: 0.5rem;">
                        <div>
                            <div style="font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em;">Dólares (USD)</div>
                            <div style="font-size: 1.5rem; font-weight: 800; color: var(--text-main);">$ ${total.toLocaleString('es-ES', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</div>
                        </div>
                        <div style="margin-top: 0.25rem;">
                            <div style="font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em;">Pesos (ARS)</div>
                            <div style="font-size: 1.5rem; font-weight: 800; color: var(--success);">$ ${totalARS.toLocaleString('es-ES', {maximumFractionDigits: 0})}</div>
                        </div>
                    </div>
                </div>
            `;
        });
        
        container.innerHTML += '</div>';
    }
}

function updateARSQuantity() {
    const usd = parseFloat(document.getElementById('contribution-amount').value);
    const arsInput = document.getElementById('contribution-ars');
    if (!usd) {
        arsInput.value = '';
        return;
    }
    const ars = usd * usdRate;
    arsInput.value = `ARS ${ars.toLocaleString('es-ES', {maximumFractionDigits: 0})}`;
}

async function deleteExchange(id) {
    if (!confirm('¿Eliminar exchange?')) return;
    await api(`/exchanges/${id}`, 'DELETE');
    loadExchanges();
}

async function deleteAsset(id) {
    if (!confirm('¿Eliminar activo?')) return;
    await api(`/assets/${id}`, 'DELETE');
    loadAssets();
}

async function deletePortfolio(id) {
    if (!confirm('¿Eliminar portafolio?')) return;
    await api(`/portfolios/${id}`, 'DELETE');
    loadPortfolios();
}

// Composition Management
async function loadPortfolioComposition() {
    const portfolioId = document.getElementById('config-portfolio-selector').value;
    if (!portfolioId) {
        document.getElementById('composition-manager-list').innerHTML = '';
        return;
    }

    const portfolios = await api('/portfolios');
    const p = portfolios.find(x => x.ID == portfolioId);
    
    // Calculate total weight
    const totalWeight = p.assets ? p.assets.reduce((sum, pa) => sum + pa.weight, 0) : 0;
    const remainingWeight = Math.max(0, 100 - totalWeight);
    const weightEl = document.getElementById('composition-total-weight');
    
    weightEl.innerHTML = `
        ${totalWeight.toFixed(2)}% 
        <span style="font-size: 0.75rem; font-weight: 400; margin-left: 0.5rem; color: var(--text-muted)">
            (Restante: ${remainingWeight.toFixed(2)}%)
        </span>
    `;
    
    // Change color based on total
    const submitBtn = document.querySelector('button[onclick="addAssetToPortfolio()"]');
    if (totalWeight >= 100) {
        weightEl.style.color = totalWeight > 100.01 ? 'var(--danger)' : 'var(--success)';
        if (submitBtn) {
            submitBtn.title = "Ponderación completa (100%)";
            // We don't disable it because user might want to replace an existing one by weight
            // but the validation in addAssetToPortfolio will catch it.
        }
    } else {
        weightEl.style.color = 'var(--primary)';
        if (submitBtn) submitBtn.title = "";
    }

    const list = document.getElementById('composition-manager-list');
    list.innerHTML = '<h4>Activos Actuales:</h4>';
    
    if (!p.assets || p.assets.length === 0) {
        list.innerHTML += '<p style="color: var(--text-muted); font-size: 0.875rem; margin-top: 0.5rem;">Sin activos configurados.</p>';
        return;
    }

    p.assets.forEach(pa => {
        list.innerHTML += `
            <div class="list-item">
                <span><strong>${pa.asset.symbol}</strong> @ ${pa.exchange.name} - Peso: ${pa.weight}%</span>
                <button onclick="removeAssetFromPortfolio(${p.ID}, ${pa.asset_id}, ${pa.exchange_id})" style="width: auto; padding: 0.25rem 0.5rem; background: var(--danger);">Quitar</button>
            </div>
        `;
    });
}

async function addAssetToPortfolio() {
    const portfolioId = parseInt(document.getElementById('config-portfolio-selector').value);
    const assetId = parseInt(document.getElementById('config-asset-selector').value);
    const exchangeId = parseInt(document.getElementById('config-exchange-selector').value);
    const weight = parseFloat(document.getElementById('config-asset-weight').value);

    if (!portfolioId || !assetId || !exchangeId || isNaN(weight)) return alert('Completa todos los campos');

    // Validation: Total weight must not exceed 100%
    const portfolios = await api('/portfolios');
    const p = portfolios.find(x => x.ID == portfolioId);
    const currentTotal = p.assets ? p.assets.reduce((sum, pa) => sum + pa.weight, 0) : 0;
    
    if (currentTotal + weight > 100.001) { // Floating point leeway
        return alert(`La ponderación total no puede superar el 100%. Actual: ${currentTotal.toFixed(2)}%, Nuevo Total sería: ${(currentTotal + weight).toFixed(2)}%`);
    }

    const res = await api('/portfolio-assets', 'POST', {
        portfolio_id: portfolioId,
        asset_id: assetId,
        exchange_id: exchangeId,
        weight: weight
    });

    if (res.error) {
        alert(res.error);
    } else {
        document.getElementById('config-asset-weight').value = '';
        loadPortfolioComposition();
        loadPortfolioData();
    }
}

async function removeAssetFromPortfolio(pid, aid, eid) {
    await api(`/portfolio-assets/${pid}/${aid}/${eid}`, 'DELETE');
    loadPortfolioComposition();
    loadPortfolioData();
}

async function clearData() {
    if (!confirm('¿ESTÁS SEGURO? Esta acción borrará TODO: Activos, Exchanges, Portafolios y Operaciones.')) return;
    const res = await api('/wipe', 'POST');
    alert(res.message);
    window.location.reload();
}

async function deleteOperation(id) {
    if (!confirm('¿Eliminar esta operación?')) return;
    await api(`/operations/${id}`, 'DELETE');
    loadPortfolioData();
}

let simulationMetrics = null;

async function loadSimulationData() {
    if (!currentPortfolioId) return;
    const metrics = await api(`/metrics/${currentPortfolioId}`);
    
    // Group assets by AssetID for simulation (impact per asset, not per exchange)
    const grouped = {};
    metrics.assets.forEach(a => {
        if (!grouped[a.asset_id]) {
            grouped[a.asset_id] = {
                asset_id: a.asset_id,
                symbol: a.symbol,
                quantity: 0,
                invested: 0,
                market_value: 0,
                exchange: "Todos los Exchanges"
            };
        }
        grouped[a.asset_id].quantity += a.quantity;
        grouped[a.asset_id].invested += a.invested;
        grouped[a.asset_id].market_value += a.market_value;
    });

    simulationMetrics = {
        total_market_value: metrics.total_market_value,
        total_invested: metrics.total_invested,
        assets: Object.values(grouped).filter(a => a.quantity > 0)
    };
    
    renderSimulationCards();
}

function renderSimulationCards() {
    const list = document.getElementById('simulation-asset-list');
    list.innerHTML = '';
    
    document.getElementById('sim-current-total').textContent = `$${simulationMetrics.total_market_value.toLocaleString('es-ES', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
    
    updateSimulationTotals();

    simulationMetrics.assets.forEach((a, index) => {
        const currentPrice = a.quantity > 0 ? a.market_value / a.quantity : 0;
        if (a.quantity <= 0) return;

        if (a.simulated_price === undefined) a.simulated_price = currentPrice;

        const row = document.createElement('div');
        row.className = 'sim-asset-row';
        row.innerHTML = `
            <div>
                <div style="font-weight: 800; font-size: 1.1rem; color: var(--text-main);">${a.symbol}</div>
                <div style="font-size: 0.75rem; color: var(--text-muted)">${a.exchange} | Cant: ${a.quantity.toFixed(4)}</div>
            </div>
            <div>
                <div style="display: flex; justify-content: space-between; margin-bottom: 0.5rem;">
                    <span style="font-size: 0.875rem;">Variación: <span id="sim-perc-${index}" class="positive" style="font-weight: 700;">0%</span></span>
                    <span id="sim-new-price-${index}" style="font-weight: 600; color: var(--text-main);">$${currentPrice.toLocaleString('es-ES', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                </div>
                <input type="range" min="-100" max="500" value="0" step="1" 
                    oninput="updateAssetPrice(${index}, this.value, ${currentPrice})">
            </div>
            <div style="text-align: right;">
                <div style="font-size: 0.75rem; color: var(--text-muted)">Valor Simulado</div>
                <div style="font-weight: 800; font-size: 1.1rem;" id="sim-val-${index}">
                    $${(a.quantity * a.simulated_price).toLocaleString('es-ES', {minimumFractionDigits: 2})}
                </div>
            </div>
        `;
        list.appendChild(row);
    });
}

function updateAssetPrice(index, percent, basePrice) {
    const asset = simulationMetrics.assets[index];
    asset.simulated_price = basePrice * (1 + (percent / 100));
    
    const percEl = document.getElementById(`sim-perc-${index}`);
    percEl.textContent = (percent > 0 ? '+' : '') + percent + '%';
    percEl.className = percent >= 0 ? 'positive' : 'negative';

    const newPriceEl = document.getElementById(`sim-new-price-${index}`);
    newPriceEl.textContent = '$' + asset.simulated_price.toLocaleString('es-ES', {minimumFractionDigits: 2, maximumFractionDigits: 2});
    newPriceEl.className = percent >= 0 ? 'positive' : 'negative';
    
    document.getElementById(`sim-val-${index}`).textContent = `$${(asset.quantity * asset.simulated_price).toLocaleString('es-ES', {minimumFractionDigits: 2})}`;
    
    updateSimulationTotals();
}

function updateSimulationTotals() {
    let totalSimulated = 0;
    simulationMetrics.assets.forEach(a => {
        const price = a.simulated_price !== undefined ? a.simulated_price : (a.quantity > 0 ? a.market_value / a.quantity : 0);
        totalSimulated += a.quantity * price;
    });

    const currentTotal = simulationMetrics.total_market_value;
    const diff = totalSimulated - currentTotal;
    const diffPerc = currentTotal > 0 ? (diff / currentTotal) * 100 : 0;

    const simTotalEl = document.getElementById('sim-total');
    simTotalEl.textContent = `$${totalSimulated.toLocaleString('es-ES', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
    simTotalEl.className = 'metric-value ' + (diff >= 0 ? 'positive' : 'negative');

    const diffEl = document.getElementById('sim-total-diff');
    diffEl.textContent = (diff >= 0 ? '+' : '') + diffPerc.toFixed(2) + '%';
    diffEl.className = 'metric-value ' + (diff >= 0 ? 'positive' : 'negative');
}

init();

let reportChart = null;

async function generatePortfolioReport() {
    const portfolioId = currentPortfolioId || document.getElementById('portfolio-selector').value;
    const start = document.getElementById('report-date-from').value;
    const end = document.getElementById('report-date-to').value;
    const status = document.getElementById('report-status');

    if (!portfolioId) return alert('Selecciona un portafolio en la parte superior');
    if (!start || !end) return alert('Completa las fechas de inicio y fin');

    status.textContent = 'Calculando evolución y obteniendo precios históricos...';
    
    try {
        const url = `/report-data?id=${portfolioId}&start=${start}&end=${end}`;
        console.log("Fetching report data from:", url);
        const data = await api(url);
        
        if (!data || data.length === 0) {
            status.textContent = 'No hay datos suficientes para el rango seleccionado o no hay operaciones registradas.';
            return;
        }

        // Render chart in background (hidden canvas)
        renderReportChart(data);
        
        // Short delay to ensure chart is ready for capture
        setTimeout(() => {
            exportToPDF(data, portfolioId, start, end);
            status.textContent = 'Reporte PDF generado y descargado.';
        }, 800);

    } catch (e) {
        console.error("REPORT ERROR:", e);
        status.innerHTML = `<span style="color: var(--danger)">Error: ${e.message || 'No se pudo generar el reporte. Revisa la consola para más detalles.'}</span>`;
    }
}

function renderReportChart(data) {
    const canvas = document.getElementById('report-evolution-chart');
    const ctx = canvas.getContext('2d');
    
    if (reportChart) reportChart.destroy();
    
    reportChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: data.map(d => d.month),
            datasets: [{
                label: 'Valor del Portafolio (USD)',
                data: data.map(d => d.value),
                borderColor: '#6366f1',
                backgroundColor: 'rgba(99, 102, 241, 0.1)',
                borderWidth: 3,
                fill: true,
                tension: 0.4,
                pointBackgroundColor: '#fff',
                pointBorderColor: '#6366f1',
                pointRadius: 5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                y: {
                    beginAtZero: false,
                    grid: { color: 'rgba(255,255,255,0.05)' },
                    ticks: { color: '#94a3b8' }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: '#94a3b8' }
                }
            }
        }
    });
}

async function exportToPDF(data, portfolioId, start, end) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('p', 'mm', 'a4');
    
    const portfolios = await api('/portfolios');
    const pName = portfolios.find(p => p.ID == portfolioId)?.name || 'Portafolio';

    // Header Design
    doc.setFillColor(31, 41, 55); // Dark blue gray
    doc.rect(0, 0, 210, 40, 'F');
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(24);
    doc.setFont('helvetica', 'bold');
    doc.text('REPORTE DE EVOLUCIÓN', 15, 20);
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Generado por MiRetiro - ${new Date().toLocaleDateString()}`, 15, 30);

    // Params Section
    doc.setTextColor(31, 41, 55);
    doc.setFontSize(12);
    doc.text(`Portafolio: ${pName}`, 15, 55);
    doc.text(`Rango: ${start} hasta ${end}`, 15, 62);
    
    // Summary
    const initialVal = data[0].value;
    const finalVal = data[data.length - 1].value;
    const diff = finalVal - initialVal;
    const perc = initialVal > 0 ? (diff / initialVal) * 100 : 0;

    doc.setDrawColor(229, 231, 235);
    doc.line(15, 70, 195, 70);

    doc.setFontSize(14);
    doc.text('Resumen del Periodo', 15, 80);
    
    doc.setFontSize(10);
    doc.text(`Valor Inicial: $${initialVal.toLocaleString()}`, 15, 90);
    doc.text(`Valor Final: $${finalVal.toLocaleString()}`, 15, 97);
    
    doc.setFont('helvetica', 'bold');
    const metricColor = diff >= 0 ? [16, 185, 129] : [239, 68, 68];
    doc.setTextColor(...metricColor);
    doc.text(`Variación: ${diff >= 0 ? '+' : ''}$${diff.toLocaleString()} (${perc.toFixed(2)}%)`, 15, 105);

    // Chart
    const canvas = document.getElementById('report-evolution-chart');
    const chartImg = canvas.toDataURL('image/png', 1.0);
    doc.addImage(chartImg, 'PNG', 15, 120, 180, 80);

    // Table
    doc.setTextColor(0,0,0);
    const tableData = data.map(d => [d.month, `$${d.value.toLocaleString()}`]);
    
    doc.autoTable({
        startY: 210,
        head: [['Mes', 'Valor (USD)']],
        body: tableData,
        theme: 'striped',
        headStyles: { fillColor: [99, 102, 241] },
        styles: { fontSize: 9 }
    });

    doc.save(`Reporte_Evolucion_${pName}_${start}.pdf`);
}
