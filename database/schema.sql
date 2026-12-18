
/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;
DROP TABLE IF EXISTS `action`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `action` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `table_name` varchar(50) NOT NULL,
  `table_id` int(11) NOT NULL,
  `action` enum('LOGIN','LOGOUT','ADD','EDIT','DELETE') NOT NULL,
  `date_reg` timestamp NOT NULL DEFAULT current_timestamp(),
  `date_user` int(11) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_action_table` (`table_name`,`table_id`),
  KEY `idx_action_user` (`date_user`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `activity`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `activity` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `locality` int(11) NOT NULL,
  `type` int(11) DEFAULT NULL,
  `ref_no` varchar(50) NOT NULL,
  `status` enum('WAITING','ON PROGRESS','DONE','DELETED') NOT NULL DEFAULT 'WAITING',
  `name` text NOT NULL,
  `date_start` datetime NOT NULL,
  `date_end` datetime NOT NULL,
  `venue` text NOT NULL,
  `gmap` text NOT NULL,
  `fees` decimal(10,2) NOT NULL,
  `photo` varchar(50) NOT NULL DEFAULT 'activity_photo.png',
  `reg_date` timestamp NOT NULL DEFAULT current_timestamp(),
  `reg_user` int(11) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_activity_locality` (`locality`),
  KEY `idx_activity_type` (`type`),
  KEY `idx_activity_status` (`status`),
  KEY `idx_activity_start` (`date_start`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `activity_agenda`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `activity_agenda` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `activity` int(11) NOT NULL,
  `agenda` int(11) NOT NULL,
  `result` text DEFAULT NULL,
  `pencadang` int(11) NOT NULL DEFAULT 0,
  `penyokong` int(11) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_activity_agenda` (`activity`,`agenda`),
  KEY `idx_activity_agenda_activity` (`activity`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `activity_hadir`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `activity_hadir` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `activity` int(11) NOT NULL,
  `people` int(11) NOT NULL,
  `date` timestamp NOT NULL DEFAULT current_timestamp(),
  `fees_rm` decimal(10,2) NOT NULL,
  `pay_ref` varchar(50) DEFAULT NULL,
  `pay_method` enum('CASH','FPX','TRANSFER','') NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'HADIR',
  `excuse` varchar(500) DEFAULT NULL,
  `reg_date` timestamp NOT NULL DEFAULT current_timestamp(),
  `reg_user` int(11) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_hadir_activity_people` (`activity`,`people`),
  KEY `idx_hadir_people` (`people`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `activity_perwakilan`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `activity_perwakilan` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `activity_agenda` int(11) NOT NULL,
  `lokaliti` int(11) NOT NULL DEFAULT 0,
  `people` int(11) NOT NULL,
  `reg_user` int(11) NOT NULL DEFAULT 0,
  `reg_date` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_activity_perwakilan_agenda` (`activity_agenda`),
  KEY `idx_activity_perwakilan_people` (`people`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `activity_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `activity_type` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `type` enum('AKTIVITI','MESYUARAT','','') NOT NULL,
  `iso` varchar(50) NOT NULL,
  `name` varchar(50) NOT NULL,
  `day_calmdown` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `aduan`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `aduan` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `status` enum('NEW','ON PROGRESS','COMPLETED','HOLD') NOT NULL,
  `urgency` enum('NORMAL','URGENT','EMERGENCY','') NOT NULL,
  `type` enum('TERBUKA','SYSTEM','DISPLIN','ORGANISASI') NOT NULL,
  `ref_no` varchar(50) NOT NULL,
  `user` int(11) NOT NULL,
  `pic` int(11) NOT NULL,
  `date` datetime NOT NULL,
  `note` text NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_aduan_user` (`user`),
  KEY `idx_aduan_pic` (`pic`),
  KEY `idx_aduan_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `aduan_reply`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `aduan_reply` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `aduan` int(11) NOT NULL,
  `user` int(11) NOT NULL,
  `date` timestamp NOT NULL DEFAULT current_timestamp(),
  `note` text NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_reply_aduan` (`aduan`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `agenda`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `agenda` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `activity_type` int(11) NOT NULL DEFAULT 0,
  `lokaliti_type` int(11) NOT NULL DEFAULT 0,
  `title` varchar(255) NOT NULL,
  `sort` int(11) NOT NULL DEFAULT 0,
  `wajib_cadang_sokong` enum('YES','NO') NOT NULL DEFAULT 'NO',
  `wajib_perwakilan` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_agenda_activity_type` (`activity_type`),
  KEY `idx_agenda_lokaliti_type` (`lokaliti_type`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `attachment`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `attachment` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `table_name` varchar(50) NOT NULL,
  `table_id` int(11) NOT NULL,
  `user` int(11) NOT NULL,
  `date` timestamp NOT NULL DEFAULT current_timestamp(),
  `file` text NOT NULL,
  `mime` varchar(50) NOT NULL,
  `size` bigint(20) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_att_table` (`table_name`,`table_id`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `fees`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `fees` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `iso` varchar(50) NOT NULL,
  `name` varchar(50) NOT NULL,
  `rm` decimal(10,2) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `finance_acc`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `finance_acc` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `locality` int(11) NOT NULL,
  `type` enum('TUNAI','BANK','','') NOT NULL,
  `acc_no` varchar(50) DEFAULT NULL,
  `bank` varchar(50) NOT NULL,
  `reg_date` timestamp NOT NULL DEFAULT current_timestamp(),
  `reg_user` int(11) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_facc_locality` (`locality`),
  KEY `idx_facc_acc_no` (`acc_no`)
) ENGINE=InnoDB AUTO_INCREMENT=3062 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `finance_trans`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `finance_trans` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `ope` enum('PENDAPATAN','PERBELANJAAN','','') NOT NULL,
  `type` int(11) NOT NULL,
  `acc` int(11) NOT NULL,
  `trans_no` varchar(50) DEFAULT NULL,
  `date` datetime NOT NULL,
  `rm` decimal(10,2) NOT NULL,
  `note` text NOT NULL,
  `reg_date` timestamp NOT NULL DEFAULT current_timestamp(),
  `reg_user` int(11) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_ftrans_acc` (`acc`),
  KEY `idx_ftrans_trans_no` (`trans_no`),
  KEY `idx_ftrans_type` (`type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `finance_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `finance_type` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `ope` enum('INCOME','EXPENSES','','') NOT NULL,
  `iso` varchar(50) NOT NULL,
  `name` varchar(50) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `lokaliti`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `lokaliti` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `type` int(11) NOT NULL,
  `parent` int(11) NOT NULL,
  `ros_ref` varchar(50) NOT NULL,
  `name` varchar(150) NOT NULL,
  `2name` varchar(50) DEFAULT NULL,
  `tel` varchar(50) DEFAULT NULL,
  `email` varchar(50) DEFAULT NULL,
  `address` text DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_lokaliti_parent` (`parent`),
  KEY `idx_lokaliti_type` (`type`),
  KEY `idx_lokaliti_ros` (`ros_ref`)
) ENGINE=InnoDB AUTO_INCREMENT=3062 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `lokaliti_people`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `lokaliti_people` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `status` enum('WAITING','ACTIVE','DECLINE','') NOT NULL,
  `lokaliti` int(11) NOT NULL,
  `user` int(11) NOT NULL,
  `role` int(11) NOT NULL,
  `excuse_transfer` text DEFAULT NULL,
  `date_apply_transfer` datetime DEFAULT NULL,
  `date_approve_transfer` datetime DEFAULT NULL,
  `excuse_berhenti` text NOT NULL,
  `date_apply_berhenti` datetime DEFAULT NULL,
  `date_approve_berhenti` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_lp_user_status` (`user`,`status`),
  KEY `idx_lp_lokaliti_user` (`lokaliti`,`user`),
  KEY `idx_lp_role` (`role`)
) ENGINE=InnoDB AUTO_INCREMENT=249030 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `lokaliti_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `lokaliti_type` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(50) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `noti`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `noti` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `ref_no` varchar(50) NOT NULL,
  `type` enum('ANN','SYSTEM','TINDAKAN','PENA PIMPINAN') NOT NULL,
  `title` text NOT NULL,
  `note` text NOT NULL,
  `reg_date` timestamp NOT NULL DEFAULT current_timestamp(),
  `reg_user` int(11) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `noti_push`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `noti_push` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `user` int(11) NOT NULL,
  `noti` int(11) NOT NULL,
  `title` varchar(120) NOT NULL,
  `body` varchar(255) NOT NULL,
  `_queued` datetime NOT NULL DEFAULT current_timestamp(),
  `_delivered` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `user_pending` (`user`,`_delivered`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `noti_send`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `noti_send` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `noti` int(11) NOT NULL,
  `user` int(11) NOT NULL,
  `_sent` timestamp NOT NULL DEFAULT current_timestamp(),
  `_read` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_nsend_noti_user` (`noti`,`user`),
  KEY `idx_nsend_user` (`user`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `project`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `project` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `_live` enum('YES','NO','','') NOT NULL,
  `iso` varchar(50) NOT NULL,
  `name` varchar(50) NOT NULL,
  `version` varchar(50) NOT NULL,
  `logo` varchar(50) NOT NULL,
  `owner_name` varchar(50) NOT NULL,
  `owner_ref_no` varchar(50) NOT NULL,
  `owner_tel` varchar(50) NOT NULL,
  `owner_email` varchar(50) NOT NULL,
  `owner_web` varchar(50) NOT NULL,
  `owner_address` text NOT NULL,
  `owner_logo` varchar(50) NOT NULL,
  `smtp_host` varchar(50) NOT NULL,
  `smtp_port` varchar(50) NOT NULL,
  `smtp_email` varchar(50) NOT NULL,
  `smtp_passw` varchar(50) NOT NULL,
  `ftp_host` varchar(50) NOT NULL,
  `ftp_port` varchar(50) NOT NULL,
  `ftp_encryption` varchar(50) NOT NULL,
  `ftp_username` varchar(50) NOT NULL,
  `ftp_passw` varchar(50) NOT NULL,
  `db_host` varchar(50) NOT NULL,
  `db_name` varchar(50) NOT NULL,
  `db_user` varchar(50) NOT NULL,
  `db_passw` varchar(50) NOT NULL,
  `ivoter_api_url` varchar(255) NOT NULL DEFAULT '',
  `ivoter_api_key` varchar(255) NOT NULL DEFAULT '',
  `sisAhliV1_api_url` varchar(255) NOT NULL DEFAULT '',
  `sisAhliV1_api_key` varchar(255) NOT NULL DEFAULT '',
  `firebase_project_id` varchar(100) NOT NULL DEFAULT '',
  `firebase_api_key` varchar(255) NOT NULL DEFAULT '',
  `firebase_auth_domain` varchar(255) NOT NULL DEFAULT '',
  `firebase_app_id` varchar(255) NOT NULL DEFAULT '',
  `firebase_sender_id` varchar(100) NOT NULL DEFAULT '',
  `firebase_measurement_id` varchar(100) NOT NULL DEFAULT '',
  `firebase_service_account` mediumtext DEFAULT NULL,
  `sqlconnect_service_id` varchar(100) NOT NULL DEFAULT '',
  `sqlconnect_location` varchar(100) NOT NULL DEFAULT '',
  `sqlconnect_instance_id` varchar(255) NOT NULL DEFAULT '',
  `sqlconnect_database` varchar(100) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `role`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `role` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `iso` varchar(50) NOT NULL,
  `name` varchar(50) NOT NULL,
  `lokaliti_type` int(11) NOT NULL,
  `qty_vacant` int(11) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=28 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `state`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `state` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `code` varchar(50) NOT NULL,
  `name` varchar(50) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `user`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `user` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `status` enum('ACTIVE','WAITING','HOLD','') NOT NULL,
  `ref_no` varchar(50) NOT NULL,
  `name` varchar(150) NOT NULL,
  `type` enum('ADMIN','AHLI','MANAGER','STAFF') NOT NULL,
  `mykad` varchar(50) NOT NULL,
  `email` varchar(50) NOT NULL,
  `tel` varchar(50) NOT NULL,
  `passw` varchar(60) NOT NULL,
  `address` text NOT NULL,
  `state` int(11) NOT NULL,
  `avatar` varchar(50) NOT NULL,
  `face_image` mediumtext DEFAULT NULL,
  `face_descriptor` text DEFAULT NULL,
  `face_registered_at` datetime DEFAULT NULL,
  `date_reg` timestamp NOT NULL DEFAULT current_timestamp(),
  `date_approve` datetime NOT NULL,
  `approver` int(11) NOT NULL,
  `firebase_uid` varchar(128) NOT NULL DEFAULT '',
  `email_verified_at` datetime DEFAULT NULL,
  `phone_verified_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_user_ref` (`ref_no`),
  KEY `idx_user_email` (`email`),
  KEY `idx_user_mykad` (`mykad`),
  KEY `idx_user_type` (`type`),
  KEY `idx_user_status` (`status`),
  KEY `idx_user_state` (`state`),
  KEY `idx_user_firebase_uid` (`firebase_uid`)
) ENGINE=InnoDB AUTO_INCREMENT=179861 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `user_duplicate_mykad`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `user_duplicate_mykad` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `status` enum('ACTIVE','WAITING','HOLD','') NOT NULL,
  `ref_no` varchar(50) NOT NULL,
  `type` enum('ADMIN','AHLI','MANAGER','STAFF') NOT NULL,
  `mykad` varchar(50) NOT NULL,
  `email` varchar(50) NOT NULL,
  `tel` varchar(50) NOT NULL,
  `passw` varchar(60) NOT NULL,
  `name` varchar(50) NOT NULL,
  `address` text NOT NULL,
  `state` int(11) NOT NULL,
  `avatar` varchar(50) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_udm_mykad` (`mykad`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `user_fees`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `user_fees` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `status` enum('WAITING','PAID','HOLD','') NOT NULL DEFAULT 'WAITING',
  `user` int(11) NOT NULL,
  `fees` int(11) NOT NULL,
  `date` timestamp NOT NULL DEFAULT current_timestamp(),
  `rm` decimal(10,2) NOT NULL,
  `pay_ref` text DEFAULT NULL,
  `method` enum('CASH','FPX','CARD','E-WALLET') DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_uf_user_status` (`user`,`status`),
  KEY `idx_uf_status` (`status`)
) ENGINE=InnoDB AUTO_INCREMENT=11125 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `user_redflag`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `user_redflag` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `mykad` varchar(50) NOT NULL,
  `note` text NOT NULL,
  `date_reg` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_urf_mykad` (`mykad`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

