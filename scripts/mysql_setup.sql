-- ─────────────────────────────────────────────────────────────────────────────
-- IT Inventory Management System — MySQL Setup Script
-- Run once to create the database user and database
-- Usage: mysql -u root -p < scripts/mysql_setup.sql
-- ─────────────────────────────────────────────────────────────────────────────

-- Create the database
CREATE DATABASE IF NOT EXISTS it_inventory
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

-- Create a dedicated app user (change password before production)
CREATE USER IF NOT EXISTS 'inventory_user'@'localhost' IDENTIFIED BY 'ChangeMe@2024!';

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP
  ON it_inventory.*
  TO 'inventory_user'@'localhost';

FLUSH PRIVILEGES;

SELECT 'MySQL setup complete. Update config/.env with your credentials.' AS status;
