/* =====================================================================
   SmartBank - application login layer (run AFTER smartbank.sql)
   ---------------------------------------------------------------------
   smartbank.sql has no login table, so the web app adds App_User here.
   smartbank.sql itself is NOT modified. Safe to run more than once.
   Demo users are created by `npm run seed:users` (bcrypt hashes are
   generated at seed time - no hash is hard-coded in this file).
   ===================================================================== */
USE smartbank;

CREATE TABLE IF NOT EXISTS App_User (
    user_id       INT AUTO_INCREMENT PRIMARY KEY,
    username      VARCHAR(40)  NOT NULL UNIQUE,
    password_hash VARCHAR(100) NOT NULL,
    role          ENUM('ADMIN','TELLER','CUSTOMER') NOT NULL,
    customer_id   INT NULL,
    emp_id        INT NULL,
    is_active     TINYINT(1)   NOT NULL DEFAULT 1,
    created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- exactly one link, and it must match the role
    CONSTRAINT chk_appuser_link CHECK (
        (role = 'CUSTOMER' AND customer_id IS NOT NULL AND emp_id IS NULL)
     OR (role IN ('ADMIN','TELLER') AND emp_id IS NOT NULL AND customer_id IS NULL)),
    CONSTRAINT chk_appuser_name CHECK (username REGEXP '^[A-Za-z0-9_.-]{3,40}$'),
    -- (no ON DELETE/UPDATE actions: MySQL forbids them on columns used in a CHECK)
    CONSTRAINT fk_appuser_customer FOREIGN KEY (customer_id) REFERENCES Customer(customer_id),
    CONSTRAINT fk_appuser_employee FOREIGN KEY (emp_id)      REFERENCES Employee(emp_id),
    CONSTRAINT uq_appuser_customer UNIQUE (customer_id),
    CONSTRAINT uq_appuser_employee UNIQUE (emp_id)
) ENGINE=InnoDB;

-- Least-privilege database account for the Node API (no DDL, no GRANT).
-- Change the password here AND in server/.env if you deploy this anywhere real.
CREATE USER IF NOT EXISTS 'smartbank_app'@'%' IDENTIFIED BY 'SmartBankApp@2026';
GRANT SELECT, INSERT, UPDATE, DELETE, EXECUTE ON smartbank.* TO 'smartbank_app'@'%';
FLUSH PRIVILEGES;
