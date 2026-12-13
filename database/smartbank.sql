/* =====================================================================
   SmartBank - An Intelligent Islamic & Conventional Digital Banking
   Database System
   ---------------------------------------------------------------------
   University : The University of Lahore
   Faculty    : Faculty of Engineering and Technology
   Department : Department of Technology
   Course     : Database Management System (CS06318) - Fall 2026
   Instructor : Aqsa Ajaz
   Group      : Hamza Fiaz (70172191), Avisa Raheel (70174468),
                Malaika Aziz (70150643)
   ---------------------------------------------------------------------
   Target     : MySQL Workbench 8.0 / MySQL Server 8.0 (run top to bottom)
   Layout     : 1 Schema | 2 Indexes | 3 Sample data | 4 Queries | 5 Functions
                6 Views | 7 Procedures | 8 Triggers | 9 Transactions
                10 CASE/String/Date | 11 Security (DCL) | 12 UPDATE/DELETE/ALTER
                13 Test calls for every function, procedure and trigger
   Note       : Triggers are created AFTER the seed data is loaded (standard
                bulk-load practice), so historical rows are not re-processed.
   ===================================================================== */

DROP DATABASE IF EXISTS smartbank;
CREATE DATABASE smartbank;
USE smartbank;
SET SQL_SAFE_UPDATES = 0;   -- Workbench enables 'safe updates' by default; the UPDATE/DELETE demos need it off

-- =====================================================================
-- SECTION 1: TABLES (created in foreign-key order, all in 3NF)
-- =====================================================================

-- 1. Branch (manager_id foreign key is added later with ALTER TABLE because
--    Employee references Branch and Branch references Employee).
CREATE TABLE Branch (
    branch_id    INT AUTO_INCREMENT PRIMARY KEY,
    branch_name  VARCHAR(60)  NOT NULL UNIQUE,
    city         VARCHAR(40)  NOT NULL,
    address      VARCHAR(120) NOT NULL,
    phone        VARCHAR(15)  NOT NULL,
    opened_on    DATE         NOT NULL,
    manager_id   INT          NULL
) ENGINE=InnoDB;

-- 2. Employee (self-reference: supervisor_id)
CREATE TABLE Employee (
    emp_id        INT AUTO_INCREMENT PRIMARY KEY,
    branch_id     INT          NOT NULL,
    supervisor_id INT          NULL,
    full_name     VARCHAR(60)  NOT NULL,
    cnic          CHAR(15)     NOT NULL UNIQUE,
    email         VARCHAR(80)  NOT NULL UNIQUE,
    emp_role      ENUM('ADMIN','MANAGER','TELLER') NOT NULL DEFAULT 'TELLER',
    salary        DECIMAL(10,2) NOT NULL,
    hire_date     DATE         NOT NULL,
    CONSTRAINT chk_emp_salary CHECK (salary > 0),
    CONSTRAINT chk_emp_cnic   CHECK (cnic REGEXP '^[0-9]{5}-[0-9]{7}-[0-9]$'),
    CONSTRAINT fk_emp_branch FOREIGN KEY (branch_id) REFERENCES Branch(branch_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_emp_supervisor FOREIGN KEY (supervisor_id) REFERENCES Employee(emp_id)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- Close the circular reference Branch -> Employee
ALTER TABLE Branch
    ADD CONSTRAINT fk_branch_manager FOREIGN KEY (manager_id) REFERENCES Employee(emp_id)
        ON DELETE SET NULL ON UPDATE CASCADE;

-- 3. Account_Type (Islamic and Conventional products)
CREATE TABLE Account_Type (
    type_id          INT AUTO_INCREMENT PRIMARY KEY,
    type_name        VARCHAR(40) NOT NULL UNIQUE,
    category         ENUM('ISLAMIC','CONVENTIONAL') NOT NULL,
    profit_rate      DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    min_balance      DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    zakat_applicable TINYINT(1) NOT NULL DEFAULT 1,
    CONSTRAINT chk_type_rate CHECK (profit_rate BETWEEN 0 AND 30),
    CONSTRAINT chk_type_minbal CHECK (min_balance >= 0)
) ENGINE=InnoDB;

-- 4. Customer
CREATE TABLE Customer (
    customer_id    INT AUTO_INCREMENT PRIMARY KEY,
    full_name      VARCHAR(60)  NOT NULL,
    cnic           CHAR(15)     NOT NULL UNIQUE,
    dob            DATE         NOT NULL,
    gender         ENUM('M','F') NOT NULL,
    phone          VARCHAR(12)  NOT NULL,
    email          VARCHAR(80)  NOT NULL UNIQUE,
    city           VARCHAR(40)  NOT NULL,
    address        VARCHAR(120) NOT NULL,
    occupation     VARCHAR(50)  NULL,
    monthly_income DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    branch_id      INT          NOT NULL,
    joined_on      DATE         NOT NULL DEFAULT (CURRENT_DATE),
    status         ENUM('ACTIVE','SUSPENDED','CLOSED') NOT NULL DEFAULT 'ACTIVE',
    credit_score   SMALLINT     NOT NULL DEFAULT 500,
    CONSTRAINT chk_cust_cnic   CHECK (cnic REGEXP '^[0-9]{5}-[0-9]{7}-[0-9]$'),
    CONSTRAINT chk_cust_phone  CHECK (phone REGEXP '^03[0-9]{2}-[0-9]{7}$'),
    CONSTRAINT chk_cust_income CHECK (monthly_income >= 0),
    CONSTRAINT chk_cust_score  CHECK (credit_score BETWEEN 300 AND 900),
    CONSTRAINT chk_cust_adult  CHECK (dob <= '2008-12-31'),
    CONSTRAINT fk_cust_branch FOREIGN KEY (branch_id) REFERENCES Branch(branch_id)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 5. Account
CREATE TABLE Account (
    account_id       INT AUTO_INCREMENT PRIMARY KEY,
    account_no       CHAR(24)     NOT NULL UNIQUE,
    customer_id      INT          NOT NULL,
    type_id          INT          NOT NULL,
    branch_id        INT          NOT NULL,
    balance          DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    open_date        DATE         NOT NULL,
    status           ENUM('ACTIVE','DORMANT','FROZEN','CLOSED') NOT NULL DEFAULT 'ACTIVE',
    last_zakat_date  DATE         NULL,
    CONSTRAINT chk_acc_balance CHECK (balance >= 0),
    CONSTRAINT fk_acc_customer FOREIGN KEY (customer_id) REFERENCES Customer(customer_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_acc_type FOREIGN KEY (type_id) REFERENCES Account_Type(type_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_acc_branch FOREIGN KEY (branch_id) REFERENCES Branch(branch_id)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 6. Transaction_Category (used by spending analytics)
CREATE TABLE Transaction_Category (
    category_id    INT AUTO_INCREMENT PRIMARY KEY,
    category_name  VARCHAR(40) NOT NULL UNIQUE,
    category_group ENUM('SPENDING','INCOME','TRANSFER','LOAN','OTHER') NOT NULL
) ENGINE=InnoDB;

-- 7. Transactions (every debit/credit; balance_after is filled by a trigger)
CREATE TABLE Transactions (
    txn_id                  BIGINT AUTO_INCREMENT PRIMARY KEY,
    account_id              INT          NOT NULL,
    category_id             INT          NOT NULL,
    txn_type                ENUM('DEPOSIT','WITHDRAWAL','TRANSFER_IN','TRANSFER_OUT',
                                 'PAYMENT','ZAKAT','LOAN_PAYMENT') NOT NULL,
    amount                  DECIMAL(15,2) NOT NULL,
    balance_after           DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    counterparty_account_id INT          NULL,
    txn_date                DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    city                    VARCHAR(40)  NULL,
    channel                 ENUM('ATM','POS','ONLINE','BRANCH','MOBILE') NOT NULL DEFAULT 'ONLINE',
    description             VARCHAR(150) NULL,
    CONSTRAINT chk_txn_amount CHECK (amount > 0),
    CONSTRAINT fk_txn_account FOREIGN KEY (account_id) REFERENCES Account(account_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_txn_category FOREIGN KEY (category_id) REFERENCES Transaction_Category(category_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_txn_counterparty FOREIGN KEY (counterparty_account_id) REFERENCES Account(account_id)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 8. Card
CREATE TABLE Card (
    card_id      INT AUTO_INCREMENT PRIMARY KEY,
    account_id   INT          NOT NULL,
    card_no      CHAR(16)     NOT NULL UNIQUE,
    card_type    ENUM('DEBIT','CREDIT','PREPAID') NOT NULL,
    expiry_date  DATE         NOT NULL,
    daily_limit  DECIMAL(12,2) NOT NULL DEFAULT 50000.00,
    status       ENUM('ACTIVE','BLOCKED','EXPIRED') NOT NULL DEFAULT 'ACTIVE',
    issued_on    DATE         NOT NULL,
    CONSTRAINT chk_card_limit CHECK (daily_limit > 0),
    CONSTRAINT fk_card_account FOREIGN KEY (account_id) REFERENCES Account(account_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 9. Loan (the loan belongs to a customer; disbursement is recorded in Transactions)
CREATE TABLE Loan (
    loan_id             INT AUTO_INCREMENT PRIMARY KEY,
    customer_id         INT          NOT NULL,
    loan_type           ENUM('PERSONAL','HOME','AUTO','BUSINESS','EDUCATION') NOT NULL,
    principal           DECIMAL(15,2) NOT NULL,
    annual_rate         DECIMAL(5,2) NOT NULL,
    tenure_months       INT          NOT NULL,
    monthly_installment DECIMAL(15,2) NOT NULL,
    outstanding_amount  DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    status              ENUM('PENDING','ACTIVE','REJECTED','CLOSED') NOT NULL DEFAULT 'PENDING',
    applied_on          DATE         NOT NULL,
    approved_by         INT          NULL,
    score_at_decision   SMALLINT     NULL,
    remarks             VARCHAR(200) NULL,
    CONSTRAINT chk_loan_principal CHECK (principal > 0),
    CONSTRAINT chk_loan_rate      CHECK (annual_rate BETWEEN 0 AND 40),
    CONSTRAINT chk_loan_tenure    CHECK (tenure_months BETWEEN 3 AND 360),
    CONSTRAINT chk_loan_emi       CHECK (monthly_installment > 0),
    CONSTRAINT chk_loan_outst     CHECK (outstanding_amount >= 0),
    CONSTRAINT chk_loan_score     CHECK (score_at_decision IS NULL OR score_at_decision BETWEEN 300 AND 900),
    CONSTRAINT fk_loan_customer FOREIGN KEY (customer_id) REFERENCES Customer(customer_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_loan_employee FOREIGN KEY (approved_by) REFERENCES Employee(emp_id)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 10. Loan_Installment
CREATE TABLE Loan_Installment (
    installment_id  INT AUTO_INCREMENT PRIMARY KEY,
    loan_id         INT          NOT NULL,
    installment_no  INT          NOT NULL,
    due_date        DATE         NOT NULL,
    amount_due      DECIMAL(15,2) NOT NULL,
    amount_paid     DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    paid_on         DATE         NULL,
    status          ENUM('PENDING','PAID','LATE','MISSED') NOT NULL DEFAULT 'PENDING',
    CONSTRAINT uq_installment UNIQUE (loan_id, installment_no),
    CONSTRAINT chk_inst_due  CHECK (amount_due > 0),
    CONSTRAINT chk_inst_paid CHECK (amount_paid >= 0),
    CONSTRAINT fk_inst_loan FOREIGN KEY (loan_id) REFERENCES Loan(loan_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 11. Beneficiary
CREATE TABLE Beneficiary (
    beneficiary_id         INT AUTO_INCREMENT PRIMARY KEY,
    customer_id            INT          NOT NULL,
    beneficiary_name       VARCHAR(60)  NOT NULL,
    beneficiary_account_no VARCHAR(30)  NOT NULL,
    bank_name              VARCHAR(40)  NOT NULL,
    nickname               VARCHAR(30)  NULL,
    added_on               DATE         NOT NULL,
    CONSTRAINT uq_beneficiary UNIQUE (customer_id, beneficiary_account_no),
    CONSTRAINT fk_ben_customer FOREIGN KEY (customer_id) REFERENCES Customer(customer_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 12. Savings_Goal (round-up savings go here; the owner is derived from the account)
CREATE TABLE Savings_Goal (
    goal_id         INT AUTO_INCREMENT PRIMARY KEY,
    account_id      INT          NOT NULL,
    goal_name       VARCHAR(60)  NOT NULL,
    target_amount   DECIMAL(15,2) NOT NULL,
    saved_amount    DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    roundup_enabled TINYINT(1)   NOT NULL DEFAULT 1,
    target_date     DATE         NULL,
    status          ENUM('ACTIVE','ACHIEVED','CANCELLED') NOT NULL DEFAULT 'ACTIVE',
    CONSTRAINT chk_goal_target CHECK (target_amount > 0),
    CONSTRAINT chk_goal_saved  CHECK (saved_amount >= 0),
    CONSTRAINT fk_goal_account FOREIGN KEY (account_id) REFERENCES Account(account_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 13. Zakat_Record
CREATE TABLE Zakat_Record (
    zakat_id         INT AUTO_INCREMENT PRIMARY KEY,
    account_id       INT          NOT NULL,
    zakat_year       SMALLINT     NOT NULL,
    balance_assessed DECIMAL(15,2) NOT NULL,
    nisab_value      DECIMAL(15,2) NOT NULL,
    zakat_amount     DECIMAL(15,2) NOT NULL,
    calculated_on    DATE         NOT NULL,
    status           ENUM('CALCULATED','PAID') NOT NULL DEFAULT 'CALCULATED',
    CONSTRAINT uq_zakat_year UNIQUE (account_id, zakat_year),
    CONSTRAINT chk_zakat_amount CHECK (zakat_amount >= 0),
    CONSTRAINT chk_zakat_nisab  CHECK (nisab_value > 0),
    CONSTRAINT fk_zakat_account FOREIGN KEY (account_id) REFERENCES Account(account_id)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 14. Fraud_Alert (rows are inserted automatically by a trigger)
CREATE TABLE Fraud_Alert (
    alert_id    INT AUTO_INCREMENT PRIMARY KEY,
    txn_id      BIGINT       NOT NULL,
    alert_type  ENUM('HIGH_AMOUNT','RAPID_TXN','NEW_CITY') NOT NULL,
    severity    ENUM('LOW','MEDIUM','HIGH') NOT NULL,
    details     VARCHAR(255) NULL,
    alert_time  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status      ENUM('OPEN','REVIEWED','FALSE_POSITIVE','CONFIRMED') NOT NULL DEFAULT 'OPEN',
    CONSTRAINT fk_alert_txn FOREIGN KEY (txn_id) REFERENCES Transactions(txn_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 15. Audit_Log (written only by triggers)
CREATE TABLE Audit_Log (
    log_id       BIGINT AUTO_INCREMENT PRIMARY KEY,
    table_name   VARCHAR(30)  NOT NULL,
    record_id    INT          NOT NULL,
    action_type  ENUM('UPDATE','DELETE') NOT NULL,
    old_value    TEXT         NULL,
    new_value    TEXT         NULL,
    changed_by   VARCHAR(100) NOT NULL,
    changed_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- =====================================================================
-- SECTION 2: INDEXES (speed up the most frequent lookups)
-- =====================================================================
CREATE INDEX idx_txn_account_date ON Transactions (account_id, txn_date);  -- statements, fraud checks
CREATE INDEX idx_txn_city         ON Transactions (city);                  -- new-city detection
CREATE INDEX idx_customer_city    ON Customer (city);                      -- city reports
CREATE INDEX idx_account_status   ON Account (status, type_id);            -- zakat / dormant scans
CREATE INDEX idx_inst_due_status  ON Loan_Installment (due_date, status);  -- overdue reports
CREATE INDEX idx_fraud_status     ON Fraud_Alert (status, severity);       -- alert queue
CREATE INDEX idx_audit_table_rec  ON Audit_Log (table_name, record_id);    -- audit look-ups

-- =====================================================================
-- SECTION 3: SAMPLE DATA (realistic Pakistani data, inserted in FK order)
-- =====================================================================

-- Branches (manager_id is set after employees exist)
INSERT INTO Branch (branch_name, city, address, phone, opened_on) VALUES
('Gulberg Main Branch',     'Lahore',     'Main Boulevard, Gulberg III',        '042-35761001', '2015-03-10'),
('DHA Phase 5 Branch',      'Lahore',     'Commercial Area, DHA Phase 5',       '042-35748210', '2017-08-21'),
('Clifton Branch',          'Karachi',    'Block 5, Clifton',                   '021-35832145', '2016-01-15'),
('Blue Area Branch',        'Islamabad',  'Jinnah Avenue, Blue Area',           '051-2271830',  '2018-05-02'),
('D Ground Branch',         'Faisalabad', 'D Ground, Peoples Colony No. 1',     '041-2619455',  '2019-09-12'),
('University Road Branch',  'Peshawar',   'University Road, Near Khyber Teaching Hospital', '091-5703321', '2020-02-27');

-- Employees (supervisor_id forms a hierarchy: admin -> managers -> tellers)
INSERT INTO Employee (branch_id, supervisor_id, full_name, cnic, email, emp_role, salary, hire_date) VALUES
(1, NULL, 'Imran Qureshi',  '35202-4410982-3', 'imran.qureshi@smartbank.pk',  'ADMIN',   450000.00, '2018-03-01'),
(1, 1,    'Sana Mirza',     '35202-7712098-4', 'sana.mirza@smartbank.pk',     'MANAGER', 280000.00, '2019-06-15'),
(1, 2,    'Bilal Ahmed',    '35201-6620134-1', 'bilal.ahmed@smartbank.pk',    'TELLER',   95000.00, '2021-09-01'),
(2, 1,    'Fatima Noor',    '35201-8801235-2', 'fatima.noor@smartbank.pk',    'MANAGER', 275000.00, '2019-08-20'),
(2, 4,    'Usman Tariq',    '35202-3309871-5', 'usman.tariq@smartbank.pk',    'TELLER',   90000.00, '2022-01-10'),
(3, 1,    'Hira Siddiqui',  '42101-5567123-6', 'hira.siddiqui@smartbank.pk',  'MANAGER', 270000.00, '2018-11-05'),
(3, 6,    'Danish Raza',    '42101-9910234-7', 'danish.raza@smartbank.pk',    'TELLER',   92000.00, '2022-04-18'),
(4, 1,    'Zainab Hussain', '61101-2234561-8', 'zainab.hussain@smartbank.pk', 'MANAGER', 265000.00, '2020-02-03'),
(4, 8,    'Kamran Akbar',   '61101-6678123-9', 'kamran.akbar@smartbank.pk',   'TELLER',   88000.00, '2023-05-22'),
(5, 1,    'Nadia Farooq',   '33100-1190234-0', 'nadia.farooq@smartbank.pk',   'MANAGER', 260000.00, '2020-07-13'),
(5, 10,   'Rabia Khan',     '33100-7712345-1', 'rabia.khan@smartbank.pk',     'TELLER',   85000.00, '2023-08-01'),
(6, 1,    'Asad Mehmood',   '17301-4456789-2', 'asad.mehmood@smartbank.pk',   'MANAGER', 255000.00, '2021-03-29'),
(6, 12,   'Maryam Anwar',   '17301-8823451-3', 'maryam.anwar@smartbank.pk',   'TELLER',   83000.00, '2024-02-12');

-- Assign branch managers
UPDATE Branch SET manager_id = 2  WHERE branch_id = 1;
UPDATE Branch SET manager_id = 4  WHERE branch_id = 2;
UPDATE Branch SET manager_id = 6  WHERE branch_id = 3;
UPDATE Branch SET manager_id = 8  WHERE branch_id = 4;
UPDATE Branch SET manager_id = 10 WHERE branch_id = 5;
UPDATE Branch SET manager_id = 12 WHERE branch_id = 6;

-- Account types (profit_rate = interest for conventional, expected profit for Islamic)
INSERT INTO Account_Type (type_name, category, profit_rate, min_balance, zakat_applicable) VALUES
('Savings Account',               'CONVENTIONAL', 9.50,  5000.00, 1),
('Current Account',               'CONVENTIONAL', 0.00, 10000.00, 1),
('Islamic Savings (Mudarabah)',   'ISLAMIC',     10.25,  5000.00, 1),
('Islamic Current (Qard-e-Hasan)','ISLAMIC',      0.00, 10000.00, 1),
('Fixed Deposit',                 'CONVENTIONAL',14.00, 100000.00, 1),
('Business Account',              'CONVENTIONAL', 2.50, 50000.00, 0);

-- Customers
INSERT INTO Customer (full_name, cnic, dob, gender, phone, email, city, address, occupation, monthly_income, branch_id, joined_on, status, credit_score) VALUES
('Ali Raza',         '35202-1845673-1', '1990-04-12', 'M', '0300-4412345', 'ali.raza@gmail.com',            'Lahore',     'House 14, Block C, Gulberg III',     'Software Engineer',   250000.00, 1, '2023-02-10', 'ACTIVE', 750),
('Ayesha Siddiqui',  '35201-2956481-2', '1988-09-23', 'F', '0321-7783421', 'ayesha.siddiqui@outlook.com',  'Lahore',     'Flat 7, DHA Phase 5',                'Doctor',              320000.00, 2, '2022-06-15', 'ACTIVE', 810),
('Muhammad Hassan',  '42101-3375120-5', '1985-01-30', 'M', '0333-2290876', 'm.hassan@gmail.com',            'Karachi',    'B-23, Clifton Block 5',              'Business Owner',      400000.00, 3, '2023-08-20', 'ACTIVE', 690),
('Fatima Zahra',     '61101-5502817-4', '1993-07-08', 'F', '0312-5567102', 'fatima.zahra@yahoo.com',       'Islamabad',  'House 5, Street 12, F-7/2',          'University Lecturer', 180000.00, 4, '2024-01-12', 'ACTIVE', 640),
('Ahmed Khan',       '35202-6618294-7', '1996-11-19', 'M', '0345-1198234', 'ahmed.khan@gmail.com',          'Lahore',     'Street 3, Johar Town',               'Graphic Designer',     90000.00, 1, '2024-05-05', 'ACTIVE', 560),
('Sara Malik',       '42201-7740938-6', '1991-03-15', 'F', '0301-9901234', 'sara.malik@gmail.com',          'Karachi',    'A-45, Gulshan-e-Iqbal',              'Chartered Accountant',350000.00, 3, '2022-11-30', 'ACTIVE', 790),
('Usman Ghani',      '33100-4421907-3', '1987-12-02', 'M', '0302-6612089', 'usman.ghani@hotmail.com',       'Faisalabad', 'Street 9, Peoples Colony',           'Textile Merchant',    220000.00, 5, '2024-02-18', 'ACTIVE', 610),
('Zoya Tariq',       '35202-8830175-8', '1998-05-27', 'F', '0322-3345678', 'zoya.tariq@gmail.com',          'Lahore',     'House 22, Model Town',               'Marketing Manager',   160000.00, 2, '2023-09-09', 'ACTIVE', 700),
('Bilal Shah',       '17301-2210963-9', '1994-08-14', 'M', '0346-7712345', 'bilal.shah@gmail.com',          'Peshawar',   'Hayatabad Phase 3',                  'Shopkeeper',           70000.00, 6, '2025-01-20', 'ACTIVE', 420),
('Hina Aslam',       '61101-9981204-0', '1982-02-11', 'F', '0313-8890123', 'hina.aslam@gmail.com',          'Islamabad',  'House 31, G-10/1',                   'Government Officer',  200000.00, 4, '2023-04-04', 'ACTIVE', 770),
('Kashif Mehmood',   '35200-3367849-1', '1992-10-05', 'M', '0303-5521098', 'kashif.mehmood@gmail.com',      'Lahore',     'Township Sector A2',                 'Electrician',          55000.00, 1, '2024-10-10', 'ACTIVE', 480),
('Mariam Javed',     '42301-6654120-4', '1989-06-18', 'F', '0334-4410987', 'mariam.javed@gmail.com',        'Karachi',    'North Nazimabad Block H',            'Architect',           280000.00, 3, '2023-12-25', 'ACTIVE', 730),
('Taimoor Ali',      '33100-1128456-5', '1995-03-29', 'M', '0300-9087654', 'taimoor.ali@gmail.com',         'Faisalabad', 'Canal Road',                         'Teacher',              65000.00, 5, '2025-03-03', 'ACTIVE', 600),
('Rida Fatima',      '35202-5509731-6', '1997-01-16', 'F', '0347-2236781', 'rida.fatima@gmail.com',         'Lahore',     'Wapda Town Phase 1',                 'Pharmacist',          140000.00, 1, '2024-07-07', 'ACTIVE', 650),
('Saad Iqbal',       '61101-7743206-3', '1984-09-09', 'M', '0315-7765432', 'saad.iqbal@gmail.com',          'Islamabad',  'Jinnah Avenue, Blue Area',           'Entrepreneur',        600000.00, 4, '2023-01-15', 'ACTIVE', 820);

-- Transaction categories
INSERT INTO Transaction_Category (category_name, category_group) VALUES
('Food & Dining',     'SPENDING'),   -- 1
('Utility Bills',     'SPENDING'),   -- 2
('Shopping',          'SPENDING'),   -- 3
('Transport & Fuel',  'SPENDING'),   -- 4
('Healthcare',        'SPENDING'),   -- 5
('Education',         'SPENDING'),   -- 6
('Entertainment',     'SPENDING'),   -- 7
('Salary',            'INCOME'),     -- 8
('Cash Deposit',      'INCOME'),     -- 9
('Fund Transfer',     'TRANSFER'),   -- 10
('Zakat & Charity',   'OTHER'),      -- 11
('Loan Repayment',    'LOAN'),       -- 12
('Loan Disbursement', 'LOAN'),       -- 13
('Profit Credit',     'INCOME'),     -- 14
('Bank Charges',      'OTHER'),      -- 15
('Cash Withdrawal',   'SPENDING');   -- 16

-- ---------- Accounts (opening balances = ending balance of the seeded history) ----------
INSERT INTO Account (account_id, account_no, customer_id, type_id, branch_id, balance, open_date, status) VALUES
(1, 'PK36SBNK0101000000000001', 1, 1, 1, 1071750.00, '2023-02-10', 'ACTIVE'),
(2, 'PK36SBNK0102000000000002', 1, 2, 1, 160000.00, '2023-03-01', 'ACTIVE'),
(3, 'PK36SBNK0203000000000003', 2, 3, 2, 1449000.00, '2022-06-15', 'ACTIVE'),
(4, 'PK36SBNK0301000000000004', 3, 1, 3, 396600.00, '2023-08-20', 'ACTIVE'),
(5, 'PK36SBNK0403000000000005', 4, 3, 4, 755400.00, '2024-01-12', 'ACTIVE'),
(6, 'PK36SBNK0102000000000006', 5, 2, 1, 208700.00, '2024-05-05', 'ACTIVE'),
(7, 'PK36SBNK0301000000000007', 6, 1, 3, 1031800.00, '2022-11-30', 'ACTIVE'),
(8, 'PK36SBNK0504000000000008', 7, 4, 5, 277700.00, '2024-02-18', 'ACTIVE'),
(9, 'PK36SBNK0203000000000009', 8, 3, 2, 480300.00, '2023-09-09', 'ACTIVE'),
(10, 'PK36SBNK0601000000000010', 9, 1, 6, 100100.00, '2025-01-20', 'ACTIVE'),
(11, 'PK36SBNK0405000000000011', 10, 5, 4, 2255000.00, '2023-04-04', 'ACTIVE'),
(12, 'PK36SBNK0102000000000012', 11, 2, 1, 101300.00, '2024-10-10', 'ACTIVE'),
(13, 'PK36SBNK0303000000000013', 12, 3, 3, 759700.00, '2023-12-25', 'ACTIVE'),
(14, 'PK36SBNK0501000000000014', 13, 1, 5, 44200.00, '2025-03-03', 'DORMANT'),
(15, 'PK36SBNK0101000000000015', 14, 1, 1, 468400.00, '2024-07-07', 'ACTIVE'),
(16, 'PK36SBNK0406000000000016', 15, 6, 4, 3714000.00, '2023-01-15', 'ACTIVE'),
(17, 'PK36SBNK0101000000000017', 5, 1, 1, 303800.00, '2025-06-01', 'ACTIVE'),
(18, 'PK36SBNK0303000000000018', 3, 3, 3, 157900.00, '2025-08-14', 'ACTIVE'),
(19, 'PK36SBNK0302000000000019', 6, 2, 3, 97500.00, '2025-09-09', 'FROZEN'),
(20, 'PK36SBNK0201000000000020', 2, 1, 2, 788000.00, DATE_SUB(CURDATE(), INTERVAL 100 DAY), 'ACTIVE');

-- ---------- Transactions (dates are relative to the day the script is run) ----------
INSERT INTO Transactions (account_id, category_id, txn_type, amount, balance_after, counterparty_account_id, txn_date, city, channel, description) VALUES
(5, 9, 'DEPOSIT', 100000.00, 660000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 330 DAY), '14:05:00'), 'Islamabad', 'BRANCH', 'Cash deposit at Blue Area branch'),
(14, 9, 'DEPOSIT', 10000.00, 46000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 320 DAY), '17:02:00'), 'Faisalabad', 'BRANCH', 'Cash deposit'),
(1, 9, 'DEPOSIT', 200000.00, 840000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 300 DAY), '16:13:00'), 'Lahore', 'BRANCH', 'Cash deposit at Gulberg branch'),
(7, 8, 'DEPOSIT', 150000.00, 1090000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 300 DAY), '18:31:00'), 'Karachi', 'ONLINE', 'Salary credit'),
(3, 9, 'DEPOSIT', 300000.00, 1450000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 280 DAY), '10:39:00'), 'Lahore', 'BRANCH', 'Cash deposit at DHA branch'),
(14, 1, 'PAYMENT', 1800.00, 44200.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 280 DAY), '10:09:11'), 'Faisalabad', 'POS', 'Lunch'),
(11, 14, 'DEPOSIT', 85000.00, 2085000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 270 DAY), '16:23:00'), 'Islamabad', 'BRANCH', 'Quarterly profit credit'),
(4, 8, 'DEPOSIT', 120000.00, 410000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 260 DAY), '17:52:00'), 'Karachi', 'ONLINE', 'Salary credit'),
(15, 8, 'DEPOSIT', 120000.00, 620000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 260 DAY), '14:15:00'), 'Lahore', 'ONLINE', 'Salary credit'),
(5, 16, 'WITHDRAWAL', 150000.00, 510000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 250 DAY), '17:12:11'), 'Islamabad', 'BRANCH', 'Cash withdrawal for Umrah expenses'),
(9, 8, 'DEPOSIT', 60000.00, 530000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 250 DAY), '12:57:00'), 'Lahore', 'ONLINE', 'Salary credit'),
(13, 8, 'DEPOSIT', 130000.00, 830000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 240 DAY), '10:49:00'), 'Karachi', 'ONLINE', 'Salary credit'),
(7, 3, 'PAYMENT', 52000.00, 1038000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 220 DAY), '11:38:11'), 'Karachi', 'POS', 'Shopping at Dolmen Mall'),
(16, 9, 'DEPOSIT', 500000.00, 3800000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 220 DAY), '11:28:00'), 'Islamabad', 'BRANCH', 'Business cash deposit'),
(3, 6, 'PAYMENT', 85000.00, 1365000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 210 DAY), '13:46:11'), 'Lahore', 'ONLINE', 'Tuition fee - private university'),
(2, 8, 'DEPOSIT', 95000.00, 205000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 200 DAY), '13:26:00'), 'Lahore', 'ONLINE', 'Freelance income'),
(5, 10, 'TRANSFER_OUT', 120000.00, 390000.00, 6, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 200 DAY), '10:19:22'), 'Islamabad', 'MOBILE', 'Transfer to account #6'),
(6, 10, 'TRANSFER_IN', 120000.00, 172000.00, 5, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 200 DAY), '11:18:00'), 'Lahore', 'MOBILE', 'Transfer from account #5'),
(4, 1, 'PAYMENT', 5600.00, 404400.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 190 DAY), '10:59:11'), 'Karachi', 'POS', 'Restaurant - Do Darya'),
(15, 2, 'PAYMENT', 15400.00, 604600.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 190 DAY), '17:22:11'), 'Lahore', 'ONLINE', 'Utility bills'),
(8, 8, 'DEPOSIT', 90000.00, 305000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 180 DAY), '15:44:00'), 'Faisalabad', 'ONLINE', 'Business income'),
(9, 2, 'PAYMENT', 11000.00, 519000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 180 DAY), '15:04:11'), 'Lahore', 'ONLINE', 'Utility bills'),
(11, 14, 'DEPOSIT', 85000.00, 2170000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 180 DAY), '09:30:11'), 'Islamabad', 'BRANCH', 'Quarterly profit credit'),
(16, 2, 'PAYMENT', 86000.00, 3714000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 170 DAY), '14:35:11'), 'Islamabad', 'ONLINE', 'Office rent and utilities'),
(12, 8, 'DEPOSIT', 70000.00, 131000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 160 DAY), '13:36:00'), 'Lahore', 'ONLINE', 'Wages credit'),
(13, 6, 'PAYMENT', 60000.00, 770000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 160 DAY), '13:56:11'), 'Karachi', 'ONLINE', 'Tuition fee'),
(1, 8, 'DEPOSIT', 180000.00, 1020000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 150 DAY), '09:20:11'), 'Lahore', 'ONLINE', 'Salary credit - Systems Ltd'),
(3, 2, 'PAYMENT', 18200.00, 1346800.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 150 DAY), '16:53:22'), 'Lahore', 'ONLINE', 'Utility bills'),
(5, 8, 'DEPOSIT', 200000.00, 590000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 150 DAY), '13:26:33'), 'Islamabad', 'ONLINE', 'Salary and bonus credit'),
(6, 3, 'PAYMENT', 22000.00, 150000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 150 DAY), '14:25:11'), 'Lahore', 'ONLINE', 'Laptop accessories'),
(7, 2, 'PAYMENT', 21000.00, 1017000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 150 DAY), '14:45:22'), 'Karachi', 'ONLINE', 'Utility bills'),
(10, 9, 'DEPOSIT', 25000.00, 110000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 150 DAY), '09:10:00'), 'Peshawar', 'BRANCH', 'Cash deposit'),
(4, 2, 'PAYMENT', 9700.00, 394700.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 130 DAY), '13:06:22'), 'Karachi', 'ONLINE', 'K-Electric bill'),
(8, 1, 'PAYMENT', 3100.00, 301900.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 130 DAY), '18:51:11'), 'Faisalabad', 'POS', 'Lunch'),
(1, 1, 'PAYMENT', 4500.00, 1015500.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 120 DAY), '12:27:22'), 'Lahore', 'POS', 'Dinner at Cafe Aylanto'),
(15, 3, 'PAYMENT', 31000.00, 573600.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 120 DAY), '10:29:22'), 'Lahore', 'POS', 'Shopping at Emporium Mall'),
(16, 10, 'TRANSFER_OUT', 250000.00, 3464000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 120 DAY), '17:42:22'), 'Islamabad', 'ONLINE', 'Supplier payment'),
(19, 9, 'DEPOSIT', 30000.00, 100000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 120 DAY), '12:07:00'), 'Karachi', 'BRANCH', 'Cash deposit'),
(2, 2, 'PAYMENT', 6400.00, 198600.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 110 DAY), '16:33:11'), 'Lahore', 'ONLINE', 'PTCL internet bill'),
(13, 2, 'PAYMENT', 14300.00, 755700.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 110 DAY), '16:03:22'), 'Karachi', 'ONLINE', 'Utility bills'),
(17, 8, 'DEPOSIT', 60000.00, 260000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 110 DAY), '18:41:00'), 'Lahore', 'ONLINE', 'Salary credit'),
(3, 8, 'DEPOSIT', 220000.00, 1566800.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 100 DAY), '09:00:33'), 'Lahore', 'ONLINE', 'Salary credit - Hospital'),
(6, 1, 'PAYMENT', 3400.00, 146600.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 100 DAY), '17:32:22'), 'Lahore', 'POS', 'Lunch with friends'),
(9, 1, 'PAYMENT', 4300.00, 514700.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 100 DAY), '18:11:22'), 'Lahore', 'POS', 'Restaurant'),
(12, 1, 'PAYMENT', 3600.00, 127400.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 100 DAY), '16:43:11'), 'Lahore', 'POS', 'Lunch'),
(1, 2, 'PAYMENT', 12850.00, 1002650.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 95 DAY), '15:34:33'), 'Lahore', 'ONLINE', 'LESCO electricity bill'),
(4, 3, 'PAYMENT', 18200.00, 376500.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 90 DAY), '16:13:33'), 'Karachi', 'POS', 'Shopping at Dolmen Mall'),
(7, 9, 'DEPOSIT', 100000.00, 1117000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 90 DAY), '17:52:33'), 'Karachi', 'BRANCH', 'Cash deposit at Clifton branch'),
(10, 1, 'PAYMENT', 2400.00, 107600.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 90 DAY), '12:17:11'), 'Peshawar', 'POS', 'Shop supplies lunch'),
(11, 14, 'DEPOSIT', 85000.00, 2255000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 90 DAY), '12:37:22'), 'Islamabad', 'BRANCH', 'Quarterly profit credit'),
(18, 9, 'DEPOSIT', 40000.00, 180000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 90 DAY), '15:54:00'), 'Karachi', 'BRANCH', 'Cash deposit'),
(15, 10, 'TRANSFER_OUT', 60000.00, 513600.00, 17, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 85 DAY), '13:36:33'), 'Lahore', 'MOBILE', 'Transfer to account #17'),
(17, 10, 'TRANSFER_IN', 60000.00, 320000.00, 15, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 85 DAY), '11:48:11'), 'Lahore', 'MOBILE', 'Transfer from account #15'),
(2, 3, 'PAYMENT', 15800.00, 182800.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 80 DAY), '09:40:22'), 'Lahore', 'ONLINE', 'Daraz online order'),
(8, 4, 'PAYMENT', 2800.00, 299100.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 80 DAY), '11:58:22'), 'Faisalabad', 'POS', 'Fuel'),
(19, 1, 'PAYMENT', 2500.00, 97500.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 80 DAY), '15:14:11'), 'Karachi', 'POS', 'Lunch'),
(20, 9, 'DEPOSIT', 100000.00, 700000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 80 DAY), '09:20:00'), 'Lahore', 'BRANCH', 'Cash deposit at DHA branch'),
(1, 3, 'PAYMENT', 23400.00, 979250.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 75 DAY), '18:41:44'), 'Lahore', 'POS', 'Shopping at Packages Mall'),
(3, 3, 'PAYMENT', 41500.00, 1525300.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 70 DAY), '12:07:44'), 'Lahore', 'POS', 'Shopping at Emporium Mall'),
(13, 3, 'PAYMENT', 38800.00, 716900.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 70 DAY), '09:10:33'), 'Karachi', 'POS', 'Shopping at Lucky One Mall'),
(16, 9, 'DEPOSIT', 400000.00, 3864000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 70 DAY), '10:49:33'), 'Islamabad', 'BRANCH', 'Business cash deposit'),
(17, 1, 'PAYMENT', 4100.00, 315900.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 70 DAY), '14:55:22'), 'Lahore', 'POS', 'Restaurant'),
(1, 4, 'PAYMENT', 6200.00, 973050.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 60 DAY), '11:48:55'), 'Lahore', 'POS', 'Fuel - Shell Gulberg'),
(5, 2, 'PAYMENT', 8200.00, 581800.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 60 DAY), '16:33:44'), 'Islamabad', 'ONLINE', 'SNGPL gas bill'),
(6, 4, 'PAYMENT', 5600.00, 141000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 60 DAY), '10:39:33'), 'Lahore', 'MOBILE', 'Bykea rides'),
(12, 3, 'PAYMENT', 17500.00, 109900.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 60 DAY), '09:50:22'), 'Lahore', 'POS', 'Tools purchase'),
(15, 1, 'PAYMENT', 5200.00, 508400.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 60 DAY), '16:43:44'), 'Lahore', 'POS', 'Dinner'),
(2, 4, 'PAYMENT', 3200.00, 179600.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 55 DAY), '12:47:33'), 'Lahore', 'MOBILE', 'Careem rides'),
(3, 10, 'TRANSFER_OUT', 100000.00, 1425300.00, 20, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 55 DAY), '15:14:55'), 'Lahore', 'MOBILE', 'Transfer to account #20'),
(20, 10, 'TRANSFER_IN', 100000.00, 800000.00, 3, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 55 DAY), '12:27:11'), 'Lahore', 'MOBILE', 'Transfer from account #3'),
(7, 5, 'PAYMENT', 18500.00, 1098500.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 50 DAY), '10:59:44'), 'Karachi', 'POS', 'Medical lab tests'),
(9, 3, 'PAYMENT', 28000.00, 486700.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 50 DAY), '11:18:33'), 'Lahore', 'POS', 'Eid shopping'),
(18, 3, 'PAYMENT', 16000.00, 164000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 50 DAY), '18:01:11'), 'Karachi', 'POS', 'Shopping'),
(1, 8, 'DEPOSIT', 180000.00, 1153050.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 45 DAY), '14:55:06'), 'Lahore', 'ONLINE', 'Salary credit - Systems Ltd'),
(4, 4, 'PAYMENT', 4100.00, 372400.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 45 DAY), '09:20:44'), 'Karachi', 'POS', 'Fuel - PSO Clifton'),
(4, 10, 'TRANSFER_IN', 30000.00, 402400.00, 7, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 45 DAY), '12:27:55'), 'Karachi', 'MOBILE', 'Transfer from account #7'),
(7, 10, 'TRANSFER_OUT', 30000.00, 1068500.00, 4, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 45 DAY), '13:06:55'), 'Karachi', 'MOBILE', 'Transfer to account #4'),
(10, 2, 'PAYMENT', 5600.00, 102000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 45 DAY), '15:24:22'), 'Peshawar', 'ONLINE', 'Electricity bill'),
(2, 1, 'PAYMENT', 2850.00, 176750.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 40 DAY), '15:54:44'), 'Lahore', 'MOBILE', 'Foodpanda order'),
(3, 1, 'PAYMENT', 9800.00, 1415500.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 40 DAY), '18:21:06'), 'Lahore', 'POS', 'Dinner at Monal Lahore'),
(8, 2, 'PAYMENT', 8800.00, 290300.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 40 DAY), '14:05:33'), 'Faisalabad', 'ONLINE', 'FESCO electricity bill'),
(13, 9, 'DEPOSIT', 50000.00, 766900.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 35 DAY), '12:17:44'), 'Karachi', 'BRANCH', 'Cash deposit'),
(17, 7, 'PAYMENT', 8800.00, 307100.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 35 DAY), '17:02:33'), 'Lahore', 'POS', 'Concert tickets'),
(1, 10, 'TRANSFER_OUT', 50000.00, 1103050.00, 3, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 30 DAY), '17:02:17'), 'Lahore', 'MOBILE', 'Transfer to account #3'),
(3, 10, 'TRANSFER_IN', 50000.00, 1465500.00, 1, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 30 DAY), '11:28:17'), 'Lahore', 'MOBILE', 'Transfer from account #1'),
(5, 3, 'PAYMENT', 26400.00, 555400.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 30 DAY), '09:40:55'), 'Islamabad', 'POS', 'Shopping at Centaurus Mall'),
(6, 8, 'DEPOSIT', 75000.00, 216000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 30 DAY), '13:46:44'), 'Lahore', 'ONLINE', 'Salary credit'),
(12, 2, 'PAYMENT', 6200.00, 103700.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 30 DAY), '12:57:33'), 'Lahore', 'ONLINE', 'Electricity bill'),
(16, 3, 'PAYMENT', 150000.00, 3714000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 30 DAY), '13:56:44'), 'Islamabad', 'POS', 'Office equipment purchase'),
(20, 3, 'PAYMENT', 12000.00, 788000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 30 DAY), '15:34:22'), 'Lahore', 'POS', 'Shopping'),
(2, 7, 'PAYMENT', 1800.00, 174950.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 25 DAY), '18:01:55'), 'Lahore', 'POS', 'Cinepax tickets'),
(7, 1, 'PAYMENT', 6700.00, 1061800.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 25 DAY), '16:13:06'), 'Karachi', 'POS', 'Family dinner'),
(15, 16, 'WITHDRAWAL', 40000.00, 468400.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 25 DAY), '09:50:55'), 'Lahore', 'ATM', 'ATM withdrawal'),
(4, 1, 'PAYMENT', 2300.00, 400100.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 20 DAY), '15:34:06'), 'Karachi', 'MOBILE', 'Foodpanda order'),
(9, 4, 'PAYMENT', 6400.00, 480300.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 20 DAY), '14:25:44'), 'Lahore', 'MOBILE', 'Careem rides'),
(8, 3, 'PAYMENT', 12600.00, 277700.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 15 DAY), '17:12:44'), 'Faisalabad', 'POS', 'Clothing purchase'),
(2, 2, 'PAYMENT', 4950.00, 170000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 14 DAY), '11:08:06'), 'Lahore', 'ONLINE', 'SNGPL gas bill'),
(18, 2, 'PAYMENT', 6100.00, 157900.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 14 DAY), '11:08:22'), 'Karachi', 'ONLINE', 'Utility bills'),
(1, 1, 'PAYMENT', 3800.00, 1099250.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 12 DAY), '10:09:28'), 'Lahore', 'POS', 'Lunch at Salt n Pepper'),
(6, 2, 'PAYMENT', 7300.00, 208700.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 12 DAY), '16:53:55'), 'Lahore', 'ONLINE', 'Electricity bill'),
(13, 1, 'PAYMENT', 7200.00, 759700.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 12 DAY), '15:24:55'), 'Karachi', 'POS', 'Restaurant'),
(5, 8, 'DEPOSIT', 200000.00, 755400.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 10 DAY), '12:47:06'), 'Islamabad', 'ONLINE', 'Salary credit'),
(10, 4, 'PAYMENT', 1900.00, 100100.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 10 DAY), '18:31:33'), 'Peshawar', 'POS', 'Fuel'),
(3, 5, 'PAYMENT', 16500.00, 1449000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 9 DAY), '14:35:28'), 'Lahore', 'POS', 'Hospital consultation'),
(17, 4, 'PAYMENT', 3300.00, 303800.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 9 DAY), '10:09:44'), 'Lahore', 'MOBILE', 'Careem rides'),
(12, 4, 'PAYMENT', 2400.00, 101300.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 8 DAY), '15:04:44'), 'Lahore', 'POS', 'Fuel'),
(2, 16, 'WITHDRAWAL', 10000.00, 160000.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 7 DAY), '14:15:17'), 'Lahore', 'ATM', 'ATM withdrawal'),
(1, 5, 'PAYMENT', 7500.00, 1091750.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 6 DAY), '13:16:39'), 'Lahore', 'POS', 'Pharmacy - Servaid'),
(7, 16, 'WITHDRAWAL', 30000.00, 1031800.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 5 DAY), '09:20:17'), 'Karachi', 'ATM', 'ATM withdrawal'),
(4, 7, 'PAYMENT', 3500.00, 396600.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 3 DAY), '18:41:17'), 'Karachi', 'POS', 'Movie night'),
(1, 16, 'WITHDRAWAL', 20000.00, 1071750.00, NULL, TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 2 DAY), '16:23:50'), 'Lahore', 'ATM', 'ATM withdrawal');

-- ---------- Cards ----------
INSERT INTO Card (account_id, card_no, card_type, expiry_date, daily_limit, status, issued_on) VALUES
(1, '4539781200010001', 'DEBIT', '2028-05-31', 150000, 'ACTIVE', '2023-02-15'),
(1, '5412751200010002', 'CREDIT', '2029-01-31', 500000, 'ACTIVE', '2024-01-20'),
(2, '4539781200020003', 'DEBIT', '2028-08-31', 100000, 'ACTIVE', '2023-03-05'),
(3, '4539781200030004', 'DEBIT', '2027-12-31', 200000, 'ACTIVE', '2022-06-20'),
(4, '4539781200040005', 'DEBIT', '2028-09-30', 120000, 'ACTIVE', '2023-08-25'),
(5, '4539781200050006', 'DEBIT', '2029-01-31', 150000, 'ACTIVE', '2024-01-18'),
(6, '4539781200060007', 'DEBIT', '2029-05-31', 80000, 'ACTIVE', '2024-05-10'),
(7, '4539781200070008', 'DEBIT', '2027-11-30', 250000, 'ACTIVE', '2022-12-05'),
(7, '5412751200070009', 'CREDIT', '2028-11-30', 600000, 'ACTIVE', '2023-12-10'),
(9, '4539781200090010', 'DEBIT', '2028-09-30', 100000, 'ACTIVE', '2023-09-14'),
(10, '4539781200100011', 'PREPAID', '2027-01-31', 50000, 'EXPIRED', '2022-01-25'),
(13, '4539781200130012', 'DEBIT', '2028-12-31', 180000, 'ACTIVE', '2023-12-30'),
(15, '4539781200150013', 'DEBIT', '2029-07-31', 120000, 'ACTIVE', '2024-07-12'),
(16, '4539781200160014', 'DEBIT', '2028-01-31', 500000, 'ACTIVE', '2023-01-20'),
(19, '4539781200190015', 'DEBIT', '2030-09-30', 75000, 'BLOCKED', '2025-09-15');

-- ---------- Beneficiaries ----------
INSERT INTO Beneficiary (customer_id, beneficiary_name, beneficiary_account_no, bank_name, nickname, added_on) VALUES
(1, 'Ayesha Siddiqui', 'PK36SBNK0203000000000003', 'SmartBank', 'Ayesha', '2025-01-10'),
(1, 'Lahore Grammar School', 'PK55HABB0012345678901234', 'HBL', 'School Fee', '2025-02-11'),
(2, 'Muhammad Hassan', 'PK36SBNK0301000000000004', 'SmartBank', 'Hassan Bhai', '2025-03-12'),
(3, 'K-Electric Karachi', 'PK70MEZN0098765432101234', 'Meezan Bank', 'Electricity', '2025-04-13'),
(4, 'Hina Aslam', 'PK36SBNK0405000000000011', 'SmartBank', 'Hina', '2025-05-14'),
(5, 'Landlord - Mr. Rafiq', 'PK36UNIL0011223344556677', 'UBL', 'Rent', '2025-06-15'),
(6, 'Zoya Tariq', 'PK36SBNK0203000000000009', 'SmartBank', 'Zoya', '2025-07-16'),
(7, 'Faisalabad Textile Suppliers', 'PK21ABPA0055667788990011', 'Allied Bank', 'Supplier', '2025-08-17'),
(8, 'Ali Raza', 'PK36SBNK0101000000000001', 'SmartBank', 'Ali', '2025-09-18'),
(10, 'Saad Iqbal', 'PK36SBNK0406000000000016', 'SmartBank', 'Saad Business', '2025-01-10'),
(12, 'Taimoor Ali', 'PK36SBNK0501000000000014', 'SmartBank', 'Taimoor', '2025-02-11'),
(15, 'Office Landlord - Plaza Trust', 'PK12MUCB0099887766554433', 'MCB', 'Office Rent', '2025-03-12');

-- ---------- Loans ----------
INSERT INTO Loan (loan_id, customer_id, loan_type, principal, annual_rate, tenure_months, monthly_installment, outstanding_amount, status, applied_on, approved_by, score_at_decision, remarks) VALUES
(1, 1, 'PERSONAL', 300000.00, 12.00, 12, 26654.64, 0.00, 'CLOSED', '2025-11-15', 2, 745, 'Approved - excellent history'),
(2, 2, 'AUTO', 1800000.00, 14.00, 24, 86423.19, 1382771.04, 'ACTIVE', '2026-03-20', 4, 810, 'Approved'),
(3, 3, 'PERSONAL', 250000.00, 15.00, 12, 22564.58, 67693.74, 'ACTIVE', '2026-02-10', 6, 690, 'Approved'),
(4, 5, 'EDUCATION', 400000.00, 10.00, 18, 24022.83, 288273.96, 'ACTIVE', '2026-05-28', 2, 640, 'Approved - education financing'),
(5, 6, 'BUSINESS', 900000.00, 13.00, 12, 80385.55, 562698.85, 'ACTIVE', '2026-07-01', 6, 790, 'Approved'),
(6, 7, 'PERSONAL', 150000.00, 18.00, 6, 26328.78, 0.00, 'REJECTED', '2026-10-02', 10, 420, 'Credit score below minimum of 500'),
(7, 9, 'PERSONAL', 80000.00, 16.00, 6, 13962.42, 69812.10, 'ACTIVE', '2026-09-05', 12, 610, 'Approved'),
(8, 12, 'AUTO', 1200000.00, 12.50, 24, 56768.77, 1078606.63, 'ACTIVE', '2026-07-18', 6, 730, 'Approved'),
(9, 14, 'PERSONAL', 200000.00, 13.00, 12, 17863.46, 0.00, 'PENDING', '2026-12-01', NULL, NULL, 'Awaiting manager review'),
(10, 8, 'EDUCATION', 500000.00, 9.50, 12, 43841.76, 43841.76, 'ACTIVE', '2026-01-12', 4, 700, 'Approved - education financing');

-- ---------- Loan installments ----------
INSERT INTO Loan_Installment (loan_id, installment_no, due_date, amount_due, amount_paid, paid_on, status) VALUES
(1, 1, '2025-12-05', 26654.64, 26654.64, '2025-12-05', 'PAID'),
(1, 2, '2026-01-05', 26654.64, 26654.64, '2026-01-05', 'PAID'),
(1, 3, '2026-02-05', 26654.64, 26654.64, '2026-02-05', 'PAID'),
(1, 4, '2026-03-05', 26654.64, 26654.64, '2026-03-05', 'PAID'),
(1, 5, '2026-04-05', 26654.64, 26654.64, '2026-04-05', 'PAID'),
(1, 6, '2026-05-05', 26654.64, 26654.64, '2026-05-05', 'PAID'),
(1, 7, '2026-06-05', 26654.64, 26654.64, '2026-06-05', 'PAID'),
(1, 8, '2026-07-05', 26654.64, 26654.64, '2026-07-05', 'PAID'),
(1, 9, '2026-08-05', 26654.64, 26654.64, '2026-08-05', 'PAID'),
(1, 10, '2026-09-05', 26654.64, 26654.64, '2026-09-05', 'PAID'),
(1, 11, '2026-10-05', 26654.64, 26654.64, '2026-10-05', 'PAID'),
(1, 12, '2026-11-05', 26654.64, 26654.64, '2026-11-05', 'PAID'),
(2, 1, '2026-04-10', 86423.19, 86423.19, '2026-04-10', 'PAID'),
(2, 2, '2026-05-10', 86423.19, 86423.19, '2026-05-10', 'PAID'),
(2, 3, '2026-06-10', 86423.19, 86423.19, '2026-06-14', 'LATE'),
(2, 4, '2026-07-10', 86423.19, 86423.19, '2026-07-10', 'PAID'),
(2, 5, '2026-08-10', 86423.19, 86423.19, '2026-08-10', 'PAID'),
(2, 6, '2026-09-10', 86423.19, 86423.19, '2026-09-10', 'PAID'),
(2, 7, '2026-10-10', 86423.19, 86423.19, '2026-10-10', 'PAID'),
(2, 8, '2026-11-10', 86423.19, 86423.19, '2026-11-10', 'PAID'),
(2, 9, '2026-12-10', 86423.19, 0.00, NULL, 'PENDING'),
(2, 10, '2027-01-10', 86423.19, 0.00, NULL, 'PENDING'),
(2, 11, '2027-02-10', 86423.19, 0.00, NULL, 'PENDING'),
(2, 12, '2027-03-10', 86423.19, 0.00, NULL, 'PENDING'),
(2, 13, '2027-04-10', 86423.19, 0.00, NULL, 'PENDING'),
(2, 14, '2027-05-10', 86423.19, 0.00, NULL, 'PENDING'),
(2, 15, '2027-06-10', 86423.19, 0.00, NULL, 'PENDING'),
(2, 16, '2027-07-10', 86423.19, 0.00, NULL, 'PENDING'),
(2, 17, '2027-08-10', 86423.19, 0.00, NULL, 'PENDING'),
(2, 18, '2027-09-10', 86423.19, 0.00, NULL, 'PENDING'),
(2, 19, '2027-10-10', 86423.19, 0.00, NULL, 'PENDING'),
(2, 20, '2027-11-10', 86423.19, 0.00, NULL, 'PENDING'),
(2, 21, '2027-12-10', 86423.19, 0.00, NULL, 'PENDING'),
(2, 22, '2028-01-10', 86423.19, 0.00, NULL, 'PENDING'),
(2, 23, '2028-02-10', 86423.19, 0.00, NULL, 'PENDING'),
(2, 24, '2028-03-10', 86423.19, 0.00, NULL, 'PENDING'),
(3, 1, '2026-03-01', 22564.58, 22564.58, '2026-03-01', 'PAID'),
(3, 2, '2026-04-01', 22564.58, 22564.58, '2026-04-01', 'PAID'),
(3, 3, '2026-05-01', 22564.58, 22564.58, '2026-05-01', 'PAID'),
(3, 4, '2026-06-01', 22564.58, 22564.58, '2026-06-07', 'LATE'),
(3, 5, '2026-07-01', 22564.58, 22564.58, '2026-07-01', 'PAID'),
(3, 6, '2026-08-01', 22564.58, 22564.58, '2026-08-01', 'PAID'),
(3, 7, '2026-09-01', 22564.58, 22564.58, '2026-09-07', 'LATE'),
(3, 8, '2026-10-01', 22564.58, 22564.58, '2026-10-01', 'PAID'),
(3, 9, '2026-11-01', 22564.58, 0.00, NULL, 'MISSED'),
(3, 10, '2026-12-01', 22564.58, 22564.58, '2026-12-01', 'PAID'),
(3, 11, '2027-01-01', 22564.58, 0.00, NULL, 'PENDING'),
(3, 12, '2027-02-01', 22564.58, 0.00, NULL, 'PENDING'),
(4, 1, '2026-06-15', 24022.83, 24022.83, '2026-06-15', 'PAID'),
(4, 2, '2026-07-15', 24022.83, 24022.83, '2026-07-15', 'PAID'),
(4, 3, '2026-08-15', 24022.83, 24022.83, '2026-08-15', 'PAID'),
(4, 4, '2026-09-15', 24022.83, 24022.83, '2026-09-15', 'PAID'),
(4, 5, '2026-10-15', 24022.83, 24022.83, '2026-10-15', 'PAID'),
(4, 6, '2026-11-15', 24022.83, 24022.83, '2026-11-15', 'PAID'),
(4, 7, '2026-12-15', 24022.83, 0.00, NULL, 'PENDING'),
(4, 8, '2027-01-15', 24022.83, 0.00, NULL, 'PENDING'),
(4, 9, '2027-02-15', 24022.83, 0.00, NULL, 'PENDING'),
(4, 10, '2027-03-15', 24022.83, 0.00, NULL, 'PENDING'),
(4, 11, '2027-04-15', 24022.83, 0.00, NULL, 'PENDING'),
(4, 12, '2027-05-15', 24022.83, 0.00, NULL, 'PENDING'),
(4, 13, '2027-06-15', 24022.83, 0.00, NULL, 'PENDING'),
(4, 14, '2027-07-15', 24022.83, 0.00, NULL, 'PENDING'),
(4, 15, '2027-08-15', 24022.83, 0.00, NULL, 'PENDING'),
(4, 16, '2027-09-15', 24022.83, 0.00, NULL, 'PENDING'),
(4, 17, '2027-10-15', 24022.83, 0.00, NULL, 'PENDING'),
(4, 18, '2027-11-15', 24022.83, 0.00, NULL, 'PENDING'),
(5, 1, '2026-07-20', 80385.55, 80385.55, '2026-07-20', 'PAID'),
(5, 2, '2026-08-20', 80385.55, 80385.55, '2026-08-20', 'PAID'),
(5, 3, '2026-09-20', 80385.55, 80385.55, '2026-09-20', 'PAID'),
(5, 4, '2026-10-20', 80385.55, 80385.55, '2026-10-20', 'PAID'),
(5, 5, '2026-11-20', 80385.55, 80385.55, '2026-11-20', 'PAID'),
(5, 6, '2026-12-20', 80385.55, 0.00, NULL, 'PENDING'),
(5, 7, '2027-01-20', 80385.55, 0.00, NULL, 'PENDING'),
(5, 8, '2027-02-20', 80385.55, 0.00, NULL, 'PENDING'),
(5, 9, '2027-03-20', 80385.55, 0.00, NULL, 'PENDING'),
(5, 10, '2027-04-20', 80385.55, 0.00, NULL, 'PENDING'),
(5, 11, '2027-05-20', 80385.55, 0.00, NULL, 'PENDING'),
(5, 12, '2027-06-20', 80385.55, 0.00, NULL, 'PENDING'),
(7, 1, '2026-09-25', 13962.42, 13962.42, '2026-10-04', 'LATE'),
(7, 2, '2026-10-25', 13962.42, 0.00, NULL, 'MISSED'),
(7, 3, '2026-11-25', 13962.42, 0.00, NULL, 'MISSED'),
(7, 4, '2026-12-25', 13962.42, 0.00, NULL, 'PENDING'),
(7, 5, '2027-01-25', 13962.42, 0.00, NULL, 'PENDING'),
(7, 6, '2027-02-25', 13962.42, 0.00, NULL, 'PENDING'),
(8, 1, '2026-08-05', 56768.77, 56768.77, '2026-08-05', 'PAID'),
(8, 2, '2026-09-05', 56768.77, 56768.77, '2026-09-05', 'PAID'),
(8, 3, '2026-10-05', 56768.77, 56768.77, '2026-10-05', 'PAID'),
(8, 4, '2026-11-05', 56768.77, 56768.77, '2026-11-05', 'PAID'),
(8, 5, '2026-12-05', 56768.77, 56768.77, '2026-12-05', 'PAID'),
(8, 6, '2027-01-05', 56768.77, 0.00, NULL, 'PENDING'),
(8, 7, '2027-02-05', 56768.77, 0.00, NULL, 'PENDING'),
(8, 8, '2027-03-05', 56768.77, 0.00, NULL, 'PENDING'),
(8, 9, '2027-04-05', 56768.77, 0.00, NULL, 'PENDING'),
(8, 10, '2027-05-05', 56768.77, 0.00, NULL, 'PENDING'),
(8, 11, '2027-06-05', 56768.77, 0.00, NULL, 'PENDING'),
(8, 12, '2027-07-05', 56768.77, 0.00, NULL, 'PENDING'),
(8, 13, '2027-08-05', 56768.77, 0.00, NULL, 'PENDING'),
(8, 14, '2027-09-05', 56768.77, 0.00, NULL, 'PENDING'),
(8, 15, '2027-10-05', 56768.77, 0.00, NULL, 'PENDING'),
(8, 16, '2027-11-05', 56768.77, 0.00, NULL, 'PENDING'),
(8, 17, '2027-12-05', 56768.77, 0.00, NULL, 'PENDING'),
(8, 18, '2028-01-05', 56768.77, 0.00, NULL, 'PENDING'),
(8, 19, '2028-02-05', 56768.77, 0.00, NULL, 'PENDING'),
(8, 20, '2028-03-05', 56768.77, 0.00, NULL, 'PENDING'),
(8, 21, '2028-04-05', 56768.77, 0.00, NULL, 'PENDING'),
(8, 22, '2028-05-05', 56768.77, 0.00, NULL, 'PENDING'),
(8, 23, '2028-06-05', 56768.77, 0.00, NULL, 'PENDING'),
(8, 24, '2028-07-05', 56768.77, 0.00, NULL, 'PENDING'),
(10, 1, '2026-02-01', 43841.76, 43841.76, '2026-02-01', 'PAID'),
(10, 2, '2026-03-01', 43841.76, 43841.76, '2026-03-01', 'PAID'),
(10, 3, '2026-04-01', 43841.76, 43841.76, '2026-04-01', 'PAID'),
(10, 4, '2026-05-01', 43841.76, 43841.76, '2026-05-01', 'PAID'),
(10, 5, '2026-06-01', 43841.76, 43841.76, '2026-06-01', 'PAID'),
(10, 6, '2026-07-01', 43841.76, 43841.76, '2026-07-01', 'PAID'),
(10, 7, '2026-08-01', 43841.76, 43841.76, '2026-08-01', 'PAID'),
(10, 8, '2026-09-01', 43841.76, 43841.76, '2026-09-01', 'PAID'),
(10, 9, '2026-10-01', 43841.76, 43841.76, '2026-10-01', 'PAID'),
(10, 10, '2026-11-01', 43841.76, 43841.76, '2026-11-01', 'PAID'),
(10, 11, '2026-12-01', 43841.76, 43841.76, '2026-12-01', 'PAID'),
(10, 12, '2027-01-01', 43841.76, 0.00, NULL, 'PENDING');
-- ---------- Savings goals (round-up targets) ----------
INSERT INTO Savings_Goal (account_id, goal_name, target_amount, saved_amount, roundup_enabled, target_date, status) VALUES
(1,  'Umrah Fund',             600000.00,  245000.00, 1, '2027-06-30', 'ACTIVE'),
(3,  'House Down Payment',    3000000.00, 1200000.00, 1, '2028-01-01', 'ACTIVE'),
(4,  'Wedding Fund',           800000.00,  120000.00, 1, '2027-12-15', 'ACTIVE'),
(5,  'New Laptop',             250000.00,   90000.00, 0, '2027-03-01', 'ACTIVE'),
(7,  'Family Trip to Hunza',   400000.00,  400000.00, 0, '2026-08-01', 'ACHIEVED'),
(9,  'Hajj Savings',          1500000.00,  640000.00, 1, '2028-06-01', 'ACTIVE'),
(10, 'Emergency Fund',         200000.00,   35000.00, 1, '2027-09-30', 'ACTIVE'),
(12, 'Motorbike Purchase',     180000.00,   52000.00, 0, '2027-05-01', 'ACTIVE'),
(15, 'Car Down Payment',       900000.00,  310000.00, 1, '2028-03-31', 'ACTIVE'),
(17, 'Gadget Fund',            120000.00,   18000.00, 0, '2027-02-01', 'CANCELLED');

-- ---------- Zakat records of the previous year ----------
INSERT INTO Zakat_Record (account_id, zakat_year, balance_assessed, nisab_value, zakat_amount, calculated_on, status) VALUES
(1,  2025,  780000.00, 400000.00, 19500.00, '2025-03-01', 'PAID'),
(3,  2025, 1180000.00, 400000.00, 29500.00, '2025-03-01', 'PAID'),
(7,  2025,  900000.00, 400000.00, 22500.00, '2025-03-01', 'PAID'),
(9,  2025,  455000.00, 400000.00, 11375.00, '2025-03-01', 'PAID'),
(11, 2025, 1900000.00, 400000.00, 47500.00, '2025-03-01', 'PAID'),
(15, 2025,  480000.00, 400000.00, 12000.00, '2025-03-01', 'PAID');

-- ---------- Historical fraud alerts (picked by transaction description) ----------
INSERT INTO Fraud_Alert (txn_id, alert_type, severity, details, alert_time, status)
SELECT txn_id, 'HIGH_AMOUNT', 'HIGH', CONCAT('Amount Rs. ', FORMAT(amount,0), ' is more than 5x the account average'),
       DATE_ADD(txn_date, INTERVAL 1 SECOND), 'CONFIRMED'
FROM Transactions WHERE description = 'Supplier payment' LIMIT 1;
INSERT INTO Fraud_Alert (txn_id, alert_type, severity, details, alert_time, status)
SELECT txn_id, 'HIGH_AMOUNT', 'HIGH', CONCAT('Amount Rs. ', FORMAT(amount,0), ' is more than 5x the account average'),
       DATE_ADD(txn_date, INTERVAL 1 SECOND), 'FALSE_POSITIVE'
FROM Transactions WHERE description = 'Cash withdrawal for Umrah expenses' LIMIT 1;
INSERT INTO Fraud_Alert (txn_id, alert_type, severity, details, alert_time, status)
SELECT txn_id, 'NEW_CITY', 'LOW', 'Transaction from a city not seen before on this account',
       DATE_ADD(txn_date, INTERVAL 1 SECOND), 'REVIEWED'
FROM Transactions WHERE description = 'Shopping at Centaurus Mall' LIMIT 1;

-- ---------- A few historical audit rows ----------
INSERT INTO Audit_Log (table_name, record_id, action_type, old_value, new_value, changed_by, changed_at) VALUES
('Customer', 5, 'UPDATE', 'phone=0345-1100000', 'phone=0345-1198234', 'sb_teller@localhost', '2025-11-02 10:15:00'),
('Account',  14,'UPDATE', 'status=ACTIVE',      'status=DORMANT',     'root@localhost',      '2026-03-20 09:00:00'),
('Loan',     7, 'UPDATE', 'status=PENDING',     'status=ACTIVE',      'sb_admin@localhost',  '2026-09-06 12:30:00');

-- =====================================================================
-- SECTION 4: QUERIES (each query has a comment explaining it)
-- =====================================================================

-- ---- 4.1 Basic SELECT: WHERE, ORDER BY, LIKE, BETWEEN, IN, DISTINCT, LIMIT ----

-- Q1: Top 5 highest-earning customers living in Lahore (WHERE + ORDER BY + LIMIT).
SELECT customer_id, full_name, occupation, monthly_income
FROM Customer
WHERE city = 'Lahore'
ORDER BY monthly_income DESC
LIMIT 5;

-- Q2: Customers whose name starts with 'A' or whose e-mail is a Gmail address (LIKE).
SELECT customer_id, full_name, email
FROM Customer
WHERE full_name LIKE 'A%' OR email LIKE '%@gmail.com'
ORDER BY full_name;

-- Q3: Transactions between Rs. 10,000 and Rs. 50,000 in the last 90 days (BETWEEN).
SELECT txn_id, account_id, txn_type, amount, txn_date, description
FROM Transactions
WHERE amount BETWEEN 10000 AND 50000
  AND txn_date >= DATE_SUB(NOW(), INTERVAL 90 DAY)
ORDER BY txn_date DESC;

-- Q4: Accounts held at the Lahore branches (1, 2) of Islamic types (3, 4) (IN).
SELECT account_id, account_no, balance
FROM Account
WHERE branch_id IN (1, 2) AND type_id IN (3, 4);

-- Q5: The distinct cities where SmartBank has customers (DISTINCT).
SELECT DISTINCT city FROM Customer ORDER BY city;

-- ---- 4.2 Aggregate functions with GROUP BY and HAVING ----

-- Q6: Number of accounts, total and average balance per branch (GROUP BY).
SELECT b.branch_name, COUNT(a.account_id) AS accounts,
       SUM(a.balance) AS total_balance, ROUND(AVG(a.balance), 2) AS avg_balance,
       MIN(a.balance) AS min_balance, MAX(a.balance) AS max_balance
FROM Branch b
JOIN Account a ON a.branch_id = b.branch_id
GROUP BY b.branch_id, b.branch_name
ORDER BY total_balance DESC;

-- Q7: Cities having more than 2 customers (HAVING).
SELECT city, COUNT(*) AS customers
FROM Customer
GROUP BY city
HAVING COUNT(*) > 2;

-- Q8: Account types whose total deposits exceed Rs. 1,000,000 (GROUP BY + HAVING).
SELECT t.type_name, t.category, COUNT(*) AS accounts, SUM(a.balance) AS total_deposits
FROM Account a
JOIN Account_Type t ON t.type_id = a.type_id
GROUP BY t.type_id, t.type_name, t.category
HAVING SUM(a.balance) > 1000000
ORDER BY total_deposits DESC;

-- ---- 4.3 JOINS ----

-- Q9: INNER JOIN - every account with its owner, type and branch.
SELECT a.account_no, c.full_name, t.type_name, b.branch_name, a.balance
FROM Account a
INNER JOIN Customer c     ON c.customer_id = a.customer_id
INNER JOIN Account_Type t ON t.type_id = a.type_id
INNER JOIN Branch b       ON b.branch_id = a.branch_id
ORDER BY a.balance DESC;

-- Q10: LEFT JOIN - all customers, including those who never took a loan.
SELECT c.customer_id, c.full_name, l.loan_id, l.loan_type, l.status
FROM Customer c
LEFT JOIN Loan l ON l.customer_id = c.customer_id
ORDER BY c.customer_id;

-- Q11: RIGHT JOIN - all branches, even those with no savings goals on their accounts.
SELECT b.branch_name, COUNT(g.goal_id) AS savings_goals
FROM Savings_Goal g
JOIN Account a ON a.account_id = g.account_id
RIGHT JOIN Branch b ON b.branch_id = a.branch_id
GROUP BY b.branch_id, b.branch_name;

-- Q12: SELF JOIN - each employee together with his or her supervisor.
SELECT e.emp_id, e.full_name AS employee, e.emp_role, s.full_name AS supervisor
FROM Employee e
LEFT JOIN Employee s ON s.emp_id = e.supervisor_id
ORDER BY e.emp_id;

-- Q13: FULL OUTER JOIN (MySQL has none, so LEFT JOIN UNION RIGHT JOIN) - customers and loans.
SELECT c.full_name, l.loan_id, l.loan_type
FROM Customer c LEFT JOIN Loan l ON l.customer_id = c.customer_id
UNION
SELECT c.full_name, l.loan_id, l.loan_type
FROM Customer c RIGHT JOIN Loan l ON l.customer_id = c.customer_id;

-- ---- 4.4 SUBQUERIES ----

-- Q14: Nested subquery - customers whose accounts hold more than the average account balance.
SELECT full_name, city
FROM Customer
WHERE customer_id IN (SELECT customer_id FROM Account
                      WHERE balance > (SELECT AVG(balance) FROM Account));

-- Q15: Correlated subquery - accounts richer than the average of their own branch.
SELECT a.account_no, a.branch_id, a.balance
FROM Account a
WHERE a.balance > (SELECT AVG(a2.balance) FROM Account a2 WHERE a2.branch_id = a.branch_id)
ORDER BY a.branch_id, a.balance DESC;

-- Q16: EXISTS - customers who own at least one card.
SELECT c.full_name
FROM Customer c
WHERE EXISTS (SELECT 1 FROM Account a JOIN Card cd ON cd.account_id = a.account_id
              WHERE a.customer_id = c.customer_id);

-- Q17: NOT EXISTS - customers who have not set up any savings goal yet.
SELECT c.customer_id, c.full_name
FROM Customer c
WHERE NOT EXISTS (SELECT 1 FROM Account a JOIN Savings_Goal g ON g.account_id = a.account_id
                  WHERE a.customer_id = c.customer_id);

-- Q18: Window function - rank customers inside each city by monthly income.
SELECT city, full_name, monthly_income,
       RANK() OVER (PARTITION BY city ORDER BY monthly_income DESC) AS income_rank
FROM Customer;

-- =====================================================================
-- SECTION 5: STORED FUNCTIONS
-- =====================================================================
DELIMITER $$

-- F0: Nisab threshold in PKR (update this value when the Zakat authority announces it).
CREATE FUNCTION fn_nisab()
RETURNS DECIMAL(15,2)
DETERMINISTIC
NO SQL
BEGIN
    RETURN 450000.00;
END$$

-- F1: Account age as readable text, e.g. "3 years, 2 months".
CREATE FUNCTION fn_account_age(p_account_id INT)
RETURNS VARCHAR(40)
READS SQL DATA
BEGIN
    DECLARE v_open DATE;
    DECLARE v_months INT;
    SELECT open_date INTO v_open FROM Account WHERE account_id = p_account_id;
    IF v_open IS NULL THEN
        RETURN 'Account not found';
    END IF;
    SET v_months = TIMESTAMPDIFF(MONTH, v_open, CURDATE());
    RETURN CONCAT(FLOOR(v_months / 12), IF(FLOOR(v_months / 12) = 1, ' year, ', ' years, '),
                  MOD(v_months, 12), IF(MOD(v_months, 12) = 1, ' month', ' months'));
END$$

-- F2: Zakat eligibility. Returns 1 only if the account is Zakat-applicable, active,
--     at least one lunar year (354 days) old, its balance is >= Nisab today AND no
--     transaction in the last 354 days left the balance below Nisab.
CREATE FUNCTION fn_zakat_eligible(p_account_id INT)
RETURNS TINYINT(1)
READS SQL DATA
BEGIN
    DECLARE v_balance DECIMAL(15,2);
    DECLARE v_open DATE;
    DECLARE v_applicable TINYINT(1);
    DECLARE v_status VARCHAR(10);
    DECLARE v_nisab DECIMAL(15,2);
    DECLARE v_dips INT DEFAULT 0;

    SELECT a.balance, a.open_date, t.zakat_applicable, a.status
      INTO v_balance, v_open, v_applicable, v_status
      FROM Account a JOIN Account_Type t ON t.type_id = a.type_id
     WHERE a.account_id = p_account_id;

    IF v_balance IS NULL THEN
        RETURN 0;
    END IF;
    SET v_nisab = fn_nisab();
    IF v_applicable = 0 OR v_status <> 'ACTIVE' OR v_balance < v_nisab
       OR DATEDIFF(CURDATE(), v_open) < 354 THEN
        RETURN 0;
    END IF;
    SELECT COUNT(*) INTO v_dips FROM Transactions
     WHERE account_id = p_account_id
       AND txn_date >= DATE_SUB(CURDATE(), INTERVAL 354 DAY)
       AND balance_after < v_nisab;
    IF v_dips > 0 THEN
        RETURN 0;
    END IF;
    RETURN 1;
END$$

-- F3: Internal credit score (300-900) from activity, balances, account age,
--     loan repayment behaviour and confirmed fraud.
--     score = 300 + activity(0-100) + balance(0-150) + age(0-100) + repayment(0-250) - penalties
CREATE FUNCTION fn_credit_score(p_customer_id INT)
RETURNS INT
READS SQL DATA
BEGIN
    DECLARE v_txn_cnt INT DEFAULT 0;
    DECLARE v_total_bal DECIMAL(15,2) DEFAULT 0;
    DECLARE v_oldest DATE;
    DECLARE v_ontime INT DEFAULT 0;
    DECLARE v_late INT DEFAULT 0;
    DECLARE v_missed INT DEFAULT 0;
    DECLARE v_hist INT DEFAULT 0;
    DECLARE v_fraud INT DEFAULT 0;
    DECLARE v_pts_activity INT;
    DECLARE v_pts_balance INT;
    DECLARE v_pts_age INT;
    DECLARE v_pts_repay INT;
    DECLARE v_score INT;

    IF NOT EXISTS (SELECT 1 FROM Customer WHERE customer_id = p_customer_id) THEN
        RETURN NULL;
    END IF;

    SELECT COUNT(*) INTO v_txn_cnt
      FROM Transactions t JOIN Account a ON a.account_id = t.account_id
     WHERE a.customer_id = p_customer_id
       AND t.txn_date >= DATE_SUB(NOW(), INTERVAL 12 MONTH);

    SELECT COALESCE(SUM(balance), 0), MIN(open_date) INTO v_total_bal, v_oldest
      FROM Account WHERE customer_id = p_customer_id AND status = 'ACTIVE';

    SELECT COALESCE(SUM(li.status = 'PAID'), 0), COALESCE(SUM(li.status = 'LATE'), 0),
           COALESCE(SUM(li.status = 'MISSED'), 0), COUNT(li.installment_id)
      INTO v_ontime, v_late, v_missed, v_hist
      FROM Loan_Installment li JOIN Loan l ON l.loan_id = li.loan_id
     WHERE l.customer_id = p_customer_id AND li.status <> 'PENDING';

    SELECT COUNT(*) INTO v_fraud
      FROM Fraud_Alert f
      JOIN Transactions t ON t.txn_id = f.txn_id
      JOIN Account a ON a.account_id = t.account_id
     WHERE a.customer_id = p_customer_id AND f.status = 'CONFIRMED';

    SET v_pts_activity = LEAST(100, v_txn_cnt * 5);
    SET v_pts_balance  = LEAST(150, FLOOR(v_total_bal / 10000));
    SET v_pts_age      = IF(v_oldest IS NULL, 0, LEAST(100, FLOOR(DATEDIFF(CURDATE(), v_oldest) / 365 * 25)));
    SET v_pts_repay    = IF(v_hist = 0, 100, LEAST(250, v_ontime * 25));

    SET v_score = 300 + v_pts_activity + v_pts_balance + v_pts_age + v_pts_repay
                  - (v_late * 30) - (v_missed * 80) - (v_fraud * 40);
    RETURN GREATEST(300, LEAST(900, v_score));
END$$

DELIMITER ;

-- =====================================================================
-- SECTION 6: VIEWS (8 views)
-- =====================================================================

-- V1: One row per customer with number of accounts and total balance.
CREATE VIEW vw_customer_portfolio AS
SELECT c.customer_id, c.full_name, c.city,
       COUNT(a.account_id) AS accounts,
       COALESCE(SUM(a.balance), 0) AS total_balance
FROM Customer c
LEFT JOIN Account a ON a.customer_id = c.customer_id
GROUP BY c.customer_id, c.full_name, c.city;

-- V2: Spending analytics - monthly spending by category for every customer.
CREATE VIEW vw_monthly_spending AS
SELECT c.customer_id, c.full_name,
       YEAR(t.txn_date)  AS spend_year,
       MONTH(t.txn_date) AS spend_month,
       tc.category_name,
       SUM(t.amount)     AS total_spent,
       COUNT(*)          AS txn_count
FROM Transactions t
JOIN Account a              ON a.account_id = t.account_id
JOIN Customer c             ON c.customer_id = a.customer_id
JOIN Transaction_Category tc ON tc.category_id = t.category_id
WHERE tc.category_group = 'SPENDING' AND t.txn_type IN ('PAYMENT', 'WITHDRAWAL')
GROUP BY c.customer_id, c.full_name, YEAR(t.txn_date), MONTH(t.txn_date), tc.category_name;

-- V3: Fraud alert queue - open alerts with customer, account and transaction details.
CREATE VIEW vw_open_fraud_alerts AS
SELECT f.alert_id, f.alert_type, f.severity, f.status, f.alert_time,
       c.full_name, a.account_no, t.amount, t.city, t.txn_date, f.details
FROM Fraud_Alert f
JOIN Transactions t ON t.txn_id = f.txn_id
JOIN Account a      ON a.account_id = t.account_id
JOIN Customer c     ON c.customer_id = a.customer_id
WHERE f.status = 'OPEN';

-- V4: Loan portfolio with repayment progress.
CREATE VIEW vw_loan_portfolio AS
SELECT l.loan_id, c.full_name, l.loan_type, l.principal, l.status, l.outstanding_amount,
       COALESCE(SUM(li.status IN ('PAID','LATE')), 0) AS installments_paid,
       COALESCE(SUM(li.status = 'MISSED'), 0)         AS installments_missed,
       l.tenure_months
FROM Loan l
JOIN Customer c ON c.customer_id = l.customer_id
LEFT JOIN Loan_Installment li ON li.loan_id = l.loan_id
GROUP BY l.loan_id, c.full_name, l.loan_type, l.principal, l.status, l.outstanding_amount, l.tenure_months;

-- V5: Branch performance dashboard (correlated scalar sub-queries avoid join fan-out).
CREATE VIEW vw_branch_performance AS
SELECT b.branch_id, b.branch_name, b.city,
       (SELECT COUNT(*) FROM Customer c WHERE c.branch_id = b.branch_id) AS customers,
       (SELECT COUNT(*) FROM Account a  WHERE a.branch_id = b.branch_id) AS accounts,
       (SELECT COALESCE(SUM(a.balance), 0) FROM Account a WHERE a.branch_id = b.branch_id) AS total_deposits
FROM Branch b;

-- V6: Savings goal progress in percent (round-up savings feature).
CREATE VIEW vw_savings_progress AS
SELECT g.goal_id, c.full_name, g.goal_name, g.target_amount, g.saved_amount,
       ROUND(g.saved_amount / g.target_amount * 100, 1) AS progress_pct,
       g.target_amount - g.saved_amount AS remaining, g.status
FROM Savings_Goal g
JOIN Account a  ON a.account_id = g.account_id
JOIN Customer c ON c.customer_id = a.customer_id;

-- V7: Live credit score vs stored score, with a rating band.
CREATE VIEW vw_credit_rating AS
SELECT c.customer_id, c.full_name, c.credit_score AS stored_score,
       fn_credit_score(c.customer_id) AS live_score,
       CASE WHEN fn_credit_score(c.customer_id) >= 750 THEN 'EXCELLENT'
            WHEN fn_credit_score(c.customer_id) >= 650 THEN 'GOOD'
            WHEN fn_credit_score(c.customer_id) >= 500 THEN 'FAIR'
            ELSE 'POOR' END AS rating
FROM Customer c;

-- V8: Zakat status of every account.
CREATE VIEW vw_zakat_status AS
SELECT a.account_id, a.account_no, c.full_name, a.balance,
       fn_zakat_eligible(a.account_id) AS zakat_eligible,
       ROUND(a.balance * 0.025, 2)      AS zakat_if_eligible
FROM Account a JOIN Customer c ON c.customer_id = a.customer_id;

-- Examples of querying the views
SELECT * FROM vw_customer_portfolio ORDER BY total_balance DESC LIMIT 5;
SELECT * FROM vw_branch_performance;
SELECT * FROM vw_savings_progress ORDER BY progress_pct DESC;

-- =====================================================================
-- SECTION 7: STORED PROCEDURES
-- =====================================================================
DELIMITER $$

-- P1: Post a single transaction safely (deposit / withdrawal / payment ...).
--     Triggers do the balance check, balance update, round-up and fraud checks.
CREATE PROCEDURE sp_post_transaction(
    IN  p_account_id INT, IN p_category_id INT, IN p_type VARCHAR(20),
    IN  p_amount DECIMAL(15,2), IN p_city VARCHAR(40), IN p_channel VARCHAR(10),
    IN  p_desc VARCHAR(150), OUT p_status VARCHAR(255))
BEGIN
    DECLARE v_msg VARCHAR(255) DEFAULT '';
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 v_msg = MESSAGE_TEXT;
        ROLLBACK;
        SET p_status = CONCAT('FAILED (rolled back): ', v_msg);
    END;

    START TRANSACTION;
    INSERT INTO Transactions (account_id, category_id, txn_type, amount, city, channel, description)
    VALUES (p_account_id, p_category_id, p_type, p_amount, p_city, p_channel, p_desc);
    COMMIT;
    SET p_status = CONCAT('SUCCESS: ', p_type, ' of Rs. ', FORMAT(p_amount, 2), ' posted');
END$$

-- P2: Fund transfer with START TRANSACTION, SAVEPOINT, COMMIT and ROLLBACK.
--     If any step fails (insufficient funds, frozen account, ...) everything is undone.
CREATE PROCEDURE sp_fund_transfer(
    IN  p_from INT, IN p_to INT, IN p_amount DECIMAL(15,2),
    IN  p_city VARCHAR(40), IN p_channel VARCHAR(10), OUT p_status VARCHAR(255))
BEGIN
    DECLARE v_msg VARCHAR(255) DEFAULT '';
    DECLARE v_from_bal DECIMAL(15,2);
    DECLARE v_to_exists INT DEFAULT 0;
    DECLARE v_cat INT;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 v_msg = MESSAGE_TEXT;
        ROLLBACK;
        SET p_status = CONCAT('FAILED (rolled back): ', v_msg);
    END;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Transfer amount must be positive';
    END IF;
    IF p_from = p_to THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Source and destination accounts must differ';
    END IF;

    START TRANSACTION;
    SELECT balance INTO v_from_bal FROM Account WHERE account_id = p_from FOR UPDATE;
    IF v_from_bal IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Source account not found';
    END IF;
    SELECT COUNT(*) INTO v_to_exists FROM Account WHERE account_id = p_to FOR UPDATE;
    IF v_to_exists = 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Destination account not found';
    END IF;
    SELECT category_id INTO v_cat FROM Transaction_Category WHERE category_name = 'Fund Transfer';

    SAVEPOINT before_debit;
    -- Debit leg (trigger checks the balance, updates it, runs fraud detection)
    INSERT INTO Transactions (account_id, category_id, txn_type, amount, counterparty_account_id, city, channel, description)
    VALUES (p_from, v_cat, 'TRANSFER_OUT', p_amount, p_to, p_city, p_channel, CONCAT('Transfer to account #', p_to));
    -- Credit leg (fails if the destination is frozen or closed -> whole transfer is rolled back)
    INSERT INTO Transactions (account_id, category_id, txn_type, amount, counterparty_account_id, city, channel, description)
    VALUES (p_to, v_cat, 'TRANSFER_IN', p_amount, p_from, p_city, p_channel, CONCAT('Transfer from account #', p_from));
    COMMIT;
    SET p_status = CONCAT('SUCCESS: Rs. ', FORMAT(p_amount, 2), ' transferred from #', p_from, ' to #', p_to);
END$$

-- P3: Zakat calculation for one account: 2.5% of the balance if eligible, once per year.
CREATE PROCEDURE sp_calculate_zakat(IN p_account_id INT, OUT p_message VARCHAR(255))
BEGIN
    DECLARE v_balance DECIMAL(15,2);
    DECLARE v_year INT;
    DECLARE v_zakat DECIMAL(15,2);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        SET p_message = 'ERROR: Zakat calculation failed and was rolled back';
    END;

    SET v_year = YEAR(CURDATE());
    SELECT balance INTO v_balance FROM Account WHERE account_id = p_account_id;

    IF v_balance IS NULL THEN
        SET p_message = 'Account not found';
    ELSEIF fn_zakat_eligible(p_account_id) = 0 THEN
        SET p_message = 'NOT ELIGIBLE: balance did not stay above Nisab for one lunar year (or account not applicable)';
    ELSEIF EXISTS (SELECT 1 FROM Zakat_Record WHERE account_id = p_account_id AND zakat_year = v_year) THEN
        SET p_message = CONCAT('Zakat for ', v_year, ' is already recorded for this account');
    ELSE
        SET v_zakat = ROUND(v_balance * 0.025, 2);
        START TRANSACTION;
        INSERT INTO Zakat_Record (account_id, zakat_year, balance_assessed, nisab_value, zakat_amount, calculated_on, status)
        VALUES (p_account_id, v_year, v_balance, fn_nisab(), v_zakat, CURDATE(), 'CALCULATED');
        UPDATE Account SET last_zakat_date = CURDATE() WHERE account_id = p_account_id;
        COMMIT;
        SET p_message = CONCAT('SUCCESS: Zakat of Rs. ', FORMAT(v_zakat, 2), ' recorded for ', v_year);
    END IF;
END$$

-- P4: Run Zakat for all active accounts using a CURSOR.
CREATE PROCEDURE sp_zakat_run_all(OUT p_recorded INT)
BEGIN
    DECLARE v_done INT DEFAULT 0;
    DECLARE v_acc INT;
    DECLARE v_msg VARCHAR(255);
    DECLARE cur_accounts CURSOR FOR SELECT account_id FROM Account WHERE status = 'ACTIVE';
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done = 1;

    SET p_recorded = 0;
    OPEN cur_accounts;
    read_loop: LOOP
        FETCH cur_accounts INTO v_acc;
        IF v_done = 1 THEN
            LEAVE read_loop;
        END IF;
        CALL sp_calculate_zakat(v_acc, v_msg);
        IF v_msg LIKE 'SUCCESS%' THEN
            SET p_recorded = p_recorded + 1;
        END IF;
    END LOOP;
    CLOSE cur_accounts;
END$$

-- P5: Loan approval driven by the internal credit score.
--     Score < 500 or missed installments -> reject. Limit = income x 6 / 12 / 24 by score band.
--     On approval: loan row, full installment schedule, disbursement into the account.
CREATE PROCEDURE sp_loan_approval(
    IN  p_customer_id INT, IN p_account_id INT, IN p_loan_type VARCHAR(20),
    IN  p_principal DECIMAL(15,2), IN p_rate DECIMAL(5,2), IN p_tenure INT,
    IN  p_emp_id INT, OUT p_decision VARCHAR(255))
BEGIN
    DECLARE v_msg VARCHAR(255) DEFAULT '';
    DECLARE v_score INT;
    DECLARE v_income DECIMAL(12,2);
    DECLARE v_owner INT;
    DECLARE v_missed INT DEFAULT 0;
    DECLARE v_mult INT;
    DECLARE v_max DECIMAL(15,2);
    DECLARE v_r DECIMAL(12,8);
    DECLARE v_emi DECIMAL(15,2);
    DECLARE v_reason VARCHAR(200) DEFAULT NULL;
    DECLARE v_loan_id INT;
    DECLARE v_cat INT;
    DECLARE v_i INT DEFAULT 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 v_msg = MESSAGE_TEXT;
        ROLLBACK;
        SET p_decision = CONCAT('ERROR (rolled back): ', v_msg);
    END;

    SELECT monthly_income INTO v_income FROM Customer WHERE customer_id = p_customer_id;
    IF v_income IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Customer not found';
    END IF;
    SELECT customer_id INTO v_owner FROM Account WHERE account_id = p_account_id;
    IF v_owner IS NULL OR v_owner <> p_customer_id THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Disbursement account must belong to the customer';
    END IF;

    SET v_score = fn_credit_score(p_customer_id);
    SELECT COUNT(*) INTO v_missed
      FROM Loan_Installment li JOIN Loan l ON l.loan_id = li.loan_id
     WHERE l.customer_id = p_customer_id AND li.status = 'MISSED';

    SET v_mult = CASE WHEN v_score >= 750 THEN 24 WHEN v_score >= 650 THEN 12
                      WHEN v_score >= 500 THEN 6 ELSE 0 END;
    SET v_max = v_income * v_mult;

    IF v_missed > 0 THEN
        SET v_reason = CONCAT('Customer has ', v_missed, ' missed installment(s)');
    ELSEIF v_score < 500 THEN
        SET v_reason = CONCAT('Credit score ', v_score, ' is below the minimum of 500');
    ELSEIF p_principal > v_max THEN
        SET v_reason = CONCAT('Amount exceeds the limit of Rs. ', FORMAT(v_max, 0), ' for score ', v_score);
    END IF;

    -- EMI = P*r*(1+r)^n / ((1+r)^n - 1), r = monthly rate
    SET v_r = p_rate / 1200;
    IF v_r = 0 THEN
        SET v_emi = ROUND(p_principal / p_tenure, 2);
    ELSE
        SET v_emi = ROUND(p_principal * v_r * POW(1 + v_r, p_tenure) / (POW(1 + v_r, p_tenure) - 1), 2);
    END IF;

    START TRANSACTION;
    IF v_reason IS NOT NULL THEN
        INSERT INTO Loan (customer_id, loan_type, principal, annual_rate, tenure_months, monthly_installment,
                          outstanding_amount, status, applied_on, approved_by, score_at_decision, remarks)
        VALUES (p_customer_id, p_loan_type, p_principal, p_rate, p_tenure, v_emi,
                0, 'REJECTED', CURDATE(), p_emp_id, v_score, v_reason);
        SET p_decision = CONCAT('REJECTED: ', v_reason);
    ELSE
        INSERT INTO Loan (customer_id, loan_type, principal, annual_rate, tenure_months, monthly_installment,
                          outstanding_amount, status, applied_on, approved_by, score_at_decision, remarks)
        VALUES (p_customer_id, p_loan_type, p_principal, p_rate, p_tenure, v_emi,
                v_emi * p_tenure, 'ACTIVE', CURDATE(), p_emp_id, v_score, 'Approved automatically by credit score');
        SET v_loan_id = LAST_INSERT_ID();
        WHILE v_i <= p_tenure DO
            INSERT INTO Loan_Installment (loan_id, installment_no, due_date, amount_due)
            VALUES (v_loan_id, v_i, DATE_ADD(CURDATE(), INTERVAL v_i MONTH), v_emi);
            SET v_i = v_i + 1;
        END WHILE;
        SELECT category_id INTO v_cat FROM Transaction_Category WHERE category_name = 'Loan Disbursement';
        INSERT INTO Transactions (account_id, category_id, txn_type, amount, channel, description)
        VALUES (p_account_id, v_cat, 'DEPOSIT', p_principal, 'BRANCH', CONCAT('Loan #', v_loan_id, ' disbursement'));
        UPDATE Customer SET credit_score = v_score WHERE customer_id = p_customer_id;
        SET p_decision = CONCAT('APPROVED: Loan #', v_loan_id, ', score ', v_score, ', EMI Rs. ', FORMAT(v_emi, 2),
                                ' x ', p_tenure, ' months');
    END IF;
    COMMIT;
END$$

-- P6: Monthly statement for one account (3 result sets: header, transactions, summary).
CREATE PROCEDURE sp_monthly_statement(IN p_account_id INT, IN p_year INT, IN p_month INT)
BEGIN
    DECLARE v_start DATE;
    SET v_start = STR_TO_DATE(CONCAT(p_year, '-', p_month, '-01'), '%Y-%m-%d');

    SELECT a.account_no, c.full_name, t.type_name, a.balance AS current_balance,
           DATE_FORMAT(v_start, '%M %Y') AS statement_month
      FROM Account a
      JOIN Customer c     ON c.customer_id = a.customer_id
      JOIN Account_Type t ON t.type_id = a.type_id
     WHERE a.account_id = p_account_id;

    SELECT DATE_FORMAT(x.txn_date, '%d-%b-%Y %H:%i') AS txn_time, x.txn_type, tc.category_name,
           x.amount, x.balance_after, x.description
      FROM Transactions x JOIN Transaction_Category tc ON tc.category_id = x.category_id
     WHERE x.account_id = p_account_id
       AND x.txn_date >= v_start AND x.txn_date < DATE_ADD(v_start, INTERVAL 1 MONTH)
     ORDER BY x.txn_date, x.txn_id;

    SELECT COUNT(*) AS txn_count,
           COALESCE(SUM(CASE WHEN txn_type IN ('DEPOSIT','TRANSFER_IN') THEN amount ELSE 0 END), 0) AS total_credits,
           COALESCE(SUM(CASE WHEN txn_type NOT IN ('DEPOSIT','TRANSFER_IN') THEN amount ELSE 0 END), 0) AS total_debits
      FROM Transactions
     WHERE account_id = p_account_id
       AND txn_date >= v_start AND txn_date < DATE_ADD(v_start, INTERVAL 1 MONTH);
END$$

DELIMITER ;

-- =====================================================================
-- SECTION 8: TRIGGERS (armed only after the seed data has been loaded)
-- =====================================================================
DELIMITER $$

-- T1: Balance check before every transaction (+ blocks frozen/closed accounts,
--     and fills balance_after for the new row).
CREATE TRIGGER trg_check_balance_before_txn
BEFORE INSERT ON Transactions
FOR EACH ROW
BEGIN
    DECLARE v_balance DECIMAL(15,2);
    DECLARE v_status VARCHAR(10);
    SELECT balance, status INTO v_balance, v_status FROM Account WHERE account_id = NEW.account_id;
    IF v_status IN ('FROZEN', 'CLOSED') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Account is frozen or closed - transaction blocked';
    END IF;
    IF NEW.txn_type IN ('WITHDRAWAL', 'TRANSFER_OUT', 'PAYMENT', 'ZAKAT', 'LOAN_PAYMENT') THEN
        IF NEW.amount > v_balance THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Insufficient balance for this transaction';
        END IF;
        SET NEW.balance_after = v_balance - NEW.amount;
    ELSE
        SET NEW.balance_after = v_balance + NEW.amount;
    END IF;
END$$

-- T2: Apply the transaction to the account balance.
CREATE TRIGGER trg_apply_balance_after_txn
AFTER INSERT ON Transactions
FOR EACH ROW
BEGIN
    UPDATE Account SET balance = NEW.balance_after WHERE account_id = NEW.account_id;
END$$

-- T3: Round-up smart savings. A payment of Rs. 1,240 is rounded up to Rs. 1,300 and the
--     Rs. 60 difference moves from the account into the active round-up savings goal.
CREATE TRIGGER trg_roundup_savings
AFTER INSERT ON Transactions
FOR EACH ROW
FOLLOWS trg_apply_balance_after_txn
BEGIN
    DECLARE v_roundup DECIMAL(15,2);
    DECLARE v_goal INT;
    IF NEW.txn_type = 'PAYMENT' THEN
        SET v_roundup = CEILING(NEW.amount / 100) * 100 - NEW.amount;
        IF v_roundup > 0 THEN
            SELECT goal_id INTO v_goal FROM Savings_Goal
             WHERE account_id = NEW.account_id AND roundup_enabled = 1 AND status = 'ACTIVE'
             ORDER BY goal_id LIMIT 1;
            IF v_goal IS NOT NULL THEN
                UPDATE Account SET balance = balance - v_roundup
                 WHERE account_id = NEW.account_id AND balance >= v_roundup;
                IF ROW_COUNT() = 1 THEN
                    UPDATE Savings_Goal
                       SET saved_amount = saved_amount + v_roundup,
                           status = IF(saved_amount + v_roundup >= target_amount, 'ACHIEVED', status)
                     WHERE goal_id = v_goal;
                END IF;
            END IF;
        END IF;
    END IF;
END$$

-- T4: Real-time fraud detection (3 rules) -> inserts into Fraud_Alert automatically.
--     R1: amount > 5x the account's average debit      R2: more than 3 transactions in 1 minute
--     R3: transaction from a city never used before on this account
CREATE TRIGGER trg_fraud_detection
AFTER INSERT ON Transactions
FOR EACH ROW
FOLLOWS trg_roundup_savings
BEGIN
    DECLARE v_avg DECIMAL(15,2);
    DECLARE v_prior INT DEFAULT 0;
    DECLARE v_recent INT DEFAULT 0;
    DECLARE v_city_known INT DEFAULT 0;
    DECLARE v_city_match INT DEFAULT 0;

    IF NEW.txn_type IN ('WITHDRAWAL', 'TRANSFER_OUT', 'PAYMENT') THEN
        -- R1: unusually large amount
        SELECT AVG(amount), COUNT(*) INTO v_avg, v_prior
          FROM Transactions
         WHERE account_id = NEW.account_id AND txn_id <> NEW.txn_id
           AND txn_type IN ('WITHDRAWAL', 'TRANSFER_OUT', 'PAYMENT');
        IF v_prior >= 3 AND NEW.amount > 5 * v_avg THEN
            INSERT INTO Fraud_Alert (txn_id, alert_type, severity, details)
            VALUES (NEW.txn_id, 'HIGH_AMOUNT', 'HIGH',
                    CONCAT('Amount Rs. ', FORMAT(NEW.amount, 0), ' is more than 5x the account average of Rs. ', FORMAT(v_avg, 0)));
        END IF;

        -- R2: velocity - this is the 4th (or later) transaction inside one minute
        SELECT COUNT(*) INTO v_recent
          FROM Transactions
         WHERE account_id = NEW.account_id AND txn_id <> NEW.txn_id
           AND txn_date >= DATE_SUB(NEW.txn_date, INTERVAL 1 MINUTE) AND txn_date <= NEW.txn_date;
        IF v_recent >= 3 THEN
            INSERT INTO Fraud_Alert (txn_id, alert_type, severity, details)
            VALUES (NEW.txn_id, 'RAPID_TXN', 'MEDIUM',
                    CONCAT(v_recent + 1, ' transactions within 1 minute on the same account'));
        END IF;

        -- R3: transaction from a new city
        IF NEW.city IS NOT NULL THEN
            SELECT COUNT(*), COALESCE(SUM(city = NEW.city), 0) INTO v_city_known, v_city_match
              FROM Transactions
             WHERE account_id = NEW.account_id AND txn_id <> NEW.txn_id AND city IS NOT NULL;
            IF v_city_known > 0 AND v_city_match = 0 THEN
                INSERT INTO Fraud_Alert (txn_id, alert_type, severity, details)
                VALUES (NEW.txn_id, 'NEW_CITY', 'LOW',
                        CONCAT('First transaction from ', NEW.city, ' on this account'));
            END IF;
        END IF;
    END IF;
END$$

-- T5-T8: Audit trail. Every UPDATE/DELETE on sensitive tables stores old value, new value,
--        the database user and the time in Audit_Log.
CREATE TRIGGER trg_audit_account_update
AFTER UPDATE ON Account
FOR EACH ROW
BEGIN
    IF NOT (OLD.balance <=> NEW.balance AND OLD.status <=> NEW.status AND OLD.type_id <=> NEW.type_id
            AND OLD.last_zakat_date <=> NEW.last_zakat_date) THEN
        INSERT INTO Audit_Log (table_name, record_id, action_type, old_value, new_value, changed_by)
        VALUES ('Account', OLD.account_id, 'UPDATE',
                CONCAT('balance=', OLD.balance, ', status=', OLD.status, ', type_id=', OLD.type_id,
                       ', last_zakat=', COALESCE(OLD.last_zakat_date, '-')),
                CONCAT('balance=', NEW.balance, ', status=', NEW.status, ', type_id=', NEW.type_id,
                       ', last_zakat=', COALESCE(NEW.last_zakat_date, '-')),
                USER());
    END IF;
END$$

CREATE TRIGGER trg_audit_account_delete
AFTER DELETE ON Account
FOR EACH ROW
BEGIN
    INSERT INTO Audit_Log (table_name, record_id, action_type, old_value, new_value, changed_by)
    VALUES ('Account', OLD.account_id, 'DELETE',
            CONCAT('account_no=', OLD.account_no, ', balance=', OLD.balance, ', status=', OLD.status),
            NULL, USER());
END$$

CREATE TRIGGER trg_audit_customer_update
AFTER UPDATE ON Customer
FOR EACH ROW
BEGIN
    IF NOT (OLD.phone <=> NEW.phone AND OLD.email <=> NEW.email AND OLD.status <=> NEW.status
            AND OLD.credit_score <=> NEW.credit_score AND OLD.monthly_income <=> NEW.monthly_income) THEN
        INSERT INTO Audit_Log (table_name, record_id, action_type, old_value, new_value, changed_by)
        VALUES ('Customer', OLD.customer_id, 'UPDATE',
                CONCAT('phone=', OLD.phone, ', email=', OLD.email, ', status=', OLD.status,
                       ', score=', OLD.credit_score, ', income=', OLD.monthly_income),
                CONCAT('phone=', NEW.phone, ', email=', NEW.email, ', status=', NEW.status,
                       ', score=', NEW.credit_score, ', income=', NEW.monthly_income),
                USER());
    END IF;
END$$

CREATE TRIGGER trg_audit_customer_delete
AFTER DELETE ON Customer
FOR EACH ROW
BEGIN
    INSERT INTO Audit_Log (table_name, record_id, action_type, old_value, new_value, changed_by)
    VALUES ('Customer', OLD.customer_id, 'DELETE',
            CONCAT('name=', OLD.full_name, ', cnic=', OLD.cnic, ', city=', OLD.city),
            NULL, USER());
END$$

CREATE TRIGGER trg_audit_loan_update
AFTER UPDATE ON Loan
FOR EACH ROW
BEGIN
    IF NOT (OLD.status <=> NEW.status AND OLD.outstanding_amount <=> NEW.outstanding_amount
            AND OLD.principal <=> NEW.principal) THEN
        INSERT INTO Audit_Log (table_name, record_id, action_type, old_value, new_value, changed_by)
        VALUES ('Loan', OLD.loan_id, 'UPDATE',
                CONCAT('status=', OLD.status, ', outstanding=', OLD.outstanding_amount, ', principal=', OLD.principal),
                CONCAT('status=', NEW.status, ', outstanding=', NEW.outstanding_amount, ', principal=', NEW.principal),
                USER());
    END IF;
END$$

-- T9: When an installment is paid, set its status automatically (PAID on time / LATE).
CREATE TRIGGER trg_installment_before_update
BEFORE UPDATE ON Loan_Installment
FOR EACH ROW
BEGIN
    IF NEW.paid_on IS NOT NULL AND OLD.paid_on IS NULL THEN
        SET NEW.status = IF(NEW.paid_on <= NEW.due_date, 'PAID', 'LATE');
        IF NEW.amount_paid = 0 THEN
            SET NEW.amount_paid = NEW.amount_due;
        END IF;
    END IF;
END$$

-- T10: Loan installment update - reduce the loan's outstanding amount and close the loan
--      automatically when the last installment is paid.
CREATE TRIGGER trg_installment_after_update
AFTER UPDATE ON Loan_Installment
FOR EACH ROW
BEGIN
    DECLARE v_remaining INT DEFAULT 0;
    IF NEW.paid_on IS NOT NULL AND OLD.paid_on IS NULL THEN
        UPDATE Loan
           SET outstanding_amount = GREATEST(outstanding_amount - NEW.amount_paid, 0)
         WHERE loan_id = NEW.loan_id;
        SELECT COUNT(*) INTO v_remaining FROM Loan_Installment
         WHERE loan_id = NEW.loan_id AND paid_on IS NULL;
        IF v_remaining = 0 THEN
            UPDATE Loan SET status = 'CLOSED', outstanding_amount = 0 WHERE loan_id = NEW.loan_id;
        END IF;
    END IF;
END$$

DELIMITER ;

-- =====================================================================
-- SECTION 9: TRANSACTIONS - START TRANSACTION, COMMIT, ROLLBACK, SAVEPOINT
-- =====================================================================

-- 9.1 A transaction that is completely cancelled with ROLLBACK (balance stays unchanged).
START TRANSACTION;
UPDATE Account SET balance = balance - 5000 WHERE account_id = 2;
SELECT account_id, balance AS balance_inside_transaction FROM Account WHERE account_id = 2;
ROLLBACK;
SELECT account_id, balance AS balance_after_rollback FROM Account WHERE account_id = 2;

-- 9.2 SAVEPOINT: undo only the last mistaken step, keep the rest, then COMMIT.
START TRANSACTION;
UPDATE Account SET balance = balance - 500 WHERE account_id = 2;    -- step 1: debit
SAVEPOINT after_debit;
UPDATE Account SET balance = balance + 500 WHERE account_id = 6;    -- step 2: credit
SAVEPOINT after_credit;
UPDATE Account SET balance = balance + 9999 WHERE account_id = 6;   -- step 3: operator mistake
ROLLBACK TO SAVEPOINT after_credit;                                 -- undo only step 3
COMMIT;
SELECT account_id, balance FROM Account WHERE account_id IN (2, 6);

-- 9.3 Restore the two balances so the later demonstrations start from the original data.
START TRANSACTION;
UPDATE Account SET balance = balance + 500 WHERE account_id = 2;
UPDATE Account SET balance = balance - 500 WHERE account_id = 6;
COMMIT;

-- =====================================================================
-- SECTION 10: CASE, STRING FUNCTIONS, DATE FUNCTIONS
-- =====================================================================

-- Q19: CASE - classify accounts into balance tiers.
SELECT account_no, balance,
       CASE WHEN balance >= 1000000 THEN 'Platinum'
            WHEN balance >= 500000  THEN 'Gold'
            WHEN balance >= 100000  THEN 'Silver'
            ELSE 'Standard' END AS tier
FROM Account
ORDER BY balance DESC;

-- Q20: String functions - upper case name, masked CNIC, province code, e-mail domain.
SELECT UPPER(full_name)                              AS name_upper,
       CONCAT(LEFT(cnic, 5), '-*******-', RIGHT(cnic, 1)) AS masked_cnic,
       SUBSTRING(cnic, 1, 1)                         AS province_digit,
       SUBSTRING_INDEX(email, '@', -1)               AS email_domain,
       CHAR_LENGTH(full_name)                        AS name_length,
       REPLACE(phone, '-', '')                       AS phone_digits
FROM Customer
LIMIT 8;

-- Q21: Date functions - customer age, tenure with the bank and month of joining.
SELECT full_name,
       TIMESTAMPDIFF(YEAR, dob, CURDATE())   AS age_years,
       DATEDIFF(CURDATE(), joined_on)        AS days_with_bank,
       DATE_FORMAT(joined_on, '%d %M %Y')    AS joined_text,
       MONTHNAME(joined_on)                  AS joined_month,
       DAYNAME(dob)                          AS born_on_day
FROM Customer
ORDER BY days_with_bank DESC
LIMIT 8;

-- Q22: Installments due in the next 30 days (date arithmetic).
SELECT l.loan_id, li.installment_no, li.due_date, li.amount_due
FROM Loan_Installment li JOIN Loan l ON l.loan_id = li.loan_id
WHERE li.status = 'PENDING' AND li.due_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 30 DAY)
ORDER BY li.due_date;

-- Q23: EXPLAIN shows that the composite index idx_txn_account_date is used.
EXPLAIN SELECT * FROM Transactions WHERE account_id = 1 AND txn_date >= DATE_SUB(NOW(), INTERVAL 30 DAY);
SHOW INDEX FROM Transactions;

-- =====================================================================
-- SECTION 11: SECURITY - CREATE USER, ROLES, GRANT, REVOKE
-- =====================================================================
DROP USER IF EXISTS 'sb_admin'@'localhost';
DROP USER IF EXISTS 'sb_teller'@'localhost';
DROP USER IF EXISTS 'sb_customer'@'localhost';
DROP ROLE IF EXISTS 'role_admin', 'role_teller', 'role_customer';

CREATE ROLE 'role_admin', 'role_teller', 'role_customer';

-- Admin: full control of the SmartBank database.
GRANT ALL PRIVILEGES ON smartbank.* TO 'role_admin';

-- Teller: day-to-day counter operations, no deletes, no access to the audit log.
GRANT SELECT, INSERT, UPDATE ON smartbank.Customer    TO 'role_teller';
GRANT SELECT, INSERT, UPDATE ON smartbank.Account     TO 'role_teller';
GRANT SELECT, INSERT         ON smartbank.Transactions TO 'role_teller';
GRANT SELECT, INSERT, UPDATE, DELETE ON smartbank.Beneficiary TO 'role_teller';
GRANT SELECT ON smartbank.Branch               TO 'role_teller';
GRANT SELECT ON smartbank.Account_Type         TO 'role_teller';
GRANT SELECT ON smartbank.Transaction_Category TO 'role_teller';
GRANT EXECUTE ON PROCEDURE smartbank.sp_fund_transfer     TO 'role_teller';
GRANT EXECUTE ON PROCEDURE smartbank.sp_post_transaction  TO 'role_teller';
GRANT EXECUTE ON PROCEDURE smartbank.sp_monthly_statement TO 'role_teller';
-- REVOKE example: tellers may not delete beneficiaries after all.
REVOKE DELETE ON smartbank.Beneficiary FROM 'role_teller';

-- Customer (mobile app): read-only access to summary views only.
GRANT SELECT ON smartbank.vw_monthly_spending TO 'role_customer';
GRANT SELECT ON smartbank.vw_savings_progress TO 'role_customer';
GRANT SELECT ON smartbank.vw_customer_portfolio TO 'role_customer';

CREATE USER 'sb_admin'@'localhost'    IDENTIFIED BY 'Admin@SmartBank#2026';
CREATE USER 'sb_teller'@'localhost'   IDENTIFIED BY 'Teller@SmartBank#2026';
CREATE USER 'sb_customer'@'localhost' IDENTIFIED BY 'Customer@SmartBank#2026';
GRANT 'role_admin'    TO 'sb_admin'@'localhost';
GRANT 'role_teller'   TO 'sb_teller'@'localhost';
GRANT 'role_customer' TO 'sb_customer'@'localhost';
SET DEFAULT ROLE ALL TO 'sb_admin'@'localhost', 'sb_teller'@'localhost', 'sb_customer'@'localhost';

SHOW GRANTS FOR 'sb_teller'@'localhost' USING 'role_teller';

-- =====================================================================
-- SECTION 12: UPDATE, DELETE, ALTER TABLE (audit triggers are active)
-- =====================================================================

-- U1: UPDATE - a customer changes the phone number (audit trigger logs old and new value).
UPDATE Customer SET phone = '0345-1100999' WHERE customer_id = 5;

-- U2: UPDATE with CASE - give a profit-rate increase to Islamic accounts only.
UPDATE Account_Type
SET profit_rate = CASE WHEN category = 'ISLAMIC' THEN profit_rate + 0.25 ELSE profit_rate END
WHERE type_name <> 'Business Account';

-- U3: UPDATE - reactivate a dormant account (audit trigger logs it).
UPDATE Account SET status = 'ACTIVE' WHERE account_id = 14 AND status = 'DORMANT';

-- D1: DELETE - add a test customer, then delete him (audit trigger logs the DELETE).
INSERT INTO Customer (full_name, cnic, dob, gender, phone, email, city, address, occupation, monthly_income, branch_id)
VALUES ('Test Customer', '35202-0000000-1', '1999-01-01', 'M', '0300-0000000', 'test.customer@example.com',
        'Lahore', 'Test Street', 'Tester', 10000.00, 1);
DELETE FROM Customer WHERE cnic = '35202-0000000-1';

-- D2: DELETE with a sub-query - remove cancelled savings goals older than their target date.
DELETE FROM Savings_Goal
WHERE status = 'CANCELLED' AND target_date < DATE_ADD(CURDATE(), INTERVAL 5 YEAR)
  AND account_id IN (SELECT account_id FROM Account WHERE customer_id = 5);

-- A1: ALTER TABLE - add, modify, index and drop a column.
ALTER TABLE Customer ADD COLUMN nationality VARCHAR(30) NOT NULL DEFAULT 'Pakistani' AFTER gender;
ALTER TABLE Customer MODIFY COLUMN occupation VARCHAR(80) NULL;
ALTER TABLE Customer ADD INDEX idx_customer_income (monthly_income);
ALTER TABLE Customer DROP COLUMN nationality;
ALTER TABLE Customer DROP INDEX idx_customer_income;

-- =====================================================================
-- SECTION 13: TEST CALLS - every function, procedure and trigger demonstrated
-- =====================================================================

-- ---------- 13.1 FUNCTIONS ----------
SELECT 'TEST F1: fn_account_age' AS test;
SELECT account_id, account_no, open_date, fn_account_age(account_id) AS account_age
FROM Account WHERE account_id IN (1, 3, 10, 20);

SELECT 'TEST F2: fn_zakat_eligible (1 = eligible)' AS test;
SELECT account_id, account_no, balance, fn_zakat_eligible(account_id) AS eligible
FROM Account ORDER BY account_id;
-- Account 5 is above Nisab today but dipped below it earlier this year -> not eligible.
-- Account 20 is only 100 days old -> not eligible. Account 16 is a business account.

SELECT 'TEST F3: fn_credit_score (300-900)' AS test;
SELECT customer_id, full_name, fn_credit_score(customer_id) AS credit_score FROM Customer ORDER BY credit_score DESC;

-- ---------- 13.2 PROCEDURE: sp_post_transaction + TRIGGERS ----------
SELECT 'TEST T1: balance check trigger (withdrawal larger than balance is blocked)' AS test;
CALL sp_post_transaction(2, 16, 'WITHDRAWAL', 5000000.00, 'Lahore', 'ATM', 'Oversized withdrawal', @status);
SELECT @status AS result;

SELECT 'TEST T2: round-up trigger (Rs. 1,240 -> 1,300, Rs. 60 goes to the Umrah Fund)' AS test;
SELECT goal_name, saved_amount AS saved_before FROM Savings_Goal WHERE goal_id = 1;
SELECT balance AS account1_balance_before FROM Account WHERE account_id = 1;
CALL sp_post_transaction(1, 1, 'PAYMENT', 1240.00, 'Lahore', 'POS', 'Grocery shopping (round-up demo)', @status);
SELECT @status AS result;
SELECT goal_name, saved_amount AS saved_after FROM Savings_Goal WHERE goal_id = 1;
SELECT balance AS account1_balance_after FROM Account WHERE account_id = 1;   -- reduced by 1,240 + 60

SELECT 'TEST T3: fraud trigger R1 - amount more than 5x the average' AS test;
CALL sp_post_transaction(1, 3, 'PAYMENT', 400000.00, 'Lahore', 'POS', 'Luxury jewellery purchase', @status);
SELECT @status AS result;

SELECT 'TEST T4: fraud trigger R2 - 4 transactions within one minute' AS test;
CALL sp_post_transaction(12, 1, 'PAYMENT', 500.00, 'Lahore', 'POS', 'Rapid test 1', @s1);
CALL sp_post_transaction(12, 1, 'PAYMENT', 510.00, 'Lahore', 'POS', 'Rapid test 2', @s2);
CALL sp_post_transaction(12, 1, 'PAYMENT', 520.00, 'Lahore', 'POS', 'Rapid test 3', @s3);
CALL sp_post_transaction(12, 1, 'PAYMENT', 530.00, 'Lahore', 'POS', 'Rapid test 4', @s4);
SELECT @s4 AS result;

SELECT 'TEST T5: fraud trigger R3 - transaction from a new city' AS test;
CALL sp_post_transaction(3, 3, 'PAYMENT', 8500.00, 'Dubai', 'ONLINE', 'Hotel booking abroad', @status);
SELECT @status AS result;

SELECT 'Open fraud alerts created by the trigger' AS test;
SELECT alert_id, alert_type, severity, full_name, amount, city, details FROM vw_open_fraud_alerts ORDER BY alert_id;

-- ---------- 13.3 PROCEDURE: sp_fund_transfer (commit and rollback) ----------
SELECT 'TEST P2a: successful transfer account 1 -> 6' AS test;
CALL sp_fund_transfer(1, 6, 25000.00, 'Lahore', 'MOBILE', @status);
SELECT @status AS result;

SELECT 'TEST P2b: insufficient funds -> ROLLBACK' AS test;
CALL sp_fund_transfer(6, 1, 99999999.00, 'Lahore', 'MOBILE', @status);
SELECT @status AS result;

SELECT 'TEST P2c: destination account frozen -> debit leg is ROLLED BACK (balances unchanged)' AS test;
SELECT account_id, balance AS balance_before FROM Account WHERE account_id IN (1, 19);
CALL sp_fund_transfer(1, 19, 10000.00, 'Lahore', 'MOBILE', @status);
SELECT @status AS result;
SELECT account_id, balance AS balance_after FROM Account WHERE account_id IN (1, 19);

-- ---------- 13.4 PROCEDURES: Zakat ----------
SELECT 'TEST P3: sp_calculate_zakat' AS test;
CALL sp_calculate_zakat(1, @msg);  SELECT 1 AS account_id, @msg AS result;   -- eligible
CALL sp_calculate_zakat(1, @msg);  SELECT 1 AS account_id, @msg AS result;   -- already recorded
CALL sp_calculate_zakat(5, @msg);  SELECT 5 AS account_id, @msg AS result;   -- dipped below Nisab
CALL sp_calculate_zakat(20, @msg); SELECT 20 AS account_id, @msg AS result;  -- account too new
SELECT 'TEST P4: sp_zakat_run_all (cursor over all active accounts)' AS test;
CALL sp_zakat_run_all(@recorded);
SELECT @recorded AS additional_zakat_records_created;
SELECT z.account_id, c.full_name, z.zakat_year, z.balance_assessed, z.zakat_amount, z.status
FROM Zakat_Record z JOIN Account a ON a.account_id = z.account_id JOIN Customer c ON c.customer_id = a.customer_id
WHERE z.zakat_year = YEAR(CURDATE()) ORDER BY z.account_id;

-- ---------- 13.5 PROCEDURE: sp_loan_approval ----------
SELECT 'TEST P5a: loan approval - customer 1 (excellent history)' AS test;
CALL sp_loan_approval(1, 1, 'PERSONAL', 500000.00, 13.50, 12, 2, @decision);
SELECT @decision AS result;
SELECT 'TEST P5b: loan rejection - customer 9 has missed installments' AS test;
CALL sp_loan_approval(9, 10, 'PERSONAL', 50000.00, 16.00, 6, 12, @decision);
SELECT @decision AS result;
SELECT 'TEST P5c: loan rejection - amount above the score-based limit' AS test;
CALL sp_loan_approval(5, 6, 'AUTO', 5000000.00, 14.00, 36, 2, @decision);
SELECT @decision AS result;
SELECT * FROM vw_loan_portfolio ORDER BY loan_id DESC LIMIT 5;

-- ---------- 13.6 TRIGGER: installment update ----------
SELECT 'TEST T6: installment trigger - paying a missed installment of loan 3' AS test;
SELECT loan_id, outstanding_amount AS outstanding_before FROM Loan WHERE loan_id = 3;
UPDATE Loan_Installment SET paid_on = CURDATE()
WHERE loan_id = 3 AND status = 'MISSED' ORDER BY installment_no LIMIT 1;
SELECT installment_no, due_date, paid_on, amount_paid, status FROM Loan_Installment
WHERE loan_id = 3 AND paid_on = CURDATE();
SELECT loan_id, outstanding_amount AS outstanding_after FROM Loan WHERE loan_id = 3;

-- ---------- 13.7 PROCEDURE: monthly statement ----------
SELECT 'TEST P6: sp_monthly_statement for account 1, current month' AS test;
CALL sp_monthly_statement(1, YEAR(CURDATE()), MONTH(CURDATE()));

-- ---------- 13.8 TRIGGER: audit trail ----------
SELECT 'TEST T7: audit trail (latest 10 entries)' AS test;
SELECT log_id, table_name, record_id, action_type, old_value, new_value, changed_by
FROM Audit_Log ORDER BY log_id DESC LIMIT 10;

-- ---------- 13.9 VIEWS: spending analytics and credit ratings ----------
SELECT 'Spending analytics: monthly spending by category for customer 1' AS test;
SELECT spend_year, spend_month, category_name, total_spent, txn_count
FROM vw_monthly_spending WHERE customer_id = 1 ORDER BY spend_year, spend_month, total_spent DESC;
SELECT 'Credit rating view' AS test;
SELECT * FROM vw_credit_rating ORDER BY live_score DESC;
SELECT 'Zakat status view' AS test;
SELECT * FROM vw_zakat_status WHERE zakat_eligible = 1;

-- ---------- 13.10 Final record counts ----------
SELECT 'Row counts of all tables' AS test;
SELECT 'Branch' AS tbl, COUNT(*) AS total FROM Branch
UNION ALL SELECT 'Employee', COUNT(*) FROM Employee
UNION ALL SELECT 'Account_Type', COUNT(*) FROM Account_Type
UNION ALL SELECT 'Customer', COUNT(*) FROM Customer
UNION ALL SELECT 'Account', COUNT(*) FROM Account
UNION ALL SELECT 'Transaction_Category', COUNT(*) FROM Transaction_Category
UNION ALL SELECT 'Transactions', COUNT(*) FROM Transactions
UNION ALL SELECT 'Card', COUNT(*) FROM Card
UNION ALL SELECT 'Loan', COUNT(*) FROM Loan
UNION ALL SELECT 'Loan_Installment', COUNT(*) FROM Loan_Installment
UNION ALL SELECT 'Beneficiary', COUNT(*) FROM Beneficiary
UNION ALL SELECT 'Savings_Goal', COUNT(*) FROM Savings_Goal
UNION ALL SELECT 'Zakat_Record', COUNT(*) FROM Zakat_Record
UNION ALL SELECT 'Fraud_Alert', COUNT(*) FROM Fraud_Alert
UNION ALL SELECT 'Audit_Log', COUNT(*) FROM Audit_Log;

-- ======================= END OF SCRIPT =======================
