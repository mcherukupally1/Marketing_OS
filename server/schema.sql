CREATE DATABASE IF NOT EXISTS marketing_os;
USE marketing_os;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  company ENUM('nike', 'tesla', 'netflix') NOT NULL,
  role ENUM(
    'Admin',
    'CMO',
    'Campaign Manager',
    'Customer Analyst',
    'Marketing Mix Analyst',
    'Attribution Analyst',
    'Content Strategist'
  ) NOT NULL,
  status ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
  dashboard_access JSON NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_users_company_role (company, role)
);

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
);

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
);

-- The backend seeds users and campaigns on startup with bcrypt hashes.
-- Default seeded password for all demo users: Password123!
