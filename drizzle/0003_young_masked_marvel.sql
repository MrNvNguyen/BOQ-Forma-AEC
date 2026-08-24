CREATE TABLE `autodesk_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_email` text NOT NULL,
	`token_cipher` text NOT NULL,
	`expires_at` integer NOT NULL,
	`scope` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
ALTER TABLE `extraction_jobs` ADD `source_mode` text DEFAULT 'aps' NOT NULL;--> statement-breakpoint
ALTER TABLE `extraction_jobs` ADD `autodesk_hub_id` text;--> statement-breakpoint
ALTER TABLE `extraction_jobs` ADD `autodesk_project_id` text;--> statement-breakpoint
ALTER TABLE `extraction_jobs` ADD `autodesk_data_project_id` text;--> statement-breakpoint
ALTER TABLE `extraction_jobs` ADD `autodesk_folder_id` text;--> statement-breakpoint
ALTER TABLE `extraction_jobs` ADD `autodesk_item_id` text;--> statement-breakpoint
ALTER TABLE `extraction_jobs` ADD `autodesk_file_urn` text;--> statement-breakpoint
ALTER TABLE `extraction_jobs` ADD `aec_region` text;--> statement-breakpoint
ALTER TABLE `extraction_jobs` ADD `aec_element_group_id` text;--> statement-breakpoint
ALTER TABLE `extraction_jobs` ADD `aec_cursor` text;--> statement-breakpoint
ALTER TABLE `extraction_jobs` ADD `aec_category_index` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `extraction_jobs` ADD `aec_processed_count` integer DEFAULT 0 NOT NULL;