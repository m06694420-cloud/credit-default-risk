CREATE DATABASE IF NOT EXISTS credresolve_review;
USE credresolve_review;

CREATE TABLE IF NOT EXISTS users (
    id INT PRIMARY KEY AUTO_INCREMENT,
    display_name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    role ENUM('manager','officer') NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customers (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    age INT NOT NULL CHECK (age BETWEEN 18 AND 120),
    education INT NOT NULL CHECK (education BETWEEN 1 AND 4),
    marriage INT NOT NULL CHECK (marriage BETWEEN 1 AND 3),
    credit_limit DECIMAL(12,2) NOT NULL CHECK (credit_limit > 0),
    exposure DECIMAL(12,2) NOT NULL CHECK (exposure >= 0),
    max_delay INT CHECK (max_delay BETWEEN -2 AND 9),
    payment_ratio DECIMAL(8,6) CHECK (payment_ratio BETWEEN 0 AND 1),
    history_ready BOOLEAN NOT NULL DEFAULT FALSE,
    revision INT NOT NULL DEFAULT 1,
    archived BOOLEAN NOT NULL DEFAULT FALSE,
    CHECK (history_ready=0 OR (max_delay IS NOT NULL AND payment_ratio IS NOT NULL))
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payments (
    id INT PRIMARY KEY AUTO_INCREMENT,
    customer_id INT NOT NULL,
    month_date DATE NOT NULL CHECK (DAYOFMONTH(month_date)=1),
    bill DECIMAL(12,2) NOT NULL CHECK (bill>=0),
    paid DECIMAL(12,2) NOT NULL CHECK (paid>=0),
    delay_months INT NOT NULL CHECK (delay_months BETWEEN 0 AND 9),
    UNIQUE (customer_id,month_date),
    FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS predictions (
    id INT PRIMARY KEY AUTO_INCREMENT,
    customer_id INT NOT NULL,
    probability DOUBLE NOT NULL CHECK (probability BETWEEN 0 AND 1),
    threshold_value DECIMAL(4,2) NOT NULL CHECK (threshold_value=0.40),
    revision INT NOT NULL,
    source VARCHAR(30) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS assistance_requests (
    id INT PRIMARY KEY AUTO_INCREMENT,
    customer_id INT NOT NULL,
    current_payment DECIMAL(12,2) NOT NULL CHECK (current_payment>0),
    requested_payment DECIMAL(12,2) NOT NULL CHECK (requested_payment>=0 AND requested_payment<current_payment),
    reason VARCHAR(500) NOT NULL,
    status ENUM('Pending','Reviewed','Declined') NOT NULL DEFAULT 'Pending',
    response VARCHAR(500),
    officer_id INT,
    FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE RESTRICT,
    FOREIGN KEY (officer_id) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- Fictional profiles and payment history. No sample prediction probabilities.
-- Re-running setup does not overwrite existing records.
START TRANSACTION;
INSERT IGNORE INTO users(id,display_name,email,role) VALUES
(1,'Branch Manager','manager@example.com','manager'),
(2,'Anil Kumar','officer@example.com','officer'),
(3,'Divya Rao','officer2@example.com','officer');
INSERT IGNORE INTO customers(id,name,age,education,marriage,credit_limit,exposure,max_delay,payment_ratio,history_ready) VALUES(1,'Aarav Sharma',24,2,2,60000,48000,2,0.12,1);
SET @new_profile=ROW_COUNT();
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 1,'2026-06-01',26400,3168,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 1,'2026-07-01',30720,3686,1 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 1,'2026-08-01',35040,4205,2 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 1,'2026-09-01',39360,4723,2 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 1,'2026-10-01',43680,5242,2 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 1,'2026-11-01',48000,5760,2 WHERE @new_profile=1;
INSERT IGNORE INTO customers(id,name,age,education,marriage,credit_limit,exposure,max_delay,payment_ratio,history_ready) VALUES(2,'Ananya Rao',25,2,2,65000,14300,0,0.65,1);
SET @new_profile=ROW_COUNT();
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 2,'2026-06-01',7865,5112,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 2,'2026-07-01',9152,5949,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 2,'2026-08-01',10439,6785,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 2,'2026-09-01',11726,7622,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 2,'2026-10-01',13013,8458,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 2,'2026-11-01',14300,9295,0 WHERE @new_profile=1;
INSERT IGNORE INTO customers(id,name,age,education,marriage,credit_limit,exposure,max_delay,payment_ratio,history_ready) VALUES(3,'Rohan Kumar',26,2,2,70000,38500,1,0.35,1);
SET @new_profile=ROW_COUNT();
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 3,'2026-06-01',21175,7411,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 3,'2026-07-01',24640,8624,1 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 3,'2026-08-01',28105,9837,1 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 3,'2026-09-01',31570,11050,1 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 3,'2026-10-01',35035,12262,1 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 3,'2026-11-01',38500,13475,1 WHERE @new_profile=1;
INSERT IGNORE INTO customers(id,name,age,education,marriage,credit_limit,exposure,max_delay,payment_ratio,history_ready) VALUES(4,'Meera Patel',27,2,2,75000,69000,3,0.08,1);
SET @new_profile=ROW_COUNT();
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 4,'2026-06-01',37950,3036,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 4,'2026-07-01',44160,3533,1 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 4,'2026-08-01',50370,4030,2 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 4,'2026-09-01',56580,4526,3 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 4,'2026-10-01',62790,5023,3 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 4,'2026-11-01',69000,5520,3 WHERE @new_profile=1;
INSERT IGNORE INTO customers(id,name,age,education,marriage,credit_limit,exposure,max_delay,payment_ratio,history_ready) VALUES(5,'Vikram Reddy',28,2,2,80000,28000,0,0.55,1);
SET @new_profile=ROW_COUNT();
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 5,'2026-06-01',15400,8470,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 5,'2026-07-01',17920,9856,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 5,'2026-08-01',20440,11242,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 5,'2026-09-01',22960,12628,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 5,'2026-10-01',25480,14014,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 5,'2026-11-01',28000,15400,0 WHERE @new_profile=1;
INSERT IGNORE INTO customers(id,name,age,education,marriage,credit_limit,exposure,max_delay,payment_ratio,history_ready) VALUES(6,'Diya Sharma',29,2,2,60000,40200,2,0.2,1);
SET @new_profile=ROW_COUNT();
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 6,'2026-06-01',22110,4422,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 6,'2026-07-01',25728,5146,1 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 6,'2026-08-01',29346,5869,2 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 6,'2026-09-01',32964,6593,2 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 6,'2026-10-01',36582,7316,2 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 6,'2026-11-01',40200,8040,2 WHERE @new_profile=1;
INSERT IGNORE INTO customers(id,name,age,education,marriage,credit_limit,exposure,max_delay,payment_ratio,history_ready) VALUES(7,'Kiran Das',30,2,2,65000,52000,2,0.12,1);
SET @new_profile=ROW_COUNT();
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 7,'2026-06-01',28600,3432,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 7,'2026-07-01',33280,3994,1 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 7,'2026-08-01',37960,4555,2 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 7,'2026-09-01',42640,5117,2 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 7,'2026-10-01',47320,5678,2 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 7,'2026-11-01',52000,6240,2 WHERE @new_profile=1;
INSERT IGNORE INTO customers(id,name,age,education,marriage,credit_limit,exposure,max_delay,payment_ratio,history_ready) VALUES(8,'Nisha Rao',31,2,2,70000,15400,0,0.65,1);
SET @new_profile=ROW_COUNT();
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 8,'2026-06-01',8470,5506,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 8,'2026-07-01',9856,6406,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 8,'2026-08-01',11242,7307,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 8,'2026-09-01',12628,8208,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 8,'2026-10-01',14014,9109,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 8,'2026-11-01',15400,10010,0 WHERE @new_profile=1;
INSERT IGNORE INTO customers(id,name,age,education,marriage,credit_limit,exposure,max_delay,payment_ratio,history_ready) VALUES(9,'Arjun Singh',32,2,2,75000,41250,1,0.35,1);
SET @new_profile=ROW_COUNT();
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 9,'2026-06-01',22688,7941,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 9,'2026-07-01',26400,9240,1 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 9,'2026-08-01',30112,10539,1 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 9,'2026-09-01',33825,11839,1 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 9,'2026-10-01',37538,13138,1 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 9,'2026-11-01',41250,14437,1 WHERE @new_profile=1;
INSERT IGNORE INTO customers(id,name,age,education,marriage,credit_limit,exposure,max_delay,payment_ratio,history_ready) VALUES(10,'Isha Verma',33,2,2,80000,73600,3,0.08,1);
SET @new_profile=ROW_COUNT();
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 10,'2026-06-01',40480,3238,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 10,'2026-07-01',47104,3768,1 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 10,'2026-08-01',53728,4298,2 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 10,'2026-09-01',60352,4828,3 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 10,'2026-10-01',66976,5358,3 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 10,'2026-11-01',73600,5888,3 WHERE @new_profile=1;
INSERT IGNORE INTO customers(id,name,age,education,marriage,credit_limit,exposure,max_delay,payment_ratio,history_ready) VALUES(11,'Rahul Gupta',34,2,2,60000,21000,0,0.55,1);
SET @new_profile=ROW_COUNT();
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 11,'2026-06-01',11550,6353,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 11,'2026-07-01',13440,7392,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 11,'2026-08-01',15330,8432,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 11,'2026-09-01',17220,9471,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 11,'2026-10-01',19110,10510,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 11,'2026-11-01',21000,11550,0 WHERE @new_profile=1;
INSERT IGNORE INTO customers(id,name,age,education,marriage,credit_limit,exposure,max_delay,payment_ratio,history_ready) VALUES(12,'Neha Reddy',35,2,2,65000,43550,2,0.2,1);
SET @new_profile=ROW_COUNT();
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 12,'2026-06-01',23953,4791,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 12,'2026-07-01',27872,5574,1 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 12,'2026-08-01',31792,6358,2 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 12,'2026-09-01',35711,7142,2 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 12,'2026-10-01',39630,7926,2 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 12,'2026-11-01',43550,8710,2 WHERE @new_profile=1;
INSERT IGNORE INTO customers(id,name,age,education,marriage,credit_limit,exposure,max_delay,payment_ratio,history_ready) VALUES(13,'Aditya Rao',36,2,2,70000,56000,2,0.12,1);
SET @new_profile=ROW_COUNT();
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 13,'2026-06-01',30800,3696,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 13,'2026-07-01',35840,4301,1 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 13,'2026-08-01',40880,4906,2 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 13,'2026-09-01',45920,5510,2 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 13,'2026-10-01',50960,6115,2 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 13,'2026-11-01',56000,6720,2 WHERE @new_profile=1;
INSERT IGNORE INTO customers(id,name,age,education,marriage,credit_limit,exposure,max_delay,payment_ratio,history_ready) VALUES(14,'Kavya Kumar',37,2,2,75000,16500,0,0.65,1);
SET @new_profile=ROW_COUNT();
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 14,'2026-06-01',9075,5899,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 14,'2026-07-01',10560,6864,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 14,'2026-08-01',12045,7829,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 14,'2026-09-01',13530,8794,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 14,'2026-10-01',15015,9760,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 14,'2026-11-01',16500,10725,0 WHERE @new_profile=1;
INSERT IGNORE INTO customers(id,name,age,education,marriage,credit_limit,exposure,max_delay,payment_ratio,history_ready) VALUES(15,'Sai Teja',38,2,2,80000,44000,1,0.35,1);
SET @new_profile=ROW_COUNT();
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 15,'2026-06-01',24200,8470,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 15,'2026-07-01',28160,9856,1 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 15,'2026-08-01',32120,11242,1 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 15,'2026-09-01',36080,12628,1 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 15,'2026-10-01',40040,14014,1 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 15,'2026-11-01',44000,15400,1 WHERE @new_profile=1;
INSERT IGNORE INTO customers(id,name,age,education,marriage,credit_limit,exposure,max_delay,payment_ratio,history_ready) VALUES(16,'Sneha Patel',24,2,2,60000,55200,3,0.08,1);
SET @new_profile=ROW_COUNT();
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 16,'2026-06-01',30360,2429,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 16,'2026-07-01',35328,2826,1 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 16,'2026-08-01',40296,3224,2 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 16,'2026-09-01',45264,3621,3 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 16,'2026-10-01',50232,4019,3 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 16,'2026-11-01',55200,4416,3 WHERE @new_profile=1;
INSERT IGNORE INTO customers(id,name,age,education,marriage,credit_limit,exposure,max_delay,payment_ratio,history_ready) VALUES(17,'Varun Shah',25,2,2,65000,22750,0,0.55,1);
SET @new_profile=ROW_COUNT();
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 17,'2026-06-01',12513,6882,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 17,'2026-07-01',14560,8008,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 17,'2026-08-01',16608,9134,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 17,'2026-09-01',18655,10260,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 17,'2026-10-01',20702,11386,0 WHERE @new_profile=1;
INSERT IGNORE INTO payments(customer_id,month_date,bill,paid,delay_months) SELECT 17,'2026-11-01',22750,12513,0 WHERE @new_profile=1;
COMMIT;

-- Example: add a customer with no verified history using SQL.
-- INSERT INTO customers(name,age,education,marriage,credit_limit,exposure)
-- VALUES ('New Customer',25,2,2,60000,30000);
