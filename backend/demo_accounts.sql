-- ============================================================
-- DEMO ACCOUNTS
-- Run this in Railway Query tab AFTER schema.sql
--
-- Admin login:    demo.admin@hrportal.com    / Admin@123
-- Employee login: demo.employee@hrportal.com / Employee@123
-- ============================================================

-- Add is_demo column if it doesn't exist
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_demo TINYINT(1) NOT NULL DEFAULT 0;

INSERT INTO users (
  employee_id, full_name, email, password_hash,
  role, status, position, password_reset_required, is_demo
) VALUES
(
  'ADM001',
  'Demo Admin',
  'demo.admin@hrportal.com',
  '$2b$12$fYeCNrr8HFPzRo9w9932IOuA8s5wKsh9c4Ph3ttwdmAP6DiYwSGf2',
  'admin',
  'active',
  'HR Manager',
  false,
  true
),
(
  'EMP001',
  'Demo Employee',
  'demo.employee@hrportal.com',
  '$2b$12$tf2VmMygWJKWxuFBUWr7CuaMtmPQbUyBbqz.yfGC50jd.2ScbKG4O',
  'employee',
  'active',
  'Software Developer',
  false,
  true
);

-- Leave balance for demo employee (required for leaves page)
INSERT INTO leave_balance (user_id)
SELECT id FROM users WHERE email = 'demo.employee@hrportal.com';
