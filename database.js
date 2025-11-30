const sqlite3 = require('sqlite3').verbose();
const { promisify } = require('util');
require('dotenv').config();

// SQLite database path - use /data for persistent storage on Amvera
const DB_PATH = process.env.DB_PATH || '/data/mytvs.db';

// Create SQLite connection
const db = new sqlite3.Database(DB_PATH, (err) => {
    if (err) {
        console.error('❌ SQLite connection failed:', err.message);
        process.exit(1);
    }
    console.log(`✅ SQLite connected successfully (${DB_PATH})`);
});

// Promisify database methods
db.runAsync = promisify(db.run.bind(db));
db.getAsync = promisify(db.get.bind(db));
db.allAsync = promisify(db.all.bind(db));

// Enable foreign keys
db.run('PRAGMA foreign_keys = ON');

// Test connection
async function testConnection() {
    try {
        await db.getAsync('SELECT 1');
        console.log('✅ SQLite database ready');
    } catch (error) {
        console.error('❌ SQLite connection failed:', error.message);
        process.exit(1);
    }
}

// Initialize database tables
async function createTables() {
    try {
        // Users table
        await db.runAsync(`
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                phone TEXT,
                device TEXT,
                country TEXT,
                country_id INTEGER,
                addons TEXT,
                period INTEGER DEFAULT 1,
                price INTEGER,
                promo_code TEXT,
                start_date TEXT,
                end_date TEXT,
                status TEXT DEFAULT 'active',
                iptv_login TEXT,
                iptv_password TEXT,
                notes TEXT,
                tags TEXT,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        `);

        await db.runAsync(`CREATE INDEX IF NOT EXISTS idx_email ON users(email)`);
        await db.runAsync(`CREATE INDEX IF NOT EXISTS idx_status ON users(status)`);

        // Countries table
        await db.runAsync(`
            CREATE TABLE IF NOT EXISTS countries (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                name_en TEXT,
                flag TEXT,
                channels INTEGER DEFAULT 0,
                price INTEGER DEFAULT 0,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Packages table
        await db.runAsync(`
            CREATE TABLE IF NOT EXISTS packages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                package_key TEXT UNIQUE NOT NULL,
                name TEXT NOT NULL,
                name_en TEXT,
                channels INTEGER DEFAULT 0,
                price INTEGER DEFAULT 0,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Promocodes table
        await db.runAsync(`
            CREATE TABLE IF NOT EXISTS promocodes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                code TEXT UNIQUE NOT NULL,
                discount INTEGER NOT NULL,
                max_uses INTEGER DEFAULT 0,
                used_count INTEGER DEFAULT 0,
                expires_at TEXT,
                is_active INTEGER DEFAULT 1,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        `);

        await db.runAsync(`CREATE INDEX IF NOT EXISTS idx_code ON promocodes(code)`);
        await db.runAsync(`CREATE INDEX IF NOT EXISTS idx_active ON promocodes(is_active)`);

        // Customization table
        await db.runAsync(`
            CREATE TABLE IF NOT EXISTS customization (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                site_name TEXT,
                hero_title TEXT,
                hero_subtitle TEXT,
                updated_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        `);

        console.log('✅ All tables created successfully');
    } catch (error) {
        console.error('❌ Error creating tables:', error);
        throw error;
    }
}

// ============================================
// USER OPERATIONS
// ============================================

async function createUser(userData) {
    const result = await db.runAsync(
        `INSERT INTO users (
            name, email, password, phone, device, country, country_id, addons, period, price,
            promo_code, start_date, end_date, status, iptv_login, iptv_password, notes, tags
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            userData.name,
            userData.email,
            userData.password,
            userData.phone || '',
            userData.device || '',
            userData.country,
            userData.countryId,
            JSON.stringify(userData.addons || []),
            userData.period || 1,
            userData.price,
            userData.promoCode || null,
            userData.startDate,
            userData.endDate,
            userData.status || 'active',
            userData.iptvLogin || '',
            userData.iptvPassword || '',
            userData.notes || '',
            JSON.stringify(userData.tags || [])
        ]
    );
    return result.lastID;
}

async function getUserByEmail(email) {
    return await db.getAsync('SELECT * FROM users WHERE email = ?', [email]);
}

async function getUserById(id) {
    return await db.getAsync('SELECT * FROM users WHERE id = ?', [id]);
}

async function getAllUsers() {
    return await db.allAsync('SELECT * FROM users ORDER BY created_at DESC');
}

async function updateUser(id, userData) {
    const fields = [];
    const values = [];

    if (userData.name !== undefined) { fields.push('name = ?'); values.push(userData.name); }
    if (userData.email !== undefined) { fields.push('email = ?'); values.push(userData.email); }
    if (userData.phone !== undefined) { fields.push('phone = ?'); values.push(userData.phone); }
    if (userData.device !== undefined) { fields.push('device = ?'); values.push(userData.device); }
    if (userData.country !== undefined) { fields.push('country = ?'); values.push(userData.country); }
    if (userData.period !== undefined) { fields.push('period = ?'); values.push(userData.period); }
    if (userData.price !== undefined) { fields.push('price = ?'); values.push(userData.price); }
    if (userData.status !== undefined) { fields.push('status = ?'); values.push(userData.status); }
    if (userData.endDate !== undefined) { fields.push('end_date = ?'); values.push(userData.endDate); }
    if (userData.iptvLogin !== undefined) { fields.push('iptv_login = ?'); values.push(userData.iptvLogin); }
    if (userData.iptvPassword !== undefined) { fields.push('iptv_password = ?'); values.push(userData.iptvPassword); }
    if (userData.notes !== undefined) { fields.push('notes = ?'); values.push(userData.notes); }
    if (userData.tags !== undefined) { fields.push('tags = ?'); values.push(JSON.stringify(userData.tags)); }

    if (fields.length === 0) return;

    values.push(id);
    await db.runAsync(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, values);
}

async function deleteUser(id) {
    await db.runAsync('DELETE FROM users WHERE id = ?', [id]);
}

// ============================================
// COUNTRY OPERATIONS
// ============================================

async function getAllCountries() {
    return await db.allAsync('SELECT * FROM countries ORDER BY name');
}

async function getCountryById(id) {
    return await db.getAsync('SELECT * FROM countries WHERE id = ?', [id]);
}

async function createCountry(countryData) {
    const result = await db.runAsync(
        'INSERT INTO countries (name, name_en, flag, channels, price) VALUES (?, ?, ?, ?, ?)',
        [countryData.name, countryData.name_en, countryData.flag, countryData.channels, countryData.price]
    );
    return result.lastID;
}

async function updateCountry(id, countryData) {
    const fields = [];
    const values = [];

    if (countryData.name !== undefined) { fields.push('name = ?'); values.push(countryData.name); }
    if (countryData.name_en !== undefined) { fields.push('name_en = ?'); values.push(countryData.name_en); }
    if (countryData.flag !== undefined) { fields.push('flag = ?'); values.push(countryData.flag); }
    if (countryData.channels !== undefined) { fields.push('channels = ?'); values.push(countryData.channels); }
    if (countryData.price !== undefined) { fields.push('price = ?'); values.push(countryData.price); }

    if (fields.length === 0) return;

    values.push(id);
    await db.runAsync(`UPDATE countries SET ${fields.join(', ')} WHERE id = ?`, values);
}

async function deleteCountry(id) {
    await db.runAsync('DELETE FROM countries WHERE id = ?', [id]);
}

// ============================================
// PACKAGE OPERATIONS
// ============================================

async function getAllPackages() {
    return await db.allAsync('SELECT * FROM packages');
}

async function getPackageByKey(key) {
    return await db.getAsync('SELECT * FROM packages WHERE package_key = ?', [key]);
}

async function updatePackage(key, packageData) {
    const fields = [];
    const values = [];

    if (packageData.name !== undefined) { fields.push('name = ?'); values.push(packageData.name); }
    if (packageData.name_en !== undefined) { fields.push('name_en = ?'); values.push(packageData.name_en); }
    if (packageData.channels !== undefined) { fields.push('channels = ?'); values.push(packageData.channels); }
    if (packageData.price !== undefined) { fields.push('price = ?'); values.push(packageData.price); }

    if (fields.length === 0) return;

    values.push(key);
    await db.runAsync(`UPDATE packages SET ${fields.join(', ')} WHERE package_key = ?`, values);
}

// ============================================
// PROMOCODE OPERATIONS
// ============================================

async function getAllPromocodes() {
    return await db.allAsync('SELECT * FROM promocodes ORDER BY created_at DESC');
}

async function getPromocodeByCode(code) {
    return await db.getAsync('SELECT * FROM promocodes WHERE code = ? AND is_active = 1', [code]);
}

async function createPromocode(promoData) {
    const result = await db.runAsync(
        'INSERT INTO promocodes (code, discount, max_uses, expires_at, is_active) VALUES (?, ?, ?, ?, ?)',
        [promoData.code, promoData.discount, promoData.max_uses || 0, promoData.expires_at, promoData.is_active !== false ? 1 : 0]
    );
    return result.lastID;
}

async function updatePromocode(code, promoData) {
    const fields = [];
    const values = [];

    if (promoData.discount !== undefined) { fields.push('discount = ?'); values.push(promoData.discount); }
    if (promoData.max_uses !== undefined) { fields.push('max_uses = ?'); values.push(promoData.max_uses); }
    if (promoData.used_count !== undefined) { fields.push('used_count = ?'); values.push(promoData.used_count); }
    if (promoData.expires_at !== undefined) { fields.push('expires_at = ?'); values.push(promoData.expires_at); }
    if (promoData.is_active !== undefined) { fields.push('is_active = ?'); values.push(promoData.is_active ? 1 : 0); }

    if (fields.length === 0) return;

    values.push(code);
    await db.runAsync(`UPDATE promocodes SET ${fields.join(', ')} WHERE code = ?`, values);
}

async function deletePromocode(code) {
    await db.runAsync('DELETE FROM promocodes WHERE code = ?', [code]);
}

async function incrementPromocodeUsage(code) {
    await db.runAsync('UPDATE promocodes SET used_count = used_count + 1 WHERE code = ?', [code]);
}

// ============================================
// CUSTOMIZATION OPERATIONS
// ============================================

async function getCustomization() {
    const row = await db.getAsync('SELECT * FROM customization LIMIT 1');
    return row || { site_name: 'MyTVS', hero_title: 'IPTV сервис без границ', hero_subtitle: 'Смотрите любимые телеканалы' };
}

async function updateCustomization(customData) {
    const existing = await db.getAsync('SELECT id FROM customization LIMIT 1');

    if (existing) {
        const fields = [];
        const values = [];

        if (customData.site_name !== undefined) { fields.push('site_name = ?'); values.push(customData.site_name); }
        if (customData.hero_title !== undefined) { fields.push('hero_title = ?'); values.push(customData.hero_title); }
        if (customData.hero_subtitle !== undefined) { fields.push('hero_subtitle = ?'); values.push(customData.hero_subtitle); }

        if (fields.length > 0) {
            values.push(existing.id);
            await db.runAsync(`UPDATE customization SET ${fields.join(', ')} WHERE id = ?`, values);
        }
    } else {
        await db.runAsync(
            'INSERT INTO customization (site_name, hero_title, hero_subtitle) VALUES (?, ?, ?)',
            [customData.site_name, customData.hero_title, customData.hero_subtitle]
        );
    }
}

// ============================================
// STATISTICS
// ============================================

async function getStatistics() {
    const totalUsers = await db.getAsync('SELECT COUNT(*) as count FROM users');
    const activeUsers = await db.getAsync('SELECT COUNT(*) as count FROM users WHERE status = "active"');
    const revenueResult = await db.getAsync('SELECT SUM(price) as total FROM users WHERE created_at >= datetime("now", "-30 days")');
    const expiringResult = await db.getAsync('SELECT COUNT(*) as count FROM users WHERE end_date <= datetime("now", "+7 days") AND status = "active"');

    return {
        totalUsers: totalUsers.count,
        activeSubscriptions: activeUsers.count,
        monthlyRevenue: revenueResult.total || 0,
        expiringSoon: expiringResult.count
    };
}

// Export all functions
module.exports = {
    db,
    testConnection,
    createTables,
    createUser,
    getUserByEmail,
    getUserById,
    getAllUsers,
    updateUser,
    deleteUser,
    getAllCountries,
    getCountryById,
    createCountry,
    updateCountry,
    deleteCountry,
    getAllPackages,
    getPackageByKey,
    updatePackage,
    getAllPromocodes,
    getPromocodeByCode,
    createPromocode,
    updatePromocode,
    deletePromocode,
    incrementPromocodeUsage,
    getCustomization,
    updateCustomization,
    getStatistics
};
