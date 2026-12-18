-- 华哥回收平台 · MySQL 8.0 表结构
-- 服务启动时会自动执行等价的 CREATE DATABASE / CREATE TABLE，无需手动导入；
-- 本文件用于手动建库或版本管理参考。

CREATE DATABASE IF NOT EXISTS `huage_recycle`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `huage_recycle`;

-- 元信息（是否已导入种子数据等）
CREATE TABLE IF NOT EXISTS `app_meta` (
  `k` VARCHAR(64) NOT NULL,
  `v` VARCHAR(255) NOT NULL,
  PRIMARY KEY (`k`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 回收寄件报单
CREATE TABLE IF NOT EXISTS `recycle_orders` (
  `seq` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id` VARCHAR(32) NOT NULL,
  `express` VARCHAR(64) NOT NULL,
  `tracking_no` VARCHAR(255) NOT NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT '待入库',
  `items` JSON NOT NULL,
  `item_count` INT NOT NULL DEFAULT 0,
  `amount` DECIMAL(12,2) NOT NULL DEFAULT 0,
  `time` VARCHAR(32) NOT NULL,
  `user_name` VARCHAR(64) NOT NULL DEFAULT '',
  `pay_method` VARCHAR(16) NOT NULL DEFAULT '',
  `phone` VARCHAR(32) NOT NULL DEFAULT '',
  `receive` JSON NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`seq`),
  UNIQUE KEY `uk_recycle_orders_id` (`id`),
  KEY `idx_recycle_orders_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 定价求货提交记录
CREATE TABLE IF NOT EXISTS `pricing_orders` (
  `seq` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id` VARCHAR(32) NOT NULL,
  `time` VARCHAR(32) NOT NULL,
  `items` JSON NOT NULL,
  `count` INT NOT NULL DEFAULT 0,
  `user_name` VARCHAR(64) NOT NULL DEFAULT '',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`seq`),
  UNIQUE KEY `uk_pricing_orders_id` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 收款方式
CREATE TABLE IF NOT EXISTS `pay_accounts` (
  `seq` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id` VARCHAR(16) NOT NULL,
  `name` VARCHAR(64) NOT NULL,
  `type` VARCHAR(16) NOT NULL,
  `account` VARCHAR(128) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`seq`),
  UNIQUE KEY `uk_pay_accounts_id` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 管理员改价记录（按 品牌 + 报价组下标 + 行下标 覆盖种子报价）
CREATE TABLE IF NOT EXISTS `price_overrides` (
  `brand` VARCHAR(64) NOT NULL,
  `group_index` INT NOT NULL,
  `row_index` INT NOT NULL,
  `price` INT NOT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`brand`, `group_index`, `row_index`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
