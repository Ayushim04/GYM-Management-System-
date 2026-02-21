// Firebase configuration placeholder
const firebaseConfig = {
  apiKey: "AIzaSyB4LxKC3M0Y8VrQB_EnAUTtOSt2Ah9EJsw",
  authDomain: "gymms-4ff39.firebaseapp.com",
  projectId: "gymms-4ff39",
  storageBucket: "gymms-4ff39.firebasestorage.app",
  messagingSenderId: "198445645918",
  appId: "1:198445645918:web:c8614643cf24fcd00774cf",
  measurementId: "G-0QWWE4RHFV"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const auth = firebase.auth();

// Global variables
let currentUser = null;
let currentRole = 'admin';
const AUTH_STORAGE_KEY = 'gymProMemberCredentials';
const MEMBER_PROFILE_STORAGE_KEY = 'gymProMemberProfiles';
const DEMO_ADMIN_CREDENTIALS = Object.freeze({
    email: 'admin@gym.com',
    password: 'admin123'
});
const DEMO_MEMBER_PROFILE = Object.freeze({
    name: 'Demo Member',
    email: 'member@gym.com',
    phone: '+1 (555) 010-1000',
    password: 'member123',
    plan: 'Premium',
    duration: '12month',
    status: 'active'
});
const DEFAULT_PLAN_AMOUNTS = Object.freeze({
    '1month': 1000,
    '3month': 2700,
    '6month': 5000,
    '12month': 9000
});

function normalizeEmail(email = '') {
    return String(email).trim().toLowerCase();
}

function toDate(value) {
    if (!value) return null;
    if (value instanceof Date) return value;
    if (typeof value.toDate === 'function') {
        try {
            return value.toDate();
        } catch (error) {
            return null;
        }
    }

    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDisplayDate(value) {
    const date = toDate(value);
    return date ? date.toLocaleDateString() : 'N/A';
}

function getDaysRemainingText(expiryDate) {
    const date = toDate(expiryDate);
    if (!date) return 'N/A';

    const now = new Date();
    const diff = date.getTime() - now.getTime();
    const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
    if (days < 0) return 'Expired';
    return `${days} day${days === 1 ? '' : 's'}`;
}

function getStoredArray(key) {
    try {
        const parsed = JSON.parse(localStorage.getItem(key) || '[]');
        return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
        return [];
    }
}

function saveStoredArray(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
}

function getStoredMemberCredentials() {
    return getStoredArray(AUTH_STORAGE_KEY);
}

function saveStoredMemberCredentials(credentials) {
    saveStoredArray(AUTH_STORAGE_KEY, credentials);
}

function upsertStoredMemberCredential(member) {
    const normalizedEmail = normalizeEmail(member.email);
    if (!normalizedEmail || !member.password) return;

    const credentials = getStoredMemberCredentials();
    const nextCredential = {
        name: member.name || 'Member',
        email: normalizedEmail,
        phone: member.phone || '',
        password: member.password
    };

    const existingIndex = credentials.findIndex((item) => normalizeEmail(item.email) === normalizedEmail);
    if (existingIndex >= 0) {
        credentials[existingIndex] = { ...credentials[existingIndex], ...nextCredential };
    } else {
        credentials.push(nextCredential);
    }

    saveStoredMemberCredentials(credentials);
}

function getStoredMemberByEmail(email) {
    const normalizedEmail = normalizeEmail(email);
    return getStoredMemberCredentials().find((item) => normalizeEmail(item.email) === normalizedEmail) || null;
}

function getStoredMemberProfiles() {
    return getStoredArray(MEMBER_PROFILE_STORAGE_KEY);
}

function saveStoredMemberProfiles(profiles) {
    saveStoredArray(MEMBER_PROFILE_STORAGE_KEY, profiles);
}

function upsertStoredMemberProfile(member) {
    const normalizedEmail = normalizeEmail(member.email);
    if (!normalizedEmail) return;

    const startDate = toDate(member.startDate);
    const expiryDate = toDate(member.expiryDate);
    const lastPayment = toDate(member.lastPayment);

    const profiles = getStoredMemberProfiles();
    const nextProfile = {
        ...member,
        email: normalizedEmail,
        planAmounts: member.planAmounts || { ...DEFAULT_PLAN_AMOUNTS },
        startDate: startDate ? startDate.toISOString() : null,
        expiryDate: expiryDate ? expiryDate.toISOString() : null,
        lastPayment: lastPayment ? lastPayment.toISOString() : null
    };

    const existingIndex = profiles.findIndex((item) => normalizeEmail(item.email) === normalizedEmail);
    if (existingIndex >= 0) {
        profiles[existingIndex] = { ...profiles[existingIndex], ...nextProfile };
    } else {
        profiles.push(nextProfile);
    }

    saveStoredMemberProfiles(profiles);
}

function getStoredMemberProfileByEmail(email) {
    const normalizedEmail = normalizeEmail(email);
    return getStoredMemberProfiles().find((item) => normalizeEmail(item.email) === normalizedEmail) || null;
}

function ensureDemoMemberSeeded() {
    upsertStoredMemberCredential(DEMO_MEMBER_PROFILE);

    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - 1);
    const expiryDate = new Date();
    expiryDate.setMonth(expiryDate.getMonth() + 11);

    upsertStoredMemberProfile({
        ...DEMO_MEMBER_PROFILE,
        startDate,
        expiryDate,
        planAmounts: { ...DEFAULT_PLAN_AMOUNTS },
        lastPayment: new Date()
    });
}

function buildRegisteredMemberData({ name, email, phone, password }) {
    const startDate = new Date();
    const expiryDate = new Date(startDate);
    expiryDate.setMonth(expiryDate.getMonth() + 1);

    return {
        name: name.trim(),
        email: normalizeEmail(email),
        phone: phone.trim(),
        dob: '',
        address: '',
        emergencyContact: '',
        medicalNotes: '',
        password,
        plan: 'Basic',
        planId: 'self-registered-basic',
        duration: '1month',
        price: 0,
        startDate,
        expiryDate,
        status: 'active',
        createdAt: new Date(),
        lastPayment: new Date(),
        planAmounts: { ...DEFAULT_PLAN_AMOUNTS }
    };
}

async function findMemberByEmail(email) {
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) return null;

    try {
        const querySnapshot = await db.collection('members')
            .where('email', '==', normalizedEmail)
            .limit(1)
            .get();

        if (!querySnapshot.empty) {
            const docSnap = querySnapshot.docs[0];
            return { id: docSnap.id, ...docSnap.data(), email: normalizedEmail };
        }
    } catch (error) {
        logAction(`Member lookup fallback used: ${error.message}`, 'warning');
    }

    return null;
}

async function getMemberProfile(email) {
    const firebaseMember = await findMemberByEmail(email);
    if (firebaseMember) return firebaseMember;
    return getStoredMemberProfileByEmail(email);
}

async function memberAccountExists(email) {
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) return false;

    if (normalizedEmail === DEMO_ADMIN_CREDENTIALS.email) return true;
    if (normalizedEmail === normalizeEmail(DEMO_MEMBER_PROFILE.email)) return true;
    if (getStoredMemberByEmail(normalizedEmail)) return true;

    const firebaseMember = await findMemberByEmail(normalizedEmail);
    return Boolean(firebaseMember);
}

async function authenticateUser(email, password, role) {
    const normalizedEmail = normalizeEmail(email);

    if (role === 'admin') {
        if (
            normalizedEmail === DEMO_ADMIN_CREDENTIALS.email &&
            password === DEMO_ADMIN_CREDENTIALS.password
        ) {
            return { email: DEMO_ADMIN_CREDENTIALS.email, role: 'admin', name: 'Admin' };
        }
        throw new Error('Invalid admin credentials');
    }

    if (role !== 'member') {
        throw new Error('Invalid role selected');
    }

    if (
        normalizedEmail === normalizeEmail(DEMO_MEMBER_PROFILE.email) &&
        password === DEMO_MEMBER_PROFILE.password
    ) {
        return {
            email: normalizeEmail(DEMO_MEMBER_PROFILE.email),
            role: 'member',
            name: DEMO_MEMBER_PROFILE.name
        };
    }

    const firebaseMember = await findMemberByEmail(normalizedEmail);
    if (firebaseMember && firebaseMember.password === password) {
        upsertStoredMemberCredential(firebaseMember);
        upsertStoredMemberProfile(firebaseMember);
        return {
            email: normalizedEmail,
            role: 'member',
            name: firebaseMember.name || 'Member'
        };
    }

    const storedMember = getStoredMemberByEmail(normalizedEmail);
    if (storedMember && storedMember.password === password) {
        return { email: normalizedEmail, role: 'member', name: storedMember.name || 'Member' };
    }

    throw new Error('Invalid member credentials');
}

async function persistRegisteredMember(memberData) {
    let savedToFirestore = false;

    try {
        await db.collection('members').add(memberData);
        savedToFirestore = true;
        logAction(`Registered member saved to Firestore: ${memberData.email}`, 'success');
    } catch (error) {
        logAction(`Firestore save skipped: ${error.message}`, 'warning');
    }

    upsertStoredMemberCredential(memberData);
    upsertStoredMemberProfile(memberData);
    return savedToFirestore;
}

function toggleRegistrationMode(enableRegistration) {
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const authSwitch = document.getElementById('auth-switch');
    const demoCredentials = document.querySelector('.demo-credentials');

    if (!loginForm || !registerForm) return;

    loginForm.style.display = enableRegistration ? 'none' : 'flex';
    registerForm.classList.toggle('active', enableRegistration);

    if (authSwitch) authSwitch.style.display = enableRegistration ? 'none' : 'flex';
    if (demoCredentials) demoCredentials.style.display = enableRegistration ? 'none' : 'block';

    const loginMessage = document.getElementById('login-message');
    if (loginMessage) {
        loginMessage.textContent = '';
        loginMessage.className = 'login-message';
    }
}

// Enhanced Logging function with better formatting
function logAction(action, type = 'info') {
    const timestamp = new Date().toISOString();
    const logEntry = `[${timestamp}] ${type.toUpperCase()}: ${action}`;
    console.log(logEntry);
    
    // Store in localStorage for debugging
    const logs = JSON.parse(localStorage.getItem('gymProLogs') || '[]');
    logs.push({ timestamp, action, type });
    if (logs.length > 100) logs.shift(); // Keep only last 100 logs
    localStorage.setItem('gymProLogs', JSON.stringify(logs));
}

// Enhanced Toast Notification System
function showToast(message, type = 'info', duration = 5000) {
    const toastContainer = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    const icon = {
        success: 'fas fa-check-circle',
        error: 'fas fa-exclamation-circle',
        warning: 'fas fa-exclamation-triangle',
        info: 'fas fa-info-circle'
    }[type];
    
    toast.innerHTML = `
        <div style="display: flex; align-items: center; gap: 0.5rem;">
            <i class="${icon}"></i>
            <span>${message}</span>
            <button onclick="this.parentElement.parentElement.remove()" style="margin-left: auto; background: none; border: none; color: inherit; cursor: pointer; padding: 0.25rem;">
                <i class="fas fa-times"></i>
            </button>
        </div>
    `;
    
    toastContainer.appendChild(toast);
    
    // Trigger animation
    setTimeout(() => toast.classList.add('show'), 100);
    
    // Auto remove
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, duration);
    
    logAction(`Toast shown: ${message}`, type);
}

// Loading Screen Management
function showLoadingScreen() {
    document.getElementById('loading-screen').classList.remove('hidden');
}

function hideLoadingScreen() {
    setTimeout(() => {
        document.getElementById('loading-screen').classList.add('hidden');
    }, 1500);
}

// Mobile Menu Toggle
function toggleMobileMenu() {
    const navMenu = document.querySelector('.nav-menu');
    navMenu.classList.toggle('active');
}

// Password Toggle
function togglePassword() {
    const passwordInput = document.getElementById('password');
    const toggleBtn = document.querySelector('.password-toggle i');
    
    if (passwordInput.type === 'password') {
        passwordInput.type = 'text';
        toggleBtn.className = 'fas fa-eye-slash';
    } else {
        passwordInput.type = 'password';
        toggleBtn.className = 'fas fa-eye';
    }
}

// Enhanced SPA Routing with loading states
function showSection(sectionId) {
    // Add loading state
    const sections = document.querySelectorAll('.section');
    sections.forEach(section => {
        section.classList.remove('active');
        section.style.opacity = '0.5';
    });

    setTimeout(() => {
        if (sectionId === 'admin-dashboard' || sectionId === 'user-dashboard') {
            loadDashboard(sectionId);
            return;
        }
        
        document.getElementById('dashboard-container').innerHTML = '';
        const targetSection = document.getElementById(sectionId);
        if (targetSection) {
            targetSection.classList.add('active');
            targetSection.style.opacity = '1';
            
            // Update URL without page reload
            history.pushState({section: sectionId}, '', `#${sectionId}`);
            
            // Update active nav link
            updateActiveNavLink(sectionId);
        }
        
        // Remove loading state from other sections
        sections.forEach(section => {
            if (!section.classList.contains('active')) {
                section.style.opacity = '1';
            }
        });
    }, 200);
    
    logAction(`Navigated to section: ${sectionId}`);
}

function updateActiveNavLink(sectionId) {
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('active');
    });
    
    const activeLink = document.querySelector(`[onclick="showSection('${sectionId}')"]`);
    if (activeLink) {
        activeLink.classList.add('active');
    }
}

// Enhanced Role Toggle with animations
function setRole(role) {
    currentRole = role;
    const adminBtn = document.getElementById('admin-btn');
    const memberBtn = document.getElementById('member-btn');
    
    if (adminBtn && memberBtn) {
        adminBtn.classList.toggle('active', role === 'admin');
        memberBtn.classList.toggle('active', role === 'member');
        
        // Add ripple effect
        const activeBtn = role === 'admin' ? adminBtn : memberBtn;
        activeBtn.style.transform = 'scale(0.95)';
        setTimeout(() => {
            activeBtn.style.transform = 'scale(1)';
        }, 150);
    }
    
    logAction(`Role switched to: ${role}`);
}

// Enhanced Login with better error handling and validation
document.addEventListener('DOMContentLoaded', () => {
    ensureDemoMemberSeeded();

    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const showRegisterBtn = document.getElementById('show-register-btn');
    const cancelRegisterBtn = document.getElementById('cancel-register-btn');

    if (showRegisterBtn) {
        showRegisterBtn.addEventListener('click', () => {
            setRole('member');
            toggleRegistrationMode(true);
        });
    }

    if (cancelRegisterBtn) {
        cancelRegisterBtn.addEventListener('click', () => toggleRegistrationMode(false));
    }

    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const email = normalizeEmail(document.getElementById('email').value);
            const password = document.getElementById('password').value;
            const loginBtn = document.querySelector('.login-btn');
            
            // Validation
            if (!email || !password) {
                showLoginMessage('Please fill in all fields', 'error');
                return;
            }
            
            if (!isValidEmail(email)) {
                showLoginMessage('Please enter a valid email address', 'error');
                return;
            }
            
            // Show loading state
            loginBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Signing In...';
            loginBtn.disabled = true;
            
            try {
                currentUser = await authenticateUser(email, password, currentRole);
                localStorage.setItem('currentUser', JSON.stringify(currentUser));
                showLoginMessage('Login successful! Redirecting...', 'success');
                logAction(`${currentUser.role} logged in: ${currentUser.email}`, 'success');

                setTimeout(() => {
                    const dashboard = currentUser.role === 'admin' ? 'admin-dashboard' : 'user-dashboard';
                    const welcomeMessage = currentUser.role === 'admin'
                        ? 'Welcome back, Admin!'
                        : `Welcome back, ${currentUser.name || 'Member'}!`;
                    showSection(dashboard);
                    showToast(welcomeMessage, 'success');
                }, 1000);
            } catch (error) {
                showLoginMessage('Invalid credentials. Please try again.', 'error');
                logAction(`Login failed: ${error.message}`, 'error');
                showToast('Login failed. Please check your credentials.', 'error');
            } finally {
                // Reset button state
                setTimeout(() => {
                    loginBtn.innerHTML = '<i class="fas fa-sign-in-alt"></i> Sign In';
                    loginBtn.disabled = false;
                }, 1000);
            }
        });
    }

    if (registerForm) {
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const name = document.getElementById('register-name')?.value?.trim() || '';
            const email = normalizeEmail(document.getElementById('register-email')?.value || '');
            const phone = document.getElementById('register-phone')?.value?.trim() || '';
            const password = document.getElementById('register-password')?.value || '';
            const confirmPassword = document.getElementById('register-confirm-password')?.value || '';

            if (!name || !email || !phone || !password || !confirmPassword) {
                showLoginMessage('Please complete all registration fields.', 'error');
                return;
            }

            if (!isValidEmail(email)) {
                showLoginMessage('Please enter a valid registration email.', 'error');
                return;
            }

            if (password.length < 6) {
                showLoginMessage('Password must be at least 6 characters long.', 'error');
                return;
            }

            if (password !== confirmPassword) {
                showLoginMessage('Passwords do not match.', 'error');
                return;
            }

            const registerBtn = registerForm.querySelector('.register-btn');
            const originalButtonText = registerBtn?.innerHTML || '';
            if (registerBtn) {
                registerBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating Account...';
                registerBtn.disabled = true;
            }

            try {
                const exists = await memberAccountExists(email);
                if (exists) {
                    throw new Error('An account with this email already exists.');
                }

                const memberData = buildRegisteredMemberData({ name, email, phone, password });
                await persistRegisteredMember(memberData);

                showLoginMessage('Registration successful. You can now sign in as Member.', 'success');
                showToast('Member account created successfully.', 'success');
                logAction(`Member registered: ${email}`, 'success');

                registerForm.reset();
                toggleRegistrationMode(false);
                setRole('member');

                const loginEmail = document.getElementById('email');
                const loginPassword = document.getElementById('password');
                if (loginEmail) loginEmail.value = email;
                if (loginPassword) loginPassword.value = '';
            } catch (error) {
                showLoginMessage(error.message || 'Registration failed. Please try again.', 'error');
                showToast(error.message || 'Registration failed. Please try again.', 'error');
                logAction(`Registration failed: ${error.message}`, 'error');
            } finally {
                if (registerBtn) {
                    registerBtn.innerHTML = originalButtonText;
                    registerBtn.disabled = false;
                }
            }
        });
    }
});

function showLoginMessage(message, type) {
    const loginMessage = document.getElementById('login-message');
    if (loginMessage) {
        loginMessage.textContent = message;
        loginMessage.className = `login-message ${type}`;
        
        // Auto clear after 5 seconds
        setTimeout(() => {
            loginMessage.textContent = '';
            loginMessage.className = 'login-message';
        }, 5000);
    }
}

function isValidEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}

// Enhanced Dashboard Loading with better error handling
async function loadDashboard(dashboardType) {
    const container = document.getElementById('dashboard-container');
    
    try {
        showLoadingState(container);
        
        let html = '';
        if (dashboardType === 'admin-dashboard') {
            const response = await fetch('admin_dashboard.html');
            if (!response.ok) throw new Error('Failed to load admin dashboard');
            html = await response.text();
        } else if (dashboardType === 'user-dashboard') {
            const response = await fetch('user_dashboard.html');
            if (!response.ok) throw new Error('Failed to load user dashboard');
            html = await response.text();
        }

        container.innerHTML = html;
        
        // Hide all sections and show dashboard
        document.querySelectorAll('.section').forEach(section => {
            section.classList.remove('active');
        });

        if (dashboardType === 'admin-dashboard') {
            await Promise.all([
                loadPackages(),
                loadMembers(),
                loadMemberStats()
            ]);
            setupAdminEventListeners();
            showToast('Admin dashboard loaded successfully', 'success');
        } else if (dashboardType === 'user-dashboard') {
            await Promise.all([
                loadProfile(),
                loadBills(),
                loadPlanAmounts()
            ]);
            setupUserEventListeners();
            showUserSection('dashboard');
            showToast('User dashboard loaded successfully', 'success');
        }
        
        logAction(`Dashboard loaded: ${dashboardType}`, 'success');
        
    } catch (error) {
        container.innerHTML = `
            <div class="error-container">
                <div class="error-content">
                    <i class="fas fa-exclamation-triangle"></i>
                    <h3>Failed to Load Dashboard</h3>
                    <p>${error.message}</p>
                    <button onclick="location.reload()" class="btn-primary">
                        <i class="fas fa-refresh"></i> Reload Page
                    </button>
                </div>
            </div>
        `;
        logAction(`Dashboard load error: ${error.message}`, 'error');
        showToast('Failed to load dashboard', 'error');
    }
}

function showLoadingState(container) {
    container.innerHTML = `
        <div class="loading-dashboard">
            <div class="loading-content">
                <div class="loading-spinner"></div>
                <p>Loading dashboard...</p>
            </div>
        </div>
    `;
}

function setupAdminEventListeners() {
    const addMemberForm = document.getElementById('add-member-form');
    const packageForm = document.getElementById('package-form');
    const memberPlan = document.getElementById('member-plan');
    const memberDuration = document.getElementById('member-duration');
    
    if (addMemberForm) addMemberForm.addEventListener('submit', addMember);
    if (packageForm) packageForm.addEventListener('submit', savePackage);
    if (memberPlan) memberPlan.addEventListener('change', updatePlanPrice);
    if (memberDuration) memberDuration.addEventListener('change', updatePlanPrice);
}

function setupUserEventListeners() {
    const planSelect = document.getElementById('plan-select');
    if (planSelect) {
        planSelect.addEventListener('change', showPlanAmounts);
    }
}

function showUserSection(section) {
    const userSections = document.querySelectorAll('.user-section');
    if (!userSections.length) return;

    userSections.forEach((sec) => {
        sec.style.display = 'none';
    });

    const targetSection = document.getElementById(`${section}-section`);
    if (targetSection) {
        targetSection.style.display = 'block';
    }

    document.querySelectorAll('#user-dashboard .sidebar .nav-link').forEach((link) => {
        link.classList.remove('active');
    });

    const activeLink = document.querySelector(`#user-dashboard [onclick="showUserSection('${section}')"]`);
    if (activeLink) {
        activeLink.classList.add('active');
    }

    logAction(`User section switched to: ${section}`);
}

function toggleFAQ(element) {
    const faqItem = element.closest('.faq-item');
    const answer = faqItem?.querySelector('.faq-answer');
    const icon = element.querySelector('i');

    if (!answer) return;

    const isOpen = faqItem.classList.contains('active');
    faqItem.classList.toggle('active', !isOpen);
    answer.style.display = isOpen ? 'none' : 'block';

    if (icon) {
        icon.style.transform = isOpen ? 'rotate(0deg)' : 'rotate(180deg)';
    }
}

// Enhanced Search with filters and better UX
async function searchMember() {
    const searchQuery = document.getElementById('search-input').value.trim();
    const searchFilter = document.getElementById('search-filter')?.value || 'all';
    const resultsDiv = document.getElementById('search-results');
    
    if (!searchQuery) {
        showToast('Please enter a search term', 'warning');
        return;
    }
    
    resultsDiv.innerHTML = '<div class="search-loading"><i class="fas fa-spinner fa-spin"></i> Searching members...</div>';
    
    try {
        let searchResults = [];
        
        // Try to search in Firebase first
        try {
            const querySnapshot = await db.collection('members').get();
            const allMembers = [];
            
            querySnapshot.forEach((doc) => {
                const member = doc.data();
                allMembers.push({
                    id: doc.id,
                    name: member.name,
                    email: member.email,
                    phone: member.phone,
                    plan: member.plan,
                    status: member.expiryDate && member.expiryDate.toDate() > new Date() ? 'active' : 'expired'
                });
            });
            
            // Filter results based on search query
            searchResults = allMembers.filter(member => {
                const matchesQuery = member.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                                   member.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
                                   member.phone.includes(searchQuery);
                
                const matchesFilter = searchFilter === 'all' || member.status === searchFilter;
                
                return matchesQuery && matchesFilter;
            });
            
        } catch (firebaseError) {
            // Fallback to mock data if Firebase is not available
            console.log('Firebase not available, using mock data');
            const mockResults = [
                { id: '1', name: 'John Doe', email: 'john@example.com', plan: 'Premium', status: 'active', phone: '+1234567890' },
                { id: '2', name: 'Jane Smith', email: 'jane@example.com', plan: 'Basic', status: 'expired', phone: '+1234567891' },
                { id: '3', name: 'Mike Johnson', email: 'mike@example.com', plan: 'VIP', status: 'active', phone: '+1234567892' },
                { id: '4', name: 'Sarah Wilson', email: 'sarah@example.com', plan: 'Premium', status: 'active', phone: '+1234567893' },
                { id: '5', name: 'David Brown', email: 'david@example.com', plan: 'Basic', status: 'expired', phone: '+1234567894' }
            ];
            
            searchResults = mockResults.filter(member => {
                const matchesQuery = member.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                                   member.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
                                   member.phone.includes(searchQuery);
                
                const matchesFilter = searchFilter === 'all' || member.status === searchFilter;
                
                return matchesQuery && matchesFilter;
            });
        }
        
        // Display results
        if (searchResults.length === 0) {
            resultsDiv.innerHTML = `
                <div class="no-results">
                    <i class="fas fa-search"></i>
                    <h3>No members found</h3>
                    <p>No members match your search criteria "${searchQuery}"</p>
                    <p>Try searching by name, email, or phone number</p>
                </div>
            `;
        } else {
            resultsDiv.innerHTML = `
                <div class="search-results-header">
                    <h3>Found ${searchResults.length} member(s) matching "${searchQuery}"</h3>
                </div>
                <div class="search-results-list">
                    ${searchResults.map(member => `
                        <div class="search-result-item">
                            <div class="member-avatar">
                                <i class="fas fa-user"></i>
                            </div>
                            <div class="member-info">
                                <h4>${member.name}</h4>
                                <p><i class="fas fa-envelope"></i> ${member.email}</p>
                                <p><i class="fas fa-phone"></i> ${member.phone}</p>
                            </div>
                            <div class="member-details">
                                <span class="plan-badge">${member.plan}</span>
                                <span class="status-badge ${member.status}">${member.status.toUpperCase()}</span>
                            </div>
                        </div>
                    `).join('')}
                </div>
            `;
        }
        
        logAction(`Member search completed: "${searchQuery}" (${searchResults.length} results)`);
        
    } catch (error) {
        resultsDiv.innerHTML = `
            <div class="search-error">
                <i class="fas fa-exclamation-triangle"></i>
                <h3>Search Error</h3>
                <p>Unable to search members. Please try again.</p>
                <button onclick="searchMember()" class="retry-btn">
                    <i class="fas fa-redo"></i> Retry Search
                </button>
            </div>
        `;
        logAction(`Member search error: ${error.message}`, 'error');
        showToast('Search failed. Please try again.', 'error');
    }
}

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
    // Show loading screen
    showLoadingScreen();
    
    // Initialize default section
    showSection('home');
    
    // Handle browser back/forward
    window.addEventListener('popstate', (e) => {
        const section = e.state?.section || 'home';
        showSection(section);
    });
    
    // Handle hash navigation
    if (window.location.hash) {
        const section = window.location.hash.substring(1);
        showSection(section);
    }
    
    // Hide loading screen
    hideLoadingScreen();
    
    // Show welcome toast
    setTimeout(() => {
        showToast('Welcome to GymPro! Your fitness management solution.', 'info');
    }, 2000);
    
    logAction('Application initialized', 'success');
});

// Contact form handler
document.addEventListener('DOMContentLoaded', () => {
    const contactForm = document.getElementById('contact-form');
    if (contactForm) {
        contactForm.addEventListener('submit', (e) => {
            e.preventDefault();
            
            // Simulate form submission
            const submitBtn = contactForm.querySelector('.contact-btn');
            const originalText = submitBtn.innerHTML;
            
            submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Sending...';
            submitBtn.disabled = true;
            
            setTimeout(() => {
                showToast('Message sent successfully! We\'ll get back to you soon.', 'success');
                contactForm.reset();
                submitBtn.innerHTML = originalText;
                submitBtn.disabled = false;
                logAction('Contact form submitted', 'info');
            }, 2000);
        });
    }
});

// Handle Enter key press in search input
function handleSearchKeyPress(event) {
    if (event.key === 'Enter') {
        event.preventDefault();
        searchMember();
    }
}

// Clear search function
function clearSearch() {
    const searchInput = document.getElementById('search-input');
    const searchFilter = document.getElementById('search-filter');
    const resultsDiv = document.getElementById('search-results');
    
    if (searchInput) searchInput.value = '';
    if (searchFilter) searchFilter.value = 'all';
    if (resultsDiv) resultsDiv.innerHTML = '';
    
    searchInput?.focus();
    showToast('Search cleared', 'info');
    logAction('Search cleared');
}

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
    // Ctrl/Cmd + K for search
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        showSection('search');
        setTimeout(() => {
            const searchInput = document.getElementById('search-input');
            if (searchInput) searchInput.focus();
        }, 100);
    }
    
    // Escape to close mobile menu
    if (e.key === 'Escape') {
        const navMenu = document.querySelector('.nav-menu');
        if (navMenu && navMenu.classList.contains('active')) {
            navMenu.classList.remove('active');
        }
    }
});

// Auto-save form data to localStorage
function setupAutoSave() {
    const forms = document.querySelectorAll('form');
    forms.forEach(form => {
        const inputs = form.querySelectorAll('input, textarea, select');
        inputs.forEach(input => {
            input.addEventListener('input', () => {
                const formData = new FormData(form);
                const data = Object.fromEntries(formData);
                localStorage.setItem(`form_${form.id}`, JSON.stringify(data));
            });
        });
    });
}

// Restore form data from localStorage
function restoreFormData() {
    const forms = document.querySelectorAll('form');
    forms.forEach(form => {
        const savedData = localStorage.getItem(`form_${form.id}`);
        if (savedData) {
            const data = JSON.parse(savedData);
            Object.keys(data).forEach(key => {
                const input = form.querySelector(`[name="${key}"]`);
                if (input) input.value = data[key];
            });
        }
    });
}

// Performance monitoring
function trackPerformance() {
    if ('performance' in window) {
        window.addEventListener('load', () => {
            const perfData = performance.getEntriesByType('navigation')[0];
            const loadTime = perfData.loadEventEnd - perfData.loadEventStart;
            logAction(`Page load time: ${loadTime}ms`, 'info');
        });
    }
}

// Initialize performance tracking
trackPerformance();

// Package Management Functions
async function savePackage(e) {
    e.preventDefault();
    const packageData = {
        name: document.getElementById('package-name').value,
        description: document.getElementById('package-description').value,
        pricing: {
            '1month': parseInt(document.getElementById('price-1month').value),
            '3month': parseInt(document.getElementById('price-3month').value),
            '6month': parseInt(document.getElementById('price-6month').value),
            '12month': parseInt(document.getElementById('price-12month').value)
        },
        features: document.getElementById('package-features').value.split('\n').filter(f => f.trim()),
        createdAt: new Date(),
        active: true
    };

    try {
        await db.collection('packages').add(packageData);
        logAction(`Package created: ${packageData.name}`);
        document.getElementById('package-form').reset();
        loadPackages();
        loadMemberPlanOptions();
        alert('Package saved successfully!');
    } catch (error) {
        console.error('Error saving package:', error);
        alert('Error saving package');
    }
}

async function loadPackages() {
    const packagesContainer = document.getElementById('packages-container');
    if (!packagesContainer) return;
    
    packagesContainer.innerHTML = '';

    try {
        const querySnapshot = await db.collection('packages').where('active', '==', true).get();
        querySnapshot.forEach((doc) => {
            const pkg = doc.data();
            const packageCard = document.createElement('div');
            packageCard.className = 'package-card';
            packageCard.innerHTML = `
                <div class="package-header">
                    <h4>${pkg.name}</h4>
                    <div class="package-actions">
                        <button onclick="editPackage('${doc.id}')" class="edit-btn">Edit</button>
                        <button onclick="deletePackage('${doc.id}')" class="delete-btn">Delete</button>
                    </div>
                </div>
                <p class="package-description">${pkg.description}</p>
                <div class="package-pricing">
                    <div class="price-item">1 Month: ₹${pkg.pricing['1month']}</div>
                    <div class="price-item">3 Months: ₹${pkg.pricing['3month']}</div>
                    <div class="price-item">6 Months: ₹${pkg.pricing['6month']}</div>
                    <div class="price-item">12 Months: ₹${pkg.pricing['12month']}</div>
                </div>
                <div class="package-features">
                    <h5>Features:</h5>
                    <ul>
                        ${pkg.features.map(feature => `<li>${feature}</li>`).join('')}
                    </ul>
                </div>
            `;
            packagesContainer.appendChild(packageCard);
        });
    } catch (error) {
        console.error('Error loading packages:', error);
    }
}

async function loadMemberPlanOptions() {
    const planSelect = document.getElementById('member-plan');
    if (!planSelect) return;

    planSelect.innerHTML = '<option value="">Select Plan</option>';

    try {
        const querySnapshot = await db.collection('packages').where('active', '==', true).get();
        querySnapshot.forEach((doc) => {
            const pkg = doc.data();
            const option = document.createElement('option');
            option.value = doc.id;
            option.textContent = pkg.name;
            option.dataset.pricing = JSON.stringify(pkg.pricing);
            planSelect.appendChild(option);
        });
    } catch (error) {
        console.error('Error loading plan options:', error);
    }
}

async function deletePackage(id) {
    if (confirm('Are you sure you want to delete this package?')) {
        try {
            await db.collection('packages').doc(id).update({ active: false });
            logAction(`Package deleted: ${id}`);
            loadPackages();
            loadMemberPlanOptions();
            alert('Package deleted successfully!');
        } catch (error) {
            console.error('Error deleting package:', error);
        }
    }
}

function updatePlanPrice() {
    const planSelect = document.getElementById('member-plan');
    const durationSelect = document.getElementById('member-duration');
    const priceDisplay = document.getElementById('selected-plan-price');
    
    if (!planSelect || !durationSelect || !priceDisplay) return;

    const selectedOption = planSelect.options[planSelect.selectedIndex];
    const duration = durationSelect.value;

    if (selectedOption && selectedOption.dataset.pricing && duration) {
        const pricing = JSON.parse(selectedOption.dataset.pricing);
        const price = pricing[duration];
        priceDisplay.innerHTML = `<strong>Selected Plan: ${selectedOption.textContent} (${duration.replace('month', ' Month')}) - ₹${price}</strong>`;
    } else {
        priceDisplay.innerHTML = '';
    }
}
// Enhanced Member Management Functions
async function addMember(e) {
    e.preventDefault();
    const planSelect = document.getElementById('member-plan');
    const selectedOption = planSelect.options[planSelect.selectedIndex];
    const duration = document.getElementById('member-duration').value;
    const startDate = new Date(document.getElementById('member-start-date').value);
    
    if (!selectedOption.dataset.pricing) {
        alert('Please select a valid plan');
        return;
    }

    const pricing = JSON.parse(selectedOption.dataset.pricing);
    const price = pricing[duration];
    
    // Calculate expiry date
    const expiryDate = new Date(startDate);
    const months = parseInt(duration.replace('month', ''));
    expiryDate.setMonth(expiryDate.getMonth() + months);

    const memberData = {
        name: document.getElementById('member-name').value,
        email: document.getElementById('member-email').value,
        phone: document.getElementById('member-phone').value,
        dob: document.getElementById('member-dob').value,
        address: document.getElementById('member-address').value,
        emergencyContact: document.getElementById('member-emergency-contact').value,
        medicalNotes: document.getElementById('member-medical-notes').value,
        password: document.getElementById('member-phone').value, // Password is phone number
        plan: selectedOption.textContent,
        planId: planSelect.value,
        duration: duration,
        price: price,
        startDate: startDate,
        expiryDate: expiryDate,
        status: 'active',
        createdAt: new Date(),
        lastPayment: new Date()
    };

    try {
        const docRef = await db.collection('members').add(memberData);
        
        // Generate initial bill
        await generateMemberBill(docRef.id, memberData);
        
        logAction(`Member added: ${memberData.name}`);
        document.getElementById('add-member-form').reset();
        document.getElementById('selected-plan-price').innerHTML = '';
        loadMembers();
        loadMemberStats();
        alert('Member added successfully!');
    } catch (error) {
        console.error('Error adding member:', error);
        alert('Error adding member');
    }
}

async function loadMembers() {
    const membersList = document.getElementById('members-list');
    if (!membersList) return;
    
    membersList.innerHTML = '';

    try {
        const querySnapshot = await db.collection('members').orderBy('createdAt', 'desc').get();
        let count = 1;
        querySnapshot.forEach((docSnap) => {
            const member = docSnap.data();
            const expiryDate = member.expiryDate.toDate();
            const isExpired = expiryDate < new Date();
            const status = isExpired ? 'expired' : member.status;
            
            const row = document.createElement('tr');
            row.className = isExpired ? 'expired-member' : '';
            row.innerHTML = `
                <td>${count}</td>
                <td>${member.name}</td>
                <td>${member.email}</td>
                <td>${member.phone}</td>
                <td>${member.plan}</td>
                <td>${member.duration.replace('month', ' Month')}</td>
                <td><span class="status-badge ${status}">${status.toUpperCase()}</span></td>
                <td>${expiryDate.toLocaleDateString()}</td>
                <td class="action-buttons">
                    <button onclick="viewMemberDetails('${docSnap.id}')" class="view-btn">View</button>
                    <button onclick="renewMembership('${docSnap.id}')" class="renew-btn">Renew</button>
                    <button onclick="generateBill('${docSnap.id}')" class="bill-btn">Bill</button>
                    <button onclick="deleteMember('${docSnap.id}')" class="delete-btn">Delete</button>
                </td>
            `;
            membersList.appendChild(row);
            count++;
        });
    } catch (error) {
        console.error('Error loading members:', error);
    }
}

async function loadMemberStats() {
    try {
        const querySnapshot = await db.collection('members').get();
        let totalMembers = 0;
        let activeMembers = 0;
        let expiredMembers = 0;
        let monthlyRevenue = 0;
        
        const currentMonth = new Date().getMonth();
        const currentYear = new Date().getFullYear();

        querySnapshot.forEach((doc) => {
            const member = doc.data();
            totalMembers++;
            
            const expiryDate = member.expiryDate.toDate();
            if (expiryDate > new Date()) {
                activeMembers++;
            } else {
                expiredMembers++;
            }
            
            // Calculate monthly revenue (members who paid this month)
            const lastPayment = member.lastPayment.toDate();
            if (lastPayment.getMonth() === currentMonth && lastPayment.getFullYear() === currentYear) {
                monthlyRevenue += member.price || 0;
            }
        });

        document.getElementById('total-members').textContent = totalMembers;
        document.getElementById('active-members').textContent = activeMembers;
        document.getElementById('expired-members').textContent = expiredMembers;
        document.getElementById('monthly-revenue').textContent = `₹${monthlyRevenue.toLocaleString()}`;
    } catch (error) {
        console.error('Error loading member stats:', error);
    }
}

async function viewMemberDetails(id) {
    try {
        const doc = await db.collection('members').doc(id).get();
        const member = doc.data();
        
        const details = `
            Name: ${member.name}
            Email: ${member.email}
            Phone: ${member.phone}
            Plan: ${member.plan} (${member.duration.replace('month', ' Month')})
            Price: ₹${member.price}
            Start Date: ${member.startDate.toDate().toLocaleDateString()}
            Expiry Date: ${member.expiryDate.toDate().toLocaleDateString()}
            Status: ${member.status}
            Address: ${member.address || 'N/A'}
            Emergency Contact: ${member.emergencyContact || 'N/A'}
            Medical Notes: ${member.medicalNotes || 'None'}
        `;
        
        alert(details);
    } catch (error) {
        console.error('Error viewing member details:', error);
    }
}

async function renewMembership(id) {
    const duration = prompt('Select duration:\n1 - 1 Month\n2 - 3 Months\n3 - 6 Months\n4 - 12 Months\nEnter choice (1-4):');
    const durationMap = { '1': '1month', '2': '3month', '3': '6month', '4': '12month' };
    const selectedDuration = durationMap[duration];
    
    if (!selectedDuration) {
        alert('Invalid selection');
        return;
    }

    try {
        const doc = await db.collection('members').doc(id).get();
        const member = doc.data();
        
        // Get current plan pricing
        const planDoc = await db.collection('packages').doc(member.planId).get();
        const planData = planDoc.data();
        const newPrice = planData.pricing[selectedDuration];
        
        const currentExpiry = member.expiryDate.toDate();
        const newExpiry = new Date(Math.max(currentExpiry, new Date()));
        const months = parseInt(selectedDuration.replace('month', ''));
        newExpiry.setMonth(newExpiry.getMonth() + months);
        
        await db.collection('members').doc(id).update({
            duration: selectedDuration,
            price: newPrice,
            expiryDate: newExpiry,
            status: 'active',
            lastPayment: new Date()
        });
        
        // Generate renewal bill
        await generateMemberBill(id, { ...member, duration: selectedDuration, price: newPrice });
        
        logAction(`Membership renewed: ${member.name}`);
        loadMembers();
        loadMemberStats();
        alert('Membership renewed successfully!');
    } catch (error) {
        console.error('Error renewing membership:', error);
    }
}

async function generateMemberBill(memberId, memberData) {
    const billData = {
        memberId: memberId,
        memberName: memberData.name,
        memberEmail: memberData.email,
        plan: memberData.plan,
        duration: memberData.duration,
        amount: memberData.price,
        billDate: new Date(),
        dueDate: memberData.expiryDate,
        status: 'paid',
        billNumber: `BILL-${Date.now()}`,
        paymentMethod: 'cash'
    };

    try {
        await db.collection('bills').add(billData);
        logAction(`Bill generated for member: ${memberData.name}`);
    } catch (error) {
        console.error('Error generating bill:', error);
    }
}

function filterMembers() {
    const searchTerm = document.getElementById('member-search').value.toLowerCase();
    const rows = document.querySelectorAll('#members-list tr');
    
    rows.forEach(row => {
        const text = row.textContent.toLowerCase();
        row.style.display = text.includes(searchTerm) ? '' : 'none';
    });
}

async function exportMembersList() {
    try {
        const querySnapshot = await db.collection('members').get();
        let csvContent = 'Name,Email,Phone,Plan,Duration,Status,Expiry Date,Price\n';
        
        querySnapshot.forEach((doc) => {
            const member = doc.data();
            const expiryDate = member.expiryDate.toDate().toLocaleDateString();
            const isExpired = member.expiryDate.toDate() < new Date();
            const status = isExpired ? 'expired' : member.status;
            
            csvContent += `"${member.name}","${member.email}","${member.phone}","${member.plan}","${member.duration}","${status}","${expiryDate}","${member.price}"\n`;
        });
        
        const blob = new Blob([csvContent], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `members-list-${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
        
        logAction('Members list exported');
    } catch (error) {
        console.error('Error exporting members list:', error);
    }
}

async function updateMember(id) {
    // Simple update - in real app, show form
    const newName = prompt('Enter new name:');
    if (newName) {
        try {
            await updateDoc(doc(db, 'members', id), { name: newName });
            logAction(`Member updated: ${id}`);
            loadMembers();
        } catch (error) {
            console.error('Error updating member:', error);
        }
    }
}

async function deleteMember(id) {
    if (confirm('Are you sure you want to delete this member? This action cannot be undone.')) {
        try {
            await db.collection('members').doc(id).delete();
            logAction(`Member deleted: ${id}`);
            loadMembers();
            loadMemberStats();
            alert('Member deleted successfully!');
        } catch (error) {
            console.error('Error deleting member:', error);
        }
    }
}

function generateBill(id) {
    // Get member data and generate bill
    db.collection('members').doc(id).get().then((doc) => {
        if (doc.exists) {
            const member = doc.data();
            generateMemberBill(id, member).then(() => {
                alert(`Bill generated for ${member.name}`);
                logAction(`Bill generation completed for member ${member.name}`);
            });
        }
    });
}

function createBill() {
    logAction('Bill creation simulated');
    alert('Bill creation simulated');
}

function exportReport() {
    logAction('Report export simulated');
    alert('Report export simulated');
}

function generateBill(id) {
    logAction(`Bill generation simulated for member ${id}`);
    alert(`Bill generated for member ${id}`);
}

function importList() {
    logAction('Import list simulated');
    alert('Import list simulated');
}

// User Functions
async function loadProfile() {
    if (!currentUser) return;

    try {
        const member = await getMemberProfile(currentUser.email);
        if (!member) return;

        upsertStoredMemberProfile(member);
        upsertStoredMemberCredential(member);

        const name = member.name || currentUser.name || 'Member';
        const email = normalizeEmail(member.email || currentUser.email);
        const plan = member.plan || 'Basic';
        const expiryDate = toDate(member.expiryDate);
        const isExpired = expiryDate ? expiryDate < new Date() : false;
        const status = isExpired ? 'expired' : (member.status || 'active');

        const userNameEl = document.getElementById('user-name');
        if (userNameEl) userNameEl.textContent = name;

        const userEmailEl = document.getElementById('user-email');
        if (userEmailEl) userEmailEl.textContent = email;

        const planBadgeEl = document.getElementById('user-plan-badge');
        if (planBadgeEl) {
            planBadgeEl.textContent = `${plan} Member`;
            planBadgeEl.className = 'plan-badge';
            planBadgeEl.classList.add(String(plan).toLowerCase());
        }

        const statusEl = document.getElementById('membership-status');
        if (statusEl) {
            statusEl.textContent = status.charAt(0).toUpperCase() + status.slice(1);
            statusEl.className = `status-value ${status}`;
        }

        const expiryDateEl = document.getElementById('expiry-date');
        if (expiryDateEl) expiryDateEl.textContent = formatDisplayDate(expiryDate);

        const daysRemainingEl = document.getElementById('days-remaining');
        if (daysRemainingEl) daysRemainingEl.textContent = getDaysRemainingText(expiryDate);

        const profileNameEl = document.getElementById('profile-name');
        if (profileNameEl) profileNameEl.value = name;

        const profileEmailEl = document.getElementById('profile-email');
        if (profileEmailEl) profileEmailEl.value = email;

        const profilePhoneEl = document.getElementById('profile-phone');
        if (profilePhoneEl) profilePhoneEl.value = member.phone || '';

        const profileDobEl = document.getElementById('profile-dob');
        if (profileDobEl) profileDobEl.value = member.dob || '';

        const profileAddressEl = document.getElementById('profile-address');
        if (profileAddressEl) profileAddressEl.value = member.address || '';

        const emergencyNameEl = document.getElementById('emergency-name');
        if (emergencyNameEl) emergencyNameEl.value = member.emergencyContact || '';

        const emergencyPhoneEl = document.getElementById('emergency-phone');
        if (emergencyPhoneEl) emergencyPhoneEl.value = member.phone || '';
    } catch (error) {
        console.error('Error loading profile:', error);
    }
}

function renderUserBills(bills, container) {
    if (!container) return;

    if (!Array.isArray(bills) || bills.length === 0) {
        container.innerHTML = '<p class="no-bill-data">No billing records available.</p>';
        return;
    }

    container.innerHTML = bills.map((bill, index) => {
        const amount = bill.amount || bill.price || 0;
        const planName = bill.plan || 'Membership';
        const status = (bill.status || 'paid').toLowerCase();
        const billDate = formatDisplayDate(bill.billDate || bill.createdAt || bill.lastPayment);
        const billNumber = bill.billNumber || `REG-${index + 1}`;

        return `
            <div class="payment-item">
                <div class="payment-info">
                    <h4>${planName}</h4>
                    <p>Payment ID: #${billNumber}</p>
                </div>
                <div class="payment-details">
                    <span class="payment-amount">Rs${Number(amount).toLocaleString()}</span>
                    <span class="payment-date">${billDate}</span>
                    <span class="payment-status ${status}">${status.toUpperCase()}</span>
                </div>
            </div>
        `;
    }).join('');
}

async function loadBills() {
    if (!currentUser) return;

    const billsDiv = document.querySelector('.payment-history') || document.getElementById('bills-list');
    if (!billsDiv) return;

    let bills = [];

    try {
        const querySnapshot = await db.collection('bills')
            .where('memberEmail', '==', normalizeEmail(currentUser.email))
            .get();

        querySnapshot.forEach((doc) => {
            bills.push({ id: doc.id, ...doc.data() });
        });
    } catch (error) {
        logAction(`Using fallback bills: ${error.message}`, 'warning');
    }

    if (bills.length === 0) {
        const storedProfile = getStoredMemberProfileByEmail(currentUser.email);
        if (storedProfile) {
            bills = [{
                plan: `${storedProfile.plan || 'Basic'} Membership`,
                amount: storedProfile.price || 0,
                status: 'paid',
                billDate: storedProfile.lastPayment || new Date(),
                billNumber: `LOCAL-${Date.now()}`
            }];
        }
    }

    bills.sort((a, b) => {
        const first = toDate(a.billDate || a.createdAt || a.lastPayment);
        const second = toDate(b.billDate || b.createdAt || b.lastPayment);
        return (second?.getTime() || 0) - (first?.getTime() || 0);
    });

    renderUserBills(bills, billsDiv);
}

// Search Function
async function searchMember() {
    const searchQuery = document.getElementById('search-input').value;
    const resultsDiv = document.getElementById('search-results');
    resultsDiv.innerHTML = '';

    try {
        const querySnapshot = await db.collection('members')
            .where('name', '==', searchQuery)
            .get();

        if (querySnapshot.empty) {
            resultsDiv.innerHTML = '<p>No member found</p>';
        } else {
            querySnapshot.forEach((doc) => {
                const member = doc.data();
                resultsDiv.innerHTML += `<p><strong>${member.name}</strong> - ${member.email} - ${member.plan}</p>`;
            });
        }
    } catch (error) {
        console.error('Error searching member:', error);
        resultsDiv.innerHTML = '<p>Error searching member</p>';
    }
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    showSection('home');
});

// Admin Section Navigation
function showAdminSection(section) {
    const sections = document.querySelectorAll('.admin-section');
    sections.forEach(sec => sec.style.display = 'none');
    
    const targetSection = document.getElementById(section + '-section');
    if (targetSection) {
        targetSection.style.display = 'block';
        
        // Load data when switching to member list
        if (section === 'member-list') {
            loadMembers();
            loadMemberStats();
        }
        // Load packages when switching to package section
        else if (section === 'package') {
            loadPackages();
            loadMemberPlanOptions();
        }
    }
}

function toggleSubmenu(element) {
    const submenu = element.nextElementSibling;
    submenu.style.display = submenu.style.display === 'block' ? 'none' : 'block';
}

function exportList() {
    logAction('Export list simulated');
    alert('Export list simulated');
}

function addExportBill() {
    logAction('Add export bill simulated');
    alert('Add export bill simulated');
}

// User Functions
async function loadPlanAmounts() {
    if (!currentUser) return;

    const planSelect = document.getElementById('plan-select');
    const planAmountsDiv = document.getElementById('plan-amounts');
    if (!planSelect && !planAmountsDiv) return;

    try {
        const member = await getMemberProfile(currentUser.email);
        if (!member) return;

        const planAmounts = member.planAmounts || { ...DEFAULT_PLAN_AMOUNTS };

        if (planSelect && member.plan) {
            const hasMatchingOption = Array.from(planSelect.options)
                .some((option) => option.value === member.plan);
            if (hasMatchingOption) {
                planSelect.value = member.plan;
            }
        }

        if (planAmountsDiv) {
            planAmountsDiv.innerHTML = `
                <p>1 Month: Rs${planAmounts['1month'] || 0}</p>
                <p>3 Months: Rs${planAmounts['3month'] || 0}</p>
                <p>6 Months: Rs${planAmounts['6month'] || 0}</p>
                <p>12 Months: Rs${planAmounts['12month'] || 0}</p>
            `;
        }
    } catch (error) {
        console.error('Error loading plan amounts:', error);
    }
}

function showPlanAmounts() {
    const planSelect = document.getElementById('plan-select');
    const planAmountsDiv = document.getElementById('plan-amounts');
    const selectedPlan = planSelect.value;

    if (!currentUser) return;

    db.collection('members').where('email', '==', currentUser.email).get().then((querySnapshot) => {
        if (!querySnapshot.empty) {
            const member = querySnapshot.docs[0].data();
            const planAmounts = member.planAmounts || {};
            planAmountsDiv.innerHTML = `
                <p>1 Month: ₹${planAmounts['1month'] || 0}</p>
                <p>3 Months: ₹${planAmounts['3month'] || 0}</p>
                <p>6 Months: ₹${planAmounts['6month'] || 0}</p>
                <p>12 Months: ₹${planAmounts['12month'] || 0}</p>
            `;
        }
    });
}

async function updatePlan() {
    if (!currentUser) return;
    const planSelect = document.getElementById('plan-select');
    const newPlan = planSelect.value;

    try {
        const querySnapshot = await db.collection('members').where('email', '==', currentUser.email).get();
        if (!querySnapshot.empty) {
            const docId = querySnapshot.docs[0].id;
            await db.collection('members').doc(docId).update({ plan: newPlan });
            logAction(`Plan updated to ${newPlan}`);
            alert('Plan updated successfully!');
            loadProfile();
        }
    } catch (error) {
        console.error('Error updating plan:', error);
    }
}

// Override legacy handlers with resilient user-plan behavior.
function showPlanAmounts() {
    loadPlanAmounts();
}

async function updatePlan() {
    if (!currentUser) return;

    const planSelect = document.getElementById('plan-select');
    if (!planSelect) {
        showToast('Plan update is unavailable in this view.', 'warning');
        return;
    }

    const newPlan = planSelect.value;
    if (!newPlan) {
        showToast('Please choose a plan first.', 'warning');
        return;
    }

    try {
        const firebaseMember = await findMemberByEmail(currentUser.email);
        if (firebaseMember?.id) {
            await db.collection('members').doc(firebaseMember.id).update({ plan: newPlan });
        }

        const storedProfile = getStoredMemberProfileByEmail(currentUser.email) || {
            email: currentUser.email,
            name: currentUser.name || 'Member'
        };
        upsertStoredMemberProfile({ ...storedProfile, plan: newPlan });

        logAction(`Plan updated to ${newPlan}`);
        alert('Plan updated successfully!');
        await loadProfile();
    } catch (error) {
        console.error('Error updating plan:', error);
    }
}

function changePassword() {
    const newPassword = prompt('Enter new password:');
    if (newPassword) {
        // In a real app, send OTP to email and verify
        logAction('Password change requested');
        alert('OTP sent to your email. Password change simulated.');
    }
}

// Make functions global for HTML access
window.showSection = showSection;
window.setRole = setRole;
window.searchMember = searchMember;
window.updateMember = updateMember;
window.deleteMember = deleteMember;
window.generateBill = generateBill;
window.createBill = createBill;
window.exportReport = exportReport;
window.showAdminSection = showAdminSection;
window.toggleSubmenu = toggleSubmenu;
window.exportList = exportList;
window.addExportBill = addExportBill;
window.changePassword = changePassword;
window.updatePlan = updatePlan;
window.savePackage = savePackage;
window.deletePackage = deletePackage;
window.updatePlanPrice = updatePlanPrice;
window.viewMemberDetails = viewMemberDetails;
window.renewMembership = renewMembership;
window.filterMembers = filterMembers;
window.exportMembersList = exportMembersList;

// Additional Admin Functions for Enhanced Features

// Dashboard Functions
async function loadDashboardData() {
    try {
        // Load recent activity
        const recentActivity = [
            { icon: 'fas fa-user-plus', title: 'New member registered', description: 'John Doe joined Premium plan', time: '2 hours ago' },
            { icon: 'fas fa-credit-card', title: 'Payment received', description: '₹5,000 from Jane Smith', time: '4 hours ago' },
            { icon: 'fas fa-user-times', title: 'Membership expired', description: 'Mike Johnson\'s membership expired', time: '1 day ago' },
            { icon: 'fas fa-cog', title: 'System backup completed', description: 'Daily backup successful', time: '1 day ago' }
        ];
        
        const activityContainer = document.getElementById('recent-activity');
        if (activityContainer) {
            activityContainer.innerHTML = recentActivity.map(activity => `
                <div class="activity-item">
                    <div class="activity-icon">
                        <i class="${activity.icon}"></i>
                    </div>
                    <div class="activity-content">
                        <h4>${activity.title}</h4>
                        <p>${activity.description}</p>
                    </div>
                    <div class="activity-time">${activity.time}</div>
                </div>
            `).join('');
        }
        
        // Update widget values
        const totalRevenue = document.getElementById('total-revenue');
        const widgetTotalMembers = document.getElementById('widget-total-members');
        const widgetActiveMembers = document.getElementById('widget-active-members');
        const widgetExpiredMembers = document.getElementById('widget-expired-members');
        
        if (totalRevenue) totalRevenue.textContent = '₹1,25,000';
        if (widgetTotalMembers) widgetTotalMembers.textContent = '150';
        if (widgetActiveMembers) widgetActiveMembers.textContent = '135';
        if (widgetExpiredMembers) widgetExpiredMembers.textContent = '15';
        
        logAction('Dashboard data loaded successfully', 'success');
        
    } catch (error) {
        logAction(`Dashboard data load error: ${error.message}`, 'error');
        showToast('Failed to load dashboard data', 'error');
    }
}

// Settings Functions
function showSettingsTab(tabName) {
    // Update tab buttons
    document.querySelectorAll('.settings-tab').forEach(tab => {
        tab.classList.remove('active');
    });
    document.querySelector(`[onclick="showSettingsTab('${tabName}')"]`).classList.add('active');
    
    // Update panels
    document.querySelectorAll('.settings-panel').forEach(panel => {
        panel.classList.remove('active');
    });
    document.getElementById(`${tabName}-settings`).classList.add('active');
    
    logAction(`Settings tab switched to: ${tabName}`);
}

function saveSettings() {
    const saveBtn = document.querySelector('.save-settings-btn');
    const originalText = saveBtn.innerHTML;
    
    saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
    saveBtn.disabled = true;
    
    setTimeout(() => {
        showToast('Settings saved successfully!', 'success');
        saveBtn.innerHTML = originalText;
        saveBtn.disabled = false;
        logAction('Settings saved', 'success');
    }, 1500);
}

function resetSettings() {
    if (confirm('Are you sure you want to reset all settings to default? This action cannot be undone.')) {
        showToast('Settings reset to default values', 'info');
        logAction('Settings reset to default', 'info');
    }
}

function createBackup() {
    const backupBtn = document.querySelector('[onclick="createBackup()"]');
    const originalText = backupBtn.innerHTML;
    
    backupBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating...';
    backupBtn.disabled = true;
    
    setTimeout(() => {
        showToast('Backup created successfully!', 'success');
        backupBtn.innerHTML = originalText;
        backupBtn.disabled = false;
        logAction('Manual backup created', 'success');
    }, 3000);
}

function restoreBackup() {
    if (confirm('Are you sure you want to restore from backup? This will overwrite current data.')) {
        showToast('Backup restoration initiated', 'info');
        logAction('Backup restoration started', 'info');
    }
}

// Reports Functions
function generateCustomReport() {
    const dateRange = document.getElementById('date-range')?.value || '30';
    const reportType = document.getElementById('report-type')?.value || 'revenue';
    
    const generateBtn = document.querySelector('.generate-report-btn');
    const originalText = generateBtn.innerHTML;
    
    generateBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generating...';
    generateBtn.disabled = true;
    
    setTimeout(() => {
        showToast(`${reportType.charAt(0).toUpperCase() + reportType.slice(1)} report generated for last ${dateRange} days`, 'success');
        generateBtn.innerHTML = originalText;
        generateBtn.disabled = false;
        logAction(`Custom report generated: ${reportType} (${dateRange} days)`, 'success');
    }, 2000);
}

function generateReport() {
    showToast('Generating comprehensive report...', 'info');
    
    setTimeout(() => {
        const reportData = {
            totalMembers: 150,
            activeMembers: 135,
            expiredMembers: 15,
            totalRevenue: 125000,
            monthlyAverage: 25000
        };
        
        // Create and download report
        const reportContent = `
GymPro Management Report
Generated: ${new Date().toLocaleDateString()}

=== MEMBER STATISTICS ===
Total Members: ${reportData.totalMembers}
Active Members: ${reportData.activeMembers}
Expired Members: ${reportData.expiredMembers}

=== FINANCIAL SUMMARY ===
Total Revenue: ₹${reportData.totalRevenue.toLocaleString()}
Monthly Average: ₹${reportData.monthlyAverage.toLocaleString()}

=== RECOMMENDATIONS ===
- Follow up with ${reportData.expiredMembers} expired members
- Consider promotional offers for member retention
- Review pricing strategy for optimal revenue
        `;
        
        const blob = new Blob([reportContent], { type: 'text/plain' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `gympro-report-${new Date().toISOString().split('T')[0]}.txt`;
        a.click();
        window.URL.revokeObjectURL(url);
        
        showToast('Report downloaded successfully!', 'success');
        logAction('Comprehensive report generated and downloaded', 'success');
    }, 1500);
}

// Enhanced Admin Section Navigation
function showAdminSection(section) {
    const sections = document.querySelectorAll('.admin-section');
    sections.forEach(sec => sec.style.display = 'none');
    
    const targetSection = document.getElementById(section + '-section');
    if (targetSection) {
        targetSection.style.display = 'block';
        
        // Update active nav link
        document.querySelectorAll('.sidebar .nav-link').forEach(link => {
            link.classList.remove('active');
        });
        document.querySelector(`[onclick="showAdminSection('${section}')"]`)?.classList.add('active');
        
        // Load section-specific data
        switch(section) {
            case 'dashboard':
                loadDashboardData();
                break;
            case 'member-list':
                loadMembers();
                loadMemberStats();
                break;
            case 'package':
                loadPackages();
                loadMemberPlanOptions();
                break;
            case 'reports':
                // Load report data if needed
                break;
            case 'settings':
                // Load current settings if needed
                break;
        }
        
        logAction(`Admin section switched to: ${section}`);
    }
}

// Logout function
function logout() {
    if (confirm('Are you sure you want to logout?')) {
        currentUser = null;
        currentRole = 'admin';
        
        // Clear any stored data
        localStorage.removeItem('currentUser');
        
        // Show logout message
        showToast('Logged out successfully', 'info');
        
        // Redirect to login
        setTimeout(() => {
            showSection('login');
        }, 1000);
        
        logAction('User logged out', 'info');
    }
}

// Enhanced Package Functions
async function editPackage(id) {
    try {
        const doc = await db.collection('packages').doc(id).get();
        const pkg = doc.data();
        
        // Pre-fill form with existing data
        document.getElementById('package-name').value = pkg.name;
        document.getElementById('package-description').value = pkg.description;
        document.getElementById('price-1month').value = pkg.pricing['1month'];
        document.getElementById('price-3month').value = pkg.pricing['3month'];
        document.getElementById('price-6month').value = pkg.pricing['6month'];
        document.getElementById('price-12month').value = pkg.pricing['12month'];
        document.getElementById('package-features').value = pkg.features.join('\n');
        
        // Change form to edit mode
        const form = document.getElementById('package-form');
        form.dataset.editId = id;
        form.querySelector('button').textContent = 'Update Package';
        
        showToast('Package loaded for editing', 'info');
        logAction(`Package edit mode: ${pkg.name}`, 'info');
        
    } catch (error) {
        showToast('Failed to load package for editing', 'error');
        logAction(`Package edit error: ${error.message}`, 'error');
    }
}

// Enhanced Member Functions
async function viewMemberDetails(id) {
    try {
        const doc = await db.collection('members').doc(id).get();
        const member = doc.data();
        
        // Create detailed modal instead of alert
        const modal = document.createElement('div');
        modal.className = 'member-details-modal';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>Member Details</h3>
                    <button onclick="this.closest('.member-details-modal').remove()" class="close-btn">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body">
                    <div class="member-info-grid">
                        <div class="info-item">
                            <label>Name:</label>
                            <span>${member.name}</span>
                        </div>
                        <div class="info-item">
                            <label>Email:</label>
                            <span>${member.email}</span>
                        </div>
                        <div class="info-item">
                            <label>Phone:</label>
                            <span>${member.phone}</span>
                        </div>
                        <div class="info-item">
                            <label>Plan:</label>
                            <span>${member.plan} (${member.duration?.replace('month', ' Month') || 'N/A'})</span>
                        </div>
                        <div class="info-item">
                            <label>Price:</label>
                            <span>₹${member.price || 'N/A'}</span>
                        </div>
                        <div class="info-item">
                            <label>Start Date:</label>
                            <span>${member.startDate?.toDate().toLocaleDateString() || 'N/A'}</span>
                        </div>
                        <div class="info-item">
                            <label>Expiry Date:</label>
                            <span>${member.expiryDate?.toDate().toLocaleDateString() || 'N/A'}</span>
                        </div>
                        <div class="info-item">
                            <label>Status:</label>
                            <span class="status-badge ${member.status || 'unknown'}">${(member.status || 'Unknown').toUpperCase()}</span>
                        </div>
                        <div class="info-item full-width">
                            <label>Address:</label>
                            <span>${member.address || 'N/A'}</span>
                        </div>
                        <div class="info-item full-width">
                            <label>Emergency Contact:</label>
                            <span>${member.emergencyContact || 'N/A'}</span>
                        </div>
                        <div class="info-item full-width">
                            <label>Medical Notes:</label>
                            <span>${member.medicalNotes || 'None'}</span>
                        </div>
                    </div>
                </div>
                <div class="modal-actions">
                    <button onclick="renewMembership('${id}')" class="btn-primary">
                        <i class="fas fa-refresh"></i> Renew Membership
                    </button>
                    <button onclick="generateBill('${id}')" class="btn-secondary">
                        <i class="fas fa-file-invoice"></i> Generate Bill
                    </button>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        
        // Add modal styles if not already present
        if (!document.getElementById('modal-styles')) {
            const styles = document.createElement('style');
            styles.id = 'modal-styles';
            styles.textContent = `
                .member-details-modal {
                    position: fixed;
                    top: 0;
                    left: 0;
                    width: 100%;
                    height: 100%;
                    background: rgba(0, 0, 0, 0.8);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    z-index: 10000;
                    animation: fadeIn 0.3s ease;
                }
                
                .modal-content {
                    background: var(--card-bg);
                    backdrop-filter: blur(20px);
                    border: 1px solid var(--border-color);
                    border-radius: var(--border-radius);
                    max-width: 600px;
                    width: 90%;
                    max-height: 80vh;
                    overflow-y: auto;
                }
                
                .modal-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    padding: 1.5rem;
                    border-bottom: 1px solid var(--border-color);
                }
                
                .modal-header h3 {
                    color: var(--text-light);
                    margin: 0;
                }
                
                .close-btn {
                    background: none;
                    border: none;
                    color: var(--text-muted);
                    cursor: pointer;
                    padding: 0.5rem;
                    border-radius: 50%;
                    transition: all 0.3s ease;
                }
                
                .close-btn:hover {
                    background: rgba(255, 255, 255, 0.1);
                    color: var(--text-light);
                }
                
                .modal-body {
                    padding: 1.5rem;
                }
                
                .member-info-grid {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 1rem;
                }
                
                .info-item {
                    display: flex;
                    flex-direction: column;
                    gap: 0.25rem;
                }
                
                .info-item.full-width {
                    grid-column: span 2;
                }
                
                .info-item label {
                    color: var(--text-muted);
                    font-weight: 500;
                    font-size: 0.9rem;
                }
                
                .info-item span {
                    color: var(--text-light);
                    font-weight: 600;
                }
                
                .modal-actions {
                    display: flex;
                    gap: 1rem;
                    padding: 1.5rem;
                    border-top: 1px solid var(--border-color);
                    justify-content: flex-end;
                }
                
                @media (max-width: 768px) {
                    .member-info-grid {
                        grid-template-columns: 1fr;
                    }
                    
                    .info-item.full-width {
                        grid-column: span 1;
                    }
                    
                    .modal-actions {
                        flex-direction: column;
                    }
                }
            `;
            document.head.appendChild(styles);
        }
        
        logAction(`Member details viewed: ${member.name}`, 'info');
        
    } catch (error) {
        showToast('Failed to load member details', 'error');
        logAction(`Member details error: ${error.message}`, 'error');
    }
}

// Update global function exports
window.showAdminSection = showAdminSection;
window.loadDashboardData = loadDashboardData;
window.showSettingsTab = showSettingsTab;
window.saveSettings = saveSettings;
window.resetSettings = resetSettings;
window.createBackup = createBackup;
window.restoreBackup = restoreBackup;
window.generateCustomReport = generateCustomReport;
window.generateReport = generateReport;
window.logout = logout;
window.editPackage = editPackage;
window.viewMemberDetails = viewMemberDetails;
window.handleSearchKeyPress = handleSearchKeyPress;
window.clearSearch = clearSearch;
window.showUserSection = showUserSection;
window.toggleFAQ = toggleFAQ;
window.toggleRegistrationMode = toggleRegistrationMode;
