// API Configuration
const API_BASE = 'http://localhost:5000/api';

// Global State
const appState = {
    user: null,
    token: null,
    currentPage: 'dashboard',
    farmers: [],
    notifications: []
};

// Utility Functions
const utils = {
    showLoading: () => {
        document.getElementById('loading-overlay').style.display = 'flex';
    },
    
    hideLoading: () => {
        document.getElementById('loading-overlay').style.display = 'none';
    },
    
    showToast: (message, type = 'info') => {
        const toast = document.getElementById('toast');
        toast.textContent = message;
        toast.className = `toast ${type}`;
        toast.style.display = 'block';
        
        setTimeout(() => {
            toast.style.display = 'none';
        }, 4000);
    },
    
    formatDate: (dateString) => {
        if (!dateString) return 'N/A';
        const date = new Date(dateString);
        return date.toLocaleDateString('en-IN', { 
            year: 'numeric', 
            month: 'short', 
            day: 'numeric' 
        });
    },
    
    formatCurrency: (amount) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            maximumFractionDigits: 0
        }).format(amount);
    },
    
    debounce: (func, delay) => {
        let timeoutId;
        return (...args) => {
            clearTimeout(timeoutId);
            timeoutId = setTimeout(() => func(...args), delay);
        };
    }
};

// API Service
const api = {
    request: async (endpoint, options = {}) => {
        const defaultOptions = {
            headers: {
                'Content-Type': 'application/json',
                ...(appState.token && { Authorization: `Bearer ${appState.token}` })
            }
        };

        const config = { ...defaultOptions, ...options };
        if (config.body && typeof config.body === 'object') {
            config.body = JSON.stringify(config.body);
        }

        try {
            const response = await fetch(`${API_BASE}${endpoint}`, config);
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Request failed');
            }

            return data;
        } catch (error) {
            console.error('API Error:', error);
            throw error;
        }
    },

    // Auth
    login: (username, password) => 
        api.request('/auth/login', {
            method: 'POST',
            body: { username, password }
        }),

    register: (userData) => 
        api.request('/auth/register', {
            method: 'POST',
            body: userData
        }),

    getMe: () => api.request('/auth/me'),

    // Farmers
    getFarmers: (params = {}) => {
        const query = new URLSearchParams(params).toString();
        return api.request(`/farmers${query ? '?' + query : ''}`);
    },

    getFarmer: (id) => api.request(`/farmers/${id}`),
    
    createFarmer: (data) => api.request('/farmers', { method: 'POST', body: data }),
    
    updateFarmer: (id, data) => api.request(`/farmers/${id}`, { method: 'PUT', body: data }),
    
    deleteFarmer: (id) => api.request(`/farmers/${id}`, { method: 'DELETE' }),
    
    searchFarmers: (criteria) => api.request('/farmers/search/advanced', { method: 'POST', body: criteria }),

    // Banking
    getBankAccounts: (farmerId) => api.request(`/farmers/${farmerId}/banks`),
    
    createBankAccount: (data) => api.request('/banks', { method: 'POST', body: data }),
    
    processTransaction: (bankId, data) => 
        api.request(`/banks/${bankId}/transactions`, { method: 'POST', body: data }),

    // Crops
    getCrops: (farmerId) => api.request(`/farmers/${farmerId}/crops`),
    
    createCrop: (data) => api.request('/crops', { method: 'POST', body: data }),
    
    updateCropStatus: (cropId, data) => 
        api.request(`/crops/${cropId}/status`, { method: 'PATCH', body: data }),

    // Policies
    getPolicies: (farmerId) => api.request(`/farmers/${farmerId}/policies`),
    
    createPolicy: (data) => api.request('/policies', { method: 'POST', body: data }),
    
    updatePolicyStatus: (policyId, data) => 
        api.request(`/policies/${policyId}/status`, { method: 'PATCH', body: data }),
    
    checkEligibility: (data) => 
        api.request('/policies/check-eligibility', { method: 'POST', body: data }),

    // Taxes
    getTaxes: (farmerId) => api.request(`/farmers/${farmerId}/taxes`),
    
    createTax: (data) => api.request('/taxes', { method: 'POST', body: data }),
    
    payTax: (taxId, bankId) => 
        api.request(`/taxes/${taxId}/pay`, { method: 'POST', body: { bank_id: bankId } }),

    // Dashboard & Reports
    getDashboardStats: () => api.request('/dashboard/stats'),
    
    getStateStats: () => api.request('/reports/state-statistics'),
    
    getCropYieldReport: () => api.request('/reports/crop-yield'),
    
    getUpcomingHarvests: () => api.request('/reports/upcoming-harvests'),
    
    getTaxSummary: () => api.request('/reports/tax-summary'),

    // Notifications
    getNotifications: (params = {}) => {
        const query = new URLSearchParams(params).toString();
        return api.request(`/notifications${query ? '?' + query : ''}`);
    },
    
    markNotificationRead: (id) => 
        api.request(`/notifications/${id}/read`, { method: 'PATCH' }),
    
    getUnreadCount: (farmerId) => api.request(`/notifications/unread-count?farmer_id=${farmerId}`),

    // Utilities
    getStates: () => api.request('/utils/states'),
    getCities: (state) => api.request(`/utils/cities?state=${state}`),
    getCropTypes: () => api.request('/utils/crop-types'),
    getBanks: () => api.request('/utils/banks'),
    getSchemes: () => api.request('/utils/schemes')
};

// Authentication
const auth = {
    init: () => {
        // Check for saved token
        const token = localStorage.getItem('token');
        const user = localStorage.getItem('user');

        if (token && user) {
            appState.token = token;
            appState.user = JSON.parse(user);
            auth.showApp();
        } else {
            auth.showLogin();
        }

        // Setup event listeners
        document.getElementById('login-form').addEventListener('submit', auth.handleLogin);
        document.getElementById('register-form').addEventListener('submit', auth.handleRegister);
        document.getElementById('show-register').addEventListener('click', (e) => {
            e.preventDefault();
            auth.showRegister();
        });
        document.getElementById('show-login').addEventListener('click', (e) => {
            e.preventDefault();
            auth.showLogin();
        });
        document.getElementById('logout-btn').addEventListener('click', auth.handleLogout);
        document.getElementById('logout-link').addEventListener('click', auth.handleLogout);
    },

    handleLogin: async (e) => {
        e.preventDefault();
        const username = document.getElementById('login-username').value;
        const password = document.getElementById('login-password').value;

        try {
            utils.showLoading();
            const response = await api.login(username, password);
            
            appState.token = response.token;
            appState.user = response.user;
            
            localStorage.setItem('token', response.token);
            localStorage.setItem('user', JSON.stringify(response.user));
            
            utils.showToast('Login successful!', 'success');
            auth.showApp();
        } catch (error) {
            utils.showToast(error.message || 'Login failed', 'error');
        } finally {
            utils.hideLoading();
        }
    },

    handleRegister: async (e) => {
        e.preventDefault();
        const userData = {
            username: document.getElementById('register-username').value,
            email: document.getElementById('register-email').value,
            password: document.getElementById('register-password').value,
            role: document.getElementById('register-role').value
        };

        try {
            utils.showLoading();
            await api.register(userData);
            utils.showToast('Registration successful! Please login.', 'success');
            auth.showLogin();
            document.getElementById('register-form').reset();
        } catch (error) {
            utils.showToast(error.message || 'Registration failed', 'error');
        } finally {
            utils.hideLoading();
        }
    },

    handleLogout: (e) => {
        e.preventDefault();
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        appState.token = null;
        appState.user = null;
        auth.showLogin();
        utils.showToast('Logged out successfully', 'info');
    },

    showLogin: () => {
        document.getElementById('login-page').style.display = 'flex';
        document.getElementById('register-page').style.display = 'none';
        document.getElementById('main-app').style.display = 'none';
    },

    showRegister: () => {
        document.getElementById('login-page').style.display = 'none';
        document.getElementById('register-page').style.display = 'flex';
        document.getElementById('main-app').style.display = 'none';
    },

    showApp: () => {
        document.getElementById('login-page').style.display = 'none';
        document.getElementById('register-page').style.display = 'none';
        document.getElementById('main-app').style.display = 'block';
        
        // Update user info
        document.getElementById('sidebar-username').textContent = appState.user.username;
        document.getElementById('sidebar-role').textContent = appState.user.role;
        document.getElementById('header-username').textContent = appState.user.username;
        
        // Load dashboard
        navigation.loadPage('dashboard');
        
        // Load notifications
        notifications.loadUnreadCount();
    }
};

// Navigation
const navigation = {
    init: () => {
        // Navigation items
        document.querySelectorAll('.nav-item').forEach(item => {
            item.addEventListener('click', (e) => {
                e.preventDefault();
                const page = item.getAttribute('data-page');
                navigation.loadPage(page);
            });
        });

        // Sidebar toggle
        document.getElementById('sidebar-toggle').addEventListener('click', () => {
            document.getElementById('sidebar').classList.toggle('show');
        });

        // User menu toggle
        document.getElementById('user-menu-btn').addEventListener('click', () => {
            const dropdown = document.getElementById('user-dropdown');
            dropdown.style.display = dropdown.style.display === 'none' ? 'block' : 'none';
        });

        // Close dropdown when clicking outside
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.user-menu')) {
                document.getElementById('user-dropdown').style.display = 'none';
            }
        });
    },

    loadPage: (pageName) => {
        appState.currentPage = pageName;
        
        // Update active nav
        document.querySelectorAll('.nav-item').forEach(item => {
            item.classList.remove('active');
            if (item.getAttribute('data-page') === pageName) {
                item.classList.add('active');
            }
        });

        // Update page title
        const titles = {
            dashboard: 'Dashboard',
            farmers: 'Farmers Management',
            banking: 'Banking System',
            crops: 'Crop Management',
            policies: 'Government Policies',
            taxes: 'Tax Management',
            reports: 'Reports & Analytics',
            notifications: 'Notifications'
        };
        document.getElementById('page-title').textContent = titles[pageName] || pageName;

        // Load page content
        const pages = {
            dashboard: dashboard.render,
            farmers: farmers.render,
            banking: banking.render,
            crops: crops.render,
            policies: policies.render,
            taxes: taxes.render,
            reports: reports.render,
            notifications: notifications.render
        };

        const renderFunction = pages[pageName];
        if (renderFunction) {
            renderFunction();
        }
    }
};

// Dashboard Module
const dashboard = {
    render: async () => {
        const content = document.getElementById('page-content');
        content.innerHTML = '<div class="text-center"><i class="fas fa-spinner fa-spin fa-3x"></i></div>';

        try {
            const stats = await api.getDashboardStats();
            
            content.innerHTML = `
                <!-- Stats Cards -->
                <div class="stats-grid">
                    <div class="stat-card">
                        <div class="stat-icon primary">
                            <i class="fas fa-users"></i>
                        </div>
                        <div class="stat-details">
                            <h3>${stats.overview.Total_Farmers || 0}</h3>
                            <p>Total Farmers</p>
                        </div>
                    </div>
                    
                    <div class="stat-card">
                        <div class="stat-icon info">
                            <i class="fas fa-leaf"></i>
                        </div>
                        <div class="stat-details">
                            <h3>${stats.crops ? stats.crops.length : 0}</h3>
                            <p>Total Crops</p>
                        </div>
                    </div>
                    
                    <div class="stat-card">
                        <div class="stat-icon warning">
                            <i class="fas fa-receipt"></i>
                        </div>
                        <div class="stat-details">
                            <h3>${utils.formatCurrency(stats.taxes?.Total_Unpaid || 0)}</h3>
                            <p>Unpaid Taxes</p>
                        </div>
                    </div>
                    
                    <div class="stat-card">
                        <div class="stat-icon danger">
                            <i class="fas fa-chart-line"></i>
                        </div>
                        <div class="stat-details">
                            <h3>${utils.formatCurrency(stats.overview.Total_Land_Area || 0)}</h3>
                            <p>Total Land (acres)</p>
                        </div>
                    </div>
                </div>

                <!-- Charts Row -->
                <div class="card">
                    <div class="card-header">
                        <h3 class="card-title">
                            <i class="fas fa-chart-bar"></i>
                            Farmers by State
                        </h3>
                    </div>
                    <div class="chart-container">
                        <canvas id="state-chart"></canvas>
                    </div>
                </div>

                <div class="card">
                    <div class="card-header">
                        <h3 class="card-title">
                            <i class="fas fa-leaf"></i>
                            Crop Distribution
                        </h3>
                    </div>
                    <div class="chart-container">
                        <canvas id="crop-chart"></canvas>
                    </div>
                </div>

                <div class="card">
                    <div class="card-header">
                        <h3 class="card-title">
                            <i class="fas fa-file-alt"></i>
                            Policy Status
                        </h3>
                    </div>
                    <div class="chart-container">
                        <canvas id="policy-chart"></canvas>
                    </div>
                </div>
            `;

            // Render charts
            dashboard.renderCharts(stats);
        } catch (error) {
            content.innerHTML = `<div class="card"><p class="text-center text-danger">Error loading dashboard: ${error.message}</p></div>`;
        }
    },

    renderCharts: (stats) => {
        // State Chart
        if (stats.byState && stats.byState.length > 0) {
            const ctx = document.getElementById('state-chart');
            new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: stats.byState.map(s => s.State),
                    datasets: [{
                        label: 'Number of Farmers',
                        data: stats.byState.map(s => s.Farmer_Count),
                        backgroundColor: '#28a745'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false
                }
            });
        }

        // Crop Chart
        if (stats.crops && stats.crops.length > 0) {
            const ctx = document.getElementById('crop-chart');
            new Chart(ctx, {
                type: 'doughnut',
                data: {
                    labels: stats.crops.map(c => c.Type),
                    datasets: [{
                        data: stats.crops.map(c => c.Total_Crops),
                        backgroundColor: ['#28a745', '#ffc107', '#17a2b8']
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false
                }
            });
        }

        // Policy Chart
        if (stats.policies && stats.policies.length > 0) {
            const ctx = document.getElementById('policy-chart');
            new Chart(ctx, {
                type: 'pie',
                data: {
                    labels: stats.policies.map(p => p.Status),
                    datasets: [{
                        data: stats.policies.map(p => p.Count),
                        backgroundColor: ['#28a745', '#ffc107', '#dc3545', '#6c757d']
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false
                }
            });
        }
    }
};

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    auth.init();
    navigation.init();
});// Farmers Module
const farmers = {
    currentFarmerId: null,
    
    render: async () => {
        const content = document.getElementById('page-content');
        content.innerHTML = `
            <div class="card">
                <div class="card-header">
                    <h3 class="card-title"><i class="fas fa-users"></i> All Farmers</h3>
                    <button class="btn btn-primary btn-sm" onclick="farmers.showAddModal()">
                        <i class="fas fa-plus"></i> Add Farmer
                    </button>
                </div>
                
                <!-- Search & Filter -->
                <div class="search-filter-bar">
                    <div class="search-box">
                        <i class="fas fa-search"></i>
                        <input type="text" id="farmer-search" placeholder="Search farmers...">
                    </div>
                    <div class="filter-group">
                        <select id="state-filter" class="form-control">
                            <option value="">All States</option>
                        </select>
                        <select id="status-filter" class="form-control">
                            <option value="">All Status</option>
                            <option value="Active">Active</option>
                            <option value="Inactive">Inactive</option>
                        </select>
                    </div>
                </div>
                
                <!-- Table -->
                <div class="table-container">
                    <table id="farmers-table">
                        <thead>
                            <tr>
                                <th>ID</th>
                                <th>Name</th>
                                <th>Email</th>
                                <th>City</th>
                                <th>State</th>
                                <th>Land Size</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody id="farmers-tbody">
                            <tr><td colspan="8" class="text-center">Loading...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>
        `;

        await farmers.loadFarmers();
        await farmers.loadStates();
        
        // Setup search
        document.getElementById('farmer-search').addEventListener('input', 
            utils.debounce((e) => farmers.loadFarmers({ search: e.target.value }), 500)
        );
        
        // Setup filters
        document.getElementById('state-filter').addEventListener('change', 
            (e) => farmers.loadFarmers({ state: e.target.value })
        );
        document.getElementById('status-filter').addEventListener('change', 
            (e) => farmers.loadFarmers({ status: e.target.value })
        );
    },

    loadFarmers: async (filters = {}) => {
        try {
            const farmersList = await api.getFarmers(filters);
            appState.farmers = farmersList;
            
            const tbody = document.getElementById('farmers-tbody');
            if (farmersList.length === 0) {
                tbody.innerHTML = '<tr><td colspan="8" class="text-center">No farmers found</td></tr>';
                return;
            }

            tbody.innerHTML = farmersList.map(f => `
                <tr>
                    <td>${f.Farmer_ID}</td>
                    <td>${f.First_Name} ${f.Last_Name}</td>
                    <td>${f.Email_ID}</td>
                    <td>${f.City}</td>
                    <td>${f.State}</td>
                    <td>${f.Land_Size} acres</td>
                    <td><span class="badge ${f.Status === 'Active' ? 'bg-success' : 'bg-secondary'}">${f.Status}</span></td>
                    <td class="action-btns">
                        <button class="btn btn-sm btn-primary" onclick="farmers.viewDetails(${f.Farmer_ID})">
                            <i class="fas fa-eye"></i>
                        </button>
                        <button class="btn btn-sm btn-secondary" onclick="farmers.showEditModal(${f.Farmer_ID})">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button class="btn btn-sm btn-danger" onclick="farmers.deleteFarmer(${f.Farmer_ID})">
                            <i class="fas fa-trash"></i>
                        </button>
                    </td>
                </tr>
            `).join('');
        } catch (error) {
            utils.showToast('Error loading farmers', 'error');
        }
    },

    loadStates: async () => {
        try {
            const states = await api.getStates();
            const select = document.getElementById('state-filter');
            states.forEach(state => {
                const option = document.createElement('option');
                option.value = state;
                option.textContent = state;
                select.appendChild(option);
            });
        } catch (error) {
            console.error('Error loading states:', error);
        }
    },

    showAddModal: () => {
        const modal = `
            <div class="modal show" id="farmer-modal">
                <div class="modal-content">
                    <div class="modal-header">
                        <h3><i class="fas fa-user-plus"></i> Add Farmer</h3>
                        <button class="modal-close" onclick="farmers.closeModal()">&times;</button>
                    </div>
                    <div class="modal-body">
                        <form id="farmer-form">
                            <div class="form-group">
                                <label>First Name</label>
                                <input type="text" name="First_Name" required>
                            </div>
                            <div class="form-group">
                                <label>Last Name</label>
                                <input type="text" name="Last_Name" required>
                            </div>
                            <div class="form-group">
                                <label>Email</label>
                                <input type="email" name="Email_ID" required>
                            </div>
                            <div class="form-group">
                                <label>Date of Birth</label>
                                <input type="date" name="Date_of_Birth" required>
                            </div>
                            <div class="form-group">
                                <label>Gender</label>
                                <select name="Gender" required>
                                    <option value="">Select Gender</option>
                                    <option value="Male">Male</option>
                                    <option value="Female">Female</option>
                                    <option value="Other">Other</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Street</label>
                                <input type="text" name="Street" required>
                            </div>
                            <div class="form-group">
                                <label>City</label>
                                <input type="text" name="City" required>
                            </div>
                            <div class="form-group">
                                <label>State</label>
                                <input type="text" name="State" required>
                            </div>
                            <div class="form-group">
                                <label>Pin Code</label>
                                <input type="text" name="PinCode" required pattern="[0-9]{6}">
                            </div>
                            <div class="form-group">
                                <label>Land Size (acres)</label>
                                <input type="number" name="Land_Size" step="0.01" required>
                            </div>
                            <div class="form-group">
                                <label>Aadhar Number</label>
                                <input type="text" name="Aadhar_Number" pattern="[0-9]{12}">
                            </div>
                            <div class="form-group">
                                <label>PAN Number</label>
                                <input type="text" name="PAN_Number" pattern="[A-Z]{5}[0-9]{4}[A-Z]{1}">
                            </div>
                        </form>
                    </div>
                    <div class="modal-footer">
                        <button class="btn btn-secondary" onclick="farmers.closeModal()">Cancel</button>
                        <button class="btn btn-primary" onclick="farmers.saveFarmer()">Save Farmer</button>
                    </div>
                </div>
            </div>
        `;
        document.getElementById('modal-container').innerHTML = modal;
    },

    saveFarmer: async () => {
        const form = document.getElementById('farmer-form');
        const formData = new FormData(form);
        const data = Object.fromEntries(formData);

        try {
            utils.showLoading();
            if (farmers.currentFarmerId) {
                await api.updateFarmer(farmers.currentFarmerId, data);
                utils.showToast('Farmer updated successfully', 'success');
            } else {
                await api.createFarmer(data);
                utils.showToast('Farmer added successfully', 'success');
            }
            farmers.closeModal();
            farmers.loadFarmers();
        } catch (error) {
            utils.showToast(error.message, 'error');
        } finally {
            utils.hideLoading();
        }
    },

    deleteFarmer: async (id) => {
        if (!confirm('Are you sure you want to delete this farmer?')) return;

        try {
            utils.showLoading();
            await api.deleteFarmer(id);
            utils.showToast('Farmer deleted successfully', 'success');
            farmers.loadFarmers();
        } catch (error) {
            utils.showToast(error.message, 'error');
        } finally {
            utils.hideLoading();
        }
    },

    viewDetails: async (id) => {
        try {
            utils.showLoading();
            const farmer = await api.getFarmer(id);
            // Show detailed view modal
            farmers.showDetailsModal(farmer);
        } catch (error) {
            utils.showToast(error.message, 'error');
        } finally {
            utils.hideLoading();
        }
    },

    showDetailsModal: (farmer) => {
        const modal = `
            <div class="modal show" id="details-modal">
                <div class="modal-content">
                    <div class="modal-header">
                        <h3><i class="fas fa-user"></i> Farmer Details</h3>
                        <button class="modal-close" onclick="farmers.closeModal()">&times;</button>
                    </div>
                    <div class="modal-body">
                        <div class="details-grid">
                            <div><strong>Name:</strong> ${farmer.First_Name} ${farmer.Last_Name}</div>
                            <div><strong>Email:</strong> ${farmer.Email_ID}</div>
                            <div><strong>DOB:</strong> ${utils.formatDate(farmer.Date_of_Birth)}</div>
                            <div><strong>Gender:</strong> ${farmer.Gender}</div>
                            <div><strong>City:</strong> ${farmer.City}</div>
                            <div><strong>State:</strong> ${farmer.State}</div>
                            <div><strong>Land Size:</strong> ${farmer.Land_Size} acres</div>
                            <div><strong>Status:</strong> ${farmer.Status}</div>
                            ${farmer.Aadhar_Number ? `<div><strong>Aadhar:</strong> ${farmer.Aadhar_Number}</div>` : ''}
                            ${farmer.PAN_Number ? `<div><strong>PAN:</strong> ${farmer.PAN_Number}</div>` : ''}
                        </div>
                    </div>
                    <div class="modal-footer">
                        <button class="btn btn-secondary" onclick="farmers.closeModal()">Close</button>
                    </div>
                </div>
            </div>
        `;
        document.getElementById('modal-container').innerHTML = modal;
    },

    closeModal: () => {
        document.getElementById('modal-container').innerHTML = '';
        farmers.currentFarmerId = null;
    }
};

// Banking Module
const banking = {
    render: async () => {
        const content = document.getElementById('page-content');
        content.innerHTML = `
            <div class="card">
                <div class="card-header">
                    <h3 class="card-title"><i class="fas fa-university"></i> Banking Management</h3>
                </div>
                <p class="text-center text-muted mt-3">Select a farmer to manage their bank accounts</p>
                
                <div class="search-box" style="max-width: 500px; margin: 20px auto;">
                    <i class="fas fa-search"></i>
                    <input type="text" id="bank-farmer-search" placeholder="Search farmer...">
                </div>
                
                <div id="bank-content"></div>
            </div>
        `;
    }
};

// Crops Module
const crops = {
    render: async () => {
        const content = document.getElementById('page-content');
        content.innerHTML = `
            <div class="card">
                <div class="card-header">
                    <h3 class="card-title"><i class="fas fa-leaf"></i> Crop Management</h3>
                    <button class="btn btn-primary btn-sm" onclick="crops.showAddModal()">
                        <i class="fas fa-plus"></i> Add Crop
                    </button>
                </div>
                
                <div class="search-filter-bar">
                    <select id="crop-type-filter" class="form-control">
                        <option value="">All Types</option>
                        <option value="Rabi">Rabi</option>
                        <option value="Kharif">Kharif</option>
                        <option value="Zaid">Zaid</option>
                    </select>
                    <select id="crop-status-filter" class="form-control">
                        <option value="">All Status</option>
                        <option value="Planned">Planned</option>
                        <option value="Growing">Growing</option>
                        <option value="Harvested">Harvested</option>
                        <option value="Failed">Failed</option>
                    </select>
                </div>
                
                <div class="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th>Crop Name</th>
                                <th>Farmer</th>
                                <th>Type</th>
                                <th>Harvest Period</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody id="crops-tbody">
                            <tr><td colspan="6" class="text-center">Loading...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>
        `;
        
        crops.loadCrops();
    },

    loadCrops: async () => {
        // Implementation similar to farmers
    },

    showAddModal: () => {
        // Modal for adding crop
    }
};

// Policies Module
const policies = {
    render: async () => {
        const content = document.getElementById('page-content');
        content.innerHTML = `
            <div class="card">
                <div class="card-header">
                    <h3 class="card-title"><i class="fas fa-file-alt"></i> Government Policies</h3>
                    <button class="btn btn-primary btn-sm" onclick="policies.showAddModal()">
                        <i class="fas fa-plus"></i> Apply for Policy
                    </button>
                </div>
                
                <div class="stats-grid">
                    <div class="stat-card">
                        <div class="stat-icon primary">
                            <i class="fas fa-clock"></i>
                        </div>
                        <div class="stat-details">
                            <h3 id="pending-policies">0</h3>
                            <p>Pending Applications</p>
                        </div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-icon info">
                            <i class="fas fa-check-circle"></i>
                        </div>
                        <div class="stat-details">
                            <h3 id="approved-policies">0</h3>
                            <p>Approved Policies</p>
                        </div>
                    </div>
                </div>
                
                <div class="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th>Scheme Name</th>
                                <th>Farmer</th>
                                <th>Amount</th>
                                <th>Status</th>
                                <th>Application Date</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody id="policies-tbody">
                            <tr><td colspan="6" class="text-center">Loading...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    }
};

// Taxes Module
const taxes = {
    render: async () => {
        const content = document.getElementById('page-content');
        content.innerHTML = `
            <div class="card">
                <div class="card-header">
                    <h3 class="card-title"><i class="fas fa-receipt"></i> Tax Management</h3>
                    <button class="btn btn-primary btn-sm" onclick="taxes.showAddModal()">
                        <i class="fas fa-plus"></i> Add Tax Record
                    </button>
                </div>
                
                <div class="stats-grid">
                    <div class="stat-card">
                        <div class="stat-icon success">
                            <i class="fas fa-check-double"></i>
                        </div>
                        <div class="stat-details">
                            <h3 id="paid-taxes">₹0</h3>
                            <p>Total Paid</p>
                        </div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-icon warning">
                            <i class="fas fa-clock"></i>
                        </div>
                        <div class="stat-details">
                            <h3 id="unpaid-taxes">₹0</h3>
                            <p>Total Unpaid</p>
                        </div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-icon danger">
                            <i class="fas fa-exclamation-triangle"></i>
                        </div>
                        <div class="stat-details">
                            <h3 id="overdue-taxes">₹0</h3>
                            <p>Overdue</p>
                        </div>
                    </div>
                </div>
                
                <div class="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th>Farmer</th>
                                <th>Tax Type</th>
                                <th>Period</th>
                                <th>Amount</th>
                                <th>Penalty</th>
                                <th>Status</th>
                                <th>Due Date</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody id="taxes-tbody">
                            <tr><td colspan="8" class="text-center">Loading...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>
        `;
        
        taxes.loadTaxSummary();
    },

    loadTaxSummary: async () => {
        try {
            const summary = await api.getTaxSummary();
            // Update stats and table
        } catch (error) {
            utils.showToast('Error loading tax data', 'error');
        }
    }
};

// Reports Module
const reports = {
    render: async () => {
        const content = document.getElementById('page-content');
        content.innerHTML = `
            <div class="card">
                <div class="card-header">
                    <h3 class="card-title"><i class="fas fa-chart-bar"></i> Reports & Analytics</h3>
                </div>
                
                <div class="report-selector">
                    <button class="btn btn-primary" onclick="reports.showStateReport()">
                        <i class="fas fa-map-marked-alt"></i> State-wise Report
                    </button>
                    <button class="btn btn-primary" onclick="reports.showCropReport()">
                        <i class="fas fa-leaf"></i> Crop Yield Report
                    </button>
                    <button class="btn btn-primary" onclick="reports.showTaxReport()">
                        <i class="fas fa-receipt"></i> Tax Report
                    </button>
                    <button class="btn btn-primary" onclick="reports.showFinancialReport()">
                        <i class="fas fa-chart-line"></i> Financial Overview
                    </button>
                </div>
                
                <div id="report-content" class="mt-3"></div>
            </div>
        `;
    },

    showStateReport: async () => {
        try {
            const data = await api.getStateStats();
            // Render state-wise report
        } catch (error) {
            utils.showToast('Error loading report', 'error');
        }
    }
};

// Notifications Module
const notifications = {
    render: async () => {
        const content = document.getElementById('page-content');
        content.innerHTML = `
            <div class="card">
                <div class="card-header">
                    <h3 class="card-title"><i class="fas fa-bell"></i> Notifications</h3>
                    <button class="btn btn-sm btn-secondary" onclick="notifications.markAllRead()">
                        <i class="fas fa-check-double"></i> Mark All Read
                    </button>
                </div>
                
                <div id="notifications-list"></div>
            </div>
        `;
        
        notifications.loadNotifications();
    },

    loadNotifications: async () => {
        try {
            const notifs = await api.getNotifications();
            const list = document.getElementById('notifications-list');
            
            if (notifs.length === 0) {
                list.innerHTML = '<p class="text-center text-muted">No notifications</p>';
                return;
            }

            list.innerHTML = notifs.map(n => `
                <div class="notification-item ${n.Is_Read ? 'read' : 'unread'}">
                    <div class="notification-icon ${n.Type.toLowerCase()}">
                        <i class="fas fa-${n.Type === 'Success' ? 'check-circle' : 'info-circle'}"></i>
                    </div>
                    <div class="notification-content">
                        <h4>${n.Title}</h4>
                        <p>${n.Message}</p>
                        <small>${utils.formatDate(n.created_at)}</small>
                    </div>
                    ${!n.Is_Read ? `
                        <button class="btn btn-sm" onclick="notifications.markRead(${n.Notification_ID})">
                            <i class="fas fa-check"></i>
                        </button>
                    ` : ''}
                </div>
            `).join('');
        } catch (error) {
            utils.showToast('Error loading notifications', 'error');
        }
    },

    markRead: async (id) => {
        try {
            await api.markNotificationRead(id);
            notifications.loadNotifications();
            notifications.loadUnreadCount();
        } catch (error) {
            utils.showToast('Error marking notification', 'error');
        }
    },

    markAllRead: async () => {
        // Implementation for marking all as read
    },

    loadUnreadCount: async () => {
        try {
            if (!appState.user.farmerId) return;
            const result = await api.getUnreadCount(appState.user.farmerId);
            const count = result.count || 0;
            
            document.getElementById('notification-badge').textContent = count;
            document.getElementById('header-notification-badge').textContent = count;
            
            if (count > 0) {
                document.getElementById('notification-badge').style.display = 'inline';
                document.getElementById('header-notification-badge').style.display = 'inline';
            } else {
                document.getElementById('notification-badge').style.display = 'none';
                document.getElementById('header-notification-badge').style.display = 'none';
            }
        } catch (error) {
            console.error('Error loading notification count:', error);
        }
    }
};