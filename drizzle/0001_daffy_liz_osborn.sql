PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_extraction_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_email` text NOT NULL,
	`original_file_name` text NOT NULL,
	`input_object_key` text NOT NULL,
	`output_object_key` text NOT NULL,
	`file_size` integer NOT NULL,
	`revit_version` text DEFAULT '2025' NOT NULL,
	`rule_set` text DEFAULT 'project-pdf-v1' NOT NULL,
	`status` text DEFAULT 'uploading' NOT NULL,
	`aps_work_item_id` text,
	`progress` integer DEFAULT 0 NOT NULL,
	`error_message` text,
	`result_json` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_extraction_jobs`("id", "owner_email", "original_file_name", "input_object_key", "output_object_key", "file_size", "revit_version", "rule_set", "status", "aps_work_item_id", "progress", "error_message", "result_json", "created_at", "updated_at") SELECT "id", "owner_email", "original_file_name", "input_object_key", "output_object_key", "file_size", "revit_version", "rule_set", "status", "aps_work_item_id", "progress", "error_message", "result_json", "created_at", "updated_at" FROM `extraction_jobs`;--> statement-breakpoint
DROP TABLE `extraction_jobs`;--> statement-breakpoint
ALTER TABLE `__new_extraction_jobs` RENAME TO `extraction_jobs`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE TABLE `__new_qs_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_email` text NOT NULL,
	`rule_set` text DEFAULT 'project-pdf-v1' NOT NULL,
	`category` text NOT NULL,
	`family_pattern` text,
	`type_pattern` text,
	`parameter_name` text NOT NULL,
	`work_code` text NOT NULL,
	`norm_code` text,
	`work_name` text NOT NULL,
	`discipline` text NOT NULL,
	`formula` text NOT NULL,
	`unit` text NOT NULL,
	`factor` real DEFAULT 1 NOT NULL,
	`priority` integer DEFAULT 100 NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_qs_rules`("id", "owner_email", "rule_set", "category", "family_pattern", "type_pattern", "parameter_name", "work_code", "norm_code", "work_name", "discipline", "formula", "unit", "factor", "priority", "enabled", "created_at", "updated_at") SELECT "id", "owner_email", "rule_set", "category", "family_pattern", "type_pattern", "parameter_name", "work_code", NULL, "work_name", "discipline", "formula", "unit", "factor", "priority", "enabled", "created_at", "updated_at" FROM `qs_rules`;--> statement-breakpoint
DROP TABLE `qs_rules`;--> statement-breakpoint
ALTER TABLE `__new_qs_rules` RENAME TO `qs_rules`;
