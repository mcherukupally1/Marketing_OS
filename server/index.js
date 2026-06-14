import "dotenv/config";
import express from "express";
import cors from "cors";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import mysql from "mysql2/promise";

const app = express();
const PORT = Number(process.env.PORT || 4000);
const JWT_SECRET = process.env.JWT_SECRET || "dev-only-marketing-os-secret";
const DB_NAME = process.env.MYSQL_DATABASE || "marketing_os";

const companies = ["nike", "tesla", "netflix"];
const dashboardRoles = {
  Admin: ["cmo", "campaign", "segments", "mix", "attribution", "content", "admin"],
  CMO: ["cmo"],
  "Campaign Manager": ["campaign"],
  "Customer Analyst": ["segments"],
  "Marketing Mix Analyst": ["mix"],
  "Attribution Analyst": ["attribution"],
  "Content Strategist": ["content"]
};
const roles = Object.keys(dashboardRoles);
const writeRoles = new Set(["Admin", "CMO", "Campaign Manager"]);

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

let pool = null;
const memory = {
  users: [],
  campaigns: [],
  cmoMetrics: []
};

const companyProfiles = {
  nike: {
    name: "Nike",
    unit: "Sport, membership, digital commerce, and cultural moments",
    baseCustomers: 38200000,
    baseRevenue: 14800000000,
    awareness: 91,
    query: "Nike marketing sportswear"
  },
  tesla: {
    name: "Tesla",
    unit: "EV demand, energy adoption, service confidence, and owner advocacy",
    baseCustomers: 5400000,
    baseRevenue: 28100000000,
    awareness: 94,
    query: "Tesla marketing electric vehicles"
  },
  netflix: {
    name: "Netflix",
    unit: "Subscriber growth, title discovery, retention, and fandom velocity",
    baseCustomers: 18700000,
    baseRevenue: 10200000000,
    awareness: 96,
    query: "Netflix marketing streaming"
  }
};

const seedCampaigns = [
  ["nike", "Air Max Day Launch", "Instagram", "Winning", 245000000, 11760000, 1411200, 20039040, 120000000],
  ["nike", "Run Club Retention", "Email", "Winning", 76000000, 3876000, 325584, 3874449, 60000000],
  ["nike", "SNKRS Drop Teaser", "Influencers", "Winning", 132000000, 5148000, 284360, 5146916, 72000000],
  ["nike", "Training App Trial", "Google Ads", "Watch", 185000000, 4810000, 161953, 4810000, 38000000],
  ["nike", "Retail Weekend Push", "TV Ads", "Watch", 210000000, 2940000, 70000, 2940000, 28000000],
  ["tesla", "Model Y Test Drive", "Google Ads", "Winning", 111000000, 4662000, 64750, 4662000, 42424200],
  ["tesla", "Owner Referral Push", "Email", "Winning", 34000000, 2312000, 55981, 2312000, 28668800],
  ["tesla", "Supercharger Trust", "Instagram", "Winning", 98000000, 3234000, 48852, 3234000, 24578400],
  ["tesla", "Powerwall Education", "TV Ads", "Watch", 87000000, 1653000, 14952, 1653000, 5289600],
  ["tesla", "Fleet Lead Gen", "Influencers", "Watch", 62000000, 1302000, 10333, 1302000, 3385200],
  ["netflix", "Tentpole Trailer Drop", "Instagram", "Winning", 440000000, 24640000, 1502439, 24640000, 167552000],
  ["netflix", "Fandom Creator Wave", "Influencers", "Winning", 280000000, 13720000, 725926, 13720000, 80948000],
  ["netflix", "Weekend Watchlist", "Email", "Winning", 190000000, 13490000, 1297115, 13490000, 116014000],
  ["netflix", "Ad Tier Awareness", "Google Ads", "Watch", 360000000, 8280000, 266238, 8280000, 22356000],
  ["netflix", "Catalog Rewatch Push", "TV Ads", "Watch", 310000000, 5270000, 132412, 5270000, 11067000]
];

const seedCmoMetrics = [
  ["nike", "quarterly", "Q1", 72, 1],
  ["nike", "quarterly", "Q2", 78, 2],
  ["nike", "quarterly", "Q3", 84, 3],
  ["nike", "quarterly", "Q4", 91, 4],
  ["nike", "yearly", "2022", 61, 1],
  ["nike", "yearly", "2023", 67, 2],
  ["nike", "yearly", "2024", 74, 3],
  ["nike", "yearly", "2025", 82, 4],
  ["nike", "yearly", "2026", 91, 5],
  ["tesla", "quarterly", "Q1", 68, 1],
  ["tesla", "quarterly", "Q2", 74, 2],
  ["tesla", "quarterly", "Q3", 81, 3],
  ["tesla", "quarterly", "Q4", 88, 4],
  ["tesla", "yearly", "2022", 58, 1],
  ["tesla", "yearly", "2023", 66, 2],
  ["tesla", "yearly", "2024", 73, 3],
  ["tesla", "yearly", "2025", 80, 4],
  ["tesla", "yearly", "2026", 88, 5],
  ["netflix", "quarterly", "Q1", 75, 1],
  ["netflix", "quarterly", "Q2", 79, 2],
  ["netflix", "quarterly", "Q3", 86, 3],
  ["netflix", "quarterly", "Q4", 93, 4],
  ["netflix", "yearly", "2022", 63, 1],
  ["netflix", "yearly", "2023", 70, 2],
  ["netflix", "yearly", "2024", 78, 3],
  ["netflix", "yearly", "2025", 85, 4],
  ["netflix", "yearly", "2026", 93, 5]
];

const seedUsers = [
  ["Nike CMO", "cmo@nike.com", "nike", "CMO"],
  ["Nike Campaign Manager", "campaign.manager@nike.com", "nike", "Campaign Manager"],
  ["Nike Customer Analyst", "customer.analyst@nike.com", "nike", "Customer Analyst"],
  ["Nike Mix Analyst", "mix.analyst@nike.com", "nike", "Marketing Mix Analyst"],
  ["Nike Attribution Analyst", "attribution.analyst@nike.com", "nike", "Attribution Analyst"],
  ["Nike Content Strategist", "content.strategist@nike.com", "nike", "Content Strategist"],
  ["Tesla CMO", "cmo@tesla.com", "tesla", "CMO"],
  ["Tesla Campaign Manager", "campaign.manager@tesla.com", "tesla", "Campaign Manager"],
  ["Netflix CMO", "cmo@netflix.com", "netflix", "CMO"],
  ["Netflix Content Strategist", "content.strategist@netflix.com", "netflix", "Content Strategist"],
  ["System Admin", "admin@nike.com", "nike", "Admin"]
];

async function connectDb() {
  const required = ["MYSQL_HOST", "MYSQL_USER"];
  const missing = required.filter(key => !process.env[key]);
  if (missing.length) {
    console.warn(`MySQL env vars missing (${missing.join(", ")}). Using in-memory prototype data.`);
    return;
  }

  const server = await mysql.createConnection({
    host: process.env.MYSQL_HOST,
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD || "",
    multipleStatements: true
  });
  await server.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\``);
  await server.end();

  pool = await mysql.createPool({
    host: process.env.MYSQL_HOST,
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD || "",
    database: DB_NAME,
    connectionLimit: 8
  });
  await pool.query("SELECT 1");
}

async function initDb() {
  if (!pool) {
    await bootstrapMemory();
    return;
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      email VARCHAR(180) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      company ENUM('nike', 'tesla', 'netflix') NOT NULL,
      role ENUM('Admin', 'CMO', 'Campaign Manager', 'Customer Analyst', 'Marketing Mix Analyst', 'Attribution Analyst', 'Content Strategist') NOT NULL,
      status ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
      dashboard_access JSON NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_users_company_role (company, role)
    )
  `);
  try {
    await pool.query("ALTER TABLE users ADD COLUMN status ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active'");
  } catch (error) {
    if (!String(error.message).includes("Duplicate column")) throw error;
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS campaigns (
      id INT AUTO_INCREMENT PRIMARY KEY,
      company ENUM('nike', 'tesla', 'netflix') NOT NULL,
      name VARCHAR(180) NOT NULL,
      channel VARCHAR(80) NOT NULL,
      status ENUM('Winning', 'Watch') NOT NULL DEFAULT 'Watch',
      impressions BIGINT NOT NULL DEFAULT 0,
      clicks BIGINT NOT NULL DEFAULT 0,
      conversions BIGINT NOT NULL DEFAULT 0,
      spend DECIMAL(14, 2) NOT NULL DEFAULT 0,
      revenue DECIMAL(14, 2) NOT NULL DEFAULT 0,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_campaign_company_status (company, status),
      INDEX idx_campaign_channel (channel)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS cmo_metrics (
      id INT AUTO_INCREMENT PRIMARY KEY,
      company ENUM('nike', 'tesla', 'netflix') NOT NULL,
      segment_type ENUM('quarterly', 'yearly') NOT NULL,
      segment_label VARCHAR(24) NOT NULL,
      metric_value DECIMAL(8, 2) NOT NULL DEFAULT 0,
      sort_order INT NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uniq_cmo_metric (company, segment_type, segment_label),
      INDEX idx_cmo_metric_company_type (company, segment_type, sort_order)
    )
  `);

  for (const [name, email, company, role] of seedUsers) {
    const existing = await findUserByEmail(email);
    if (!existing) {
      await createUser({ name, email, password: "Password123!", company, role });
    }
  }

  const [campaignCount] = await pool.query("SELECT COUNT(*) AS count FROM campaigns");
  if (Number(campaignCount[0].count) === 0) {
    await pool.query(
      "INSERT INTO campaigns (company, name, channel, status, impressions, clicks, conversions, spend, revenue) VALUES ?",
      [seedCampaigns]
    );
  }

  const [metricCount] = await pool.query("SELECT COUNT(*) AS count FROM cmo_metrics");
  if (Number(metricCount[0].count) === 0) {
    await pool.query(
      "INSERT INTO cmo_metrics (company, segment_type, segment_label, metric_value, sort_order) VALUES ?",
      [seedCmoMetrics]
    );
  }
}

async function bootstrapMemory() {
  if (memory.users.length || memory.campaigns.length || memory.cmoMetrics.length) return;
  for (const [name, email, company, role] of seedUsers) {
    await createUser({ name, email, password: "Password123!", company, role });
  }
  memory.campaigns = seedCampaigns.map((row, index) => ({
    id: index + 1,
    company: row[0],
    name: row[1],
    channel: row[2],
    status: row[3],
    impressions: row[4],
    clicks: row[5],
    conversions: row[6],
    spend: row[7],
    revenue: row[8],
    updated_at: new Date().toISOString()
  }));
  memory.cmoMetrics = seedCmoMetrics.map((row, index) => ({
    id: index + 1,
      company: row[0],
      segment_type: row[1],
    segment_label: row[2],
    metric_value: row[3],
    sort_order: row[4],
    created_at: new Date().toISOString()
  }));
}

function dashboardsForRole(role) {
  return dashboardRoles[role] || [];
}

function signUser(user) {
  return jwt.sign({
    id: user.id,
    role: user.role,
    email: user.email,
    company: user.company,
    dashboard_access: normalizeAccess(user.dashboard_access, user.role)
  }, JWT_SECRET, { expiresIn: "8h" });
}

function normalizeAccess(access, role) {
  if (Array.isArray(access)) return access;
  if (typeof access === "string") {
    try {
      const parsed = JSON.parse(access);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      return dashboardsForRole(role);
    }
  }
  return dashboardsForRole(role);
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status || "Active",
    company: user.company,
    companyName: companyProfiles[user.company]?.name || user.company,
    dashboardAccess: normalizeAccess(user.dashboard_access, user.role)
  };
}

async function findUserByEmail(email) {
  if (!pool) {
    return memory.users.find(user => user.email === email.toLowerCase());
  }
  const [rows] = await pool.query("SELECT * FROM users WHERE email = ?", [email.toLowerCase()]);
  return rows[0];
}

function inferCompanyFromEmail(email) {
  const value = String(email || "").toLowerCase();
  return companies.find(company => value.includes(company));
}

async function createUser({ name, email, password, company, role }) {
  const emailCompany = inferCompanyFromEmail(email);
  const normalizedCompany = company || emailCompany;
  if (!emailCompany) {
    throw new Error("Email must contain nike, tesla, or netflix");
  }
  if (company && company !== emailCompany) {
    throw new Error("Selected company must match the company in the email address");
  }
  if (!companies.includes(normalizedCompany)) {
    throw new Error("Unsupported company");
  }
  if (!roles.includes(role)) throw new Error("Invalid dashboard role");
  const password_hash = await bcrypt.hash(password, 10);
  const dashboard_access = JSON.stringify(dashboardsForRole(role));
  if (!pool) {
    const user = {
      id: memory.users.length + 1,
      name,
      email: email.toLowerCase(),
      password_hash,
      company: normalizedCompany,
      role,
      status: "Active",
      dashboard_access,
      created_at: new Date().toISOString()
    };
    memory.users.push(user);
    return user;
  }
  const [result] = await pool.query(
    "INSERT INTO users (name, email, password_hash, company, role, status, dashboard_access) VALUES (?, ?, ?, ?, ?, 'Active', ?)",
    [name, email.toLowerCase(), password_hash, normalizedCompany, role, dashboard_access]
  );
  return { id: result.insertId, name, email: email.toLowerCase(), company: normalizedCompany, role, status: "Active", dashboard_access };
}

async function updateUserPassword(email, password) {
  const password_hash = await bcrypt.hash(password, 10);
  const normalizedEmail = email.toLowerCase();
  if (!pool) {
    const user = memory.users.find(row => row.email === normalizedEmail);
    if (!user) return null;
    user.password_hash = password_hash;
    return user;
  }
  const [result] = await pool.query(
    "UPDATE users SET password_hash = ? WHERE email = ?",
    [password_hash, normalizedEmail]
  );
  if (!result.affectedRows) return null;
  return findUserByEmail(normalizedEmail);
}

function authenticate(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ message: "Authentication required" });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ message: "Invalid or expired token" });
  }
}

function requireWriteAccess(req, res, next) {
  if (!writeRoles.has(req.user.role)) return res.status(403).json({ message: "Campaign write access requires Admin, CMO, or Campaign Manager" });
  next();
}

function requireDashboard(view) {
  return (req, res, next) => {
    if (!req.user.dashboard_access?.includes(view)) return res.status(403).json({ message: `Your role cannot access the ${view} dashboard` });
    next();
  };
}

function requireAdmin(req, res, next) {
  if (req.user.role !== "Admin") return res.status(403).json({ message: "Admin access required" });
  next();
}

function adminUserRow(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    company: user.company,
    companyName: companyProfiles[user.company]?.name || user.company,
    role: user.role,
    status: user.status || "Active",
    dashboardAccess: normalizeAccess(user.dashboard_access, user.role),
    createdAt: user.created_at
  };
}

// async function listUsers() {
//   if (!pool) {
//     return memory.users
//       .map(adminUserRow)
//       .sort((a, b) => String(a.email).localeCompare(String(b.email)));
//   }
//   const [rows] = await pool.query("SELECT id, name, email, company, role, status, dashboard_access, created_at FROM users ORDER BY created_at DESC, id DESC");
//   return rows.map(adminUserRow);
// }

async function listUsers(company) {
  if (!pool) {
    return memory.users
      .filter(user => user.company === company)
      .map(adminUserRow)
      .sort((a, b) => String(a.email).localeCompare(String(b.email)));
  }

  const [rows] = await pool.query(
    `SELECT
        id,
        name,
        email,
        company,
        role,
        status,
        dashboard_access,
        created_at
     FROM users
     WHERE company = ?
     ORDER BY created_at DESC, id DESC`,
    [company]
  );

  return rows.map(adminUserRow);
}

async function updateUserAccount(id, payload, currentUser) {
  const userId = Number(id);
  const nextRole = payload.role;
  const nextStatus = payload.status;
  if (nextRole && !roles.includes(nextRole)) throw new Error("Invalid role");
  if (nextStatus && !["Active", "Inactive"].includes(nextStatus)) throw new Error("Invalid status");
  if (!nextRole && !nextStatus) throw new Error("Role or status is required");
  if (currentUser.id === userId && nextStatus === "Inactive") throw new Error("You cannot deactivate your own admin account");

  if (!pool) {
    const user = memory.users.find(row => row.id === userId);
    if (!user) return null;
    if (nextRole) {
      user.role = nextRole;
      user.dashboard_access = JSON.stringify(dashboardsForRole(nextRole));
    }
    if (nextStatus) user.status = nextStatus;
    return adminUserRow(user);
  }

  const assignments = [];
  const values = [];
  if (nextRole) {
    assignments.push("role = ?", "dashboard_access = ?");
    values.push(nextRole, JSON.stringify(dashboardsForRole(nextRole)));
  }
  if (nextStatus) {
    assignments.push("status = ?");
    values.push(nextStatus);
  }
  values.push(userId);
  const [result] = await pool.query(`UPDATE users SET ${assignments.join(", ")} WHERE id = ?`, values);
  if (!result.affectedRows) return null;
  const [rows] = await pool.query("SELECT id, name, email, company, role, status, dashboard_access, created_at FROM users WHERE id = ?", [userId]);
  return rows[0] ? adminUserRow(rows[0]) : null;
}

async function listCampaigns(user, query = {}) {
  const status = query.status;
  const search = query.search?.toLowerCase();
  if (!pool) {
    return memory.campaigns.filter(row => {
      const matchesCompany = row.company === user.company;
      const matchesStatus = !status || row.status === status;
      const matchesSearch = !search || row.name.toLowerCase().includes(search) || row.channel.toLowerCase().includes(search);
      return matchesCompany && matchesStatus && matchesSearch;
    }).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
  }
  const filters = ["company = ?"];
  const values = [user.company];
  if (status) {
    filters.push("status = ?");
    values.push(status);
  }
  if (search) {
    filters.push("(LOWER(name) LIKE ? OR LOWER(channel) LIKE ?)");
    values.push(`%${search}%`, `%${search}%`);
  }
  const [rows] = await pool.query(`SELECT * FROM campaigns WHERE ${filters.join(" AND ")} ORDER BY updated_at DESC`, values);
  return rows;
}

function fallbackCmoGraph(campaigns, revenue, trends) {
  const trendValues = trends.length >= 4 ? trends : generatedLine(campaigns, revenue, 8);
  const yearlyValues = generatedLine(campaigns, revenue, 5);
  return {
    quarterly: {
      labels: ["Q1", "Q2", "Q3", "Q4"],
      values: trendValues.slice(-4)
    },
    yearly: {
      labels: ["2022", "2023", "2024", "2025", "2026"],
      values: yearlyValues
    }
  };
}

async function getCmoGraph(company, campaigns, revenue, trends) {
  const rows = !pool
    ? memory.cmoMetrics
      .filter(row => row.company === company)
      .sort((a, b) => a.segment_type.localeCompare(b.segment_type) || a.sort_order - b.sort_order)
    : (await pool.query(
      "SELECT segment_type, segment_label, metric_value FROM cmo_metrics WHERE company = ? ORDER BY segment_type, sort_order",
      [company]
    ))[0];

  if (!rows.length) return fallbackCmoGraph(campaigns, revenue, trends);

  const graph = {
    quarterly: { labels: [], values: [] },
    yearly: { labels: [], values: [] }
  };
  rows.forEach(row => {
    if (!graph[row.segment_type]) return;
    graph[row.segment_type].labels.push(row.segment_label);
    graph[row.segment_type].values.push(Number(row.metric_value));
  });

  const fallback = fallbackCmoGraph(campaigns, revenue, trends);
  if (!graph.quarterly.values.length) graph.quarterly = fallback.quarterly;
  if (!graph.yearly.values.length) graph.yearly = fallback.yearly;
  return graph;
}

async function createCampaign(user, payload) {
  const row = normalizeCampaign(user, payload);
  if (!pool) {
    const campaign = {
      id: memory.campaigns.reduce((max, item) => Math.max(max, item.id), 0) + 1,
      ...row,
      updated_at: new Date().toISOString()
    };
    memory.campaigns.push(campaign);
    return campaign;
  }
  const [result] = await pool.query(
    "INSERT INTO campaigns (company, name, channel, status, impressions, clicks, conversions, spend, revenue) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [row.company, row.name, row.channel, row.status, row.impressions, row.clicks, row.conversions, row.spend, row.revenue]
  );
  return { id: result.insertId, ...row };
}

async function updateCampaign(user, id, payload) {
  const row = normalizeCampaign(user, payload);
  if (!pool) {
    const index = memory.campaigns.findIndex(campaign => campaign.id === Number(id) && campaign.company === user.company);
    if (index === -1) return null;
    memory.campaigns[index] = { ...memory.campaigns[index], ...row, updated_at: new Date().toISOString() };
    return memory.campaigns[index];
  }
  const [result] = await pool.query(
    "UPDATE campaigns SET name=?, channel=?, status=?, impressions=?, clicks=?, conversions=?, spend=?, revenue=? WHERE id=? AND company=?",
    [row.name, row.channel, row.status, row.impressions, row.clicks, row.conversions, row.spend, row.revenue, id, user.company]
  );
  if (!result.affectedRows) return null;
  return { id: Number(id), ...row };
}

async function deleteCampaign(user, id) {
  if (!pool) {
    const before = memory.campaigns.length;
    memory.campaigns = memory.campaigns.filter(campaign => !(campaign.id === Number(id) && campaign.company === user.company));
    return memory.campaigns.length < before;
  }
  const [result] = await pool.query("DELETE FROM campaigns WHERE id = ? AND company = ?", [id, user.company]);
  return result.affectedRows > 0;
}

function normalizeCampaign(user, payload) {
  return {
    company: user.company,
    name: String(payload.name || "").trim(),
    channel: String(payload.channel || "Google Ads").trim(),
    status: payload.status === "Winning" ? "Winning" : "Watch",
    impressions: Number(payload.impressions || 0),
    clicks: Number(payload.clicks || 0),
    conversions: Number(payload.conversions || 0),
    spend: Number(payload.spend || 0),
    revenue: Number(payload.revenue || 0)
  };
}

function sum(rows, key) {
  return rows.reduce((total, row) => total + Number(row[key] || 0), 0);
}

function pct(value, total) {
  return total ? Math.round((value / total) * 100) : 0;
}

function formatCompact(value, prefix = "") {
  if (value >= 1_000_000_000) return `${prefix}${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `${prefix}${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${prefix}${(value / 1_000).toFixed(1)}K`;
  return `${prefix}${Math.round(value)}`;
}

async function fetchNews(query) {
  if (!process.env.NEWS_API_KEY) return [];
  const url = new URL("https://newsapi.org/v2/everything");
  url.searchParams.set("q", query);
  url.searchParams.set("language", "en");
  url.searchParams.set("sortBy", "publishedAt");
  url.searchParams.set("pageSize", "3");
  url.searchParams.set("apiKey", process.env.NEWS_API_KEY);
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(4500) });
    const data = await response.json();
    return data.articles?.map(article => article.title).filter(Boolean) || [];
  } catch {
    return [];
  }
}

async function fetchReddit(query) {
  if (process.env.REDDIT_CLIENT_ID && process.env.REDDIT_CLIENT_SECRET) {
    try {
      const credentials = Buffer.from(`${process.env.REDDIT_CLIENT_ID}:${process.env.REDDIT_CLIENT_SECRET}`).toString("base64");
      const tokenResponse = await fetch("https://www.reddit.com/api/v1/access_token", {
        method: "POST",
        headers: {
          Authorization: `Basic ${credentials}`,
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "marketing-os-prototype/1.0"
        },
        body: "grant_type=client_credentials",
        signal: AbortSignal.timeout(4500)
      });
      const tokenData = await tokenResponse.json();
      if (tokenData.access_token) {
        const response = await fetch(`https://oauth.reddit.com/search?q=${encodeURIComponent(query)}&sort=new&limit=5`, {
          headers: {
            Authorization: `Bearer ${tokenData.access_token}`,
            "User-Agent": "marketing-os-prototype/1.0"
          },
          signal: AbortSignal.timeout(4500)
        });
        const data = await response.json();
        return data.data?.children?.map(item => item.data?.title).filter(Boolean) || [];
      }
    } catch {
      return [];
    }
  }

  try {
    const response = await fetch(`https://www.reddit.com/search.json?q=${encodeURIComponent(query)}&sort=new&limit=5`, {
      headers: { "User-Agent": "marketing-os-prototype/1.0" },
      signal: AbortSignal.timeout(4500)
    });
    const data = await response.json();
    return data.data?.children?.map(item => item.data?.title).filter(Boolean) || [];
  } catch {
    return [];
  }
}

async function fetchTrends(query) {
  try {
    const module = await import("google-trends-api");
    const googleTrends = module.default || module;
    const raw = await googleTrends.interestOverTime({
      keyword: query,
      startTime: new Date(Date.now() - 1000 * 60 * 60 * 24 * 7)
    });
    const data = JSON.parse(raw);
    return data.default?.timelineData?.slice(-8).map(row => Number(row.value?.[0] || 0)) || [];
  } catch {
    return [];
  }
}

function sentimentFromText(items) {
  const text = items.join(" ").toLowerCase();
  const positiveWords = ["growth", "launch", "best", "strong", "record", "win", "popular", "positive", "demand"];
  const negativeWords = ["risk", "drop", "decline", "bad", "negative", "loss", "delay", "concern"];
  const positive = positiveWords.reduce((score, word) => score + (text.includes(word) ? 1 : 0), 0);
  const negative = negativeWords.reduce((score, word) => score + (text.includes(word) ? 1 : 0), 0);
  const pos = Math.min(86, Math.max(55, 68 + positive * 4 - negative * 3));
  const neg = Math.min(25, Math.max(4, 10 + negative * 3 - positive));
  return [["Positive", pos, "positive"], ["Neutral", 100 - pos - neg, "neutral"], ["Negative", neg, "negative"]];
}

async function buildDashboard(user) {
  const company = user.company;
  const profile = companyProfiles[company];
  const campaigns = await listCampaigns(user);
  const [news, reddit, trends] = await Promise.all([
    fetchNews(profile.query),
    fetchReddit(profile.query),
    fetchTrends(profile.query)
  ]);

  const impressions = sum(campaigns, "impressions");
  const clicks = sum(campaigns, "clicks");
  const conversions = sum(campaigns, "conversions");
  const spend = sum(campaigns, "spend");
  const revenue = sum(campaigns, "revenue");
  const ctr = impressions ? (clicks / impressions) * 100 : 0;
  const cpa = conversions ? spend / conversions : 0;
  const roas = spend ? revenue / spend : 0;
  const channels = channelRows(campaigns);
  const topChannel = channels[0]?.[0] || "Google Ads";
  const externalSignals = [...news, ...reddit];
  const cmoLine = await getCmoGraph(company, campaigns, revenue, trends);

  const dashboardData = {
    name: profile.name,
    company,
    unit: profile.unit,
    allowedDashboards: user.dashboard_access,
    kpis: {
      cmo: [
        ["Revenue", formatCompact(profile.baseRevenue + revenue, "$"), `${revenue ? "+" : ""}${formatCompact(revenue, "$")} campaign revenue`, "revenue"],
        ["Marketing ROI", `${roas.toFixed(1)}x`, `${roas >= 4 ? "+" : ""}${(roas - 3.8).toFixed(1)}x vs baseline`, "roi"],
        ["Customer Growth", formatCompact(profile.baseCustomers + conversions), `+${formatCompact(conversions)} conversions`, "growth"],
        ["Brand Awareness", `${Math.min(99, profile.awareness + news.length)}%`, `${news.length || reddit.length || "Live"} market signals`, "brand"]
      ],
      campaign: [
        ["Impressions", formatCompact(impressions), "from campaign API", "brand"],
        ["Clicks", formatCompact(clicks), `${ctr.toFixed(2)}% CTR`, "clicks"],
        ["CTR", `${ctr.toFixed(2)}%`, "+ live calculation", "target"],
        ["Conversions", formatCompact(conversions), "from campaign API", "cart"],
        ["CPA", `$${cpa.toFixed(2)}`, "- live calculation", "roi"],
        ["ROAS", `${roas.toFixed(1)}x`, "+ live calculation", "revenue"]
      ],
      attribution: [
        ["Assisted Revenue", formatCompact(revenue * .72, "$"), "weighted by channel credit", "revenue"],
        ["Conversion Paths", formatCompact(conversions), "from campaign API", "attribution"],
        ["Top Touchpoint", topChannel, `${channels[0]?.[1] || 0}% credit`, channelIcon(topChannel)],
        ["Model Lift", `+${Math.max(8, Math.round(roas * 3))}%`, "vs last click", "roi"]
      ]
    },
    line: cmoLine.quarterly.values,
    cmoLine,
    campaignBars: channelBars(campaigns),
    contentLine: generatedLine(campaigns, clicks + reddit.length * 70000 + news.length * 90000, 8),
    strategic: strategicRows(channels, conversions, externalSignals.length),
    campaigns: campaigns.map(row => {
      const rowCtr = row.impressions ? (row.clicks / row.impressions) * 100 : 0;
      const rowCpa = row.conversions ? row.spend / row.conversions : 0;
      const rowRoas = row.spend ? row.revenue / row.spend : 0;
      return [
        row.name,
        row.channel,
        row.status,
        `${rowCtr.toFixed(1)}%`,
        `$${rowCpa.toFixed(2)}`,
        `${rowRoas.toFixed(1)}x`,
        row.id,
        row.impressions,
        row.clicks,
        row.conversions,
        row.spend,
        row.revenue
      ];
    }),
    segments: segmentRows(profile, conversions, revenue, externalSignals.length),
    channels,
    posts: postRows(profile, news, reddit, clicks),
    sentiment: sentimentFromText(externalSignals),
    recommendations: recommendationRows(profile, topChannel, news, reddit, roas),
    sourceMeta: {
      generatedAt: new Date().toISOString(),
      campaignApiRows: campaigns.length,
      googleTrends: trends.length > 0,
      newsApi: news.length > 0,
      redditApi: reddit.length > 0
    }
  };

  return limitDashboardData(dashboardData, user.dashboard_access);
}

function limitDashboardData(data, allowedDashboards) {
  const allowed = new Set(allowedDashboards);
  const scoped = {
    name: data.name,
    company: data.company,
    unit: data.unit,
    allowedDashboards: data.allowedDashboards,
    kpis: {},
    sourceMeta: data.sourceMeta
  };

  if (allowed.has("cmo")) {
    scoped.kpis.cmo = data.kpis.cmo;
    scoped.line = data.line;
    scoped.cmoLine = data.cmoLine;
    scoped.strategic = data.strategic;
    scoped.channels = data.channels;
  }
  if (allowed.has("campaign")) {
    scoped.kpis.campaign = data.kpis.campaign;
    scoped.campaignBars = data.campaignBars;
    scoped.campaigns = data.campaigns;
  }
  if (allowed.has("segments")) scoped.segments = data.segments;
  if (allowed.has("mix")) scoped.channels = data.channels;
  if (allowed.has("attribution")) {
    scoped.kpis.attribution = data.kpis.attribution;
    scoped.channels = data.channels;
  }
  if (allowed.has("content")) {
    scoped.posts = data.posts;
    scoped.sentiment = data.sentiment;
    scoped.recommendations = data.recommendations;
    scoped.contentLine = data.contentLine;
  }

  return scoped;
}

function channelRows(campaigns) {
  const byChannel = new Map();
  campaigns.forEach(row => byChannel.set(row.channel, (byChannel.get(row.channel) || 0) + Number(row.revenue || 0)));
  const total = Array.from(byChannel.values()).reduce((a, b) => a + b, 0);
  const rows = Array.from(byChannel.entries())
    .map(([channel, revenue]) => [channel, Math.max(1, pct(revenue, total)), channelIcon(channel)])
    .sort((a, b) => b[1] - a[1]);
  return rows.length ? rows : [["Google Ads", 100, "search"]];
}

function channelBars(campaigns) {
  const order = ["Google Ads", "Instagram", "Influencers", "Email", "TV Ads", "Retail"];
  const max = Math.max(1, ...campaigns.map(row => row.clicks));
  return order.map(channel => {
    const clicks = campaigns.filter(row => row.channel === channel).reduce((total, row) => total + row.clicks, 0);
    return Math.round((clicks / max) * 100);
  });
}

function channelIcon(channel) {
  const key = channel.toLowerCase();
  if (key.includes("tv")) return "tv";
  if (key.includes("instagram")) return "instagram";
  if (key.includes("influencer")) return "influencer";
  if (key.includes("email")) return "email";
  return "search";
}

function generatedLine(campaigns, metric, length) {
  const seed = campaigns.reduce((total, row) => total + row.name.length + row.clicks, 0) + Math.round(metric / 100000);
  return Array.from({ length }, (_, index) => {
    const wave = Math.sin((Date.now() / 3600000) + index + seed) * 8;
    const slope = 45 + index * 6;
    return Math.round(Math.max(24, Math.min(96, slope + wave)));
  });
}

function strategicRows(channels, conversions, signalCount) {
  const top = channels[0]?.[0] || "Top channel";
  return [
    [`${top} contribution`, channels[0]?.[1] || 0],
    ["Conversion velocity", Math.min(94, Math.max(48, Math.round(conversions / 25000)))],
    ["External demand signals", Math.min(92, 58 + signalCount * 7)],
    ["Budget efficiency", Math.min(96, channels.slice(0, 3).reduce((total, row) => total + row[1], 0))]
  ];
}

function segmentRows(profile, conversions, revenue, signalCount) {
  const ltv = conversions ? revenue / conversions : 0;
  return [
    ["High Value", "Frequent buyers", formatCompact(conversions * .22), `$${Math.round(ltv * 1.8)} LTV`, "Low", "Invite to highest-return campaign experience"],
    ["At Risk", "Haven't purchased recently", formatCompact(conversions * .08 + signalCount * 1000), `$${Math.round(ltv * .8)} LTV`, "High", "Trigger win-back with topical content"],
    ["New Users", "Recently joined", formatCompact(conversions * .31), `$${Math.round(ltv * .4)} LTV`, "Medium", "Guide into first-value onboarding"],
    ["Loyal Customers", "Long-term users", formatCompact(conversions * .39), `$${Math.round(ltv * 1.3)} LTV`, "Low", `Reward with ${profile.name} community offers`]
  ];
}

function postRows(profile, news, reddit, clicks) {
  const signalRows = [...news, ...reddit].slice(0, 3);
  if (signalRows.length) {
    return signalRows.map((title, index) => [
      title.slice(0, 54),
      index === 0 ? "Live market signal" : "Audience signal",
      `${formatCompact(clicks / (index + 4))} actions`,
      `Topic: ${profile.name}`
    ]);
  }
  return [
    [`${profile.name} demand pulse`, "API-derived content", `${formatCompact(clicks * .18)} actions`, "Topic: market demand"],
    [`${profile.name} audience feedback`, "Content intelligence", `${formatCompact(clicks * .11)} actions`, "Topic: customer feedback"],
    [`${profile.name} competitive trend`, "Industry signal", `${formatCompact(clicks * .08)} actions`, "Topic: competitor monitoring"]
  ];
}

function recommendationRows(profile, topChannel, news, reddit, roas) {
  const source = news.length ? "news demand" : reddit.length ? "Reddit audience feedback" : "campaign API";
  return [
    `Shift budget toward ${topChannel} while ${source} remains favorable.`,
    `Use ${profile.name} content themes with the highest live engagement to refresh underperforming campaigns.`,
    roas >= 4
      ? "Scale winning campaigns with controlled CPA guardrails."
      : "Tighten spend on watch-list campaigns until ROAS recovers."
  ];
}

app.post("/api/auth/register", async (req, res) => {
  const { name, email, password, company, role } = req.body;
  if (!name || !email || !password || !role) return res.status(400).json({ message: "Name, email, password, and role are required" });
  if (await findUserByEmail(email)) return res.status(409).json({ message: "Email is already registered" });
  try {
    const user = await createUser({ name, email, password, company, role });
    res.status(201).json({ user: publicUser(user), token: signUser(user) });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body;
  const user = email ? await findUserByEmail(email) : null;
  if (!user || !(await bcrypt.compare(password || "", user.password_hash))) {
    return res.status(401).json({ message: "Invalid email or password" });
  }
  if ((user.status || "Active") !== "Active") {
    return res.status(403).json({ message: "This account is inactive. Contact an administrator." });
  }
  res.json({ user: publicUser(user), token: signUser(user) });
});

app.post("/api/auth/forgot-password", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ message: "Email and new password are required" });
  if (String(password).length < 8) return res.status(400).json({ message: "Password must be at least 8 characters" });
  const user = await updateUserPassword(email, password);
  if (!user) return res.status(404).json({ message: "No user found for that email" });
  res.json({ message: "Password updated. Please login with your new password." });
});

app.get("/api/auth/me", authenticate, async (req, res) => {
  const user = pool
    ? (await pool.query("SELECT * FROM users WHERE id = ?", [req.user.id]))[0][0]
    : memory.users.find(row => row.id === req.user.id);
  if (!user) return res.status(404).json({ message: "User not found" });
  if ((user.status || "Active") !== "Active") return res.status(403).json({ message: "This account is inactive" });
  res.json({ user: publicUser(user) });
});

// app.get("/api/users", authenticate, requireAdmin, async (_req, res) => {
//   res.json({ users: await listUsers(), roles });
// });
app.get("/api/users", authenticate, requireAdmin, async (req, res) => {
  res.json({
    users: await listUsers(req.user.company),
    roles
  });
});

app.put("/api/users/:id", authenticate, requireAdmin, async (req, res) => {
  try {
    const user = await updateUserAccount(req.params.id, req.body, req.user);
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json({ user });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.put("/api/users/:id/status", authenticate, requireAdmin, async (req, res) => {
  try {
    const user = await updateUserAccount(req.params.id, { status: req.body.status }, req.user);
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json({ user });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.get("/api/campaigns", authenticate, requireDashboard("campaign"), async (req, res) => {
  res.json({ campaigns: await listCampaigns(req.user, req.query) });
});

app.post("/api/campaigns", authenticate, requireWriteAccess, async (req, res) => {
  const campaign = await createCampaign(req.user, req.body);
  res.status(201).json({ campaign });
});

app.put("/api/campaigns/:id", authenticate, requireWriteAccess, async (req, res) => {
  const campaign = await updateCampaign(req.user, req.params.id, req.body);
  if (!campaign) return res.status(404).json({ message: "Campaign not found for your company" });
  res.json({ campaign });
});

app.delete("/api/campaigns/:id", authenticate, requireWriteAccess, async (req, res) => {
  const deleted = await deleteCampaign(req.user, req.params.id);
  if (!deleted) return res.status(404).json({ message: "Campaign not found for your company" });
  res.status(204).end();
});

app.get("/api/dashboard", authenticate, async (req, res) => {
  res.json(await buildDashboard(req.user));
});

app.get("/api/dashboard/:view", authenticate, (req, res, next) => {
  if (companies.includes(req.params.view)) return res.status(403).json({ message: "Company switching is disabled. Data is tied to the logged-in user." });
  return requireDashboard(req.params.view)(req, res, next);
}, async (req, res) => {
  res.json(await buildDashboard(req.user));
});

app.get("/api/health", async (_req, res) => {
  res.json({ ok: true, storage: pool ? "external-mysql" : "memory", database: pool ? DB_NAME : null, time: new Date().toISOString() });
});

try {
  await connectDb();
  await initDb();
  if (process.argv.includes("--init-only")) {
    console.log(pool ? `External MySQL database initialized: ${DB_NAME}` : "In-memory prototype data initialized");
    process.exit(0);
  }
  app.listen(PORT, "127.0.0.1", () => {
    console.log(`Marketing OS API running on http://127.0.0.1:${PORT}`);
    console.log(pool ? `External MySQL database ready: ${DB_NAME}` : "Using in-memory prototype data");
  });
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
